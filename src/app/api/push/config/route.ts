import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api-helpers";
import { getPushPublicKey } from "@/lib/push";

export const dynamic = "force-dynamic";

/** The public key a browser needs in order to subscribe to notifications. */
export async function GET() {
  try {
    return NextResponse.json({ publicKey: await getPushPublicKey() });
  } catch {
    return jsonError("Notifications aren't available right now.", 500);
  }
}
