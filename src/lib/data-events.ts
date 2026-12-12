"use client";

import { useEffect, useState } from "react";

const DATA_CHANGED = "splitty:data-changed";

/**
 * Tell whatever is on screen that expenses changed somewhere else in the app
 * (e.g. the add-expense sheet saved one), so it can fetch fresh numbers.
 */
export function notifyDataChanged(): void {
  window.dispatchEvent(new Event(DATA_CHANGED));
}

/**
 * A counter that goes up each time `notifyDataChanged` fires. Put it in an
 * effect's dependency list to refetch when data changes.
 */
export function useDataVersion(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    window.addEventListener(DATA_CHANGED, bump);
    return () => window.removeEventListener(DATA_CHANGED, bump);
  }, []);
  return version;
}
