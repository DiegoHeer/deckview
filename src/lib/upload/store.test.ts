import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/client";
import { createDeck, listVersions, listWorkspace } from "@/db/decks";
import { deckShare, user } from "@/db/schema";
import { createTestDb } from "@/db/test-db";
import { stagingDir } from "@/lib/data-dir";
import { UploadError } from "./errors";
import { MAX_UPLOAD_BYTES } from "./limits";
import type { ConvertPptx } from "./pptx";
import { clearStaging, removeDeckFiles, storeUpload } from "./store";
import { makeZip } from "./test-zip";

const hooks = vi.hoisted(() => ({
  duringBuild: undefined as (() => void) | undefined,
}));

vi.mock("./zip", async (importOriginal) => {
  const real = await importOriginal<typeof import("./zip")>();
  return {
    ...real,
    extractZip: async (...args: Parameters<typeof real.extractZip>) => {
      hooks.duringBuild?.();
      return real.extractZip(...args);
    },
  };
});

let db: Db;
let dir: string;

const html = Buffer.from("<h1>Pitch</h1>");
const pptx = makeZip([{ name: "ppt/presentation.xml", data: "<p/>" }]);
const fixture = (name: string) =>
  new Uint8Array(readFileSync(join(process.cwd(), "e2e/fixtures", name)));
const file = (name: string, bytes: Uint8Array = html) => ({ name, bytes });
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const pictures = makeZip([
  { name: "b.png", data: PNG },
  { name: "a.png", data: PNG },
]);
const at = (...parts: string[]) => join(dir, ...parts);

function addUser(id: string) {
  db.insert(user)
    .values({ id, name: id, email: `${id}@example.com` })
    .run();
}

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof UploadError) return error.code;
    throw error;
  }
  return "no error";
}

function stagingIsEmpty(): boolean {
  return !existsSync(stagingDir()) || readdirSync(stagingDir()).length === 0;
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "deckview-store-"));
  vi.stubEnv("DATA_DIR", dir);
  db = createTestDb();
  addUser("owner");
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

describe("storeUpload, new deck", () => {
  it("stores an html file as original and site", async () => {
    const { deck, version } = await storeUpload(db, {
      userId: "owner",
      file: file("KVE pitch.html"),
    });
    expect(deck).toMatchObject({ title: "KVE pitch", kind: "html" });
    expect(version.sizeBytes).toBe(html.length);
    expect(version.sha256).toBe(
      createHash("sha256").update(html).digest("hex"),
    );
    const v1 = at("decks", deck.id, "v1");
    expect(readFileSync(join(v1, "original.html"))).toEqual(html);
    expect(readFileSync(join(v1, "site/index.html"))).toEqual(html);
    expect(stagingIsEmpty()).toBe(true);
  });

  it("unpacks a zip into site", async () => {
    const zip = makeZip([{ name: "index.html", data: "x" }]);
    const { deck } = await storeUpload(db, {
      userId: "owner",
      file: file("site.zip", zip),
    });
    const v1 = at("decks", deck.id, "v1");
    expect(existsSync(join(v1, "original.zip"))).toBe(true);
    expect(existsSync(join(v1, "site/index.html"))).toBe(true);
  });

  it("stores the original and the pdf for a pptx", async () => {
    const seen: string[] = [];
    const convertPptx: ConvertPptx = async (input, output) => {
      seen.push(...readdirSync(dirname(input)));
      writeFileSync(output, "%PDF-1.7");
    };
    const { deck } = await storeUpload(
      db,
      { userId: "owner", file: file("slides.pptx", pptx) },
      { convertPptx },
    );
    const v1 = at("decks", deck.id, "v1");
    expect(seen).toEqual(["source.pptx"]);
    expect(readFileSync(join(v1, "original.pptx"))).toEqual(pptx);
    expect(readdirSync(join(v1, "render"))).toEqual(["deck.pdf"]);
    expect(stagingIsEmpty()).toBe(true);
  });

  it("leaves nothing behind when a pptx cannot be converted", async () => {
    const convertPptx: ConvertPptx = async () => {
      throw new UploadError("pptx_broken");
    };
    expect(
      await codeOf(
        storeUpload(
          db,
          { userId: "owner", file: file("slides.pptx", pptx) },
          { convertPptx },
        ),
      ),
    ).toBe("pptx_broken");
    expect(listWorkspace(db, "owner").mine).toHaveLength(0);
    expect(existsSync(at("decks"))).toBe(false);
    expect(stagingIsEmpty()).toBe(true);
  });

  it("rejects other files and big files", async () => {
    const big = new Uint8Array(MAX_UPLOAD_BYTES + 1);
    expect(
      await codeOf(storeUpload(db, { userId: "owner", file: file("a.txt") })),
    ).toBe("unsupported_type");
    expect(
      await codeOf(
        storeUpload(db, { userId: "owner", file: file("a.html", big) }),
      ),
    ).toBe("too_large");
  });

  it("stores a pdf as original and a linked render", async () => {
    const pdf = fixture("slides.pdf");
    const { deck, version } = await storeUpload(db, {
      userId: "owner",
      file: file("Deck.pdf", pdf),
    });
    expect(deck).toMatchObject({ title: "Deck", kind: "pdf" });
    expect(version.sha256).toBe(createHash("sha256").update(pdf).digest("hex"));
    const v1 = at("decks", deck.id, "v1");
    const original = statSync(join(v1, "original.pdf"));
    expect(statSync(join(v1, "render/deck.pdf")).ino).toBe(original.ino);
    expect(readFileSync(join(v1, "render/deck.pdf"))).toEqual(Buffer.from(pdf));
    expect(stagingIsEmpty()).toBe(true);
  });

  it("leaves nothing behind for a locked pdf", async () => {
    expect(
      await codeOf(
        storeUpload(db, {
          userId: "owner",
          file: file("locked.pdf", fixture("locked.pdf")),
        }),
      ),
    ).toBe("pdf_locked");
    expect(listWorkspace(db, "owner").mine).toHaveLength(0);
    expect(existsSync(at("decks"))).toBe(false);
    expect(stagingIsEmpty()).toBe(true);
  });

  it("refuses an old .ppt with its own code", async () => {
    const refused = storeUpload(db, { userId: "owner", file: file("old.ppt") });
    await expect(refused).rejects.toMatchObject({
      code: "ppt_old",
      status: 415,
      message:
        "Old .ppt files are not supported. Open it in PowerPoint and save it as .pptx.",
    });
  });

  it("stores a picture zip as photos", async () => {
    const { deck, version } = await storeUpload(db, {
      userId: "owner",
      file: file("Export.zip", pictures),
    });
    expect(deck).toMatchObject({ title: "Export", kind: "photos" });
    expect(version.filePath.endsWith("original.zip")).toBe(true);
    const v1 = at("decks", deck.id, "v1");
    expect(existsSync(join(v1, "slides/0001.png"))).toBe(true);
    expect(existsSync(join(v1, "slides/0002.png"))).toBe(true);
    expect(existsSync(join(v1, "site"))).toBe(false);
  });

  it("leaves nothing behind for a broken picture", async () => {
    const zip = makeZip([{ name: "bad.png", data: "<html>" }]);
    expect(
      await codeOf(
        storeUpload(db, { userId: "owner", file: file("x.zip", zip) }),
      ),
    ).toBe("photo_broken");
    expect(listWorkspace(db, "owner").mine).toHaveLength(0);
    expect(existsSync(at("decks"))).toBe(false);
    expect(stagingIsEmpty()).toBe(true);
  });

  it("leaves nothing behind for a broken zip", async () => {
    const junk = Buffer.from("not a zip");
    expect(
      await codeOf(
        storeUpload(db, { userId: "owner", file: file("x.zip", junk) }),
      ),
    ).toBe("zip_broken");
    expect(listWorkspace(db, "owner").mine).toHaveLength(0);
    expect(existsSync(at("decks"))).toBe(false);
    expect(stagingIsEmpty()).toBe(true);
  });
});

describe("storeUpload, new version", () => {
  async function existing() {
    const { deck } = await storeUpload(db, {
      userId: "owner",
      file: file("Pitch.html"),
    });
    return deck.id;
  }

  function share(deckId: string, userId: string, access: "view" | "upload") {
    addUser(userId);
    db.insert(deckShare).values({ deckId, userId, access }).run();
  }

  it("adds v2 for the owner and for an upload share", async () => {
    const deckId = await existing();
    share(deckId, "helper", "upload");
    const byOwner = await storeUpload(db, {
      userId: "owner",
      file: file("new.zip", makeZip([{ name: "index.html", data: "y" }])),
      deckId,
    });
    expect(byOwner.version.number).toBe(2);
    expect(byOwner.deck.kind).toBe("zip");
    const byHelper = await storeUpload(db, {
      userId: "helper",
      file: file("again.html"),
      deckId,
    });
    expect(byHelper.version.number).toBe(3);
  });

  it.each([
    ["a view share", "view"],
    ["a stranger", null],
  ] as const)("hides the deck from %s", async (_label, access) => {
    const deckId = await existing();
    if (access) share(deckId, "other", access);
    else addUser("other");
    expect(
      await codeOf(
        storeUpload(db, { userId: "other", file: file("x.html"), deckId }),
      ),
    ).toBe("not_found");
    expect(listVersions(db, deckId)).toHaveLength(1);
    expect(existsSync(at("decks", deckId, "v2"))).toBe(false);
  });

  it("hides the deck from a stranger before it reads the zip", async () => {
    const deckId = await existing();
    addUser("other");
    const junk = Buffer.from("not a zip");
    expect(
      await codeOf(
        storeUpload(db, { userId: "other", file: file("x.zip", junk), deckId }),
      ),
    ).toBe("not_found");
  });

  it("names the zip a slide deck takes", async () => {
    const { deck } = await storeUpload(db, {
      userId: "owner",
      file: file("slides.pdf", fixture("slides.pdf")),
    });
    const site = makeZip([{ name: "index.html", data: "x" }]);
    await expect(
      storeUpload(db, {
        userId: "owner",
        file: file("site.zip", site),
        deckId: deck.id,
      }),
    ).rejects.toMatchObject({
      code: "wrong_kind",
      message: "This deck takes .pptx or .pdf files, or pictures.",
    });
  });

  it("checks access again after the build", async () => {
    const deckId = await existing();
    share(deckId, "helper", "upload");
    hooks.duringBuild = () => {
      db.delete(deckShare).where(eq(deckShare.userId, "helper")).run();
    };
    const zip = makeZip([{ name: "index.html", data: "y" }]);
    try {
      expect(
        await codeOf(
          storeUpload(db, {
            userId: "helper",
            file: file("x.zip", zip),
            deckId,
          }),
        ),
      ).toBe("not_found");
    } finally {
      hooks.duringBuild = undefined;
    }
    expect(listVersions(db, deckId)).toHaveLength(1);
    expect(existsSync(at("decks", deckId, "v2"))).toBe(false);
    expect(stagingIsEmpty()).toBe(true);
  });

  it("keeps pptx apart from html", async () => {
    const deckId = await existing();
    expect(
      await codeOf(
        storeUpload(db, { userId: "owner", file: file("x.pptx"), deckId }),
      ),
    ).toBe("wrong_kind");
  });

  it("takes a pdf as a version of a pptx deck", async () => {
    const convertPptx: ConvertPptx = async (_input, output) => {
      writeFileSync(output, "%PDF-1.7");
    };
    const { deck } = await storeUpload(
      db,
      { userId: "owner", file: file("slides.pptx", pptx) },
      { convertPptx },
    );
    const added = await storeUpload(db, {
      userId: "owner",
      file: file("slides.pdf", fixture("slides.pdf")),
      deckId: deck.id,
    });
    expect(added.version).toMatchObject({ number: 2, kind: "pdf" });
  });

  it("takes a picture zip as a version of a pdf deck", async () => {
    const { deck } = await storeUpload(db, {
      userId: "owner",
      file: file("slides.pdf", fixture("slides.pdf")),
    });
    const added = await storeUpload(db, {
      userId: "owner",
      file: file("slides.zip", pictures),
      deckId: deck.id,
    });
    expect(added.version).toMatchObject({ number: 2, kind: "photos" });
  });

  it("keeps a picture zip apart from an html deck", async () => {
    const deckId = await existing();
    expect(
      await codeOf(
        storeUpload(db, {
          userId: "owner",
          file: file("x.zip", pictures),
          deckId,
        }),
      ),
    ).toBe("wrong_kind");
  });

  it("keeps pdf apart from html", async () => {
    const deckId = await existing();
    const refused = storeUpload(db, {
      userId: "owner",
      file: file("x.pdf", fixture("slides.pdf")),
      deckId,
    });
    await expect(refused).rejects.toMatchObject({
      code: "wrong_kind",
      message: "This deck takes .html files or a website .zip.",
    });
  });

  it("replaces a stray folder left by a crash", async () => {
    const deckId = await existing();
    mkdirSync(at("decks", deckId, "v2"), { recursive: true });
    writeFileSync(at("decks", deckId, "v2", "junk.txt"), "old");
    await storeUpload(db, { userId: "owner", file: file("x.html"), deckId });
    expect(existsSync(at("decks", deckId, "v2", "junk.txt"))).toBe(false);
    expect(existsSync(at("decks", deckId, "v2", "original.html"))).toBe(true);
  });
});

describe("removeDeckFiles", () => {
  it("removes the deck folder and ignores a missing one", () => {
    const { deck } = createDeck(db, {
      ownerId: "owner",
      title: "Pitch",
      kind: "html",
      version: {
        originalName: "a.html",
        kind: "html",
        sizeBytes: 1,
        sha256: "x",
      },
    });
    mkdirSync(at("decks", deck.id, "v1"), { recursive: true });
    removeDeckFiles(deck.id);
    expect(existsSync(at("decks", deck.id))).toBe(false);
    expect(() => removeDeckFiles("missing")).not.toThrow();
  });
});

describe("clearStaging", () => {
  it("empties the staging folder", () => {
    mkdirSync(join(stagingDir(), "left-over"), { recursive: true });
    clearStaging();
    expect(stagingIsEmpty()).toBe(true);
  });
});
