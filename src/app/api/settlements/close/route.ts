import { NextResponse, after } from "next/server";
import { jsonError, resolveHouseholdId } from "@/lib/api-helpers";
import { closePeriodIfSettled } from "@/lib/settle";
import { periodClosedNotification } from "@/lib/notifications";
import { actingDeviceId, notifyHousehold } from "@/lib/push";

/**
 * Close the books without a payment. Only succeeds when everyone already
 * nets to zero (e.g. expenses happened to cancel out); otherwise 409.
 */
export async function POST(req: Request) {
  const householdId = await resolveHouseholdId(req);
  if (!householdId) return jsonError("No household found.", 404);

  const closed = await closePeriodIfSettled(householdId);
  if (!closed) {
    return jsonError("Balances aren't at zero yet, so nothing was settled.", 409);
  }
  const exceptDeviceId = actingDeviceId(req);
  after(() =>
    notifyHousehold({
      householdId,
      exceptDeviceId,
      payloadFor: () => periodClosedNotification(closed.settledExpenses),
    }),
  );

  return NextResponse.json({
    closedPeriod: true,
    ...closed,
    undo: { settlementIds: [], stamps: [closed.settledAt] },
  });
}
