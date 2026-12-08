// Browser side of uploads: no Node imports here.
import { kindFromName } from "@/lib/formats/registry";
import { refusedTypeCode, uploadErrorMessage } from "./errors";
import { MAX_UPLOAD_BYTES } from "./limits";

const FALLBACK_ERROR = "Upload failed. Try again.";

export type UploadResult =
  | { ok: true; title: string; version: number }
  | { ok: false; message: string };

export function checkFile(file: { name: string; size: number }): string | null {
  if (!kindFromName(file.name)) {
    return uploadErrorMessage(refusedTypeCode(file.name));
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    // Rounded up, so a file over the limit never reads "25 MB".
    const mb = Math.ceil(file.size / 1_048_576);
    return `${file.name} is ${mb} MB. The limit is 25 MB.`;
  }
  return null;
}

// XMLHttpRequest, not fetch: fetch cannot report upload progress.
export function sendUpload(
  file: File,
  deckId: string | undefined,
  onProgress: (loaded: number, total: number) => void,
): Promise<UploadResult> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", deckId ? `/api/decks/${deckId}/versions` : "/api/decks");
    xhr.responseType = "json";
    xhr.upload.onprogress = (e) => onProgress(e.loaded, e.total || file.size);
    xhr.onload = () => {
      const body = xhr.response;
      if (xhr.status === 201 && body) {
        resolve({ ok: true, title: body.title, version: body.version });
      } else {
        resolve({ ok: false, message: body?.message ?? FALLBACK_ERROR });
      }
    };
    xhr.onerror = () => resolve({ ok: false, message: FALLBACK_ERROR });
    const form = new FormData();
    form.append("file", file);
    xhr.send(form);
  });
}
