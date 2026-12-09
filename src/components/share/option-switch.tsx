"use client";

type SwitchProps = {
  label: React.ReactNode;
  hint: string;
  on: boolean;
  disabled: boolean;
  onChange: (on: boolean) => void;
};

export function Switch({
  children,
  ...props
}: SwitchProps & { children?: React.ReactNode }) {
  return (
    <div className="border-b border-bd last:border-b-0">
      <SwitchButton {...props} />
      {children}
    </div>
  );
}

export function SwitchButton({
  label,
  hint,
  on,
  disabled,
  onChange,
  nested = false,
}: SwitchProps & { nested?: boolean }) {
  const rowClass = nested
    ? "pt-0 pb-2.5 pl-4 disabled:cursor-not-allowed disabled:[&>.tg]:opacity-45"
    : "py-2.5";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      className={`flex w-full cursor-pointer items-center justify-between gap-3 text-left ${rowClass}`}
      onClick={() => onChange(!on)}
    >
      <span
        className={`flex flex-col ${nested ? "border-l-2 border-bd pl-3" : ""}`}
      >
        <b className="text-sm font-medium">{label}</b>
        <small className="text-[13px] text-mu">{hint}</small>
      </span>
      <span className="tg" aria-hidden="true" />
    </button>
  );
}
