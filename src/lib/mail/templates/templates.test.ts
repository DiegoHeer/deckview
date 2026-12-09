import { describe, expect, it } from "vitest";
import { commentEmail } from "./comment";
import { inviteEmail } from "./invite";
import { emailLayout, escapeHtml, renderEmail } from "./layout";
import { linkCodeEmail } from "./link-code";
import { linkOpenedEmail } from "./link-opened";
import { shareEmail } from "./share";

describe("inviteEmail", () => {
  it("names the inviter and links to the sign-in page", () => {
    const email = inviteEmail({
      inviterName: "Diego <Admin>",
      signInUrl: "http://localhost:3917/sign-in",
      appUrl: "http://localhost:3917",
    });
    expect(email.subject).toBe("Diego <Admin> invited you to DeckView");
    expect(email.text).toContain(
      "Sign in with your work account to see the decks shared with you.",
    );
    expect(email.text).toContain("Sign in: http://localhost:3917/sign-in");
    expect(email.html).toContain("Diego &lt;Admin&gt;");
    expect(email.html).toContain('href="http://localhost:3917/sign-in"');
    expect(email.text).toContain(
      "You got this because Diego <Admin> invited you to DeckView.",
    );
  });
});

describe("shareEmail", () => {
  const input = {
    sharerName: "Olga",
    deckTitle: "Q4 <draft>",
    url: "http://localhost:3917/decks/d1",
    invited: false,
    appUrl: "http://localhost:3917",
  };

  it("links a known user to the deck", () => {
    const email = shareEmail(input);
    expect(email.subject).toBe("Olga shared “Q4 <draft>” with you");
    expect(email.text).toContain(
      "Open the deck: http://localhost:3917/decks/d1",
    );
    expect(email.html).toContain("Q4 &lt;draft&gt;");
    expect(email.html).not.toContain("Q4 <draft>");
    expect(email.text).toContain(
      "You got this because Olga shared a deck with you on DeckView.",
    );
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
  const content = {
    heading: "H",
    paragraphs: ["P"],
    button: { label: "Go", url: "https://decks.test/x?a=1&b=2" },
    footer: "Because <you>.",
    appUrl: "https://decks.test",
  };

  it("shows the logo from the attachment", () => {
    expect(emailLayout(content)).toContain('src="cid:logo@deckview"');
  });

  it("uses no style block, svg or flexbox", () => {
    const html = emailLayout(content);
    for (const bad of ["<style", "<svg", "display:flex", "display: flex"]) {
      expect(html).not.toContain(bad);
    }
  });

  it("repeats the button url as an escaped fallback link", () => {
    const url = /https:\/\/decks\.test\/x\?a=1&amp;b=2/g;
    expect(emailLayout(content).match(url)?.length).toBe(3);
  });

  it("escapes the footer and shows the app host", () => {
    const html = emailLayout(content);
    expect(html).toContain("Because &lt;you&gt;.");
    expect(html).toContain(">decks.test<");
  });

  it("escapes the heading, paragraphs and button", () => {
    const html = emailLayout({
      heading: "<h>",
      paragraphs: ["a & b"],
      button: { label: "<go>", url: "https://x.test/?a=1&b=2" },
      footer: "f",
      appUrl: "https://x.test",
    });
    expect(html).toContain("&lt;h&gt;");
    expect(html).toContain("a &amp; b");
    expect(html).toContain("&lt;go&gt;");
    expect(html).toContain('href="https://x.test/?a=1&amp;b=2"');
    expect(html).not.toContain("<h>");
  });
});

describe("renderEmail", () => {
  it("ends the plain text with the footer and the app host", () => {
    const email = renderEmail("S", {
      heading: "H",
      paragraphs: ["P"],
      button: { label: "Go", url: "https://decks.test/x" },
      footer: "Because <you>.",
      appUrl: "https://decks.test",
    });
    expect(email.text.endsWith("\n\nBecause <you>.\ndecks.test")).toBe(true);
  });
});

describe("linkOpenedEmail", () => {
  const input = {
    deckTitle: "<b>Q4 & more</b>",
    linkName: "brave-otter",
    viewerEmail: "anna@acme.com",
    analyticsUrl: "http://localhost:3917/decks/d1/analytics",
    appUrl: "http://localhost:3917",
  };

  it("names the viewer when the link asked for an email", () => {
    const email = linkOpenedEmail(input);
    expect(email.subject).toBe("anna@acme.com opened “<b>Q4 & more</b>”");
    expect(email.text).toContain("Your link “brave-otter” was opened.");
    expect(email.text).toContain("<b>Q4 & more</b>");
    expect(email.text).toContain("http://localhost:3917/decks/d1/analytics");
    expect(email.html).toContain("&lt;b&gt;Q4 &amp; more&lt;/b&gt;");
    expect(email.html).not.toContain("<b>Q4");
    expect(email.text).toContain(
      "See the analytics: http://localhost:3917/decks/d1/analytics",
    );
    expect(email.text).toContain(
      "You got this because you own this deck. You get at most one alert per link every 15 minutes.",
    );
  });

  it("says someone on a new device without an email", () => {
    expect(linkOpenedEmail({ ...input, viewerEmail: null }).subject).toBe(
      "Someone on a new device opened “<b>Q4 & more</b>”",
    );
  });
});

describe("linkCodeEmail", () => {
  const email = linkCodeEmail({
    deckTitle: "Q4 <draft>",
    code: "482913",
    appUrl: "https://decks.example.com",
  });

  it("puts the code first in the subject", () => {
    expect(email.subject).toBe("482913 is your code for “Q4 <draft>”");
  });

  it("shows the code instead of a button", () => {
    expect(email.html).toContain("482913");
    expect(email.html).not.toContain("Button not working?");
    expect(email.html).toContain("The code works for 10 minutes.");
    expect(email.html).toContain("Q4 &lt;draft&gt;");
    expect(email.text).toContain("Your code: 482913");
  });

  it("shows the app host in the footer", () => {
    expect(email.html).toContain("decks.example.com");
    expect(email.text).toContain("decks.example.com");
  });
});

describe("commentEmail", () => {
  const input = {
    deckTitle: "Q4 <draft>",
    who: "Sam <S>",
    excerpt: "Fix this & that",
    url: "http://localhost:3917/decks/d1?comment=c1",
  };

  it("shows who wrote what and links to the comment", () => {
    const email = commentEmail(input);
    expect(email.subject).toBe("New comments on “Q4 <draft>”");
    expect(email.text).toContain("Sam <S> wrote: “Fix this & that”");
    expect(email.text).toContain("Open the deck to see all comments.");
    expect(email.text).toContain(`Open the comment: ${input.url}`);
    expect(email.text).toContain(
      "You get at most one comment email per deck every 15 minutes.",
    );
  });

  it("escapes HTML", () => {
    const email = commentEmail({ ...input, excerpt: "<script>x</script>" });
    expect(email.html).toContain("Sam &lt;S&gt; wrote");
    expect(email.html).toContain("&lt;script&gt;x&lt;/script&gt;");
    expect(email.html).not.toContain("<script>");
  });

  it("cuts a long excerpt at 200 characters", () => {
    const long = commentEmail({ ...input, excerpt: "a".repeat(201) });
    expect(long.text).toContain(`“${"a".repeat(200)}…”`);
    const exact = commentEmail({ ...input, excerpt: "a".repeat(200) });
    expect(exact.text).toContain(`“${"a".repeat(200)}”`);
  });
});
