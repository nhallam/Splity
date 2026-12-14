"use client";

import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { api } from "@/lib/api-client";
import { transfersForExpenses } from "@/lib/balances";
import { formatMoney } from "@/lib/money";
import { formatDateShort } from "@/lib/format";
import type { Expense, User } from "@/types";

export type ItemsSettledResult = {
  settledExpenses: number;
  closedPeriod: boolean;
  undo: { settlementIds: string[]; stamps: string[] };
};

type Props = {
  /** Outstanding (not yet settled) expenses, newest first. */
  expenses: Expense[];
  users: User[];
  currentId: string | null;
  /** True when there are more outstanding expenses than were loaded. */
  hasMore: boolean;
  /** Earlier payments that weren't tied to items and aren't settled yet, in cents. */
  onAccountCents: number;
  onSettled: (result: ItemsSettledResult) => void;
};

/** How one expense leaves the current user: owed money, owing it, or neither. */
function myStake(expense: Expense, currentId: string | null): string {
  if (!currentId) return "";
  const share = expense.shares?.find((s) => s.userId === currentId)?.amount ?? 0;
  const paid = expense.payerId === currentId ? expense.amount : 0;
  const net = paid - share;
  if (net > 0) return `You're owed ${formatMoney(net, expense.currency)}`;
  if (net < 0) return `You owe ${formatMoney(-net, expense.currency)}`;
  return paid > 0 ? "Just yours" : "Not involved";
}

/**
 * Settle a few specific expenses instead of the whole balance: tick them, see
 * who pays whom for just those, and mark them paid. The ticked items are
 * cleared; everything else stays outstanding.
 */
export function SettleItems({
  expenses,
  users,
  currentId,
  hasMore,
  onAccountCents,
  onSettled,
}: Props) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Drop ticks for anything that has since been settled or removed.
  useEffect(() => {
    setPicked((prev) => {
      const live = new Set(expenses.map((e) => e.id));
      const next = new Set([...prev].filter((id) => live.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [expenses]);

  const chosen = useMemo(
    () => expenses.filter((e) => picked.has(e.id)),
    [expenses, picked],
  );
  const nameOf = useMemo(
    () => Object.fromEntries(users.map((u) => [u.id, u.name])),
    [users],
  );
  const transfers = useMemo(
    () =>
      transfersForExpenses(
        users.map((u) => u.id),
        chosen.map((e) => ({
          payerId: e.payerId,
          amount: e.amount,
          shares: e.shares ?? [],
        })),
      ),
    [users, chosen],
  );

  if (expenses.length === 0) return null;

  const count = chosen.length;
  const allPicked = count === expenses.length;
  const items = `${count} item${count === 1 ? "" : "s"}`;
  const currency = chosen[0]?.currency ?? "USD";

  const toggle = (id: string) => {
    setConfirming(false);
    setError(null);
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const settle = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.post<ItemsSettledResult>("/api/settlements/items", {
        expenseIds: chosen.map((e) => e.id),
      });
      onSettled(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to settle those expenses.");
      setConfirming(false);
      setSubmitting(false);
    }
  };

  return (
    <section aria-label="Settle specific items" className="card">
      <div className="flex items-start justify-between gap-3 px-4 pt-4">
        <div>
          <h2 className="text-sm font-medium text-neutral-700">Settle specific items</h2>
          <p className="mt-0.5 text-xs text-neutral-500">
            Tick what&apos;s been paid back. It&apos;s added up for you, then cleared.
          </p>
        </div>
        <button
          type="button"
          className="btn-ghost -mr-2 -mt-1 shrink-0 px-2 py-1 text-xs"
          onClick={() => {
            setConfirming(false);
            setError(null);
            setPicked(allPicked ? new Set() : new Set(expenses.map((e) => e.id)));
          }}
        >
          {allPicked ? "Clear" : "Select all"}
        </button>
      </div>

      <ul className="mt-3 divide-y divide-neutral-100 border-t border-neutral-100">
        {expenses.map((e) => {
          const on = picked.has(e.id);
          return (
            <li key={e.id}>
              <label
                className={clsx(
                  "flex cursor-pointer items-start gap-3 px-4 py-3 transition-colors",
                  on && "bg-brand/5",
                )}
              >
                <input
                  type="checkbox"
                  className="mt-0.5 h-5 w-5 shrink-0 accent-brand"
                  checked={on}
                  onChange={() => toggle(e.id)}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">
                    {e.category?.icon ? `${e.category.icon} ` : ""}
                    {e.note || e.category?.name || "Expense"}
                  </span>
                  <span className="block truncate text-xs text-neutral-500">
                    {e.payer?.name ?? "Unknown"} paid · {formatDateShort(e.date)}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-semibold tabular-nums">
                    {formatMoney(e.amount, e.currency)}
                  </span>
                  <span className="block text-xs text-neutral-500">
                    {myStake(e, currentId)}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>

      {hasMore && (
        <p className="border-t border-neutral-100 px-4 py-2 text-xs text-neutral-500">
          Showing the {expenses.length} most recent unpaid expenses.
        </p>
      )}

      {count > 0 && (
        // Rides just above the nav while the list scrolls, so the total and
        // the button are always in reach however long the list is.
        <div
          data-testid="settle-items-total"
          className="sticky bottom-[calc(var(--nav-clearance)+var(--safe-bottom))] rounded-b-xl border-t border-neutral-200 bg-white px-4 py-3 shadow-[0_-6px_12px_-6px_rgba(0,0,0,0.12)]"
        >
          <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">
            {items} ticked
          </p>
          {transfers.length === 0 ? (
            <p className="mt-1 text-sm text-neutral-700">
              These cancel each other out, so there&apos;s nothing to pay.
            </p>
          ) : (
            <ul className="mt-1 space-y-0.5">
              {transfers.map((t) => (
                <li
                  key={`${t.from}-${t.to}`}
                  className="flex items-baseline justify-between gap-3"
                >
                  <span className="min-w-0 truncate text-sm">
                    <strong>{nameOf[t.from] ?? "Someone"}</strong> pays{" "}
                    <strong>{nameOf[t.to] ?? "someone"}</strong>
                  </span>
                  <span className="shrink-0 text-lg font-semibold tabular-nums">
                    {formatMoney(t.amount, currency)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {onAccountCents > 0 && (
            <p className="mt-1 text-xs text-neutral-500">
              Doesn&apos;t count {formatMoney(onAccountCents)} already paid without
              ticking items.
            </p>
          )}

          {error && (
            <p role="alert" className="mt-2 text-sm text-red-600">
              {error}
            </p>
          )}

          {confirming ? (
            <div className="mt-3">
              <p className="text-sm text-neutral-700">
                {transfers.length === 0
                  ? `Clear ${items}?`
                  : `Has this been paid? It clears ${items}.`}
              </p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  className="btn-secondary flex-1"
                  disabled={submitting}
                  onClick={() => setConfirming(false)}
                >
                  Not yet
                </button>
                <button
                  type="button"
                  className="btn-primary flex-1"
                  disabled={submitting}
                  onClick={settle}
                >
                  {submitting ? "Saving…" : "Yes, mark paid"}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="btn-primary mt-3 w-full"
              onClick={() => setConfirming(true)}
            >
              {transfers.length === 0 ? `Clear ${items}` : `Mark ${items} as paid`}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
