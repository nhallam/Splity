"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { api } from "@/lib/api-client";
import { useCurrentUserId } from "@/lib/identity";
import { formatMoney, toCents } from "@/lib/money";
import { todayISO } from "@/lib/format";
import {
  computeShares,
  initParticipants,
  SplitEditor,
  type ParticipantState,
  type SplitMode,
} from "./SplitEditor";
import { ReceiptUploader } from "./ReceiptUploader";
import type { Category, Expense, User } from "@/types";

type FormValues = {
  amount: string;
  payerId: string;
  categoryId: string | null;
  note: string;
  date: string;
  receiptUrl: string | null;
  mode: SplitMode;
  participants: ParticipantState[];
};

function valuesFromExpense(expense: Expense, users: User[]): FormValues {
  const participants = initParticipants(users).map((p) => {
    const share = expense.shares?.find((s) => s.userId === p.userId);
    return share
      ? {
          ...p,
          included: true,
          exact: (share.amount / 100).toFixed(2),
        }
      : { ...p, included: false };
  });
  return {
    amount: (expense.amount / 100).toFixed(2),
    payerId: expense.payerId,
    categoryId: expense.categoryId,
    note: expense.note ?? "",
    date: expense.date.slice(0, 10),
    receiptUrl: expense.receiptUrl,
    mode: "exact",
    participants,
  };
}

/** One line describing how the expense is being divided, e.g. "1 : 2 shares". */
function splitSummary(
  mode: SplitMode,
  participants: ParticipantState[],
  users: User[],
): string {
  const active = users
    .map((u) => participants.find((p) => p.userId === u.id))
    .filter((p): p is ParticipantState => Boolean(p?.included));
  if (active.length === 0) return "No one";
  const among =
    active.length === users.length ? "" : ` · ${active.length} of ${users.length}`;
  if (mode === "exact") return `Exact amounts${among}`;
  if (mode === "percent") return `By percent${among}`;
  if (mode === "shares") {
    const weights = active.map((p) => Math.max(0, parseInt(p.shares, 10) || 0));
    if (!weights.every((w) => w === weights[0])) {
      return `${weights.join(" : ")} shares${among}`;
    }
  }
  return `Equally${among}`;
}

const ROW = "flex min-h-[3.25rem] items-center justify-between gap-3 px-3 py-2";
const ROW_LABEL = "shrink-0 text-sm font-medium text-neutral-600";

type Props = {
  users: User[];
  categories: Category[];
  existing?: Expense;
  /** Saved per-household share weights; new expenses start in "shares" mode with these. */
  defaultWeights?: Record<string, number>;
  onSaved: (expense: Expense) => void;
  onCancel?: () => void;
  /** Told whenever the form starts or stops differing from how it opened. */
  onDirtyChange?: (dirty: boolean) => void;
  /** Focus the amount on mount. Defaults to on for new expenses. */
  autoFocus?: boolean;
  /** Classes for the row holding the error and the buttons (e.g. to pin it). */
  actionsClassName?: string;
  /** Extra classes for the form itself (e.g. to fill its container). */
  className?: string;
};

function initialSplit(
  users: User[],
  defaultWeights?: Record<string, number>,
): { mode: SplitMode; participants: ParticipantState[] } {
  const participants = initParticipants(users);
  const hasDefault =
    defaultWeights && Object.values(defaultWeights).some((w) => w > 0);
  if (!hasDefault) return { mode: "equal", participants };
  return {
    mode: "shares",
    participants: participants.map((p) => ({
      ...p,
      shares: String(defaultWeights[p.userId] ?? 1),
    })),
  };
}

export function ExpenseForm({
  users,
  categories,
  existing,
  defaultWeights,
  onSaved,
  onCancel,
  onDirtyChange,
  autoFocus = !existing,
  actionsClassName,
  className,
}: Props) {
  const [currentId] = useCurrentUserId();

  const [values, setValues] = useState<FormValues>(() =>
    existing
      ? valuesFromExpense(existing, users)
      : {
          amount: "",
          payerId: currentId ?? users[0]?.id ?? "",
          categoryId: null,
          note: "",
          date: todayISO(),
          receiptUrl: null,
          ...initialSplit(users, defaultWeights),
        },
  );

  useEffect(() => {
    if (!existing && currentId && !values.payerId) {
      setValues((v) => ({ ...v, payerId: currentId }));
    }
  }, [currentId, existing, values.payerId]);

  // Focus by hand rather than with the autofocus attribute so the browser
  // doesn't try to scroll to the field while the add-expense sheet slides in.
  const amountRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (autoFocus) amountRef.current?.focus({ preventScroll: true });
    // Only on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Snapshot of the form as it opened, to tell whether anything was typed.
  const [pristine] = useState(() => JSON.stringify(values));
  const dirty = JSON.stringify(values) !== pristine;
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  const totalCents = useMemo(() => {
    if (values.amount === "") return 0;
    try {
      return toCents(values.amount);
    } catch {
      return 0;
    }
  }, [values.amount]);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // The split follows the household default, so it stays folded away as a
  // one-line summary until someone wants to change it. Editing an existing
  // expense shows it, since its saved amounts need checking against the total.
  const [splitOpen, setSplitOpen] = useState(Boolean(existing));
  const split = useMemo(
    () => computeShares(totalCents, values.mode, values.participants, users),
    [totalCents, values.mode, values.participants, users],
  );

  const submit = async () => {
    setError(null);
    if (totalCents <= 0) return setError("Enter an amount.");
    if (!values.payerId) return setError("Pick a payer.");

    const { shares, error: splitError } = computeShares(
      totalCents,
      values.mode,
      values.participants,
      users,
    );
    if (splitError) {
      setSplitOpen(true);
      return setError(splitError);
    }

    const payload = {
      amount: totalCents,
      currency: "USD",
      payerId: values.payerId,
      categoryId: values.categoryId,
      note: values.note || null,
      receiptUrl: values.receiptUrl,
      date: new Date(values.date).toISOString(),
      shares: Object.entries(shares)
        .filter(([, amt]) => amt > 0 || values.mode === "exact")
        .map(([userId, amount]) => ({ userId, amount })),
    };

    setSubmitting(true);
    try {
      const saved = existing
        ? await api.patch<Expense>(`/api/expenses/${existing.id}`, payload)
        : await api.post<Expense>("/api/expenses", payload);
      onSaved(saved);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      className={clsx("flex flex-col gap-4", className)}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {/* The amount is the one thing every expense needs, so it leads. */}
      <div className="pt-1">
        <label
          className="flex cursor-text items-baseline justify-center gap-1 py-2"
          aria-label="Amount"
        >
          <span aria-hidden className="text-3xl font-medium text-neutral-400">
            $
          </span>
          <input
            ref={amountRef}
            name="amount"
            className="amount-input min-w-0 max-w-full bg-transparent text-5xl font-semibold tabular-nums caret-brand outline-none placeholder:text-neutral-300"
            style={{ width: `${Math.max(4, values.amount.length)}ch` }}
            type="number"
            step="0.01"
            min="0"
            inputMode="decimal"
            placeholder="0.00"
            value={values.amount}
            onChange={(e) => setValues((v) => ({ ...v, amount: e.target.value }))}
          />
        </label>
        <input
          className="mt-1 w-full rounded-xl border border-neutral-200 bg-neutral-100 px-3 py-2.5 text-center text-base outline-none placeholder:text-neutral-400 focus:ring-2 focus:ring-brand/30"
          type="text"
          aria-label="Note"
          placeholder="What was it for?"
          value={values.note}
          onChange={(e) => setValues((v) => ({ ...v, note: e.target.value }))}
        />
      </div>

      <div className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 bg-white">
        <div className={ROW}>
          <span className={ROW_LABEL}>Paid by</span>
          <div className="flex flex-wrap justify-end gap-2">
            {users.map((u) => (
              <button
                key={u.id}
                type="button"
                aria-pressed={values.payerId === u.id}
                className={clsx("chip py-1.5", values.payerId === u.id && "chip-active")}
                onClick={() => setValues((v) => ({ ...v, payerId: u.id }))}
              >
                {u.name}
              </button>
            ))}
          </div>
        </div>

        {categories.length > 0 && (
          <div className="py-2.5">
            <span className={clsx(ROW_LABEL, "block px-3")}>Category</span>
            {/* One row that scrolls sideways; tap the chosen one again to clear it. */}
            <div className="mt-2 flex gap-2 overflow-x-auto px-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {categories.map((c) => {
                const chosen = values.categoryId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={chosen}
                    className={clsx(
                      "chip shrink-0 whitespace-nowrap py-1.5",
                      chosen && "chip-active",
                    )}
                    onClick={() =>
                      setValues((v) => ({ ...v, categoryId: chosen ? null : c.id }))
                    }
                  >
                    {c.icon ? `${c.icon} ` : ""}
                    {c.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <label className={ROW}>
          <span className={ROW_LABEL}>Date</span>
          <input
            className="date-input h-9 w-40 min-w-0 appearance-none rounded-lg bg-neutral-100 px-3 text-center text-base outline-none focus:ring-2 focus:ring-brand/30"
            type="date"
            value={values.date}
            onChange={(e) => setValues((v) => ({ ...v, date: e.target.value }))}
          />
        </label>

        <div>
          <button
            type="button"
            className={clsx(ROW, "w-full text-left")}
            aria-expanded={splitOpen}
            onClick={() => setSplitOpen((open) => !open)}
          >
            <span className={ROW_LABEL}>Split</span>
            <span className="flex min-w-0 items-center gap-1.5 text-sm text-neutral-900">
              <span className="truncate">
                {splitSummary(values.mode, values.participants, users)}
              </span>
              <svg
                aria-hidden
                viewBox="0 0 24 24"
                className={clsx(
                  "h-4 w-4 shrink-0 text-neutral-400 transition-transform",
                  splitOpen && "rotate-180",
                )}
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </span>
          </button>
          {splitOpen ? (
            <div className="px-3 pb-3">
              <SplitEditor
                users={users}
                mode={values.mode}
                onModeChange={(m) => setValues((v) => ({ ...v, mode: m }))}
                participants={values.participants}
                onParticipantsChange={(p) =>
                  setValues((v) => ({ ...v, participants: p }))
                }
                totalCents={totalCents}
              />
            </div>
          ) : (
            totalCents > 0 &&
            !split.error && (
              <p className="-mt-1.5 px-3 pb-2.5 text-right text-xs text-neutral-500">
                {users
                  .filter((u) => split.shares[u.id] !== undefined)
                  .map((u) => `${u.name} ${formatMoney(split.shares[u.id])}`)
                  .join(" · ")}
              </p>
            )
          )}
        </div>

        <div className="px-3 py-2">
          <ReceiptUploader
            value={values.receiptUrl}
            onChange={(url) => setValues((v) => ({ ...v, receiptUrl: url }))}
          />
        </div>
      </div>

      <div className={actionsClassName}>
        {error && (
          <p role="alert" className="mb-3 text-sm text-red-600">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          {onCancel && (
            <button type="button" className="btn-ghost flex-1" onClick={onCancel}>
              Cancel
            </button>
          )}
          <button type="submit" className="btn-primary flex-1" disabled={submitting}>
            {submitting ? "Saving…" : existing ? "Save changes" : "Add expense"}
          </button>
        </div>
      </div>
    </form>
  );
}
