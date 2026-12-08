import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { UploadError } from "./errors";

let workerReady: Promise<void> | undefined;

// pdf.js looks for a worker module; handing it one keeps the standalone
// trace complete and skips its own file lookup.
function loadWorker(): Promise<void> {
  workerReady ??= import("pdfjs-dist/legacy/build/pdf.worker.mjs").then(
    (worker) => {
      (globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = worker;
    },
  );
  return workerReady;
}

export async function checkPdf(bytes: Uint8Array): Promise<void> {
  await loadWorker();
  // pdf.js detaches the buffer it gets, so it reads a copy.
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  try {
    await task.promise;
  } catch (error) {
    const locked = (error as { name?: string }).name === "PasswordException";
    throw new UploadError(locked ? "pdf_locked" : "pdf_broken");
  } finally {
    await task.destroy();
  }
}
