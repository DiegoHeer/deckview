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
import {
  checkPictures,
  checkPicturesSize,
  picturesLabel,
  splitPictures,
  zipPictures,
} from "@/lib/upload/picture-batch";
import { DropOverlay } from "./drop-overlay";

export type UploadTarget = {
  deckId: string;
  title: string;
  nextVersion: number;
};

type Progress = { title: string; loaded: number; total: number };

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
    async (file: File, target?: UploadTarget, pictures?: number) => {
      const problem = checkFile(file);
      if (problem) return show(problem, true);
      const title = pictures
        ? `Uploading ${picturesLabel(pictures)} as one deck`
        : `Uploading “${file.name}”`;
      setProgress({ title, loaded: 0, total: file.size });
      const result = await sendUpload(file, target?.deckId, (loaded, total) =>
        setProgress({ title, loaded, total }),
      );
      setProgress(null);
      if (!result.ok) return show(result.message, true);
      show(doneText(result, Boolean(target), pictures));
      if (pathname === "/") router.refresh();
      else router.push("/");
    },
    [pathname, router, show],
  );

  const uploadPictures = useCallback(
    async (pictures: File[], target?: UploadTarget) => {
      const problem = checkPictures(pictures);
      if (problem) return show(problem, true);
      const zip = zipPictures(
        await Promise.all(
          pictures.map(async (f) => ({
            name: f.name,
            bytes: new Uint8Array(await f.arrayBuffer()),
          })),
        ),
      );
      const tooLarge = checkPicturesSize(pictures.length, zip.bytes.length);
      if (tooLarge) return show(tooLarge, true);
      const file = new File([zip.bytes], zip.name, { type: "application/zip" });
      await uploadOne(file, target, pictures.length);
    },
    [uploadOne, show],
  );

  // Pictures go first, as one deck; then the other files, one at a time, in order.
  const upload = useCallback(
    (files: File[], target?: UploadTarget) => {
      const { pictures, others } = splitPictures(files);
      const jobs = [
        ...(pictures.length ? [() => uploadPictures(pictures, target)] : []),
        ...others.map((file) => () => uploadOne(file, target)),
      ];
      queue.current = queue.current.then(async () => {
        for (const job of jobs) {
          // A crash in one upload must not stop the files after it.
          await job().catch(() => {
            setProgress(null);
            show(FALLBACK_ERROR, true);
          });
        }
      });
    },
    [uploadOne, uploadPictures, show],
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

function doneText(
  result: { title: string; version: number },
  isVersion: boolean,
  pictures?: number,
): string {
  const { title, version } = result;
  if (pictures) {
    const label = picturesLabel(pictures);
    return isVersion
      ? `${label} → v${version} of “${title}”`
      : `${label} → 1 deck: “${title}”`;
  }
  return isVersion
    ? `v${version} of “${title}” uploaded`
    : `“${title}” uploaded`;
}

function ProgressPanel({ progress }: { progress: Progress }) {
  const percent = Math.round((progress.loaded / progress.total) * 100) || 0;
  return (
    <div className="fixed right-4 bottom-4 z-40 flex w-[min(340px,calc(100vw-32px))] flex-col gap-2 rounded-lg border-[1.5px] border-dashed border-bd2 bg-bg p-4 shadow-pop">
      <b className="truncate text-sm font-medium">{progress.title}</b>
      <div
        className="prog"
        role="progressbar"
        aria-label={progress.title}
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
