import { useId } from "react";

// "Lift, tight": three stacked cards. Colours come from the --lg*/--lf* tokens.
export function Logo({ size }: { size: number }) {
  const gradient = useId();
  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      aria-hidden="true"
      className="flex-none overflow-visible"
    >
      <defs>
        <linearGradient id={gradient} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" style={{ stopColor: "var(--lf0)" }} />
          <stop offset=".55" style={{ stopColor: "var(--lf1)" }} />
          <stop offset="1" style={{ stopColor: "var(--lf2)" }} />
        </linearGradient>
      </defs>
      <rect
        x="9"
        y="8.5"
        width="14"
        height="10"
        rx="2.4"
        style={{ fill: "var(--lg1)" }}
      />
      <rect
        x="6.5"
        y="10.8"
        width="19"
        height="12"
        rx="2.7"
        style={{ fill: "var(--lg2)" }}
      />
      <rect
        x="4"
        y="13"
        width="24"
        height="14"
        rx="3"
        fill={`url(#${gradient})`}
      />
    </svg>
  );
}
