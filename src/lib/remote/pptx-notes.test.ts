import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { noteForPage, readPptxNotes } from "./pptx-notes";

const REL =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const NS =
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

const rels = (items: [string, string, string][]) =>
  `<Relationships>${items.map(([id, type, target]) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/>`).join("")}</Relationships>`;

// Only the parts the notes reader looks at; e2e/pptx-fixture.ts builds full decks.
function pptx(notes: string[], hidden: number[] = []): Uint8Array {
  const files: Record<string, string> = {
    "ppt/presentation.xml": `<p:presentation ${NS}><p:sldIdLst>${notes.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 1}"/>`).join("")}</p:sldIdLst></p:presentation>`,
    "ppt/_rels/presentation.xml.rels": rels(
      notes.map((_, i) => [`rId${i + 1}`, "slide", `slides/slide${i + 1}.xml`]),
    ),
  };
  notes.forEach((text, i) => {
    const show = hidden.includes(i) ? ' show="0"' : "";
    files[`ppt/slides/slide${i + 1}.xml`] = `<p:sld ${NS}${show}/>`;
    files[`ppt/slides/_rels/slide${i + 1}.xml.rels`] = rels([
      ["rId1", "notesSlide", `../notesSlides/notesSlide${i + 1}.xml`],
    ]);
    const paragraphs = text
      .split("\n")
      .map((line) => `<a:p><a:r><a:t>${line}</a:t></a:r></a:p>`)
      .join("");
    files[`ppt/notesSlides/notesSlide${i + 1}.xml`] =
      `<p:notes ${NS}><p:cSld><p:spTree><p:sp><p:nvSpPr><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr></p:sp><p:sp><p:nvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:txBody>${paragraphs}</p:txBody></p:sp></p:spTree></p:cSld></p:notes>`;
  });
  return zipSync(
    Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])),
  );
}

describe("readPptxNotes", () => {
  it("reads notes in show order", () => {
    const slides = readPptxNotes(pptx(["a", "", "c"]));
    expect(slides.map((s) => s.text)).toEqual(["a", "", "c"]);
  });

  it("keeps paragraphs and decodes entities", () => {
    const [first] = readPptxNotes(
      pptx(["Q2 &amp; Q3 &#x2192; &#X2192; &#1114112;\nGrowth"]),
    );
    expect(first.text).toBe("Q2 & Q3 → → &#1114112;\nGrowth");
  });

  it("marks hidden slides", () => {
    const slides = readPptxNotes(pptx(["a", "b", "c"], [1]));
    expect(slides.map((s) => s.hidden)).toEqual([false, true, false]);
  });

  it("returns [] for a broken file", () => {
    expect(readPptxNotes(new Uint8Array([1, 2]))).toEqual([]);
  });
});

describe("noteForPage", () => {
  const slides = [
    { hidden: false, text: "a" },
    { hidden: true, text: "" },
    { hidden: false, text: "c" },
  ];

  it("maps pages when hidden slides are left out", () => {
    expect(noteForPage(slides, 1, 2)).toBe("c");
  });

  it("maps pages when hidden slides are kept", () => {
    expect(noteForPage(slides, 1, 3)).toBeNull();
    expect(noteForPage(slides, 2, 3)).toBe("c");
  });

  it("has no notes past the end", () => {
    expect(noteForPage(slides, 5, undefined)).toBeNull();
  });
});
