import { handleUpload } from "@/lib/upload/http";

export const runtime = "nodejs";

export function POST(request: Request): Promise<Response> {
  return handleUpload(request);
}
