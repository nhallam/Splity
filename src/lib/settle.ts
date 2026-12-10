import { prisma } from "@/lib/prisma";
import { computeNetBalances } from "@/lib/balances";

export type ClosedPeriod = { settledExpenses: number; settledAt: string };

/**
 * If every balance in the household nets to exactly zero, close the books:
 * stamp all outstanding expenses and settlements with `settledAt`.
 *
 * Returns what was closed, or null when the household isn't fully settled
 * (a partial payment leaves everything active on purpose).
 */
export async function closePeriodIfSettled(
  householdId: string,
): Promise<ClosedPeriod | null> {
  const [users, expenses, shares, settlements] = await Promise.all([
    prisma.user.findMany({ where: { householdId }, select: { id: true } }),
    prisma.expense.findMany({
      where: { payer: { householdId } },
      select: { payerId: true, amount: true },
    }),
    prisma.expenseShare.findMany({
      where: { user: { householdId } },
      select: { userId: true, amount: true },
    }),
    prisma.settlement.findMany({
      where: { from: { householdId } },
      select: { fromId: true, toId: true, amount: true },
    }),
  ]);

  const nets = computeNetBalances({
    userIds: users.map((u) => u.id),
    expenses,
    shares,
    settlements,
  });
  if (nets.some((n) => n.net !== 0)) return null;

  const now = new Date();
  const [expensesClosed] = await prisma.$transaction([
    prisma.expense.updateMany({
      where: { settledAt: null, payer: { householdId } },
      data: { settledAt: now },
    }),
    prisma.settlement.updateMany({
      where: { settledAt: null, from: { householdId } },
      data: { settledAt: now },
    }),
  ]);

  return { settledExpenses: expensesClosed.count, settledAt: now.toISOString() };
}
