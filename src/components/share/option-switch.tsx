"use client";

export function Switch({
  label,
  hint,
  on,
  disabled,
  onChange,
  children,
}: {
  label: string;
  hint: string;
  on: boolean;
  disabled: boolean;
  onChange: (on: boolean) => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="border-b border-bd last:border-b-0">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        disabled={disabled}
        className="flex w-full cursor-pointer items-center justify-between gap-3 py-2.5 text-left"
        onClick={() => onChange(!on)}
      >
        <span className="flex flex-col">
          <b className="text-sm font-medium">{label}</b>
          <small className="text-[13px] text-mu">{hint}</small>
        </span>
        <span className="tg" aria-hidden="true" />
      </button>
      {children}
    </div>
  );
}
