"use client";

import { Suspense, useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { resetLoadingProgress, startLoadingProgress } from "@/lib/loading-progress";

function HistoryProgress() {
  const pathname = usePathname();
  const params = useSearchParams();
  const search = params.toString();
  const key = `${pathname}${search ? `?${search}` : ""}`;
  const renderedKey = useRef(key);
  const release = useRef<(() => void) | null>(null);

  useEffect(() => {
    renderedKey.current = key;
    release.current?.();
    release.current = null;
  }, [key]);

  useEffect(() => {
    const onPopState = () => {
      const search = new URLSearchParams(window.location.search).toString();
      const next = `${window.location.pathname}${search ? `?${search}` : ""}`;
      release.current?.();
      release.current = null;
      if (next === renderedKey.current) return;
      release.current = startLoadingProgress();
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      release.current?.();
    };
  }, []);
  return null;
}

/** Install once in the root providers. Link/data tasks share its controller. */
export function LoadingProgress() {
  useEffect(() => {
    window.addEventListener("pagehide", resetLoadingProgress);
    return () => {
      window.removeEventListener("pagehide", resetLoadingProgress);
      resetLoadingProgress();
    };
  }, []);

  return (
    <Suspense fallback={null}>
      <HistoryProgress />
    </Suspense>
  );
}
