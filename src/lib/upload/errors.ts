import {
  type DeckKind,
  FORMATS,
  isOldPowerPoint,
  UNSUPPORTED_TEXT,
} from "@/lib/formats/registry";

export type UploadErrorCode =
  | "unauthorized"
  | "bad_request"
  | "unsupported_type"
  | "ppt_old"
  | "too_large"
  | "not_found"
  | "wrong_kind"
  | "zip_no_index"
  | "zip_unsafe"
  | "zip_too_many_files"
  | "zip_too_large"
  | "zip_broken"
  | "photo_broken"
  | "pptx_broken"
  | "pdf_locked"
  | "pdf_broken"
  | "server_error";

const STATUS: Record<UploadErrorCode, number> = {
  unauthorized: 401,
  bad_request: 400,
  unsupported_type: 415,
  ppt_old: 415,
  too_large: 413,
  not_found: 404,
  wrong_kind: 400,
  zip_no_index: 400,
  zip_unsafe: 400,
  zip_too_many_files: 400,
  zip_too_large: 400,
  zip_broken: 400,
  photo_broken: 400,
  pptx_broken: 422,
  pdf_locked: 422,
  pdf_broken: 422,
  server_error: 500,
};

const MESSAGE: Record<Exclude<UploadErrorCode, "wrong_kind">, string> = {
  unauthorized: "Sign in again.",
  bad_request: 'Send one file in the field "file".',
  unsupported_type: UNSUPPORTED_TEXT,
  ppt_old:
    "Old .ppt files are not supported. Open it in PowerPoint and save it as .pptx.",
  too_large: "The file is larger than 25 MB.",
  not_found: "This deck is gone, or you cannot add versions to it.",
  zip_no_index:
    "The .zip needs an index.html at the top or in one folder at the top, or only pictures (.jpg, .png, .webp, .gif).",
  zip_unsafe: "The .zip has a file path that is not allowed.",
  zip_too_many_files: "The .zip has more than 2,000 files.",
  zip_too_large: "The .zip is larger than 100 MB when unpacked.",
  zip_broken: "The .zip is damaged or has a password.",
  photo_broken:
    "A file in the .zip is not a .jpg, .png, .webp or .gif picture.",
  pptx_broken:
    "This PowerPoint could not be turned into slides. Check that it opens in PowerPoint, or download and re-save it.",
  pdf_locked:
    "This PDF has a password. Remove the password, then upload it again.",
  pdf_broken: "This PDF is damaged. Check that it opens, or save it again.",
  server_error: "Upload failed. Try again.",
};

export function refusedTypeCode(name: string): "ppt_old" | "unsupported_type" {
  return isOldPowerPoint(name) ? "ppt_old" : "unsupported_type";
}

export function uploadErrorStatus(code: UploadErrorCode): number {
  return STATUS[code];
}

export function uploadErrorMessage(
  code: UploadErrorCode,
  deckKind?: DeckKind,
): string {
  if (code !== "wrong_kind") return MESSAGE[code];
  return WRONG_KIND[FORMATS[deckKind ?? "html"].group];
}

// Both groups take a .zip, so the message says which zip.
const WRONG_KIND = {
  web: "This deck takes .html files or a website .zip.",
  slides: "This deck takes .pptx or .pdf files, or pictures.",
};

export class UploadError extends Error {
  readonly code: UploadErrorCode;
  readonly status: number;

  constructor(
    code: UploadErrorCode,
    options: { message?: string; cause?: unknown } = {},
  ) {
    super(options.message ?? uploadErrorMessage(code), {
      cause: options.cause,
    });
    this.name = "UploadError";
    this.code = code;
    this.status = uploadErrorStatus(code);
  }
}
