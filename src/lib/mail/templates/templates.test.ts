import { describe, expect, it } from "vitest";
import { inviteEmail } from "./invite";
import { emailLayout, escapeHtml } from "./layout";
import { linkOpenedEmail } from "./link-opened";
import { shareEmail } from "./share";

describe("inviteEmail", () => {
  it("names the inviter and links to the sign-in page", () => {
    const email = inviteEmail({
      inviterName: "Diego <Admin>",
      signInUrl: "http://localhost:3917/sign-in",
    });
    expect(email.subject).toBe("Diego <Admin> invited you to DeckView");
    expect(email.text).toContain(
      "Sign in with your work account to see the decks shared with you.",
    );
    expect(email.text).toContain("Sign in: http://localhost:3917/sign-in");
    expect(email.html).toContain("Diego &lt;Admin&gt;");
    expect(email.html).toContain('href="http://localhost:3917/sign-in"');
  });
});

describe("shareEmail", () => {
  const input = {
    sharerName: "Olga",
    deckTitle: "Q4 <draft>",
    url: "http://localhost:3917/decks/d1",
    invited: false,
  };

  it("links a known user to the deck", () => {
    const email = shareEmail(input);
    expect(email.subject).toBe("Olga shared “Q4 <draft>” with you");
    expect(email.text).toContain(
      "Open the deck: http://localhost:3917/decks/d1",
    );
    expect(email.html).toContain("Q4 &lt;draft&gt;");
    expect(email.html).not.toContain("Q4 <draft>");
  });

  it("asks a new person to sign in", () => {
    const email = shareEmail({
      ...input,
      url: "http://localhost:3917/sign-in",
      invited: true,
    });
    expect(email.text).toContain("Sign in: http://localhost:3917/sign-in");
  });
});

describe("escapeHtml", () => {
  it("escapes the five HTML special characters", () => {
    expect(escapeHtml(`<a href="x">Tom & 'Jo'</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;Tom &amp; &#39;Jo&#39;&lt;/a&gt;",
    );
  });
});

describe("emailLayout", () => {
  it("escapes the heading, paragraphs and button", () => {
    const html = emailLayout({
      heading: "<h>",
      paragraphs: ["a & b"],
      button: { label: "<go>", url: "https://x.test/?a=1&b=2" },
    });
    expect(html).toContain("&lt;h&gt;");
    expect(html).toContain("a &amp; b");
    expect(html).toContain("&lt;go&gt;");
    expect(html).toContain('href="https://x.test/?a=1&amp;b=2"');
    expect(html).not.toContain("<h>");
  });
});

describe("linkOpenedEmail", () => {
  const input = {
    deckTitle: "<b>Q4 & more</b>",
    linkName: "brave-otter",
    viewerEmail: "anna@acme.com",
    deckUrl: "http://localhost:3917/decks/d1",
  };

  it("names the viewer when the link asked for an email", () => {
    const email = linkOpenedEmail(input);
    expect(email.subject).toBe("anna@acme.com opened “<b>Q4 & more</b>”");
    expect(email.text).toContain("Your link “brave-otter” was opened.");
    expect(email.text).toContain("<b>Q4 & more</b>");
    expect(email.text).toContain("http://localhost:3917/decks/d1");
    expect(email.html).toContain("&lt;b&gt;Q4 &amp; more&lt;/b&gt;");
    expect(email.html).not.toContain("<b>Q4");
    expect(email.html).toContain("Open the deck");
  });

  it("says someone on a new device without an email", () => {
    expect(linkOpenedEmail({ ...input, viewerEmail: null }).subject).toBe(
      "Someone on a new device opened “<b>Q4 & more</b>”",
    );
  });
});
