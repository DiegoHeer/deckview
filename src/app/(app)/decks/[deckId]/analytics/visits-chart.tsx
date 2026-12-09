"use client";

import { useEffect, useState } from "react";
import { bucketByDay, type DayBucket } from "@/lib/analytics-format";

const DAY_LABEL: Intl.DateTimeFormatOptions = {
  day: "numeric",
  month: "short",
};

// Days are the viewer's local days, so the chart is drawn in the browser.
export function VisitsChart({
  times,
  days,
}: {
  times: { at: Date; team: boolean }[];
  days: number;
}) {
  const [buckets, setBuckets] = useState<DayBucket[] | null>(null);
  useEffect(
    () => setBuckets(bucketByDay(times, days, new Date())),
    [times, days],
  );
  const most = Math.max(1, ...(buckets ?? []).map((b) => b.customer + b.team));

  return (
    <section className="flex flex-col gap-1.5">
      <h2 className="text-xs uppercase tracking-wider text-mu">
        Visits per day · last {days} days
      </h2>
      <div
        className="grid h-[110px] items-end gap-1.5 border-b border-bd pb-[3px]"
        style={{ gridTemplateColumns: `repeat(${days}, 1fr)` }}
      >
        {buckets?.map((b) => (
          <div
            key={b.day.toISOString()}
            className="flex flex-col justify-end"
            style={{ height: `${((b.customer + b.team) / most) * 100}%` }}
            title={`${b.day.toLocaleDateString(undefined, DAY_LABEL)}: ${b.customer} visits${b.team ? `, ${b.team} team` : ""}`}
          >
            <i className="block bg-ac" style={{ flexGrow: b.customer }} />
            <i className="block bg-bd2" style={{ flexGrow: b.team }} />
          </div>
        ))}
      </div>
      <div className="flex justify-between text-[11px] text-mu">
        <span>{buckets?.[0].day.toLocaleDateString(undefined, DAY_LABEL)}</span>
        <span>today</span>
      </div>
      <p className="text-[13px] text-mu">
        Grey = team visits (left out of the numbers).
      </p>
    </section>
  );
}
