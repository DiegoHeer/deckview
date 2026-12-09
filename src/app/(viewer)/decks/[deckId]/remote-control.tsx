"use client";

import { useEffect, useRef } from "react";
import { Icon } from "@/components/icon";
import { usePopupMenu } from "@/components/use-popup-menu";
import type { PairQr } from "@/lib/remote/pair-qr";
import type { Remote } from "./use-remote";

export function RemoteControl({ remote }: { remote: Remote }) {
  const menu = usePopupMenu();
  const { status, qr } = remote;

  return (
    <>
      {status === "on" ? (
        <div ref={menu.root} className="relative">
          <button
            ref={menu.trigger}
            type="button"
            className="chip chip-cur cursor-pointer"
            aria-haspopup="menu"
            aria-expanded={menu.open}
            data-tip="Your phone drives the slides"
            onClick={() => menu.setOpen(!menu.open)}
          >
            <Icon name="phone" size={14} />
            Remote on
          </button>
          {menu.open && (
            <div className="vpop" role="menu" aria-label="Remote">
              <button
                type="button"
                role="menuitem"
                className="vver"
                onClick={() => {
                  menu.setOpen(false);
                  remote.pairAnother();
                }}
              >
                Pair another phone
              </button>
              <button
                type="button"
                role="menuitem"
                className="vver"
                onClick={() => {
                  menu.setOpen(false);
                  remote.end();
                }}
              >
                End remote
              </button>
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          className="ib hide-sm"
          aria-label="Remote"
          data-tip="Use your phone as a remote"
          data-k="R"
          disabled={status === "pairing"}
          onClick={remote.start}
        >
          <Icon name="phone" />
        </button>
      )}
      {qr && <PairDialog qr={qr} onClose={remote.closeQr} />}
    </>
  );
}

function PairDialog({ qr, onClose }: { qr: PairQr; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="pair-title"
      // The idle full-screen bar turns pointer events off; the dialog sits in it.
      className="pointer-events-auto cursor-auto m-auto w-[min(360px,calc(100vw-32px))] rounded-[10px] border border-bd bg-bg text-ink shadow-pop backdrop:bg-black/40"
    >
      <header className="flex items-center justify-between gap-3 border-b border-bd px-5 py-4">
        <h2 id="pair-title" className="text-lg font-semibold">
          Scan with your phone
        </h2>
        <button
          type="button"
          className="ib border-transparent"
          aria-label="Close"
          data-tip="Close"
          data-k="Esc"
          onClick={onClose}
        >
          <Icon name="x" />
        </button>
      </header>
      <div className="flex flex-col items-center gap-3 px-5 py-4 text-center">
        {/* Our own server drew this SVG from the pair URL; it holds no deck content. */}
        <div
          className="w-56 rounded-md bg-white p-3 text-black"
          // biome-ignore lint/security/noDangerouslySetInnerHtml: SVG from our own QR route
          dangerouslySetInnerHTML={{ __html: qr.qrSvg }}
        />
        <p className="text-[13px] text-mu">
          Sign in on your phone if it asks. The code works once.
        </p>
        <p className="break-all font-mono text-xs text-mu">{qr.pairUrl}</p>
      </div>
    </dialog>
  );
}
