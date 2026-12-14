import { z } from "zod";

export const nameSchema = z
  .string()
  .trim()
  .min(1, "Name required")
  .max(40, "Name too long");

export const createUserSchema = z.object({
  name: nameSchema,
});

export const MIN_HOUSEHOLD_SIZE = 2;
export const MAX_HOUSEHOLD_SIZE = 6;

export const createHouseholdSchema = z
  .object({
    name: nameSchema.optional(),
    names: z
      .array(nameSchema)
      .min(MIN_HOUSEHOLD_SIZE, "Enter at least two names.")
      .max(MAX_HOUSEHOLD_SIZE, `At most ${MAX_HOUSEHOLD_SIZE} housemates.`),
  })
  .refine((d) => new Set(d.names).size === d.names.length, {
    message: "Names must be unique.",
    path: ["names"],
  });

export const updateHouseholdSchema = z.object({
  name: nameSchema,
});

export const updateUserSchema = z.object({
  name: nameSchema,
});

export const mergeUserSchema = z.object({
  intoId: z.string().min(1),
});

// Default split for new expenses: integer share weights per user
// (e.g. a couple counts as 2, a single person as 1). Empty = equal split.
export const splitDefaultSchema = z
  .object({
    weights: z.record(z.string().min(1), z.number().int().min(0).max(99)),
  })
  .refine(
    (d) =>
      Object.keys(d.weights).length === 0 ||
      Object.values(d.weights).some((w) => w > 0),
    { message: "At least one share must be positive.", path: ["weights"] },
  );

export const createCategorySchema = z.object({
  name: z.string().trim().min(1).max(30),
  icon: z.string().trim().max(8).optional(),
});

export const shareInputSchema = z.object({
  userId: z.string().min(1),
  amount: z.number().int().nonnegative(),
});

export const createExpenseSchema = z
  .object({
    amount: z.number().int().positive(),
    currency: z.string().length(3).default("USD"),
    payerId: z.string().min(1),
    categoryId: z.string().min(1).optional().nullable(),
    recurringExpenseId: z.string().min(1).optional().nullable(),
    note: z.string().max(280).optional().nullable(),
    receiptUrl: z.string().url().optional().nullable(),
    date: z.coerce.date(),
    createdById: z.string().min(1).optional().nullable(),
    shares: z.array(shareInputSchema).min(1),
  })
  .refine(
    (data) => data.shares.reduce((s, x) => s + x.amount, 0) === data.amount,
    { message: "Share amounts must sum to total amount", path: ["shares"] },
  );

export const updateExpenseSchema = createExpenseSchema;

export const createSettlementSchema = z
  .object({
    fromId: z.string().min(1),
    toId: z.string().min(1),
    amount: z.number().int().positive(),
    currency: z.string().length(3).default("USD"),
    date: z.coerce.date(),
    note: z.string().max(280).optional().nullable(),
  })
  .refine((d) => d.fromId !== d.toId, {
    message: "From and To must be different",
    path: ["toId"],
  });

/**
 * What to reverse: payments to remove, and/or settle-ups (identified by the
 * moment they happened) to reopen. Removing a payment reopens whatever it
 * settled, so most undos only need the payment.
 */
export const undoSettlementSchema = z
  .object({
    settlementIds: z.array(z.string().min(1)).max(50).default([]),
    stamps: z.array(z.coerce.date()).max(10).default([]),
  })
  .refine((d) => d.settlementIds.length + d.stamps.length > 0, {
    message: "Nothing to undo.",
  });

/** A deleted expense, exactly as it was, to put back. */
export const restoreExpenseSchema = z
  .object({
    id: z.string().min(1).max(64),
    amount: z.number().int().positive(),
    currency: z.string().length(3).default("USD"),
    payerId: z.string().min(1),
    categoryId: z.string().min(1).optional().nullable(),
    recurringExpenseId: z.string().min(1).optional().nullable(),
    note: z.string().max(280).optional().nullable(),
    receiptUrl: z.string().url().optional().nullable(),
    date: z.coerce.date(),
    createdAt: z.coerce.date(),
    createdById: z.string().min(1).optional().nullable(),
    settledAt: z.coerce.date().optional().nullable(),
    shares: z.array(shareInputSchema).min(1),
  })
  .refine(
    (data) => data.shares.reduce((s, x) => s + x.amount, 0) === data.amount,
    { message: "Share amounts must sum to total amount", path: ["shares"] },
  );

export const settleItemsSchema = z.object({
  expenseIds: z
    .array(z.string().min(1))
    .min(1, "Pick at least one expense.")
    .max(200)
    .transform((ids) => [...new Set(ids)]),
});

export const expenseFilterSchema = z.object({
  categoryId: z.string().optional(),
  userId: z.string().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  settled: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
});

export const BP_TOTAL = 10000;

const sharesBpSchema = z.record(
  z.string().min(1),
  z.number().int().nonnegative().max(BP_TOTAL),
);

export const recurringExpenseSchema = z
  .object({
    name: z.string().trim().min(1).max(40),
    kind: z.enum(["fixed", "variable"]).default("fixed"),
    defaultCents: z.number().int().nonnegative(),
    currency: z.string().length(3).default("USD"),
    categoryId: z.string().min(1).nullable().optional(),
    defaultPayerId: z.string().min(1).nullable().optional(),
    dueDay: z.number().int().min(1).max(31).nullable().optional(),
    sharesBp: sharesBpSchema,
    sortOrder: z.number().int().default(0),
  })
  .refine(
    (d) => Object.values(d.sharesBp).reduce((s, n) => s + n, 0) === BP_TOTAL,
    { message: "Percentages must add up to 100%.", path: ["sharesBp"] },
  );

export const updateRecurringExpenseSchema = recurringExpenseSchema;

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type CreateSettlementInput = z.infer<typeof createSettlementSchema>;
export type RecurringExpenseInput = z.infer<typeof recurringExpenseSchema>;

export const pushSubscribeSchema = z.object({
  userId: z.string().min(1),
  subscription: z.object({
    endpoint: z.string().url().max(2000),
    keys: z.object({
      p256dh: z.string().min(1).max(500),
      auth: z.string().min(1).max(500),
    }),
  }),
});

export const pushUnsubscribeSchema = z.object({
  endpoint: z.string().url().max(2000),
});

export const pushTestSchema = z.object({
  deviceId: z.string().min(1),
});
