"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { notifyDataChanged } from "@/lib/data-events";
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
 * It closes from the Close button, a tap on the dimmed page, Escape, or the
 * phone's back gesture — but asks first if something has been typed.
 */
export function AddExpenseSheet() {
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);

  // `mounted` keeps the sheet in the page; `shown` drives the slide.
  const [mounted, setMounted] = useState(false);
  const [shown, setShown] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [confirming, setConfirming] = useState(false);
  // Saved or on its way out: ignore further taps and key presses.
  const [locked, setLocked] = useState(false);
  const [toast, setToast] = useState(false);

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
    setFormKey((k) => k + 1);
    setConfirming(false);
    setLocked(false);
    setToast(false);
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

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(false), 2500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const handleSaved = useCallback(() => {
    dirtyRef.current = false;
    setLocked(true);
    notifyDataChanged();
    setToast(true);
    dismiss();
  }, [dismiss]);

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
            aria-hidden
            data-testid="sheet-backdrop"
            onClick={requestClose}
            className={clsx(
              "absolute inset-0 bg-black/40 transition-opacity duration-300 motion-reduce:transition-none",
              shown ? "opacity-100" : "opacity-0",
            )}
          />

          <div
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
            <header className="flex shrink-0 items-center justify-between border-b border-neutral-200 py-2 pl-5 pr-2">
              <h2 id="add-expense-title" className="text-lg font-semibold">
                New expense
              </h2>
              <button type="button" className="btn-ghost" onClick={requestClose}>
                Close
              </button>
            </header>

            <div
              ref={scrollerRef}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-4"
            >
              <NewExpenseForm
                key={formKey}
                onSaved={handleSaved}
                onDirtyChange={handleDirtyChange}
                actionsClassName="sticky bottom-0 -mx-4 border-t border-neutral-200 bg-white px-4 pt-3 pb-[calc(0.75rem+var(--safe-bottom))]"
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
          <span className="rounded-full bg-neutral-900 px-4 py-2 text-sm font-medium text-white shadow-lg">
            Expense added ✓
          </span>
        </div>
      )}
    </>
  );
}
