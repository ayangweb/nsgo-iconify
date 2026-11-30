"use client";

import { Heart } from "lucide-react";
import { motion } from "motion/react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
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
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={label}
          aria-pressed={active}
          className={cn(
            active
              ? "text-rose-500 hover:bg-rose-500/10 hover:text-rose-500"
              : "text-muted-foreground hover:text-rose-500",
            className,
          )}
          onClick={(event) => {
            event.stopPropagation();
            onToggle();
          }}
        >
          <motion.span
            initial={false}
            animate={{ scale: active ? [1, 1.2, 1] : 1 }}
            transition={{ duration: 0.2 }}
            className="inline-flex"
          >
            <Heart
              className="size-4"
              strokeWidth={1.8}
              fill={active ? "currentColor" : "none"}
            />
          </motion.span>
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
