"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { notifyDataChanged } from "@/lib/data-events";
import { runUndo } from "@/lib/undo";
import type { Expense } from "@/types";
import { NewExpenseForm } from "./NewExpenseForm";

const OPEN_EVENT = "splitty:open-add-expense";
/** Marks the history entry the sheet adds, so the back gesture closes it. */
const HISTORY_FLAG = "addExpenseSheet";
/** Keep in step with the duration classes on the panel and backdrop. */
const SLIDE_MS = 300;

/** Slide the add-expense sheet up over whatever page is showing. */
export function openAddExpenseSheet(): void {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

function sheetEntryIsCurrent(): boolean {
  return Boolean(window.history.state?.[HISTORY_FLAG]);
}

/**
 * The new-expense form as a bottom sheet. Lives in the root layout so it can
 * open over any page; the page underneath stays put and refreshes its numbers
 * once an expense is saved.
 *
 * It closes from the Close button, a tap on the dimmed page, a swipe down,
 * Escape, or the phone's back gesture — but asks first if something has been
 * typed.
 */
export function AddExpenseSheet() {
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);

  // `mounted` keeps the sheet in the page; `shown` drives the slide.
  const [mounted, setMounted] = useState(false);
  const [shown, setShown] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [confirming, setConfirming] = useState(false);
  // Saved or on its way out: ignore further taps and key presses.
  const [locked, setLocked] = useState(false);
  // The confirmation after saving, which doubles as the way to take it back.
  const [toast, setToast] = useState<{
    expenseId: string;
    state: "added" | "undoing" | "undone" | "failed";
  } | null>(null);

  const openRef = useRef(false);
  const dirtyRef = useRef(false);
  // Set when we go back in history ourselves, so that isn't mistaken for the
  // user backing out of a half-filled form.
  const leavingRef = useRef(false);
  const unmountTimer = useRef<number | undefined>(undefined);
  const returnFocusTo = useRef<HTMLElement | null>(null);

  const handleDirtyChange = useCallback((dirty: boolean) => {
    dirtyRef.current = dirty;
  }, []);

  const show = useCallback((pushEntry: boolean) => {
    if (openRef.current) return;
    openRef.current = true;
    dirtyRef.current = false;
    leavingRef.current = false;
    window.clearTimeout(unmountTimer.current);
    returnFocusTo.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (pushEntry) {
      window.history.pushState({ ...window.history.state, [HISTORY_FLAG]: true }, "");
    }
    // Reopened before a swiped-away sheet finished leaving: undo the swipe.
    for (const el of [panelRef.current, backdropRef.current]) {
      el?.style.removeProperty("transform");
      el?.style.removeProperty("opacity");
      el?.style.removeProperty("transition");
    }
    setFormKey((k) => k + 1);
    setConfirming(false);
    setLocked(false);
    setToast(null);
    setMounted(true);
  }, []);

  /** Slide away and unmount. History is already where it should be. */
  const hide = useCallback(() => {
    if (!openRef.current) return;
    openRef.current = false;
    leavingRef.current = false;
    setConfirming(false);
    setLocked(true);
    setShown(false);
    window.clearTimeout(unmountTimer.current);
    unmountTimer.current = window.setTimeout(() => setMounted(false), SLIDE_MS);
  }, []);

  // Once the sheet is out of the page, hand focus back to where it came from
  // (the + button). It has to wait until then: the page is inert before.
  useEffect(() => {
    if (mounted) return;
    returnFocusTo.current?.focus({ preventScroll: true });
    returnFocusTo.current = null;
  }, [mounted]);

  /** Close for certain: drop the sheet's history entry, which hides it. */
  const dismiss = useCallback(() => {
    if (!openRef.current) return;
    if (sheetEntryIsCurrent()) {
      leavingRef.current = true;
      window.history.back();
    } else {
      hide();
    }
  }, [hide]);

  /** Close unless there is typed input to lose, in which case ask. */
  const requestClose = useCallback(() => {
    if (dirtyRef.current) setConfirming(true);
    else dismiss();
  }, [dismiss]);

  useEffect(() => {
    const onOpen = () => show(true);
    const onPopState = (event: PopStateEvent) => {
      const onSheetEntry = Boolean(event.state?.[HISTORY_FLAG]);
      if (onSheetEntry) {
        // Went forward again onto the sheet's entry.
        show(false);
        return;
      }
      if (!openRef.current) return;
      if (dirtyRef.current && !leavingRef.current) {
        // Backed out with a half-filled form: stay put and ask.
        window.history.pushState(
          { ...window.history.state, [HISTORY_FLAG]: true },
          "",
        );
        setConfirming(true);
        return;
      }
      hide();
    };
    window.addEventListener(OPEN_EVENT, onOpen);
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener(OPEN_EVENT, onOpen);
      window.removeEventListener("popstate", onPopState);
    };
  }, [show, hide]);

  // Navigating somewhere else (a link, a redirect) takes the sheet with it.
  useEffect(() => {
    hide();
  }, [pathname, hide]);

  useEffect(() => () => window.clearTimeout(unmountTimer.current), []);

  // Once mounted: become a modal dialog (focus stays inside, the page behind
  // is inert), stop the page scrolling underneath, then slide up.
  useEffect(() => {
    if (!mounted) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = requestAnimationFrame(() => setShown(true));
    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;
      if (dialog.open) dialog.close();
    };
  }, [mounted]);

  // Fit the sheet to the part of the screen that is actually visible, so the
  // on-screen keyboard shrinks it instead of covering the bottom of the form.
  useEffect(() => {
    if (!mounted) return;
    const dialog = dialogRef.current;
    const viewport = window.visualViewport;
    if (!dialog || !viewport) return;
    let lastHeight = viewport.height;
    const fit = () => {
      dialog.style.setProperty("--sheet-top", `${viewport.offsetTop}px`);
      dialog.style.setProperty("--sheet-height", `${viewport.height}px`);
      const shrank = viewport.height < lastHeight - 1;
      lastHeight = viewport.height;
      if (!shrank) return;
      // The keyboard just came up: keep the field being typed in on screen.
      const scroller = scrollerRef.current;
      const field = document.activeElement;
      if (!scroller || !(field instanceof HTMLElement) || !scroller.contains(field)) {
        return;
      }
      requestAnimationFrame(() => {
        const f = field.getBoundingClientRect();
        const s = scroller.getBoundingClientRect();
        scroller.scrollTop += f.top + f.height / 2 - (s.top + s.height / 2);
      });
    };
    fit();
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
    };
  }, [mounted]);

  // Swipe down to dismiss. The sheet follows the finger, then either leaves
  // (far enough, or a quick flick) or springs back. A swipe can start on the
  // handle at any time, or on the form while it is scrolled to the top —
  // otherwise a downward swipe there is just scrolling.
  useEffect(() => {
    if (!mounted) return;
    const panel = panelRef.current;
    const backdrop = backdropRef.current;
    if (!panel || !backdrop) return;

    type Swipe = {
      touchId: number;
      startX: number;
      startY: number;
      moving: boolean;
      samples: { time: number; y: number }[];
    };
    let swipe: Swipe | null = null;

    /** Let go: hand the sheet back to its CSS transition. */
    const release = (transform: string, opacity: string) => {
      panel.style.removeProperty("transition");
      backdrop.style.removeProperty("transition");
      if (transform) panel.style.transform = transform;
      else panel.style.removeProperty("transform");
      if (opacity) backdrop.style.opacity = opacity;
      else backdrop.style.removeProperty("opacity");
    };

    const onTouchStart = (e: TouchEvent) => {
      if (swipe?.moving) return; // a second finger joined; keep following the first
      swipe = null;
      if (e.touches.length !== 1 || !openRef.current) return;
      const target = e.target instanceof Element ? e.target : null;
      if (!target || target.closest("[role=alertdialog]")) return;
      const onHandle = Boolean(target.closest("[data-sheet-handle]"));
      if (!onHandle && (scrollerRef.current?.scrollTop ?? 0) > 0) return;
      const touch = e.touches[0];
      swipe = {
        touchId: touch.identifier,
        startX: touch.clientX,
        startY: touch.clientY,
        moving: false,
        samples: [{ time: e.timeStamp, y: touch.clientY }],
      };
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!swipe) return;
      const touch = Array.from(e.touches).find((t) => t.identifier === swipe?.touchId);
      if (!touch) return;
      const dx = touch.clientX - swipe.startX;
      const dy = touch.clientY - swipe.startY;
      if (!swipe.moving) {
        if (dx === 0 && dy === 0) return;
        // Upward or sideways: not ours, leave it to scrolling. This has to be
        // decided on the first movement, before the browser starts a scroll.
        if (dy <= 0 || Math.abs(dx) > dy) {
          swipe = null;
          return;
        }
        swipe.moving = true;
        panel.style.transition = "none";
        backdrop.style.transition = "none";
      }
      if (e.cancelable) e.preventDefault();
      const offset = Math.max(0, dy);
      panel.style.transform = `translateY(${offset}px)`;
      backdrop.style.opacity = String(
        1 - Math.min(1, offset / Math.max(1, panel.offsetHeight)),
      );
      swipe.samples.push({ time: e.timeStamp, y: touch.clientY });
      while (swipe.samples.length > 2 && e.timeStamp - swipe.samples[0].time > 100) {
        swipe.samples.shift();
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      const done = swipe;
      if (!done) return;
      if (Array.from(e.touches).some((t) => t.identifier === done.touchId)) return;
      swipe = null;
      if (!done.moving) return;
      const first = done.samples[0];
      const last = done.samples[done.samples.length - 1];
      const distance = last.y - done.startY;
      // px per ms over the last moments of the swipe; positive is downward.
      const speed = (last.y - first.y) / Math.max(1, last.time - first.time);
      const farEnough = distance > Math.min(160, panel.offsetHeight * 0.3);
      const wantsClose =
        speed > 0.5 ? distance > 24 : farEnough && speed > -0.1;
      if (wantsClose && !dirtyRef.current) {
        release("translateY(100%)", "0");
        dismiss();
        return;
      }
      release("", "");
      // Same rule as every other way out: typed input isn't dropped silently.
      if (wantsClose) setConfirming(true);
    };

    const onTouchCancel = () => {
      const moving = swipe?.moving;
      swipe = null;
      if (moving) release("", "");
    };

    panel.addEventListener("touchstart", onTouchStart, { passive: true });
    // Not passive: following the finger means stopping the scroll it would start.
    panel.addEventListener("touchmove", onTouchMove, { passive: false });
    panel.addEventListener("touchend", onTouchEnd);
    panel.addEventListener("touchcancel", onTouchCancel);
    return () => {
      panel.removeEventListener("touchstart", onTouchStart);
      panel.removeEventListener("touchmove", onTouchMove);
      panel.removeEventListener("touchend", onTouchEnd);
      panel.removeEventListener("touchcancel", onTouchCancel);
    };
  }, [mounted, dismiss]);

  useEffect(() => {
    if (!toast || toast.state === "undoing") return;
    // Long enough to notice a slip and reach for Undo.
    const t = window.setTimeout(
      () => setToast(null),
      toast.state === "added" ? 6000 : 2500,
    );
    return () => window.clearTimeout(t);
  }, [toast]);

  const undoAdd = async () => {
    if (!toast || toast.state !== "added") return;
    const { expenseId } = toast;
    setToast({ expenseId, state: "undoing" });
    try {
      await runUndo({ kind: "expense-added", expenseId });
      setToast({ expenseId, state: "undone" });
    } catch {
      setToast({ expenseId, state: "failed" });
    }
  };

  const handleSaved = useCallback(
    (expense: Expense) => {
      dirtyRef.current = false;
      setLocked(true);
      notifyDataChanged();
      setToast({ expenseId: expense.id, state: "added" });
      dismiss();
    },
    [dismiss],
  );

  return (
    <>
      {mounted && (
        <dialog
          ref={dialogRef}
          aria-labelledby="add-expense-title"
          className="fixed inset-0 m-0 h-full max-h-none w-full max-w-none overflow-clip border-0 bg-transparent p-0 text-inherit backdrop:bg-transparent"
          onCancel={(e) => {
            // Escape: our own close, so the form gets its say first.
            e.preventDefault();
            if (confirming) setConfirming(false);
            else requestClose();
          }}
          onClose={() => {
            // The browser closed the dialog itself (it only lets Escape be
            // intercepted once in a row). Don't let that drop typed input.
            if (!openRef.current) return;
            if (dirtyRef.current) {
              dialogRef.current?.showModal();
              setConfirming(true);
            } else {
              dismiss();
            }
          }}
        >
          <div
            ref={backdropRef}
            aria-hidden
            data-testid="sheet-backdrop"
            onClick={requestClose}
            className={clsx(
              "absolute inset-0 bg-black/40 transition-opacity duration-300 motion-reduce:transition-none",
              shown ? "opacity-100" : "opacity-0",
            )}
          />

          <div
            ref={panelRef}
            data-testid="sheet-panel"
            inert={locked}
            className={clsx(
              "absolute inset-x-0 mx-auto flex max-w-xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl",
              "transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none",
              shown ? "translate-y-0" : "translate-y-full",
            )}
            style={{
              // A sliver of the page stays visible above the sheet.
              top: "calc(var(--sheet-top, 0px) + var(--safe-top) + 1.5rem)",
              height: "calc(var(--sheet-height, 100dvh) - var(--safe-top) - 1.5rem)",
            }}
          >
            {/* The handle: swipe down from here at any time. touch-none stops
                the browser treating the swipe as a scroll or a page pan. */}
            <div
              data-sheet-handle
              className="shrink-0 touch-none select-none border-b border-neutral-200"
            >
              <div
                aria-hidden
                className="mx-auto mt-2 h-1 w-9 rounded-full bg-neutral-300"
              />
              <header className="flex items-center justify-between pb-1 pl-5 pr-2">
                <h2 id="add-expense-title" className="text-lg font-semibold">
                  New expense
                </h2>
                <button type="button" className="btn-ghost" onClick={requestClose}>
                  Close
                </button>
              </header>
            </div>

            <div
              ref={scrollerRef}
              className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-4 pt-4"
            >
              <NewExpenseForm
                key={formKey}
                onSaved={handleSaved}
                onDirtyChange={handleDirtyChange}
                // Fill the sheet so the button sits at the bottom, in thumb reach.
                className="flex-1"
                actionsClassName="sticky bottom-0 -mx-4 mt-auto border-t border-neutral-200 bg-white px-4 pt-3 pb-[calc(0.75rem+var(--safe-bottom))]"
              />
            </div>

            {confirming && (
              <div
                role="alertdialog"
                aria-labelledby="discard-expense-title"
                className="absolute inset-0 z-10 flex items-end bg-black/30"
              >
                <div className="w-full rounded-t-3xl bg-white px-4 pt-5 pb-[calc(1rem+var(--safe-bottom))] shadow-2xl">
                  <p id="discard-expense-title" className="text-lg font-semibold">
                    Discard this expense?
                  </p>
                  <p className="mt-1 text-sm text-neutral-600">
                    What you&apos;ve entered hasn&apos;t been saved.
                  </p>
                  <div className="mt-4 flex gap-2">
                    <button
                      type="button"
                      className="btn-secondary flex-1"
                      autoFocus
                      onClick={() => setConfirming(false)}
                    >
                      Keep editing
                    </button>
                    <button type="button" className="btn-danger flex-1" onClick={dismiss}>
                      Discard
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </dialog>
      )}

      {toast && (
        <div
          role="status"
          className="above-bottom-nav pointer-events-none fixed z-50 flex justify-center"
        >
          <span className="pointer-events-auto flex items-center gap-1 rounded-full bg-neutral-900 py-1 pl-4 pr-1 text-sm font-medium text-white shadow-lg">
            <span className="py-1 pr-3">
              {toast.state === "added" && "Expense added ✓"}
              {toast.state === "undoing" && "Removing…"}
              {toast.state === "undone" && "Expense removed"}
              {toast.state === "failed" && "Couldn't undo that"}
            </span>
            {toast.state === "added" && (
              <button
                type="button"
                className="rounded-full bg-white/15 px-3 py-1 font-semibold hover:bg-white/25"
                onClick={undoAdd}
              >
                Undo
              </button>
            )}
          </span>
        </div>
      )}
    </>
  );
}
