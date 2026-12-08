"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/logo";
import type { WorkspaceDeck } from "@/db/decks";
import { typesText } from "@/lib/formats/registry";
import {
  firstTab,
  type WorkspaceTab as Tab,
  tabAfterDecksChange,
} from "@/lib/workspace-tab";
import { DeckCard } from "./deck-card";
import { ThumbnailMaker } from "./thumbnail-maker";

type Sort = "updated" | "name";

export function Workspace({
  mine,
  shared,
}: {
  mine: WorkspaceDeck[];
  shared: WorkspaceDeck[];
}) {
  const [tab, setTab] = useState<Tab>(() =>
    firstTab(mine.length, shared.length),
  );
  const [mineCount, setMineCount] = useState(mine.length);
  if (mine.length !== mineCount) {
    setTab(tabAfterDecksChange(tab, mineCount, mine.length));
    setMineCount(mine.length);
  }
  const [sort, setSort] = useState<Sort>("updated");
  const query = useSearchParams().get("q") ?? "";
  const decks = visibleDecks(tab === "mine" ? mine : shared, query, sort);

  return (
    <>
      <ThumbnailMaker decks={[...mine, ...shared]} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="tabs" role="tablist" aria-label="Decks">
          <TabButton
            tab="mine"
            current={tab}
            onSelect={setTab}
            count={mine.length}
          >
            Private and shared by me
          </TabButton>
          <TabButton
            tab="shared"
            current={tab}
            onSelect={setTab}
            count={shared.length}
          >
            Shared with me
          </TabButton>
        </div>
        <fieldset className="seg" aria-label="Sort">
          <SortButton
            sort="updated"
            current={sort}
            onSelect={setSort}
            title="Newest changes first"
          >
            Last updated
          </SortButton>
          <SortButton
            sort="name"
            current={sort}
            onSelect={setSort}
            title="A to Z"
          >
            Name
          </SortButton>
        </fieldset>
      </div>
      {decks.length > 0 ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,230px),1fr))] gap-3.5">
          {decks.map((deck) => (
            <DeckCard key={deck.id} deck={deck} />
          ))}
        </div>
      ) : (
        <Empty tab={tab} query={query} />
      )}
      <p className="text-[13px] text-mu">
        Tip: drag a file from your computer onto the page to add a deck, or onto
        a card to add a new version. Max 25 MB.
      </p>
    </>
  );
}

function visibleDecks(
  decks: WorkspaceDeck[],
  query: string,
  sort: Sort,
): WorkspaceDeck[] {
  const needle = query.trim().toLowerCase();
  const found = decks.filter((deck) =>
    deck.title.toLowerCase().includes(needle),
  );
  return sort === "name"
    ? [...found].sort((a, b) => a.title.localeCompare(b.title))
    : found;
}

function TabButton({
  tab,
  current,
  onSelect,
  count,
  children,
}: {
  tab: Tab;
  current: Tab;
  onSelect: (tab: Tab) => void;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={tab === current}
      onClick={() => onSelect(tab)}
    >
      {children} <span className="font-mono text-xs text-mu">{count}</span>
    </button>
  );
}

function SortButton({
  sort,
  current,
  onSelect,
  title,
  children,
}: {
  sort: Sort;
  current: Sort;
  onSelect: (sort: Sort) => void;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={sort === current}
      title={title}
      onClick={() => onSelect(sort)}
    >
      {children}
    </button>
  );
}

function Empty({ tab, query }: { tab: Tab; query: string }) {
  return (
    <div className="flex flex-col items-center gap-1.5 rounded-lg border-[1.5px] border-dashed border-bd2 px-4 py-12 text-center">
      <Logo size={32} />
      <b className="font-medium">
        {query ? `No decks match “${query}”` : "Nothing here yet"}
      </b>
      <small className="max-w-[40ch] text-[13px] text-mu">
        {tab === "mine"
          ? `Drop an ${typesText()} file anywhere on this page, or use Upload deck.`
          : "When someone shares a deck with you, it shows up here."}
      </small>
    </div>
  );
}
