import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { prisma } from "@/lib/prisma";
import { pushTestSchema } from "@/lib/validators";
import { handleZod, jsonError } from "@/lib/api-helpers";
import { sendToSubscriptions } from "@/lib/push";

/** Sends a test notification to one device so its owner can check delivery. */
export async function POST(req: Request) {
  try {
    const input = pushTestSchema.parse(await req.json());
    const sub = await prisma.pushSubscription.findUnique({
      where: { id: input.deviceId },
    });
    if (!sub) {
      return jsonError("This device isn't registered any more. Turn notifications on again.", 404);
    }
    const result = await sendToSubscriptions([sub], () => ({
      title: "Splitty notifications are on 🎉",
      body: "You'll hear about new expenses and settle-ups here.",
      url: "/",
      tag: "push-test",
    }));
    if (result.removed > 0) {
      return jsonError("This device's registration expired. Turn notifications on again.", 410);
    }
    if (result.sent === 0) {
      return jsonError("The push service didn't accept the test. Try again in a moment.", 502);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof ZodError) return handleZod(e);
    return jsonError("Failed to send a test notification.", 500);
  }
}
