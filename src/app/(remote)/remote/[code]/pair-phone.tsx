"use client";

import { useEffect, useState } from "react";
import { PhoneRemote } from "./phone-remote";

type Paired = { roomId: string; phoneKey: string; title: string };
type Result = Paired | "used" | "offline";

// One request per code at a time: a second effect run (React strict mode)
// must not claim again without the key and see "code used".
const inFlight = new Map<string, Promise<Result>>();

export function PairPhone({ code }: { code: string }) {
  const [claim, setClaim] = useState<Result | null>(null);

  useEffect(() => {
    let live = true;
    claimOnce(code).then((result) => {
      if (live) setClaim(result);
    });
    return () => {
      live = false;
    };
  }, [code]);

  const retry = () => {
    setClaim(null);
    claimOnce(code).then(setClaim);
  };

  if (claim === null) {
    return <main className="m-auto p-6 text-mu">Connecting…</main>;
  }
  if (claim === "used") return <CodeUsed />;
  if (claim === "offline") return <Offline onRetry={retry} />;
  return (
    <PhoneRemote
      roomId={claim.roomId}
      phoneKey={claim.phoneKey}
      title={claim.title}
    />
  );
}

function claimOnce(code: string): Promise<Result> {
  let pending = inFlight.get(code);
  if (!pending) {
    pending = claimCode(code).finally(() => inFlight.delete(code));
    inFlight.set(code, pending);
  }
  return pending;
}

async function claimCode(code: string): Promise<Result> {
  const storageKey = `dv-remote:${code}`;
  const key = readStored(storageKey);
  try {
    const response = await fetch("/api/remote/claim", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(key ? { code, key } : { code }),
    });
    if (response.status === 404) return "used";
    if (!response.ok) return "offline";
    const paired = (await response.json()) as Paired;
    store(storageKey, paired.phoneKey);
    return paired;
  } catch {
    return "offline";
  }
}

function readStored(storageKey: string): string | null {
  try {
    return sessionStorage.getItem(storageKey);
  } catch {
    return null;
  }
}

function store(storageKey: string, value: string): void {
  try {
    sessionStorage.setItem(storageKey, value);
  } catch {
    // No storage: a reload then shows "code used"; pairing again still works.
  }
}

function Offline({ onRetry }: { onRetry: () => void }) {
  return (
    <main className="m-auto flex max-w-sm flex-col items-center gap-3 p-6 text-center">
      <h1 className="text-lg font-semibold">Can't reach DeckView</h1>
      <p className="text-mu">Check the connection of your phone.</p>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-md border border-current px-4 py-2"
      >
        Try again
      </button>
    </main>
  );
}

function CodeUsed() {
  return (
    <main className="m-auto flex max-w-sm flex-col gap-2 p-6 text-center">
      <h1 className="text-lg font-semibold">
        This code is used or has expired
      </h1>
      <p className="text-mu">On the screen, press Remote to get a new code.</p>
    </main>
  );
}
