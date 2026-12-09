type Gate = { done: Promise<void>; settle: () => void };

const gates = new Map<string, Gate>();

function gateFor(name: string): Gate {
  const found = gates.get(name);
  if (found) return found;
  let settle = () => {};
  const done = new Promise<void>((resolve) => {
    settle = resolve;
  });
  const gate = { done, settle };
  gates.set(name, gate);
  return gate;
}

// The visit call sets the cookies that guest comments need. Either side may
// ask first, so the gate is made by whoever comes first.
export function settleVisit(name: string): void {
  gateFor(name).settle();
}

const MAX_WAIT_MS = 5000;

// A visit call that hangs must not block the comments for good.
export function whenVisitSettled(name: string): Promise<void> {
  const timeout = new Promise<void>((resolve) =>
    setTimeout(resolve, MAX_WAIT_MS),
  );
  return Promise.race([gateFor(name).done, timeout]);
}

export function resetVisitGates(): void {
  gates.clear();
}
