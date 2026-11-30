"use client";

import { useEffect, useRef, useState } from "react";
import { formatIDR, formatNumber } from "@/lib/format";

interface AnimatedCounterProps {
  value: number;
  mode?: "idr" | "number";
  duration?: number;
  className?: string;
}

export function AnimatedCounter({
  value,
  mode = "idr",
  duration = 550,
  className = "",
}: AnimatedCounterProps) {
  const [displayValue, setDisplayValue] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const start = prevRef.current;
    const end = value;
    if (start === end) {
      setDisplayValue(end);
      return;
    }

    let raf = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayValue(Math.round(start + (end - start) * eased));
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        prevRef.current = end;
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);

  return (
    <span className={className}>
      {mode === "idr" ? formatIDR(displayValue) : formatNumber(displayValue)}
    </span>
  );
}
