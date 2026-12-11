import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { prisma } from "@/lib/prisma";
import { pushUnsubscribeSchema } from "@/lib/validators";
import { handleZod, jsonError } from "@/lib/api-helpers";

export async function POST(req: Request) {
  try {
    const input = pushUnsubscribeSchema.parse(await req.json());
    await prisma.pushSubscription.deleteMany({ where: { endpoint: input.endpoint } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof ZodError) return handleZod(e);
    return jsonError("Failed to turn off notifications.", 500);
  }
}
