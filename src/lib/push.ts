import { generateVAPIDKeys, sendNotification } from "web-push";
import { prisma } from "@/lib/prisma";
import type { PushPayload } from "@/lib/notifications";

const VAPID_SETTING_KEY = "push.vapidKeys";
const SEND_TIMEOUT_MS = 8000;
const TTL_SECONDS = 60 * 60 * 24;

type VapidKeys = { publicKey: string; privateKey: string };

let cachedKeys: VapidKeys | null = null;

function parseKeys(value: string | undefined): VapidKeys | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Partial<VapidKeys>;
    if (parsed.publicKey && parsed.privateKey) {
      return { publicKey: parsed.publicKey, privateKey: parsed.privateKey };
    }
  } catch {
    // fall through
  }
  return null;
}

/**
 * The signing keys that identify this app to the push services. Generated
 * once on first use and kept in the database, so a deployment needs no
 * extra configuration. They must never change afterwards: every phone's
 * subscription is tied to the public key.
 */
async function getVapidKeys(): Promise<VapidKeys> {
  if (cachedKeys) return cachedKeys;

  const read = async () =>
    parseKeys(
      (await prisma.setting.findUnique({ where: { key: VAPID_SETTING_KEY } }))?.value,
    );

  let keys = await read();
  if (!keys) {
    const fresh = generateVAPIDKeys();
    try {
      await prisma.setting.create({
        data: { key: VAPID_SETTING_KEY, value: JSON.stringify(fresh) },
      });
      keys = fresh;
    } catch {
      // Another request created the row first; use theirs.
      keys = await read();
    }
  }
  if (!keys) throw new Error("Could not load push signing keys.");
  cachedKeys = keys;
  return keys;
}

export async function getPushPublicKey(): Promise<string> {
  return (await getVapidKeys()).publicKey;
}

/** Contact URL the push services require; never a personal address. */
function vapidSubject(): string {
  if (process.env.VAPID_SUBJECT) return process.env.VAPID_SUBJECT;
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return host ? `https://${host}` : "https://splitty-zeta.vercel.app";
}

type StoredSubscription = {
  id: string;
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

export type SendResult = { sent: number; failed: number; removed: number };

/**
 * Sends one notification per subscription. Never throws: a dead subscription
 * (the push service answers 404/410) is deleted, any other failure is counted.
 */
export async function sendToSubscriptions(
  subscriptions: StoredSubscription[],
  payloadFor: (userId: string) => PushPayload,
): Promise<SendResult> {
  const result: SendResult = { sent: 0, failed: 0, removed: 0 };
  if (subscriptions.length === 0) return result;

  let keys: VapidKeys;
  try {
    keys = await getVapidKeys();
  } catch {
    result.failed = subscriptions.length;
    return result;
  }

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify(payloadFor(sub.userId)),
          {
            vapidDetails: {
              subject: vapidSubject(),
              publicKey: keys.publicKey,
              privateKey: keys.privateKey,
            },
            TTL: TTL_SECONDS,
            timeout: SEND_TIMEOUT_MS,
          },
        );
        result.sent += 1;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await prisma.pushSubscription
            .delete({ where: { id: sub.id } })
            .catch(() => undefined);
          result.removed += 1;
        } else {
          result.failed += 1;
        }
      }
    }),
  );
  return result;
}

/**
 * Notifies every subscribed device in a household except the one that
 * performed the action (identified by the x-push-device request header).
 */
export async function notifyHousehold(opts: {
  householdId: string;
  exceptDeviceId: string | null;
  payloadFor: (userId: string) => PushPayload;
}): Promise<SendResult> {
  try {
    const subscriptions = await prisma.pushSubscription.findMany({
      where: {
        user: { householdId: opts.householdId },
        ...(opts.exceptDeviceId && { id: { not: opts.exceptDeviceId } }),
      },
    });
    return await sendToSubscriptions(subscriptions, opts.payloadFor);
  } catch {
    return { sent: 0, failed: 0, removed: 0 };
  }
}

export function actingDeviceId(req: Request): string | null {
  return req.headers.get("x-push-device");
}
