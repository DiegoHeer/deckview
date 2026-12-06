// Shared by server and browser code: no Node imports here.
export const MAX_UPLOAD_BYTES = 26_214_400;

export const ZIP_LIMITS = { maxFiles: 2000, maxUnpackedBytes: 104_857_600 };

export type ZipLimits = typeof ZIP_LIMITS;

export const ACCEPT = ".html,.htm,.zip,.pptx";
