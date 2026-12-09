"use client";

import { Fragment, useState } from "react";
import { LocalTime } from "@/components/local-time";
import type { VisitRow } from "@/db/analytics";
import { formatDuration } from "@/lib/analytics-format";
import { browserLabel } from "@/lib/browser-label";
import { Cell, DetailRow, NameCell, Row, Table } from "./analytics-table";
import { CommentMark } from "./comment-mark";
import { SeenRing } from "./seen-ring";
import { type Picture, SlideBars } from "./slide-bars";

const HEADERS = ["Visit", "When", "Seen", "Time", "Version"];

export function VisitsTable({
  deckId,
  visits,
  more,
  picture,
}: {
  deckId: string;
  visits: VisitRow[];
  more: boolean;
  picture: Picture;
}) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      <Table headers={HEADERS}>
        {visits.map((v) => {
          const isOpen = open === v.id;
          return (
            <Fragment key={v.id}>
              <Row
                open={isOpen}
                team={v.team}
                onToggle={() => setOpen(isOpen ? null : v.id)}
              >
                <NameCell
                  label={v.label}
                  open={isOpen}
                  isNew={v.isNew}
                  team={v.team}
                  downloaded={v.downloaded}
                />
                <Cell mono>
                  <LocalTime date={v.at} />
                  <CommentMark count={v.comments} />
                </Cell>
                <Cell>{v.seen && !v.team && <SeenRing seen={v.seen} />}</Cell>
                <Cell mono>{formatDuration(v.totalMs)}</Cell>
                <Cell mono>{v.version === null ? "" : `v${v.version}`}</Cell>
              </Row>
              <DetailRow open={isOpen} columns={HEADERS.length}>
                <VisitDetail deckId={deckId} visit={v} picture={picture} />
              </DetailRow>
            </Fragment>
          );
        })}
      </Table>
      {more && (
        <p className="text-[13px] text-mu">Showing the newest 200 visits.</p>
      )}
    </>
  );
}

function VisitDetail({
  deckId,
  visit,
  picture,
}: {
  deckId: string;
  visit: VisitRow;
  picture: Picture;
}) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-mu">{browserLabel(visit.userAgent)}</p>
      {visit.slideData === "none" ? (
        <p className="text-[13px] text-mu">No slide data for this visit.</p>
      ) : (
        <SlideBars
          deckId={deckId}
          scope={{ visitId: visit.id }}
          picture={picture}
        />
      )}
    </div>
  );
}
