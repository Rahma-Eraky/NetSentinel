import { useEffect, useRef, useState } from "react";

export const still = () => typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function useCountUp(value: number): number {
  const [shown, setShown] = useState(value);
  const from = useRef(still() ? value : 0);

  useEffect(() => {
    const start = from.current;
    from.current = value;
    if (still() || start === value) return setShown(value);
    let frame = 0;
    const began = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - began) / 450);
      setShown(Math.round(start + (value - start) * (1 - (1 - progress) ** 3)));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      from.current = value;
    };
  }, [value]);

  return shown;
}
