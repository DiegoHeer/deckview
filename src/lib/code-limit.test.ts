import { beforeEach, describe, expect, it } from "vitest";
import {
  CODE_IP_LIMIT,
  CODE_IP_WINDOW_MS,
  isCodeLimited,
  recordCodeSend,
  resetCodeSends,
} from "./code-limit";

const NOW = 1_000_000_000;

function send(ip: string, times: number) {
  for (let i = 0; i < times; i++) recordCodeSend(ip, NOW);
}

beforeEach(() => resetCodeSends());

describe("code send limit", () => {
  it("allows 19 sends and blocks after the 20th", () => {
    send("1.2.3.4", CODE_IP_LIMIT - 1);
    expect(isCodeLimited("1.2.3.4", NOW)).toBe(false);
    send("1.2.3.4", 1);
    expect(isCodeLimited("1.2.3.4", NOW)).toBe(true);
  });

  it("forgets sends older than an hour", () => {
    send("1.2.3.4", CODE_IP_LIMIT);
    expect(isCodeLimited("1.2.3.4", NOW + CODE_IP_WINDOW_MS + 1)).toBe(false);
  });

  it("counts each IP on its own", () => {
    send("1.2.3.4", CODE_IP_LIMIT);
    expect(isCodeLimited("5.6.7.8", NOW)).toBe(false);
  });
});
