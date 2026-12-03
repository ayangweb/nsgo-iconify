"use client";

import { ThemeProvider, useTheme } from "next-themes";
import { MotionConfig } from "motion/react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { LoadingProgress } from "@/components/loading-progress";
import { resolveThemePreference, themeStorageKey } from "@/lib/theme";
import { useLayoutEffect, type ReactNode } from "react";

function ThemePreference() {
  const { theme } = useTheme();
  useLayoutEffect(() => {
    document.documentElement.dataset.themePreference = resolveThemePreference(theme);
  }, [theme]);
  return null;
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      storageKey={themeStorageKey}
    >
      <ThemePreference />
      <MotionConfig reducedMotion="user">
        <TooltipProvider delayDuration={400}>
          {children}
          <LoadingProgress />
          <Toaster position="bottom-center" richColors closeButton />
        </TooltipProvider>
      </MotionConfig>
    </ThemeProvider>
  );
}
