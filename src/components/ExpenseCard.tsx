"use client";

import Link from "next/link";
import { formatMoney } from "@/lib/money";
import { formatDateShort } from "@/lib/format";
import { useCurrentUserId } from "@/lib/identity";
import type { Expense } from "@/types";

export function ExpenseCard({ expense }: { expense: Expense }) {
  const [currentId] = useCurrentUserId();
  const myShare = expense.shares?.find((s) => s.userId === currentId);
  const payerIsMe = expense.payerId === currentId;

  const settled = Boolean(expense.settledAt);

  let myLine = "";
  if (payerIsMe && myShare) {
    const lent = expense.amount - myShare.amount;
    if (lent > 0) myLine = `You lent ${formatMoney(lent)}`;
    else myLine = "You paid for yourself";
  } else if (myShare) {
    myLine = `You ${settled ? "owed" : "owe"} ${formatMoney(myShare.amount)}`;
  } else {
    myLine = "Not involved";
  }

  return (
    <Link
      href={`/expenses/${expense.id}`}
      className={
        "card block p-4 transition-colors hover:bg-neutral-50" +
        (settled ? " bg-neutral-50/60 opacity-60" : "")
      }
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {expense.category?.icon && (
              <span className="text-lg" aria-hidden>
                {expense.category.icon}
              </span>
            )}
            <p className="truncate font-medium">
              {expense.note || expense.category?.name || "Expense"}
            </p>
            {settled && (
              <span className="shrink-0 rounded-full bg-neutral-200/70 px-2 py-0.5 text-[10px] font-medium text-neutral-600">
                Paid ✓
              </span>
            )}
          </div>
          <p className="mt-0.5 truncate text-sm text-neutral-500">
            {expense.payer?.name ?? "Unknown"} paid · {formatDateShort(expense.date)}
            {expense.category && !expense.note ? "" : expense.category ? ` · ${expense.category.name}` : ""}
          </p>
        </div>
        <div className="text-right">
          <p className="font-semibold">{formatMoney(expense.amount, expense.currency)}</p>
          <p className="text-xs text-neutral-500">{myLine}</p>
        </div>
      </div>
    </Link>
  );
}
