import { NextResponse, after } from "next/server";
import { ZodError } from "zod";
import { prisma } from "@/lib/prisma";
import { settleItemsSchema } from "@/lib/validators";
import { handleZod, jsonError, resolveHouseholdId } from "@/lib/api-helpers";
import { transfersForExpenses } from "@/lib/balances";
import { closePeriodIfSettled } from "@/lib/settle";
import { itemsSettledNotification } from "@/lib/notifications";
import { actingDeviceId, notifyHousehold } from "@/lib/push";

/** Thrown inside the transaction to roll it back when an expense has moved on. */
class StaleSelection extends Error {}

const STALE_MESSAGE =
  "Some of those expenses were already settled or have been removed. Refresh and try again.";

/**
 * Settle specific expenses: work out who pays whom for just these items,
 * record that as payments, and mark the items (and those payments) as paid.
 * Everything not picked stays outstanding.
 *
 * The amount is worked out here from the saved expenses, never taken from the
 * client, so the payment always matches exactly what was cleared.
 */
export async function POST(req: Request) {
  try {
    const householdId = await resolveHouseholdId(req);
    if (!householdId) return jsonError("No household found.", 404);
    const { expenseIds } = settleItemsSchema.parse(await req.json());

    const users = await prisma.user.findMany({
      where: { householdId },
      select: { id: true, name: true },
    });
    const nameOf = Object.fromEntries(users.map((u) => [u.id, u.name]));
    const now = new Date();

    let result;
    try {
      result = await prisma.$transaction(async (tx) => {
        const expenses = await tx.expense.findMany({
          where: { id: { in: expenseIds }, settledAt: null, payer: { householdId } },
          select: {
            id: true,
            amount: true,
            currency: true,
            payerId: true,
            note: true,
            category: { select: { name: true } },
            shares: { select: { userId: true, amount: true } },
          },
        });
        if (expenses.length !== expenseIds.length) throw new StaleSelection();

        // Keep the order they were picked in, for the note and notification.
        const byId = Object.fromEntries(expenses.map((e) => [e.id, e]));
        const picked = expenseIds.map((id) => byId[id]);
        const labels = picked.map((e) => e.note || e.category?.name || "Expense");
        const currency = picked[0].currency;

        const transfers = transfersForExpenses(
          users.map((u) => u.id),
          picked,
        );

        let note = `For: ${labels.join(", ")}`;
        if (note.length > 280) note = `${note.slice(0, 279)}…`;

        const stamped = await tx.expense.updateMany({
          where: { id: { in: expenseIds }, settledAt: null },
          data: { settledAt: now },
        });
        if (stamped.count !== expenseIds.length) throw new StaleSelection();

        // These payments exist only to pay off the picked items, so they are
        // settled from the start rather than sitting as credit on account.
        const settlementIds: string[] = [];
        for (const t of transfers) {
          const created = await tx.settlement.create({
            data: {
              fromId: t.from,
              toId: t.to,
              amount: t.amount,
              currency,
              date: now,
              note,
              settledAt: now,
            },
            select: { id: true },
          });
          settlementIds.push(created.id);
        }
        return { labels, currency, transfers, settlementIds };
      });
    } catch (e) {
      if (e instanceof StaleSelection) return jsonError(STALE_MESSAGE, 409);
      throw e;
    }

    // If what's left happens to net to zero, the rest is settled too.
    const closed = await closePeriodIfSettled(householdId);

    const transfers = result.transfers.map((t) => ({
      fromId: t.from,
      fromName: nameOf[t.from] ?? "Someone",
      toId: t.to,
      toName: nameOf[t.to] ?? "someone",
      amount: t.amount,
    }));

    const exceptDeviceId = actingDeviceId(req);
    after(() =>
      notifyHousehold({
        householdId,
        exceptDeviceId,
        payloadFor: (userId) =>
          itemsSettledNotification(
            {
              labels: result.labels,
              currency: result.currency,
              transfers,
              closedPeriod: closed !== null,
            },
            userId,
            String(now.getTime()),
          ),
      }),
    );

    return NextResponse.json(
      {
        settledExpenses: expenseIds.length + (closed?.settledExpenses ?? 0),
        settledAt: now.toISOString(),
        transfers,
        closedPeriod: closed !== null,
        // Everything needed to reverse this exact action.
        undo: {
          settlementIds: result.settlementIds,
          stamps: [now.toISOString(), ...(closed ? [closed.settledAt] : [])],
        },
      },
      { status: 201 },
    );
  } catch (e) {
    if (e instanceof ZodError) return handleZod(e);
    return jsonError("Failed to settle those expenses.", 500);
  }
}
