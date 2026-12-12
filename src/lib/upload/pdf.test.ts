import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { uploadErrorMessage, uploadErrorStatus } from "./errors";
import { checkPdf } from "./pdf";

const fixture = (name: string) =>
  new Uint8Array(readFileSync(join(process.cwd(), "e2e/fixtures", name)));
const sha = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");

describe("checkPdf", () => {
  it("accepts a plain pdf", async () => {
    await expect(checkPdf(fixture("slides.pdf"))).resolves.toBeUndefined();
  });

  it("accepts a pdf with only an edit password", async () => {
    await expect(checkPdf(fixture("restricted.pdf"))).resolves.toBeUndefined();
  });

  it("refuses a pdf that needs a password", async () => {
    await expect(checkPdf(fixture("locked.pdf"))).rejects.toMatchObject({
      code: "pdf_locked",
    });
  });

  it("refuses a file that is not a pdf", async () => {
    const bytes = new Uint8Array(Buffer.from("not a pdf"));
    await expect(checkPdf(bytes)).rejects.toMatchObject({
      code: "pdf_broken",
      cause: expect.any(Error),
    });
  });

  it("refuses a pdf without pages", async () => {
    await expect(checkPdf(fixture("empty.pdf"))).rejects.toMatchObject({
      code: "pdf_broken",
    });
  });

  it("leaves a node buffer whole", async () => {
    const bytes = readFileSync(join(process.cwd(), "e2e/fixtures/slides.pdf"));
    const before = sha(bytes);
    await checkPdf(bytes);
    expect(sha(bytes)).toBe(before);
  });

  it("leaves the bytes whole", async () => {
    const bytes = fixture("slides.pdf");
    const before = sha(bytes);
    await checkPdf(bytes);
    expect(bytes.byteLength).toBeGreaterThan(0);
    expect(sha(bytes)).toBe(before);
  });
});

describe("pdf upload errors", () => {
  it("explain what to do", () => {
    expect(uploadErrorStatus("pdf_locked")).toBe(422);
    expect(uploadErrorStatus("pdf_broken")).toBe(422);
    expect(uploadErrorMessage("pdf_locked")).toBe(
      "This PDF has a password. Remove the password, then upload it again.",
    );
    expect(uploadErrorMessage("pdf_broken")).toBe(
      "This PDF is damaged. Check that it opens, or save it again.",
    );
  });
});
