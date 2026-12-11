import { formatMoney } from "@/lib/money";

export type PushPayload = {
  title: string;
  body: string;
  /** Where tapping the notification lands. */
  url: string;
  /** Notifications with the same tag replace each other. */
  tag?: string;
};

type ExpenseForNotification = {
  id: string;
  amount: number;
  currency: string;
  note: string | null;
  categoryName: string | null;
  payerId: string;
  payerName: string;
  shares: { userId: string; amount: number }[];
};

/** Wording for a new expense, from the point of view of one housemate. */
export function expenseNotification(
  e: ExpenseForNotification,
  recipientUserId: string,
): PushPayload {
  const label = e.note || e.categoryName || "Expense";
  const mine = e.shares.find((s) => s.userId === recipientUserId)?.amount ?? 0;

  let detail: string;
  if (recipientUserId === e.payerId) {
    const back = e.amount - mine;
    detail =
      back > 0
        ? `You get back ${formatMoney(back, e.currency)}.`
        : "Nobody owes anything for it.";
  } else if (mine > 0) {
    detail = `Your share is ${formatMoney(mine, e.currency)}.`;
  } else {
    detail = "You're not part of this one.";
  }

  return {
    title: `${label} · ${formatMoney(e.amount, e.currency)}`,
    body: `${e.payerName} paid. ${detail}`,
    url: `/expenses/${e.id}`,
    tag: `expense-${e.id}`,
  };
}

type SettlementForNotification = {
  id: string;
  amount: number;
  currency: string;
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  /** True when this payment brought every balance to zero. */
  closedPeriod: boolean;
};

/** Wording for a recorded payment, from the point of view of one housemate. */
export function settlementNotification(
  s: SettlementForNotification,
  recipientUserId: string,
): PushPayload {
  let who: string;
  if (recipientUserId === s.toId) who = `${s.fromName} paid you.`;
  else if (recipientUserId === s.fromId) who = `Paid to ${s.toName}.`;
  else who = `${s.fromName} paid ${s.toName}.`;

  return {
    title: `Payment recorded · ${formatMoney(s.amount, s.currency)}`,
    body: s.closedPeriod ? `${who} Everything is settled up 🎉` : who,
    url: "/",
    tag: `settlement-${s.id}`,
  };
}

export function periodClosedNotification(settledExpenses: number): PushPayload {
  return {
    title: "All settled up 🎉",
    body: `${settledExpenses} expense${settledExpenses === 1 ? "" : "s"} marked as paid.`,
    url: "/",
    tag: "period-closed",
  };
}
