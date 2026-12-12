import { getDb } from "@/db/client";
import { logger } from "@/lib/log";
import { getSessionUser } from "@/lib/session";
import { UploadError, type UploadErrorCode } from "./errors";
import { MAX_UPLOAD_BYTES } from "./limits";
import { storeUpload } from "./store";

const log = logger("upload");

// Room for the multipart boundaries and headers around the file.
const FORM_OVERHEAD = 1_048_576;

export async function handleUpload(
  request: Request,
  deckId?: string,
): Promise<Response> {
  let userId: string | undefined;
  try {
    const user = await getSessionUser();
    if (!user) throw new UploadError("unauthorized");
    userId = user.id;
    const length = request.headers.get("content-length");
    if (Number(length) > MAX_UPLOAD_BYTES + FORM_OVERHEAD) {
      throw new UploadError("too_large");
    }
    const file = await readFile(request, length === null);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { deck, version } = await storeUpload(getDb(), {
      userId,
      file: { name: file.name, bytes },
      deckId,
    });
    return Response.json(
      {
        deckId: deck.id,
        title: deck.title,
        version: version.number,
        sizeBytes: version.sizeBytes,
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof UploadError) {
      log.info(
        { code: error.code, reason: reasonOf(error), userId, deckId },
        "Upload rejected",
      );
      return errorResponse(error);
    }
    log.error({ err: error, userId, deckId }, "Upload failed");
    return errorResponse(new UploadError("server_error"));
  }
}

// Without a length the proxy cuts a body over its limit, and the cut form
// cannot be read: then "too large" is the likely reason.
async function readFile(request: Request, chunked: boolean): Promise<File> {
  const form = await request.formData().catch(() => null);
  if (!form && chunked) throw new UploadError("too_large");
  const file = form?.get("file");
  if (!(file instanceof File)) throw new UploadError("bad_request");
  return file;
}

// The cause says why, e.g. which zip check failed; the user-facing message does not.
function reasonOf(error: UploadError): string | undefined {
  const { cause } = error;
  if (cause === undefined) return undefined;
  return cause instanceof Error ? cause.message : String(cause);
}

function errorResponse(error: UploadError): Response {
  const body: { error: UploadErrorCode; message: string } = {
    error: error.code,
    message: error.message,
  };
  return Response.json(body, { status: error.status });
}
