"use client";

import { useEffect, useState } from "react";
import { PhoneRemote } from "./phone-remote";

type Paired = { roomId: string; phoneKey: string; title: string };
type Claim = Paired | "used" | null;

// One request per code at a time: a second effect run (React strict mode)
// must not claim again without the key and see "code used".
const inFlight = new Map<string, Promise<Paired | null>>();

export function PairPhone({ code }: { code: string }) {
  const [claim, setClaim] = useState<Claim>(null);

  useEffect(() => {
    let live = true;
    claimOnce(code).then((paired) => {
      if (live) setClaim(paired ?? "used");
    });
    return () => {
      live = false;
    };
  }, [code]);

  if (claim === null) {
    return <main className="m-auto p-6 text-mu">Connecting…</main>;
  }
  if (claim === "used") return <CodeUsed />;
  return (
    <PhoneRemote
      roomId={claim.roomId}
      phoneKey={claim.phoneKey}
      title={claim.title}
    />
  );
}

function claimOnce(code: string): Promise<Paired | null> {
  let pending = inFlight.get(code);
  if (!pending) {
    pending = claimCode(code).finally(() => inFlight.delete(code));
    inFlight.set(code, pending);
  }
  return pending;
}

async function claimCode(code: string): Promise<Paired | null> {
  const storageKey = `dv-remote:${code}`;
  const key = readStored(storageKey);
  try {
    const response = await fetch("/api/remote/claim", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(key ? { code, key } : { code }),
    });
    if (!response.ok) return null;
    const paired = (await response.json()) as Paired;
    store(storageKey, paired.phoneKey);
    return paired;
  } catch {
    return null;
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
