"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { useCurrentUserId } from "@/lib/identity";
import { formatMoney, formatSigned } from "@/lib/money";
import type { NetBalance, SimplifiedTransfer } from "@/types";

/**
 * The one-glance summary pinned to the top of Home: your overall balance on
 * the left, who owes whom on the right. Full-bleed white, and it stays put
 * while the rest of the page scrolls underneath.
 */
export function BalanceSummary() {
  const [currentId] = useCurrentUserId();
  const [nets, setNets] = useState<NetBalance[] | null>(null);
  const [transfers, setTransfers] = useState<SimplifiedTransfer[] | null>(null);

  useEffect(() => {
    let cancel = false;
    Promise.all([
      api.get<NetBalance[]>("/api/balances"),
      api.get<SimplifiedTransfer[]>("/api/balances/simplified"),
    ])
      .then(([n, t]) => {
        if (cancel) return;
        setNets(n);
        setTransfers(t);
      })
      .catch(() => {
        if (cancel) return;
        setNets([]);
        setTransfers([]);
      });
    return () => {
      cancel = true;
    };
  }, [currentId]);

  const loading = nets === null || transfers === null;
  const net = nets?.find((n) => n.userId === currentId)?.net ?? 0;
  const owes = transfers?.filter((t) => t.from === currentId) ?? [];
  const owed = transfers?.filter((t) => t.to === currentId) ?? [];

  return (
    <section
      aria-label="Balance summary"
      className="sticky top-0 z-30 border-b border-neutral-200 bg-white px-4 py-3"
    >
      <div className="flex items-end justify-between gap-4">
        <div className="shrink-0">
          <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">
            Your balance
          </p>
          <p
            className={
              "text-3xl font-semibold tabular-nums " +
              (loading || net === 0
                ? "text-neutral-700"
                : net > 0
                  ? "text-green-600"
                  : "text-red-600")
            }
          >
            {loading ? "—" : formatSigned(net)}
          </p>
        </div>

        {!loading && (
          <ul className="min-w-0 space-y-0.5 pb-1 text-right text-sm text-neutral-600">
            {owes.map((t) => (
              <li key={`owe-${t.to}`}>
                You owe <strong className="text-neutral-900">{t.toName}</strong>{" "}
                <span className="whitespace-nowrap font-semibold text-red-600">
                  {formatMoney(t.amount)}
                </span>
              </li>
            ))}
            {owed.map((t) => (
              <li key={`owed-${t.from}`}>
                <strong className="text-neutral-900">{t.fromName}</strong> owes you{" "}
                <span className="whitespace-nowrap font-semibold text-green-600">
                  {formatMoney(t.amount)}
                </span>
              </li>
            ))}
            {owes.length === 0 && owed.length === 0 && <li>All settled up ✅</li>}
          </ul>
        )}
      </div>
    </section>
  );
}
