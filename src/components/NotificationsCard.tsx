"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import {
  disablePush,
  enablePush,
  getPushState,
  sendTestPush,
  syncPush,
  type PushState,
} from "@/lib/push-client";

type Props = {
  currentUserId: string | null;
  currentUserName: string | null;
};

export function NotificationsCard({ currentUserId, currentUserName }: Props) {
  const [state, setState] = useState<PushState | null>(null);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    getPushState()
      .then(setState)
      .catch(() => setState("unsupported"));
    // Loaded up front so the "turn on" tap can ask for permission immediately.
    api
      .get<{ publicKey: string }>("/api/push/config")
      .then((r) => setPublicKey(r.publicKey))
      .catch(() => setPublicKey(null));
  }, []);

  useEffect(() => {
    if (currentUserId && state === "on") void syncPush(currentUserId);
  }, [currentUserId, state]);

  const run = async (action: () => Promise<void>) => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  const turnOn = () =>
    run(async () => {
      if (!currentUserId) throw new Error("Pick who you are first, above.");
      if (!publicKey) {
        throw new Error("Couldn't reach the server. Check your connection and try again.");
      }
      setState(await enablePush(currentUserId, publicKey));
    });

  const turnOff = () =>
    run(async () => {
      await disablePush();
      setState(await getPushState());
    });

  const test = () =>
    run(async () => {
      await sendTestPush();
      setNotice("Test sent — it should arrive within a few seconds.");
    });

  return (
    <section className="card p-5">
      <h2 className="mb-1 text-lg font-semibold">Notifications</h2>
      <p className="mb-3 text-sm text-neutral-600">
        Get a notification on this device when someone adds an expense or
        records a payment. Each phone turns this on separately.
      </p>

      {state === null && <p className="text-sm text-neutral-500">Checking…</p>}

      {state === "needs-install" && (
        <p className="text-sm text-neutral-700">
          On iPhone and iPad, notifications only work from the Home Screen app.
          In Safari, tap <strong>Share</strong> → <strong>Add to Home Screen</strong>,
          open Splitty from the new icon, then come back to this page.
        </p>
      )}

      {state === "unsupported" && (
        <p className="text-sm text-neutral-700">
          This browser doesn&apos;t support notifications.
        </p>
      )}

      {state === "denied" && (
        <p className="text-sm text-neutral-700">
          Notifications are blocked for Splitty on this device. Allow them in
          your phone&apos;s notification settings (or this site&apos;s
          permissions in the browser), then reopen this page.
        </p>
      )}

      {state === "off" && (
        <button
          type="button"
          className="btn-primary w-full"
          onClick={turnOn}
          disabled={busy}
        >
          {busy ? "Turning on…" : "Turn on notifications"}
        </button>
      )}

      {state === "on" && (
        <div className="space-y-3">
          <p className="text-sm text-neutral-700">
            ✅ On for this device
            {currentUserName ? (
              <>
                {" "}
                — notifying you as <strong>{currentUserName}</strong>
              </>
            ) : null}
            .
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn-secondary flex-1"
              onClick={test}
              disabled={busy}
            >
              Send a test
            </button>
            <button
              type="button"
              className="btn-ghost flex-1"
              onClick={turnOff}
              disabled={busy}
            >
              Turn off
            </button>
          </div>
        </div>
      )}

      {notice && <p className="mt-3 text-sm text-green-700">{notice}</p>}
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
    </section>
  );
}
