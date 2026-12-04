"use client";

import { useCallback, useEffect, useState } from "react";

type Toast = { message: string; bad: boolean; id: number };

export function useToast() {
  const [toast, setToast] = useState<Toast | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  const show = useCallback((message: string, bad = false) => {
    setToast({ message, bad, id: Date.now() });
  }, []);

  // The live region stays mounted so screen readers announce each new message.
  const node = (
    <div
      role="status"
      className="pointer-events-none fixed bottom-6 left-1/2 z-50 max-w-[calc(100vw-32px)] -translate-x-1/2"
    >
      {toast && (
        <div
          key={toast.id}
          className={`rounded-lg px-3.5 py-2.5 text-sm shadow-pop ${
            toast.bad ? "bg-bad text-white" : "bg-ink text-bg"
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );

  return { show, node };
}
