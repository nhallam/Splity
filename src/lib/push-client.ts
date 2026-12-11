"use client";

import { api } from "@/lib/api-client";
import { readPushDeviceId, writePushDeviceId } from "@/lib/identity";

export type PushState =
  | "unsupported"
  /** iPhone/iPad in a Safari tab: push only exists for the Home Screen app. */
  | "needs-install"
  | "denied"
  | "off"
  | "on";

function isIos(): boolean {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function pushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = window.atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

export async function getPushState(): Promise<PushState> {
  if (!pushSupported()) {
    return isIos() && !isStandalone() ? "needs-install" : "unsupported";
  }
  if (Notification.permission === "denied") return "denied";
  if (Notification.permission !== "granted" || !readPushDeviceId()) return "off";
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  return subscription ? "on" : "off";
}

async function subscribeAndSave(
  registration: ServiceWorkerRegistration,
  userId: string,
  publicKey: string,
): Promise<void> {
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    }));
  const saved = await api.post<{ id: string }>("/api/push/subscribe", {
    userId,
    subscription: subscription.toJSON() as Record<string, unknown>,
  });
  writePushDeviceId(saved.id);
}

/**
 * Must be called straight from a tap: iOS only shows the permission prompt
 * in response to a user gesture, which is why `publicKey` is loaded ahead of
 * time instead of being fetched here.
 */
export async function enablePush(userId: string, publicKey: string): Promise<PushState> {
  if (!pushSupported()) return getPushState();
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "off";
  const registration = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  await subscribeAndSave(registration, userId, publicKey);
  return "on";
}

export async function disablePush(): Promise<void> {
  if (pushSupported()) {
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    if (subscription) {
      await api
        .post("/api/push/unsubscribe", { endpoint: subscription.endpoint })
        .catch(() => undefined);
      await subscription.unsubscribe().catch(() => undefined);
    }
  }
  writePushDeviceId(null);
}

/**
 * Keeps an already-enabled device registered under whoever is currently
 * signed in on it, and renews the registration if the browser dropped it.
 * Silent: never prompts and never throws.
 */
export async function syncPush(userId: string): Promise<void> {
  try {
    if (!pushSupported()) return;
    if (Notification.permission !== "granted" || !readPushDeviceId()) return;
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration) return;
    const { publicKey } = await api.get<{ publicKey: string }>("/api/push/config");
    await subscribeAndSave(registration, userId, publicKey);
  } catch {
    // Best effort; the Settings page shows the real state.
  }
}

export async function sendTestPush(): Promise<void> {
  const deviceId = readPushDeviceId();
  if (!deviceId) throw new Error("Turn notifications on first.");
  await api.post("/api/push/test", { deviceId });
}
