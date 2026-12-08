"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { Icon } from "./icon";

type Toast = { message: string; bad: boolean; id: number };
type Notify = (message: string, bad?: boolean) => void;

const ToastContext = createContext<Notify | null>(null);

// One toast for all signed-in pages, so there is one live region per page.
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  const notify = useCallback<Notify>((message, bad = false) => {
    setToast({ message, bad, id: Date.now() });
  }, []);

  return (
    <ToastContext value={notify}>
      {children}
      {/* The live region stays mounted so screen readers announce each new message. */}
      <div
        role="status"
        className="pointer-events-none fixed bottom-6 left-1/2 z-50 max-w-[calc(100vw-32px)] -translate-x-1/2"
      >
        {toast && (
          <div
            key={toast.id}
            className={`flex items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-sm shadow-pop ${
              toast.bad ? "bg-bad text-white" : "bg-ink text-bg"
            }`}
          >
            <Icon name={toast.bad ? "x" : "check"} />
            {toast.message}
          </div>
        )}
      </div>
    </ToastContext>
  );
}

export function useNotify(): Notify {
  const notify = useContext(ToastContext);
  if (!notify) throw new Error("useNotify needs a ToastProvider");
  return notify;
}
