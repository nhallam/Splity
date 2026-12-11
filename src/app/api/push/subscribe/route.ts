import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { prisma } from "@/lib/prisma";
import { pushSubscribeSchema } from "@/lib/validators";
import { handleZod, jsonError } from "@/lib/api-helpers";
import { isAllowedPushEndpoint } from "@/lib/push-endpoints";

/**
 * Registers this device for notifications, or moves an already-registered
 * device to a different housemate (the endpoint is the device's identity).
 */
export async function POST(req: Request) {
  try {
    const input = pushSubscribeSchema.parse(await req.json());
    const { endpoint, keys } = input.subscription;
    if (!isAllowedPushEndpoint(endpoint, process.env.PUSH_EXTRA_ALLOWED_HOSTS)) {
      return jsonError("That browser's push service isn't supported.", 400);
    }
    const user = await prisma.user.findUnique({
      where: { id: input.userId },
      select: { id: true },
    });
    if (!user) return jsonError("No such housemate.", 404);

    const saved = await prisma.pushSubscription.upsert({
      where: { endpoint },
      create: { userId: user.id, endpoint, p256dh: keys.p256dh, auth: keys.auth },
      update: { userId: user.id, p256dh: keys.p256dh, auth: keys.auth },
      select: { id: true },
    });
    return NextResponse.json({ id: saved.id }, { status: 201 });
  } catch (e) {
    if (e instanceof ZodError) return handleZod(e);
    return jsonError("Failed to turn on notifications.", 500);
  }
}
