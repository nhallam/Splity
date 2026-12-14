import { NextResponse, after } from "next/server";
import { ZodError } from "zod";
import { prisma } from "@/lib/prisma";
import { createSettlementSchema } from "@/lib/validators";
import { handleZod, jsonError, resolveHouseholdId } from "@/lib/api-helpers";
import { closePeriodIfSettled } from "@/lib/settle";
import { settlementNotification } from "@/lib/notifications";
import { actingDeviceId, notifyHousehold } from "@/lib/push";

export async function GET(req: Request) {
  const householdId = await resolveHouseholdId(req);
  const settlements = await prisma.settlement.findMany({
    where: householdId ? { from: { householdId } } : undefined,
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    include: { from: true, to: true },
  });
  return NextResponse.json(settlements);
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const input = createSettlementSchema.parse(body);
    const settlement = await prisma.settlement.create({
      data: {
        fromId: input.fromId,
        toId: input.toId,
        amount: input.amount,
        currency: input.currency,
        date: input.date,
        note: input.note ?? null,
      },
    });

    // If this payment brings the whole household to zero, close the books:
    // everything outstanding gets marked as settled.
    const [payer, payee] = await Promise.all([
      prisma.user.findUnique({
        where: { id: input.fromId },
        select: { householdId: true, name: true },
      }),
      prisma.user.findUnique({
        where: { id: input.toId },
        select: { name: true },
      }),
    ]);
    const householdId = payer?.householdId ?? null;
    const closed = householdId ? await closePeriodIfSettled(householdId) : null;

    if (householdId) {
      const exceptDeviceId = actingDeviceId(req);
      after(() =>
        notifyHousehold({
          householdId,
          exceptDeviceId,
          payloadFor: (userId) =>
            settlementNotification(
              {
                id: settlement.id,
                amount: settlement.amount,
                currency: settlement.currency,
                fromId: settlement.fromId,
                fromName: payer?.name ?? "Someone",
                toId: settlement.toId,
                toName: payee?.name ?? "someone",
                closedPeriod: closed !== null,
              },
              userId,
            ),
        }),
      );
    }

    return NextResponse.json(
      {
        ...settlement,
        closedPeriod: closed !== null,
        settledExpenses: closed?.settledExpenses ?? 0,
        // Removing this payment reopens whatever it settled.
        undo: { settlementIds: [settlement.id], stamps: [] },
      },
      { status: 201 },
    );
  } catch (e) {
    if (e instanceof ZodError) return handleZod(e);
    return jsonError("Failed to record settlement.", 500);
  }
}
