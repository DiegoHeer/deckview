import { UploadError } from "./errors";
import { withoutCanvasWarnings } from "./quiet-pdfjs";

type Pdfjs = typeof import("pdfjs-dist/legacy/build/pdf.mjs");

const CHECK_TIMEOUT_MS = 20_000;

let pdfjsReady: Promise<Pdfjs> | undefined;
let workerReady: Promise<void> | undefined;

// A dynamic import, so the filter is in place before pdf.js runs its load-time checks.
function loadPdfjs(): Promise<Pdfjs> {
  pdfjsReady ??= withoutCanvasWarnings(
    () => import("pdfjs-dist/legacy/build/pdf.mjs"),
  ).catch((error) => {
    pdfjsReady = undefined;
    throw error;
  });
  return pdfjsReady;
}

// pdf.js looks for a worker module; handing it one keeps the standalone
// trace complete and skips its own file lookup.
function loadWorker(): Promise<void> {
  workerReady ??= import("pdfjs-dist/legacy/build/pdf.worker.mjs").then(
    (worker) => {
      (globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = worker;
    },
    (error) => {
      workerReady = undefined;
      throw error;
    },
  );
  return workerReady;
}

export async function checkPdf(bytes: Uint8Array): Promise<void> {
  const { getDocument } = await loadPdfjs();
  await loadWorker();
  // pdf.js detaches the buffer it gets, so it reads a copy.
  const task = getDocument({ data: new Uint8Array(bytes), verbosity: 0 });
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error("pdf check timed out")),
      CHECK_TIMEOUT_MS,
    );
  });
  try {
    await Promise.race([firstPage(task.promise), timeout]);
  } catch (error) {
    const locked = (error as { name?: string }).name === "PasswordException";
    throw new UploadError(locked ? "pdf_locked" : "pdf_broken", {
      cause: error,
    });
  } finally {
    clearTimeout(timer);
    await task.destroy();
  }
}

async function firstPage(
  loading: ReturnType<Pdfjs["getDocument"]>["promise"],
): Promise<void> {
  const doc = await loading;
  if (doc.numPages < 1) throw new Error("pdf has no pages");
  await doc.getPage(1);
}
