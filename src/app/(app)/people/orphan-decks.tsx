"use client";

import { useState, useTransition } from "react";
import { useNotify } from "@/components/toast";
import type { OrphanDeck } from "@/db/decks";
import type { Person } from "@/db/people";
import { deleteConfirmText } from "@/lib/deck-messages";
import { formatWhen } from "@/lib/format";
import type { ActionResult } from "@/lib/people-messages";
import { deleteOrphan, giveOrphan } from "./actions";

export function OrphanDecks({
  decks,
  people,
}: {
  decks: OrphanDeck[];
  people: Person[];
}) {
  if (decks.length === 0) return null;
  return (
    <section className="flex flex-col gap-2" aria-labelledby="orphans-title">
      <h3 id="orphans-title" className="text-base font-semibold">
        Decks without an owner
      </h3>
      <p className="text-[13px] text-mu">
        Their owner was removed. Give each deck to someone, or delete it.
      </p>
      <div className="rounded-lg border border-bd">
        {decks.map((deck) => (
          <OrphanRow key={deck.id} deck={deck} people={people} />
        ))}
      </div>
    </section>
  );
}

function OrphanRow({ deck, people }: { deck: OrphanDeck; people: Person[] }) {
  const [heir, setHeir] = useState(people[0]?.id ?? "");
  const [pending, startTransition] = useTransition();
  const notify = useNotify();

  function run(action: () => Promise<ActionResult>) {
    startTransition(async () => {
      const result = await action();
      if (result.ok) notify(result.message);
      else notify(result.error, true);
    });
  }

  return (
    <div
      data-orphan
      className="flex flex-wrap items-center gap-2.5 px-3.5 py-2.5 [&+&]:border-t [&+&]:border-bd"
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium">{deck.title}</span>
        <span className="font-mono text-xs text-mu">
          {deck.kind.toUpperCase()} · v{deck.version} ·{" "}
          <span suppressHydrationWarning>
            {formatWhen(deck.updatedAt, new Date())}
          </span>
        </span>
      </span>
      <select
        className="inp w-auto max-w-[220px] text-sm"
        aria-label={`Give ${deck.title} to`}
        value={heir}
        onChange={(e) => setHeir(e.target.value)}
      >
        {people.map((person) => (
          <option key={person.id} value={person.id}>
            {person.name || person.email}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="btn btn-secondary"
        disabled={pending || !heir}
        onClick={() => run(() => giveOrphan(deck.id, heir))}
      >
        Give
      </button>
      <button
        type="button"
        className="btn btn-ghost text-bad"
        disabled={pending}
        onClick={() => {
          if (confirm(deleteConfirmText(deck.title))) {
            run(() => deleteOrphan(deck.id));
          }
        }}
      >
        Delete
      </button>
    </div>
  );
}
