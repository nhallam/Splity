"use client";

import { api } from "./api-client";
import { notifyDataChanged } from "./data-events";

/** A deleted expense as the server handed it back, ready to be restored. */
export type DeletedExpense = Record<string, unknown> & { id: string };

/** Everything needed to reverse one action. */
export type UndoAction =
  | { kind: "settlement"; settlementIds: string[]; stamps: string[] }
  | { kind: "expense-added"; expenseId: string }
  | { kind: "expense-deleted"; expense: DeletedExpense };

/**
 * A one-off message for the next screen ("2 expenses marked as paid"),
 * optionally with a way to take the action back.
 */
export type Flash = { message: string; undo?: UndoAction };

const FLASH_KEY = "splitty:flash";

/** Leave a message for Home to show after the coming navigation. */
export function setFlash(flash: Flash): void {
  try {
    window.sessionStorage.setItem(FLASH_KEY, JSON.stringify(flash));
  } catch {
    // Private mode or storage full: the action still happened, just unannounced.
  }
}

/** Read the waiting message, if any, and clear it so it shows only once. */
export function takeFlash(): Flash | null {
  try {
    const raw = window.sessionStorage.getItem(FLASH_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(FLASH_KEY);
    return JSON.parse(raw) as Flash;
  } catch {
    return null;
  }
}

/** Reverse an action, then tell the screen to refresh. Returns what to say. */
export async function runUndo(action: UndoAction): Promise<string> {
  let said: string;
  if (action.kind === "settlement") {
    const res = await api.post<{ reopenedExpenses: number }>(
      "/api/settlements/undo",
      { settlementIds: action.settlementIds, stamps: action.stamps },
    );
    const n = res.reopenedExpenses;
    said =
      n > 0
        ? `Undone. ${n} expense${n === 1 ? " is" : "s are"} back to unpaid.`
        : "Undone. The payment was removed.";
  } else if (action.kind === "expense-added") {
    await api.delete(`/api/expenses/${action.expenseId}`);
    said = "Undone. The expense was removed.";
  } else {
    await api.post("/api/expenses/restore", action.expense);
    said = "Undone. The expense is back.";
  }
  notifyDataChanged();
  return said;
}
