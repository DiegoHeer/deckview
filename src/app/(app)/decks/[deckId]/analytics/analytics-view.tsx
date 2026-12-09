"use client";

import { useState } from "react";
import { TabList, useTabs } from "@/components/tabs";
import type { deckSummary, Person, VisitRow } from "@/db/analytics";
import { formatDuration } from "@/lib/analytics-format";
import { PeopleTable } from "./people-table";
import type { Picture } from "./slide-bars";
import { type PictureSource, SlidePicture } from "./slide-picture";
import { VisitsChart } from "./visits-chart";
import { VisitsTable } from "./visits-table";

type Tab = "people" | "visits";
const TABS: [Tab, string][] = [
  ["people", "People"],
  ["visits", "Visits"],
];

export function AnalyticsView({
  deckId,
  summary,
  times,
  people,
  visits,
  pictures,
  days,
}: {
  deckId: string;
  summary: ReturnType<typeof deckSummary>;
  times: { at: Date; team: boolean }[];
  people: Person[];
  visits: { rows: VisitRow[]; more: boolean };
  pictures: Record<number, PictureSource>;
  days: number;
}) {
  const [tab, setTab] = useState<Tab>("people");
  const tabs = useTabs(tab);
  // Marking the page seen re-renders it with no "new" rows: keep the first.
  const [newPeople] = useState(() => newKeys(people, (p) => p.key));
  const [newVisits] = useState(() => newKeys(visits.rows, (v) => v.id));
  const picture: Picture = (version, index) => {
    const source = pictures[version];
    return source && <SlidePicture source={source} index={index} />;
  };

  if (people.length === 0) {
    return (
      <p className="rounded-lg border border-bd p-6 text-center text-mu">
        No one has opened a public link of this deck yet.
      </p>
    );
  }
  return (
    <>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="visits" value={String(summary.visits)} />
        <Stat label="people" value={String(summary.people)} />
        <Stat label="total time" value={formatDuration(summary.totalMs)} />
        <Stat
          label="avg. deck seen"
          value={
            summary.avgSeen === null
              ? "—"
              : `${Math.round(summary.avgSeen * 100)}%`
          }
        />
      </dl>
      <VisitsChart times={times} days={days} />
      <TabList label="Analytics views">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            {...tabs.tab(id)}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </TabList>
      <div {...tabs.panel}>
        {tab === "people" ? (
          <PeopleTable
            deckId={deckId}
            people={people.map((p) => ({ ...p, isNew: newPeople.has(p.key) }))}
            picture={picture}
          />
        ) : (
          <VisitsTable
            deckId={deckId}
            visits={visits.rows.map((v) => ({
              ...v,
              isNew: newVisits.has(v.id),
            }))}
            more={visits.more}
            picture={picture}
          />
        )}
      </div>
    </>
  );
}

function newKeys<T extends { isNew: boolean }>(
  rows: T[],
  key: (row: T) => string,
): Set<string> {
  return new Set(rows.filter((r) => r.isNew).map(key));
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col-reverse rounded-lg border border-bd px-3 py-2">
      <dt className="text-xs text-mu">{label}</dt>
      <dd className="font-semibold text-lg">{value}</dd>
    </div>
  );
}
