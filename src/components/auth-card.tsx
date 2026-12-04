import type { ReactNode } from "react";

export function AuthCard({
  children,
  centered = false,
}: {
  children: ReactNode;
  centered?: boolean;
}) {
  return (
    <main className="grid flex-1 place-items-center bg-sf px-4 py-6">
      <div className={`card ${centered ? "items-center text-center" : ""}`}>
        {children}
      </div>
    </main>
  );
}

export function Steps({ done }: { done: 1 | 2 }) {
  return (
    <div className="flex gap-1.5" aria-hidden="true">
      {[1, 2].map((n) => (
        <i
          key={n}
          className={`h-1 flex-1 rounded-full ${n <= done ? "bg-ink" : "bg-bd"}`}
        />
      ))}
    </div>
  );
}
