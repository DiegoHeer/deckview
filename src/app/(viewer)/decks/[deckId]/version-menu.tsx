"use client";

import { useRouter } from "next/navigation";
import { Icon } from "@/components/icon";
import { LocalTime } from "@/components/local-time";
import type { usePopupMenu } from "@/components/use-popup-menu";
import { formatMb } from "@/lib/format";
import { versionLabel } from "@/lib/viewer-messages";
import type { ViewerData } from "./load";

export function versionHref(deckId: string, number: number, current: number) {
  return number === current
    ? `/decks/${deckId}`
    : `/decks/${deckId}?v=${number}`;
}

export function VersionMenu({
  data,
  menu,
}: {
  data: ViewerData;
  menu: ReturnType<typeof usePopupMenu>;
}) {
  const router = useRouter();
  const { deckId, versions, current, shown } = data;

  return (
    <div ref={menu.root}>
      <button
        ref={menu.trigger}
        type="button"
        className="chip chip-cur cursor-pointer"
        aria-haspopup="menu"
        aria-expanded={menu.open}
        title="Switch to an older version"
        onClick={() => menu.setOpen(!menu.open)}
      >
        v{shown} ▾
      </button>
      {menu.open && (
        <div className="vpop" role="menu" aria-label="Versions">
          {versions.map((v) => (
            <button
              key={v.number}
              type="button"
              role="menuitem"
              className="vver"
              onClick={() => {
                menu.setOpen(false);
                router.push(versionHref(deckId, v.number, current));
              }}
            >
              <span className="w-8 flex-none font-mono text-[13px] text-ac">
                v{v.number}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <b className="truncate text-sm font-medium">
                  {versionLabel(v, current)}
                </b>
                <small className="truncate text-xs text-mu">
                  {v.uploaderName ?? "Someone"} ·{" "}
                  <LocalTime date={v.createdAt} /> · {formatMb(v.sizeBytes)} MB
                </small>
              </span>
              {v.number === shown && <Icon name="check" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
