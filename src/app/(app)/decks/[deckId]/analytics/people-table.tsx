"use client";

import { Fragment, useState } from "react";
import { LocalTime } from "@/components/local-time";
import type { Person } from "@/db/analytics";
import { formatDuration } from "@/lib/analytics-format";
import { Cell, DetailRow, NameCell, Row, Table } from "./analytics-table";
import { CommentMark } from "./comment-mark";
import { SeenRing } from "./seen-ring";
import { type Picture, SlideBars } from "./slide-bars";

const HEADERS = ["Person", "Seen", "Visits", "Time", "Last seen"];

export function PeopleTable({
  deckId,
  people,
  picture,
}: {
  deckId: string;
  people: Person[];
  picture: Picture;
}) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Table headers={HEADERS}>
      {people.map((p) => {
        const isOpen = open === p.key;
        return (
          <Fragment key={p.key}>
            <Row
              open={isOpen}
              team={p.team}
              onToggle={() => setOpen(isOpen ? null : p.key)}
            >
              <NameCell
                label={p.label}
                open={isOpen}
                isNew={p.isNew}
                team={p.team}
                downloaded={p.downloaded}
              />
              <Cell>{!p.team && <SeenRing seen={p.seen} />}</Cell>
              <Cell mono>
                {p.visits}
                <CommentMark count={p.comments} />
              </Cell>
              <Cell mono>{formatDuration(p.totalMs)}</Cell>
              <Cell mono>
                <LocalTime date={p.lastSeen} />
              </Cell>
            </Row>
            <DetailRow open={isOpen} columns={HEADERS.length}>
              <SlideBars
                deckId={deckId}
                scope={{ person: p.key }}
                picture={picture}
              />
            </DetailRow>
          </Fragment>
        );
      })}
    </Table>
  );
}
