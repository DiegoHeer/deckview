type Gate = { done: Promise<void>; settled: boolean; settle: () => void };

const gates = new Map<string, Gate>();

function newGate(name: string): Gate {
  const gate: Gate = {
    done: Promise.resolve(),
    settled: false,
    settle: () => {},
  };
  gate.done = new Promise<void>((resolve) => {
    gate.settle = () => {
      gate.settled = true;
      resolve();
    };
  });
  gates.set(name, gate);
  return gate;
}

function gateFor(name: string): Gate {
  return gates.get(name) ?? newGate(name);
}

// A new visit call sets new cookies, so a gate that already settled for an
// earlier visit must not let the comments load before it. A gate still
// pending is kept: a waiter may hold it.
export function startVisit(name: string): void {
  if (gates.get(name)?.settled) newGate(name);
}

// The comments hook runs its effects before the tracker, so the next load must
// already meet a pending gate: forget a settled one when its tracker stops.
export function endVisit(name: string): void {
  if (gates.get(name)?.settled) gates.delete(name);
}

export function settleVisit(name: string): void {
  gateFor(name).settle();
}

const MAX_WAIT_MS = 5000;

// A visit call that hangs must not block the comments for good.
export function whenVisitSettled(name: string): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, MAX_WAIT_MS);
  });
  return Promise.race([gateFor(name).done, timeout]).finally(() =>
    clearTimeout(timer),
  );
}

export function resetVisitGates(): void {
  gates.clear();
}
