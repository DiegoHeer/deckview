"use client";

import Link from "next/link";
import { Icon } from "@/components/icon";
import { usePopupMenu } from "@/components/use-popup-menu";
import { deckSubtitle } from "@/lib/viewer-messages";
import type { ViewerData } from "./load";
import { OldVersionBanner } from "./old-version-banner";
import { VersionMenu } from "./version-menu";

export function Viewer({ data }: { data: ViewerData }) {
  const menu = usePopupMenu();
  const download = `/api/decks/${data.deckId}/versions/${data.shown}/download`;

  return (
    <div className="vroot">
      <header className="vbar">
        <Link
          href="/"
          className="ib"
          aria-label="Back to workspace"
          title="Back to your workspace"
        >
          <Icon name="back" />
        </Link>
        <span className="vtitle">
          <b>{data.title}</b>
          <small>{deckSubtitle(data.kind, data.access, data.ownerName)}</small>
        </span>
        <VersionMenu data={data} menu={menu} />
        <a
          href={download}
          className="ib hide-sm"
          aria-label="Download"
          title="Download this version"
        >
          <Icon name="dl" />
        </a>
      </header>
      <OldVersionBanner data={data} />
      <div className="stagewrap">
        <div className="stage">
          {data.src ? (
            <iframe
              key={data.src}
              src={data.src}
              title={data.title}
              sandbox="allow-scripts allow-popups allow-forms"
              referrerPolicy="no-referrer"
            />
          ) : (
            <PptxNote download={download} />
          )}
        </div>
      </div>
    </div>
  );
}

function PptxNote({ download }: { download: string }) {
  return (
    <div className="stage-note">
      <p>
        PowerPoint slides come in a later update. Download the file to view it.
      </p>
      <a href={download} className="btn btn-primary">
        Download
      </a>
    </div>
  );
}
