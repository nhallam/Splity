"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { BalancesPanel } from "@/components/BalancesPanel";
import { ExpenseList } from "@/components/ExpenseList";
import { ThisMonthsBills } from "@/components/ThisMonthsBills";
import type { Expense } from "@/types";

export default function HomePage() {
  const [expenses, setExpenses] = useState<Expense[] | null>(null);
  const [settledBanner, setSettledBanner] = useState<number | null>(null);

  useEffect(() => {
    api
      .get<{ items: Expense[] }>("/api/expenses?limit=10")
      .then((r) => setExpenses(r.items))
      .catch(() => setExpenses([]));
  }, []);

  useEffect(() => {
    // One-time celebration after a settle-up redirects here with ?settled=N.
    const params = new URLSearchParams(window.location.search);
    const n = Number(params.get("settled"));
    if (Number.isInteger(n) && n > 0) {
      setSettledBanner(n);
      window.history.replaceState(null, "", "/");
    }
  }, []);

  return (
    <main className="flex-1 space-y-6 p-4">
      <header className="flex items-center justify-between pt-2">
        <h1 className="text-2xl font-semibold">Home</h1>
        <Link href="/expenses/new" className="btn-primary">
          Add expense
        </Link>
      </header>

      {settledBanner !== null && (
        <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          🎉 All settled up — {settledBanner} expense{settledBanner === 1 ? "" : "s"}{" "}
          marked as paid.
        </div>
      )}

      <BalancesPanel />

      <ThisMonthsBills />

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Recent</h2>
          <Link href="/expenses" className="text-sm text-brand-dark hover:underline">
            See all
          </Link>
        </div>
        {expenses === null ? (
          <p className="text-sm text-neutral-500">Loading…</p>
        ) : expenses.length === 0 ? (
          <p className="text-sm text-neutral-500">
            No expenses yet. Add one to get started.
          </p>
        ) : (
          <ExpenseList expenses={expenses} />
        )}
      </section>
    </main>
  );
}
