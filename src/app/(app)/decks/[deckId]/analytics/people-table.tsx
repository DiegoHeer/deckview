"use client";

import { Fragment, useState } from "react";
import { LocalTime } from "@/components/local-time";
import type { Person } from "@/db/analytics";
import { formatDuration } from "@/lib/analytics-format";
import { SeenRing } from "./seen-ring";
import { SlideBars } from "./slide-bars";

const COLUMNS = 5;

export function PeopleTable({
  deckId,
  people,
}: {
  deckId: string;
  people: Person[];
}) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <table className="w-full border-collapse text-[13px]">
      <thead>
        <tr className="text-left text-xs text-mu">
          <th className="border-b border-bd p-2 font-medium">Person</th>
          <th className="border-b border-bd p-2 font-medium">Seen</th>
          <th className="border-b border-bd p-2 font-medium">Visits</th>
          <th className="border-b border-bd p-2 font-medium">Time</th>
          <th className="border-b border-bd p-2 font-medium">Last seen</th>
        </tr>
      </thead>
      <tbody>
        {people.map((p) => {
          const isOpen = open === p.key;
          return (
            <Fragment key={p.key}>
              <tr
                className={`${isOpen ? "bg-sf2" : ""} ${p.team ? "text-mu" : ""}`}
              >
                <td className="border-b border-bd p-2">
                  <button
                    type="button"
                    className="flex items-center gap-1.5 text-left"
                    aria-expanded={isOpen}
                    onClick={() => setOpen(isOpen ? null : p.key)}
                  >
                    <span aria-hidden>{isOpen ? "▾" : "▸"}</span>
                    {p.label}
                    {p.isNew && (
                      <span className="chip bg-ac text-white">new</span>
                    )}
                    {p.team && (
                      <span className="chip bg-warns text-warn">team</span>
                    )}
                  </button>
                </td>
                <td className="border-b border-bd p-2">
                  {!p.team && <SeenRing seen={p.seen} />}
                </td>
                <td className="border-b border-bd p-2 font-mono">{p.visits}</td>
                <td className="border-b border-bd p-2 font-mono">
                  {formatDuration(p.totalMs)}
                </td>
                <td className="border-b border-bd p-2 font-mono">
                  <LocalTime date={p.lastSeen} />
                </td>
              </tr>
              {isOpen && (
                <tr>
                  <td colSpan={COLUMNS} className="border-b border-bd p-3">
                    <SlideBars deckId={deckId} scope={{ person: p.key }} />
                  </td>
                </tr>
              )}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}
