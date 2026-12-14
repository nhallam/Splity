import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { prisma } from "@/lib/prisma";
import { restoreExpenseSchema } from "@/lib/validators";
import { handleZod, jsonError, resolveHouseholdId } from "@/lib/api-helpers";

/**
 * Put a just-deleted expense back exactly as it was: same id, dates, split
 * and settled state. The app keeps the copy the delete handed back and sends
 * it here if the person taps Undo.
 */
export async function POST(req: Request) {
  try {
    const householdId = await resolveHouseholdId(req);
    if (!householdId) return jsonError("No household found.", 404);
    const input = restoreExpenseSchema.parse(await req.json());

    // Everyone on the expense must still be a housemate here.
    const people = [...new Set([input.payerId, ...input.shares.map((s) => s.userId)])];
    const known = await prisma.user.count({
      where: { id: { in: people }, householdId },
    });
    if (known !== people.length) {
      return jsonError("Can't restore: someone on that expense is no longer a housemate.", 409);
    }
    if (await prisma.expense.findUnique({ where: { id: input.id }, select: { id: true } })) {
      return jsonError("That expense is already back.", 409);
    }
    // A category or recurring bill deleted in the meantime just comes off.
    const [category, recurring] = await Promise.all([
      input.categoryId
        ? prisma.category.findUnique({ where: { id: input.categoryId }, select: { id: true } })
        : null,
      input.recurringExpenseId
        ? prisma.recurringExpense.findUnique({
            where: { id: input.recurringExpenseId },
            select: { id: true },
          })
        : null,
    ]);

    const expense = await prisma.expense.create({
      data: {
        id: input.id,
        amount: input.amount,
        currency: input.currency,
        payerId: input.payerId,
        categoryId: category?.id ?? null,
        recurringExpenseId: recurring?.id ?? null,
        note: input.note ?? null,
        receiptUrl: input.receiptUrl ?? null,
        date: input.date,
        createdAt: input.createdAt,
        createdById: input.createdById ?? null,
        settledAt: input.settledAt ?? null,
        shares: {
          create: input.shares.map((s) => ({ userId: s.userId, amount: s.amount })),
        },
      },
      include: { shares: true, payer: true, category: true },
    });
    return NextResponse.json(expense, { status: 201 });
  } catch (e) {
    if (e instanceof ZodError) return handleZod(e);
    return jsonError("Failed to restore that expense.", 500);
  }
}
