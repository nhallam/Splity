import { NextResponse, after } from "next/server";
import { ZodError } from "zod";
import { prisma } from "@/lib/prisma";
import { undoSettlementSchema } from "@/lib/validators";
import { handleZod, jsonError, resolveHouseholdId } from "@/lib/api-helpers";
import { settlementUndoneNotification } from "@/lib/notifications";
import { actingDeviceId, notifyHousehold } from "@/lib/push";

/** Thrown inside the transaction to roll it back when there is nothing left to undo. */
class AlreadyUndone extends Error {}

/**
 * Undo payments and settle-ups.
 *
 * Each listed payment is removed. Whatever was settled at the same moment as
 * a removed payment — the expenses it cleared, and any other payments swept
 * up in the same settle-up — goes back to unsettled, as does everything
 * settled at any of the listed `stamps` (for settle-ups that had no payment,
 * e.g. items that cancelled each other out).
 *
 * Every settle-up balances to zero on its own, so reopening one whole leaves
 * the books consistent: the balance simply reflects those expenses again.
 */
export async function POST(req: Request) {
  try {
    const householdId = await resolveHouseholdId(req);
    if (!householdId) return jsonError("No household found.", 404);
    const input = undoSettlementSchema.parse(await req.json());
    const ids = [...new Set(input.settlementIds)];

    let result;
    try {
      result = await prisma.$transaction(async (tx) => {
        const payments = await tx.settlement.findMany({
          where: { id: { in: ids }, from: { householdId } },
          select: { id: true, amount: true, currency: true, settledAt: true },
        });
        if (payments.length !== ids.length) throw new AlreadyUndone();

        const stamps = new Map<number, Date>();
        for (const d of input.stamps) stamps.set(d.getTime(), d);
        for (const p of payments) {
          if (p.settledAt) stamps.set(p.settledAt.getTime(), p.settledAt);
        }
        const when = [...stamps.values()];

        const removed = await tx.settlement.deleteMany({ where: { id: { in: ids } } });
        const reopenedExpenses = when.length
          ? await tx.expense.updateMany({
              where: { settledAt: { in: when }, payer: { householdId } },
              data: { settledAt: null },
            })
          : { count: 0 };
        const reopenedPayments = when.length
          ? await tx.settlement.updateMany({
              where: { settledAt: { in: when }, from: { householdId } },
              data: { settledAt: null },
            })
          : { count: 0 };

        if (removed.count + reopenedExpenses.count + reopenedPayments.count === 0) {
          throw new AlreadyUndone();
        }
        return {
          removedPayments: removed.count,
          amount: payments.reduce((sum, p) => sum + p.amount, 0),
          currency: payments[0]?.currency ?? "USD",
          reopenedExpenses: reopenedExpenses.count,
        };
      });
    } catch (e) {
      if (e instanceof AlreadyUndone) {
        return jsonError("That's already been undone.", 409);
      }
      throw e;
    }

    const exceptDeviceId = actingDeviceId(req);
    const stamp = String(Date.now());
    after(() =>
      notifyHousehold({
        householdId,
        exceptDeviceId,
        payloadFor: () => settlementUndoneNotification(result, stamp),
      }),
    );

    return NextResponse.json(result);
  } catch (e) {
    if (e instanceof ZodError) return handleZod(e);
    return jsonError("Failed to undo that.", 500);
  }
}
