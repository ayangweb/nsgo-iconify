"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";

export function AnimatedPanel({
  children,
  className,
  panelKey,
}: {
  children: ReactNode;
  className?: string;
  panelKey?: string;
}) {
  const reducedMotion = useReducedMotion();
  return (
    <motion.div
      key={panelKey}
      className={className}
      initial={reducedMotion ? false : { opacity: 0, y: 5 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
    >
      {children}
    </motion.div>
  );
}
