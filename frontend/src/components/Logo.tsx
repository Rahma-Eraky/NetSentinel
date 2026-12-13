import { motion } from "motion/react";
import { EASE } from "../design/motion";

const draw = (delay: number) => ({ initial: { pathLength: 0 }, animate: { pathLength: 1 }, transition: { duration: 0.9, delay, ease: EASE } });

export function Logo({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" stroke="#20c9df" strokeLinecap="round" aria-hidden className={`logo shrink-0 overflow-visible ${className}`}>
      <g className="logo-sweep">
        <path d="M16 16 27.6 11.2A12.6 12.6 0 0 0 20.8 4.4Z" fill="#20c9df" fillOpacity="0.22" stroke="none" />
      </g>
      <motion.path d="M27.6 11.2A12.6 12.6 0 1 0 28.6 16" strokeWidth="2.2" {...draw(0)} />
      <motion.path d="M21.8 13.3A6.4 6.4 0 1 0 22.4 16" strokeWidth="2" opacity="0.5" {...draw(0.25)} />
      <motion.path d="M16 16 27.6 11.2" strokeWidth="1.8" {...draw(0.6)} />
      <circle cx="16" cy="16" r="2.6" fill="#20c9df" stroke="none" />
      <circle cx="27.6" cy="11.2" r="2.6" fill="#20c9df" stroke="none" className="breathe" />
    </svg>
  );
}
