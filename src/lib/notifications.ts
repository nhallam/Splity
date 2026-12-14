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

type ItemsSettledForNotification = {
  /** What the cleared expenses were called, in the order they were picked. */
  labels: string[];
  currency: string;
  transfers: {
    fromId: string;
    fromName: string;
    toId: string;
    toName: string;
    amount: number;
  }[];
  /** True when clearing these left every balance at zero. */
  closedPeriod: boolean;
};

/** Wording for "these specific expenses were paid back", per housemate. */
export function itemsSettledNotification(
  s: ItemsSettledForNotification,
  recipientUserId: string,
  /** Distinguishes one settle-up from the next so they don't replace each other. */
  stamp: string,
): PushPayload {
  const count = s.labels.length;
  const shown = s.labels.slice(0, 3).join(", ");
  const what = count > 3 ? `${shown} +${count - 3} more` : shown;

  const mine =
    s.transfers.find((t) => t.toId === recipientUserId) ??
    s.transfers.find((t) => t.fromId === recipientUserId);
  const t = mine ?? s.transfers[0];
  let who: string;
  if (!t) who = "They cancelled out, so nothing changed hands.";
  else {
    const amount = formatMoney(t.amount, s.currency);
    if (t.toId === recipientUserId) who = `${t.fromName} paid you ${amount}.`;
    else if (t.fromId === recipientUserId) who = `You paid ${t.toName} ${amount}.`;
    else who = `${t.fromName} paid ${t.toName} ${amount}.`;
  }

  return {
    title: `${count} expense${count === 1 ? "" : "s"} marked as paid`,
    body: `${what}. ${who}${s.closedPeriod ? " Everything is settled up 🎉" : ""}`,
    url: "/",
    tag: `items-settled-${stamp}`,
  };
}

type UndoneForNotification = {
  /** Total of the payments that were removed, in cents (0 if none were). */
  amount: number;
  currency: string;
  /** How many expenses went back to unpaid. */
  reopenedExpenses: number;
};

/** Wording for "a payment or settle-up was undone". Same for everyone. */
export function settlementUndoneNotification(
  u: UndoneForNotification,
  stamp: string,
): PushPayload {
  const n = u.reopenedExpenses;
  return {
    title:
      u.amount > 0
        ? `Payment undone · ${formatMoney(u.amount, u.currency)}`
        : "Settle-up undone",
    body:
      n > 0
        ? `${n} expense${n === 1 ? " is" : "s are"} back to unpaid.`
        : "It no longer counts toward the balance.",
    url: "/",
    tag: `undone-${stamp}`,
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
