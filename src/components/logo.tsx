import { useId } from "react";

// "Lift, tight": three stacked cards. Colours come from the --lg*/--lf* tokens.
export function Logo({
  size,
  loading = false,
}: {
  size: number;
  loading?: boolean;
}) {
  const gradient = useId();
  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      aria-hidden="true"
      className={`flex-none overflow-visible${loading ? " logo-loading" : ""}`}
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
        className="lg-back"
        style={{ fill: "var(--lg1)" }}
      />
      <rect
        x="6.5"
        y="10.8"
        width="19"
        height="12"
        rx="2.7"
        className="lg-mid"
        style={{ fill: "var(--lg2)" }}
      />
      <rect
        x="4"
        y="13"
        width="24"
        height="14"
        rx="3"
        className="lg-front"
        fill={`url(#${gradient})`}
      />
    </svg>
  );
}
