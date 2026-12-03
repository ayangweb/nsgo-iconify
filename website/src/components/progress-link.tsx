"use client";

import Link, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";
import { useLoadingProgress } from "@/hooks/use-loading-progress";

function LinkProgress() {
  const { pending } = useLinkStatus();
  useLoadingProgress(pending);
  return null;
}

/** Native Next pending state also handles cached and superseded navigations. */
export default function ProgressLink({
  children,
  ...props
}: ComponentProps<typeof Link>) {
  return (
    <Link {...props}>
      {children}
      <LinkProgress />
    </Link>
  );
}
