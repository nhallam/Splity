"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { runUndo, takeFlash, type Flash } from "@/lib/undo";

/**
 * Shows the message the last action left behind (a settle-up, a deleted
 * expense…) with an Undo button when that action can be taken back.
 */
export function FlashBanner() {
  const [flash, setFlash] = useState<Flash | null>(null);
  const [state, setState] = useState<"ready" | "working" | "undone">("ready");
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    setFlash(takeFlash());
  }, []);

  if (!flash) return null;
  const undo = flash.undo;

  const onUndo = async () => {
    if (!undo) return;
    setState("working");
    setNote(null);
    try {
      setNote(await runUndo(undo));
      setState("undone");
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Couldn't undo that.");
      setState("ready");
    }
  };

  const undone = state === "undone";
  return (
    <div
      role="status"
      className={clsx(
        "flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm",
        undone
          ? "border-neutral-200 bg-neutral-50 text-neutral-700"
          : "border-green-200 bg-green-50 text-green-800",
      )}
    >
      <div className="min-w-0">
        <p>{undone ? note : flash.message}</p>
        {!undone && note && <p className="mt-0.5 text-red-700">{note}</p>}
      </div>
      {undo && !undone && (
        <button
          type="button"
          className="shrink-0 rounded-md border border-green-300 bg-white px-3 py-1 font-medium text-green-800 hover:bg-green-100 disabled:opacity-50"
          disabled={state === "working"}
          onClick={onUndo}
        >
          {state === "working" ? "Undoing…" : "Undo"}
        </button>
      )}
    </div>
  );
}
