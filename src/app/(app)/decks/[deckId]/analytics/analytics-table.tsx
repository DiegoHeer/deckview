"use client";

import type { ReactNode } from "react";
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

export function Row({
  open,
  team,
  children,
}: {
  open: boolean;
  team: boolean;
  children: ReactNode;
}) {
  return (
    <tr className={`${open ? "bg-sf2" : ""} ${team ? "text-mu" : ""}`}>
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

// The first cell: opens the row and carries the chips.
export function NameCell({
  label,
  open,
  onToggle,
  isNew,
  team,
  downloaded,
}: {
  label: string;
  open: boolean;
  onToggle: () => void;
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
        onClick={onToggle}
      >
        <span aria-hidden>{open ? "▾" : "▸"}</span>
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

export function DetailRow({
  columns,
  children,
}: {
  columns: number;
  children: ReactNode;
}) {
  return (
    <tr>
      <td colSpan={columns} className="border-b border-bd p-3">
        {children}
      </td>
    </tr>
  );
}
