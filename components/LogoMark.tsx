import { useId } from "react";

// The Reelpick mark from the Claude Design logo canvas: a film reel with one hole picked out
// in pink. "simple" (three big holes) is for 32px and below; "full" (six holes) from 48px up.
const FULL_HOLES: [number, number][] = [
  [60, 29],
  [86.85, 44.5],
  [86.85, 75.5],
  [60, 91],
  [33.15, 75.5],
  [33.15, 44.5],
];
const SIMPLE_HOLES: [number, number][] = [
  [60, 30],
  [86, 75],
  [34, 75],
];

export function LogoMark({ size = 32, variant = size <= 32 ? "simple" : "full", className = "" }: { size?: number; variant?: "simple" | "full"; className?: string }) {
  // Several marks can be on one page; each needs its own mask id.
  const mask = `reel-${useId().replace(/:/g, "")}`;
  const simple = variant === "simple";
  const holes = simple ? SIMPLE_HOLES : FULL_HOLES;
  const holeR = simple ? 17 : 11.5;
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true" className={className}>
      <defs>
        <mask id={mask}>
          <rect width="120" height="120" fill="#fff" />
          {!simple && <circle cx="60" cy="60" r="8" fill="#000" />}
          {holes.map(([cx, cy]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={holeR} fill="#000" />
          ))}
        </mask>
      </defs>
      <circle cx="60" cy="60" r="56" fill="var(--accent)" mask={`url(#${mask})`} />
      <circle cx={holes[0][0]} cy={holes[0][1]} r={simple ? 13 : 8.5} fill="var(--hot)" />
    </svg>
  );
}
