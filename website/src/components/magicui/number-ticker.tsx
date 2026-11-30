"use client";

// Adapted from Magic UI Number Ticker (MIT); source and license: COMPONENTS.md.
import { useEffect, useRef, type ComponentPropsWithoutRef } from "react";
import {
  useInView,
  useMotionValue,
  useSpring,
  useReducedMotion,
} from "motion/react";
import { cn } from "@/lib/utils";

interface NumberTickerProps extends ComponentPropsWithoutRef<"span"> {
  value: number;
  startValue?: number;
  delay?: number;
}

export function NumberTicker({
  value,
  startValue = 0,
  delay = 0,
  className,
  ...props
}: NumberTickerProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const motionValue = useMotionValue(startValue);
  const springValue = useSpring(motionValue, { damping: 60, stiffness: 100 });
  const isInView = useInView(ref, { once: true });
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (reducedMotion) {
      if (ref.current) ref.current.textContent = value.toLocaleString("en-US");
      return;
    }
    if (!isInView) return;
    if (ref.current)
      ref.current.textContent = startValue.toLocaleString("en-US");
    const timer = setTimeout(() => motionValue.set(value), delay * 1000);
    return () => clearTimeout(timer);
  }, [motionValue, isInView, delay, value, startValue, reducedMotion]);

  useEffect(
    () =>
      springValue.on("change", (latest) => {
        if (ref.current && !reducedMotion)
          ref.current.textContent = Math.round(latest).toLocaleString("en-US");
      }),
    [springValue, reducedMotion],
  );

  return (
    <span
      ref={ref}
      aria-label={value.toLocaleString("en-US")}
      className={cn("inline-block tabular-nums", className)}
      {...props}
    >
      {value.toLocaleString("en-US")}
    </span>
  );
}
