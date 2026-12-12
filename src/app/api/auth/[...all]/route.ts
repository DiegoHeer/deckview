import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/auth";
import { logSignInFailure } from "@/lib/auth-log";

export const { GET, POST } = toNextJsHandler(async (request) => {
  const response = await getAuth().handler(request);
  logSignInFailure(request, response);
  return response;
});
