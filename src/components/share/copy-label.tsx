import type { ReactNode } from "react";
import { Icon } from "@/components/icon";

export function CopyLabel({
  copied,
  children,
}: {
  copied: boolean;
  children: ReactNode;
}) {
  return (
    <span aria-live="polite" className="inline-flex items-center gap-1.5">
      {copied ? (
        <>
          <Icon name="check" size={14} />
          Copied
        </>
      ) : (
        children
      )}
    </span>
  );
}
