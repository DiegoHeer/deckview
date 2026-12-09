"use client";

import { type ReactNode, useState } from "react";
import { Icon } from "@/components/icon";

const CELL = "border-b border-bd p-2";

export function Table({
  headers,
  children,
}: {
  headers: string[];
  children: ReactNode;
}) {
  return (
    <table className="w-full border-collapse text-[13px]">
      <thead>
        <tr className="text-left text-xs text-mu">
          {headers.map((h) => (
            <th key={h} className={`${CELL} font-medium`}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}

// The whole row opens on a click; the name button inside gives keyboard access.
export function Row({
  open,
  team,
  onToggle,
  children,
}: {
  open: boolean;
  team: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <tr
      onClick={onToggle}
      className={`cursor-pointer transition-colors hover:bg-sf2 ${open ? "bg-sf2" : ""} ${team ? "text-mu" : ""}`}
    >
      {children}
    </tr>
  );
}

export function Cell({
  mono = false,
  children,
}: {
  mono?: boolean;
  children?: ReactNode;
}) {
  return <td className={`${CELL} ${mono ? "font-mono" : ""}`}>{children}</td>;
}

// The first cell: carries the chips. Its button's click bubbles up to the row.
export function NameCell({
  label,
  open,
  isNew,
  team,
  downloaded,
}: {
  label: string;
  open: boolean;
  isNew: boolean;
  team: boolean;
  downloaded: boolean;
}) {
  return (
    <td className={CELL}>
      <button
        type="button"
        className="flex items-center gap-1.5 text-left"
        aria-expanded={open}
      >
        <span
          aria-hidden
          className={`inline-block transition-transform duration-200 motion-reduce:transition-none ${open ? "rotate-90" : ""}`}
        >
          ▸
        </span>
        {label}
        {isNew && <span className="chip bg-ac text-white">new</span>}
        {team && <span className="chip bg-warns text-warn">team</span>}
        {downloaded && (
          <span title="Downloaded" className="text-mu">
            <Icon name="dl" size={14} />
            <span className="sr-only">Downloaded</span>
          </span>
        )}
      </button>
    </td>
  );
}

// Mounts its content on the first open, then keeps it so the row can slide shut.
export function DetailRow({
  open,
  columns,
  children,
}: {
  open: boolean;
  columns: number;
  children: ReactNode;
}) {
  const [opened, setOpened] = useState(open);
  if (open && !opened) setOpened(true);
  return (
    <tr>
      <td
        colSpan={columns}
        className={`p-0 ${open ? "border-b border-bd" : ""}`}
      >
        <div
          inert={!open}
          className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
        >
          <div className="overflow-hidden">
            {opened && <div className="p-3">{children}</div>}
          </div>
        </div>
      </td>
    </tr>
  );
}
