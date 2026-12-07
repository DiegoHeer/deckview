"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNotify } from "@/components/toast";
import { formatMb } from "@/lib/format";
import { ACCEPT } from "@/lib/formats/registry";
import { checkFile, sendUpload } from "@/lib/upload/client";
import { DropOverlay } from "./drop-overlay";

export type UploadTarget = {
  deckId: string;
  title: string;
  nextVersion: number;
};

type Progress = { name: string; loaded: number; total: number };

const FALLBACK_ERROR = "Upload failed. Try again.";

type UploadApi = {
  pick: (target?: UploadTarget) => void;
  upload: (files: File[], target?: UploadTarget) => void;
  busy: boolean;
  dropDeckId: string | null;
};

const UploadContext = createContext<UploadApi | null>(null);

export function useUpload(): UploadApi {
  const api = useContext(UploadContext);
  if (!api) throw new Error("useUpload needs an UploadProvider");
  return api;
}

export function UploadProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const show = useNotify();
  const input = useRef<HTMLInputElement>(null);
  const pickTarget = useRef<UploadTarget | undefined>(undefined);
  const queue = useRef(Promise.resolve());
  const [progress, setProgress] = useState<Progress | null>(null);
  const [dropDeckId, setDropDeckId] = useState<string | null>(null);

  const uploadOne = useCallback(
    async (file: File, target?: UploadTarget) => {
      const problem = checkFile(file);
      if (problem) return show(problem, true);
      setProgress({ name: file.name, loaded: 0, total: file.size });
      const result = await sendUpload(file, target?.deckId, (loaded, total) =>
        setProgress({ name: file.name, loaded, total }),
      );
      setProgress(null);
      if (!result.ok) return show(result.message, true);
      show(
        target
          ? `v${result.version} of “${result.title}” uploaded`
          : `“${result.title}” uploaded`,
      );
      if (pathname === "/") router.refresh();
      else router.push("/");
    },
    [pathname, router, show],
  );

  // One file at a time, in the order they were dropped or picked.
  const upload = useCallback(
    (files: File[], target?: UploadTarget) => {
      queue.current = queue.current.then(async () => {
        for (const file of files) {
          // A crash in one upload must not stop the files after it.
          await uploadOne(file, target).catch(() => {
            setProgress(null);
            show(FALLBACK_ERROR, true);
          });
        }
      });
    },
    [uploadOne, show],
  );

  const pick = useCallback((target?: UploadTarget) => {
    pickTarget.current = target;
    input.current?.click();
  }, []);

  const api = useMemo(
    () => ({ pick, upload, busy: progress !== null, dropDeckId }),
    [pick, upload, progress, dropDeckId],
  );

  return (
    <UploadContext value={api}>
      {children}
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        multiple
        hidden
        aria-label="Choose a deck file"
        onChange={(e) => {
          upload(Array.from(e.target.files ?? []), pickTarget.current);
          e.target.value = "";
        }}
      />
      <DropOverlay
        enabled={pathname === "/"}
        onDrop={upload}
        onHoverDeck={setDropDeckId}
      />
      {progress && <ProgressPanel progress={progress} />}
    </UploadContext>
  );
}

function ProgressPanel({ progress }: { progress: Progress }) {
  const percent = Math.round((progress.loaded / progress.total) * 100) || 0;
  return (
    <div className="fixed right-4 bottom-4 z-40 flex w-[min(340px,calc(100vw-32px))] flex-col gap-2 rounded-lg border-[1.5px] border-dashed border-bd2 bg-bg p-4 shadow-pop">
      <b className="truncate text-sm font-medium">
        Uploading “{progress.name}”
      </b>
      <div
        className="prog"
        role="progressbar"
        aria-label={`Uploading ${progress.name}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <i style={{ width: `${percent}%` }} />
      </div>
      <small className="font-mono text-xs text-mu">
        {formatMb(progress.loaded)} of {formatMb(progress.total)} MB
      </small>
    </div>
  );
}
