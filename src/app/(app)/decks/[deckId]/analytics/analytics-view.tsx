"use client";

import { useState } from "react";
import { TabList, useTabs } from "@/components/tabs";
import type { deckSummary, Person } from "@/db/analytics";
import { formatDuration } from "@/lib/analytics-format";
import { PeopleTable } from "./people-table";
import { VisitsChart } from "./visits-chart";

type Tab = "people";

export function AnalyticsView({
  deckId,
  summary,
  times,
  people,
  days,
}: {
  deckId: string;
  summary: ReturnType<typeof deckSummary>;
  times: { at: Date; team: boolean }[];
  people: Person[];
  days: number;
}) {
  const [tab, setTab] = useState<Tab>("people");
  const tabs = useTabs(tab);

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
        <button
          type="button"
          {...tabs.tab("people")}
          onClick={() => setTab("people")}
        >
          People
        </button>
      </TabList>
      <div {...tabs.panel}>
        <PeopleTable deckId={deckId} people={people} />
      </div>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col-reverse rounded-lg border border-bd px-3 py-2">
      <dt className="text-xs text-mu">{label}</dt>
      <dd className="font-semibold text-lg">{value}</dd>
    </div>
  );
}
