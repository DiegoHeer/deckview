import { describe, expect, it } from "vitest";
import { deckHtml } from "./deck";

const v1 = deckHtml(1);
const v2 = deckHtml(2);
const sections = (html: string) =>
  html.match(/<section class="slide"[\s\S]*?<\/section>/g) ?? [];
const text = (html: string) => html.replace(/<[^>]+>/g, " ");

describe("the example deck", () => {
  it("v1 has 12 slides", () => expect(sections(v1)).toHaveLength(12));

  it("v2 differs only on slide 11", () => {
    const a = sections(v1);
    const b = sections(v2);
    expect(b).toHaveLength(12);
    const changed = a.flatMap((s, i) => (s === b[i] ? [] : [i]));
    expect(changed).toEqual([10]);
  });

  it("slide 11 totals", () => {
    const one = text(sections(v1)[10]);
    expect(one).toContain("€24,800");
    expect(one).toMatch(/Total\s+31\s/);
    const two = text(sections(v2)[10]);
    expect(two).toContain("€22,400");
    expect(two).toMatch(/Total\s+28\s/);
    expect(two).toMatch(/Build[\s\S]*?7\s+€5,600/);
  });

  it("loads nothing from the network", () => {
    for (const html of [v1, v2]) {
      expect(html).not.toMatch(/(src|href)=["']?https?:/);
      expect(html).not.toMatch(/url\(["']?https?:/);
    }
  });

  it("uses only made-up domains", () => {
    const emails = v1.match(/[\w.+-]+@[\w.-]+/g) ?? [];
    expect(emails.length).toBeGreaterThan(0);
    for (const email of emails) expect(email).toMatch(/@[a-z]+\.example$/);
  });
});
