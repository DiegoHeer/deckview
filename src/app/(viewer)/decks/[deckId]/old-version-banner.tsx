"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useNotify } from "@/components/toast";
import { oldVersionText } from "@/lib/viewer-messages";
import { restoreVersionAction } from "./actions";
import type { ViewerData } from "./load";

export function OldVersionBanner({ data }: { data: ViewerData }) {
  const router = useRouter();
  const notify = useNotify();
  const [pending, startTransition] = useTransition();
  const { deckId, shown, current, access } = data;
  if (shown === current) return null;

  const restore = () =>
    startTransition(async () => {
      const result = await restoreVersionAction(deckId, shown);
      if (!result.ok) {
        notify(result.error, true);
        return;
      }
      notify(result.message);
      router.push(`/decks/${deckId}`);
    });

  return (
    <div className="vbanner">
      <span className="vdot" aria-hidden="true" />
      <span>{oldVersionText(shown, current)}</span>
      <span>
        {access === "owner" && (
          <>
            <button type="button" disabled={pending} onClick={restore}>
              Make current
            </button>
            {" · "}
          </>
        )}
        <button type="button" onClick={() => router.push(`/decks/${deckId}`)}>
          Back to v{current}
        </button>
      </span>
    </div>
  );
}
