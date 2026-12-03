"use client";

import { useEffect } from "react";
import { startLoadingProgress } from "@/lib/loading-progress";

/** Cleanup releases only this task, including cancellation and unmount. */
export function useLoadingProgress(active: boolean, task?: unknown, immediate = false): void {
  useEffect(() => {
    if (active) return startLoadingProgress({ immediate });
  }, [active, task, immediate]);
}
