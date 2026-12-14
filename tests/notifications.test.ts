import { describe, expect, it } from "vitest";
import {
  expenseNotification,
  periodClosedNotification,
  settlementNotification,
  itemsSettledNotification,
  settlementUndoneNotification,
} from "@/lib/notifications";
import { isAllowedPushEndpoint } from "@/lib/push-endpoints";

const expense = {
  id: "exp1",
  amount: 8420,
  currency: "USD",
  note: "Groceries",
  categoryName: "Food",
  payerId: "nick",
  payerName: "Nick",
  shares: [
    { userId: "nick", amount: 2807 },
    { userId: "sj", amount: 5613 },
  ],
};

describe("expenseNotification", () => {
  it("tells a sharer what their share is", () => {
    const n = expenseNotification(expense, "sj");
    expect(n.title).toBe("Groceries · $84.20");
    expect(n.body).toBe("Nick paid. Your share is $56.13.");
    expect(n.url).toBe("/expenses/exp1");
  });

  it("tells the payer's other devices what comes back", () => {
    expect(expenseNotification(expense, "nick").body).toBe(
      "Nick paid. You get back $56.13.",
    );
  });

  it("handles someone not involved and a missing note", () => {
    const n = expenseNotification({ ...expense, note: null }, "matt");
    expect(n.title).toBe("Food · $84.20");
    expect(n.body).toBe("Nick paid. You're not part of this one.");
  });

  it("handles a payer covering only themselves", () => {
    const solo = { ...expense, shares: [{ userId: "nick", amount: 8420 }] };
    expect(expenseNotification(solo, "nick").body).toBe(
      "Nick paid. Nobody owes anything for it.",
    );
  });
});

describe("settlementNotification", () => {
  const payment = {
    id: "set1",
    amount: 31100,
    currency: "USD",
    fromId: "sj",
    fromName: "Shy & Jas",
    toId: "nick",
    toName: "Nick",
    closedPeriod: false,
  };

  it("words it per recipient", () => {
    expect(settlementNotification(payment, "nick").body).toBe("Shy & Jas paid you.");
    expect(settlementNotification(payment, "sj").body).toBe("Paid to Nick.");
    expect(settlementNotification(payment, "matt").body).toBe("Shy & Jas paid Nick.");
    expect(settlementNotification(payment, "nick").title).toBe(
      "Payment recorded · $311.00",
    );
  });

  it("mentions when the payment settles everything", () => {
    expect(
      settlementNotification({ ...payment, closedPeriod: true }, "nick").body,
    ).toBe("Shy & Jas paid you. Everything is settled up 🎉");
  });
});

describe("periodClosedNotification", () => {
  it("pluralises", () => {
    expect(periodClosedNotification(1).body).toBe("1 expense marked as paid.");
    expect(periodClosedNotification(3).body).toBe("3 expenses marked as paid.");
  });
});

describe("isAllowedPushEndpoint", () => {
  it("accepts the real push services", () => {
    expect(isAllowedPushEndpoint("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
    expect(isAllowedPushEndpoint("https://web.push.apple.com/QGx")).toBe(true);
    expect(
      isAllowedPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/x"),
    ).toBe(true);
    expect(isAllowedPushEndpoint("https://wns2-by3p.notify.windows.com/w/?token=x")).toBe(
      true,
    );
  });

  it("refuses everything else", () => {
    expect(isAllowedPushEndpoint("https://example.com/push")).toBe(false);
    expect(isAllowedPushEndpoint("http://fcm.googleapis.com/fcm/send/abc")).toBe(false);
    expect(isAllowedPushEndpoint("https://fcm.googleapis.com.evil.test/x")).toBe(false);
    expect(isAllowedPushEndpoint("https://evilpush.apple.com/x")).toBe(false);
    expect(isAllowedPushEndpoint("https://localhost:9443/push")).toBe(false);
    expect(isAllowedPushEndpoint("not a url")).toBe(false);
  });

  it("allows extra hosts only when configured", () => {
    expect(isAllowedPushEndpoint("https://localhost:9443/push", "localhost")).toBe(true);
  });
});

describe("itemsSettledNotification", () => {
  const base = {
    labels: ["Paper towels", "Taxi"],
    currency: "USD",
    transfers: [
      { fromId: "couple", fromName: "Shy & Jas", toId: "nick", toName: "Nick", amount: 4840 },
    ],
    closedPeriod: false,
  };

  it("tells the person who was paid", () => {
    const n = itemsSettledNotification(base, "nick", "1");
    expect(n.title).toBe("2 expenses marked as paid");
    expect(n.body).toBe("Paper towels, Taxi. Shy & Jas paid you $48.40.");
    expect(n.url).toBe("/");
  });

  it("tells the person who paid", () => {
    expect(itemsSettledNotification(base, "couple", "1").body).toBe(
      "Paper towels, Taxi. You paid Nick $48.40.",
    );
  });

  it("describes it in the third person to a bystander", () => {
    expect(itemsSettledNotification(base, "someone-else", "1").body).toBe(
      "Paper towels, Taxi. Shy & Jas paid Nick $48.40.",
    );
  });

  it("uses the singular and says when nothing changed hands", () => {
    const n = itemsSettledNotification(
      { ...base, labels: ["Paper towels"], transfers: [] },
      "nick",
      "1",
    );
    expect(n.title).toBe("1 expense marked as paid");
    expect(n.body).toBe("Paper towels. They cancelled out, so nothing changed hands.");
  });

  it("shortens long lists and notes when everything is settled", () => {
    const n = itemsSettledNotification(
      { ...base, labels: ["A", "B", "C", "D", "E"], closedPeriod: true },
      "nick",
      "1",
    );
    expect(n.body).toBe(
      "A, B, C +2 more. Shy & Jas paid you $48.40. Everything is settled up 🎉",
    );
  });

  it("gives each settle-up its own tag so they don't replace each other", () => {
    expect(itemsSettledNotification(base, "nick", "1").tag).not.toBe(
      itemsSettledNotification(base, "nick", "2").tag,
    );
  });
});

describe("settlementUndoneNotification", () => {
  it("names the amount and how many expenses reopened", () => {
    const n = settlementUndoneNotification(
      { amount: 4840, currency: "USD", reopenedExpenses: 2 },
      "1",
    );
    expect(n.title).toBe("Payment undone · $48.40");
    expect(n.body).toBe("2 expenses are back to unpaid.");
  });

  it("uses the singular for one expense", () => {
    expect(
      settlementUndoneNotification({ amount: 1000, currency: "USD", reopenedExpenses: 1 }, "1")
        .body,
    ).toBe("1 expense is back to unpaid.");
  });

  it("covers a settle-up that had no payment", () => {
    const n = settlementUndoneNotification(
      { amount: 0, currency: "USD", reopenedExpenses: 3 },
      "1",
    );
    expect(n.title).toBe("Settle-up undone");
  });

  it("covers a loose payment that settled nothing", () => {
    expect(
      settlementUndoneNotification({ amount: 1000, currency: "USD", reopenedExpenses: 0 }, "1")
        .body,
    ).toBe("It no longer counts toward the balance.");
  });
});
