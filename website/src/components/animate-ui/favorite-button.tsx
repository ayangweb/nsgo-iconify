"use client";

import { Button } from "@animate-ui/react/primitives/buttons/button";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Heart } from "lucide-react";
import { cn } from "@/lib/utils";

interface FavoriteButtonProps {
  active: boolean;
  onToggle: () => void;
  label: string;
  className?: string;
}

export function FavoriteButton({
  active,
  onToggle,
  label,
  className,
}: FavoriteButtonProps) {
  const reducedMotion = useReducedMotion();
  return (
    <Button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={label}
      tapScale={0.88}
      className={cn(
        "relative inline-flex size-8 shrink-0 items-center justify-center rounded-lg outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary/40",
        active
          ? "text-rose-500 hover:bg-rose-500/10"
          : "text-muted-foreground hover:bg-muted hover:text-rose-500",
        className,
      )}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
    >
      <AnimatePresence initial={false} mode="wait">
        <motion.span
          key={String(active)}
          initial={reducedMotion ? false : { scale: 0.55 }}
          animate={{ scale: 1 }}
          exit={reducedMotion ? undefined : { scale: 0.55 }}
          transition={{
            type: "spring",
            stiffness: 500,
            damping: 22,
            duration: 0.15,
          }}
          className="inline-flex"
        >
          <Heart
            size={16}
            strokeWidth={1.8}
            fill={active ? "currentColor" : "none"}
          />
        </motion.span>
      </AnimatePresence>
    </Button>
  );
}
