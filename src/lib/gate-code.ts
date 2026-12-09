import type { Db } from "@/db/client";
import { getDeck } from "@/db/decks";
import { isCodeLimited, recordCodeSend } from "./code-limit";
import {
  activeLink,
  checkEmail,
  checkPassword,
  type GateInput,
  GateRefusal,
  refusing,
} from "./gate-pass";
import { issueCode } from "./link-codes";
import { emailLinkCode } from "./mail";
import { mailEnabled } from "./mail/config";

export type GateCodeRequest =
  | { ok: true; email: string }
  | { ok: false; error: string };

type Deps = { canMail: () => boolean; send: typeof emailLinkCode };

const CANNOT_SEND =
  "This link cannot send codes right now. Ask the person who shared it.";
const TOO_MANY = "Too many codes. Try again in an hour.";

// Public, like passGate: trusts nothing but the link row. Mails a code only
// after every other gate check passed.
export function requestGateCode(
  db: Db,
  secret: string,
  name: string,
  input: GateInput,
  client: { ip: string },
  now = Date.now(),
  deps: Deps = { canMail: mailEnabled, send: emailLinkCode },
): Promise<GateCodeRequest> {
  return refusing<GateCodeRequest>(async () => {
    const link = activeLink(db, name, client.ip, now);
    if (!link.verifyEmail) throw new GateRefusal("Reload the page.");
    if (!deps.canMail()) throw new GateRefusal(CANNOT_SEND);
    const email = checkEmail(link, input.email) ?? "";
    await checkPassword(link, input.password, client.ip, now);
    if (isCodeLimited(client.ip, now)) throw new GateRefusal(TOO_MANY);
    const issued = issueCode(db, secret, { linkId: link.id, email }, now);
    if (!issued.ok) throw new GateRefusal(issueRefusal(issued.reason));
    recordCodeSend(client.ip, now);
    const deckTitle = getDeck(db, link.deckId)?.title ?? "";
    const mail = { to: email, linkId: link.id, deckTitle, code: issued.code };
    if (!deps.send(db, mail)) throw new GateRefusal(CANNOT_SEND);
    return { ok: true, email };
  });
}

function issueRefusal(reason: "wait" | "hourly"): string {
  if (reason === "wait") return "Wait a moment before you ask for a new code.";
  return TOO_MANY;
}
