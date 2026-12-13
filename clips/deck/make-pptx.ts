import PptxGenJS from "pptxgenjs";

// A PowerPoint copy of version 1 of the example deck, with real text, for the
// upload clip. It follows the HTML deck's content, not its pixels.

const C = {
  paper: "F6F3EE",
  ink: "141414",
  grey: "6D6860",
  line: "DDD7CE",
  or: "FF5A1F",
};
// The app image draws Calibri with its metric twin Carlito; Instrument Sans is not there.
const FONT = "Calibri";
const W = 13.333;

type Slide = ReturnType<PptxGenJS["addSlide"]>;

function frame(pptx: PptxGenJS, label: string, n: number): Slide {
  const s = pptx.addSlide();
  s.background = { color: C.paper };
  s.addText(label, {
    x: 0.7,
    y: 0.45,
    w: 6,
    h: 0.4,
    fontFace: FONT,
    fontSize: 13,
    bold: true,
    color: C.ink,
  });
  s.addText("Northwind × Halftone", {
    x: W - 4.7,
    y: 0.45,
    w: 4,
    h: 0.4,
    fontFace: FONT,
    fontSize: 12,
    color: C.grey,
    align: "right",
  });
  if (n > 1)
    s.addText(String(n), {
      x: W - 1.5,
      y: 6.75,
      w: 0.8,
      h: 0.4,
      fontFace: FONT,
      fontSize: 12,
      color: C.grey,
      align: "right",
    });
  return s;
}

function title(s: Slide, text: string, size = 36) {
  s.addText(text, {
    x: 0.7,
    y: 1.1,
    w: 10.5,
    h: 1.5,
    fontFace: FONT,
    fontSize: size,
    bold: true,
    color: C.ink,
    valign: "top",
  });
}

function columns(
  s: Slide,
  items: [string, string][],
  y: number,
  accent = C.ink,
) {
  const w = (W - 1.4 - 0.4 * (items.length - 1)) / items.length;
  items.forEach(([head, body], i) => {
    const x = 0.7 + i * (w + 0.4);
    s.addShape("rect", {
      x,
      y,
      w,
      h: 0.04,
      fill: { color: accent },
      line: { color: accent },
    });
    s.addText(head, {
      x,
      y: y + 0.15,
      w,
      h: 0.5,
      fontFace: FONT,
      fontSize: 18,
      bold: true,
      color: C.ink,
    });
    s.addText(body, {
      x,
      y: y + 0.7,
      w,
      h: 1.2,
      fontFace: FONT,
      fontSize: 14,
      color: C.grey,
      valign: "top",
    });
  });
}

function bar(s: Slide, label: string, pct: number, y: number, hot: boolean) {
  s.addText(label, {
    x: 0.7,
    y,
    w: 1.4,
    h: 0.45,
    fontFace: FONT,
    fontSize: 13,
    color: C.grey,
  });
  const color = hot ? C.or : C.line;
  s.addShape("rect", {
    x: 2.2,
    y,
    w: (5.6 * pct) / 100,
    h: 0.45,
    fill: { color },
    line: { color },
  });
  s.addText(`${pct}%`, {
    x: 2.3,
    y,
    w: 1,
    h: 0.45,
    fontFace: FONT,
    fontSize: 12,
    bold: true,
    color: hot ? "FFFFFF" : C.ink,
  });
}

/** Writes the PowerPoint copy of version 1 to `outFile`. */
export async function makePptx(outFile: string): Promise<void> {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.title = "Northwind × Halftone: website proposal";

  const cover = pptx.addSlide();
  cover.background = { color: C.paper };
  cover.addText("Halftone", {
    x: 0.7,
    y: 0.45,
    w: 4,
    h: 0.4,
    fontFace: FONT,
    fontSize: 14,
    bold: true,
    color: C.ink,
  });
  cover.addText("Proposal", {
    x: W - 4.7,
    y: 0.45,
    w: 4,
    h: 0.4,
    fontFace: FONT,
    fontSize: 12,
    color: C.grey,
    align: "right",
  });
  for (let y = 0; y < 6; y++) {
    for (let x = 0; x < 6; x++) {
      const r = 0.32 * ((x + (5 - y)) / 10) ** 1.4;
      if (r > 0.03)
        cover.addShape("ellipse", {
          x: 8.6 + x * 0.7 - r / 2,
          y: 1.3 + y * 0.7 - r / 2,
          w: r,
          h: r,
          fill: { color: C.or },
          line: { color: C.or },
        });
    }
  }
  cover.addText("A Northwind site that sells on a phone", {
    x: 0.7,
    y: 3.2,
    w: 7.4,
    h: 2.2,
    fontFace: FONT,
    fontSize: 48,
    bold: true,
    color: C.ink,
    valign: "bottom",
  });
  cover.addText(
    "Website redesign proposal for Sam Carter, Head of Digital, Northwind Bikes\n14 January 2027",
    {
      x: 0.7,
      y: 5.6,
      w: 8,
      h: 0.9,
      fontFace: FONT,
      fontSize: 14,
      color: C.grey,
    },
  );

  let s = frame(pptx, "What we heard", 2);
  title(s, "What we heard on our first call");
  columns(
    s,
    [
      [
        "“People find us on Instagram, then give up on the site.”",
        "Sam Carter, Head of Digital",
      ],
      [
        "“Customers walk in with a screenshot of last year’s model.”",
        "Lotte de Vries, Dealer manager",
      ],
      [
        "“A price change still needs a ticket to the agency.”",
        "Emma Fischer, E-commerce lead",
      ],
    ],
    3.6,
    C.or,
  );

  s = frame(pptx, "Where things stand", 3);
  title(s, "Most visits are on a phone. Most orders are not.");
  s.addText("Share of visits", {
    x: 0.7,
    y: 2.9,
    w: 5,
    h: 0.4,
    fontFace: FONT,
    fontSize: 13,
    bold: true,
    color: C.ink,
  });
  bar(s, "Phone", 71, 3.35, true);
  bar(s, "Desktop", 29, 3.9, false);
  s.addText("Share of online orders", {
    x: 0.7,
    y: 4.6,
    w: 5,
    h: 0.4,
    fontFace: FONT,
    fontSize: 13,
    bold: true,
    color: C.ink,
  });
  bar(s, "Phone", 34, 5.05, true);
  bar(s, "Desktop", 66, 5.6, false);
  s.addText("Northwind analytics, October to December 2026", {
    x: 0.7,
    y: 6.3,
    w: 6,
    h: 0.35,
    fontFace: FONT,
    fontSize: 11,
    color: C.grey,
  });
  s.addText("4 taps", {
    x: 8.8,
    y: 3.6,
    w: 3.8,
    h: 1.2,
    fontFace: FONT,
    fontSize: 64,
    bold: true,
    color: C.ink,
  });
  s.addText("to find the nearest dealer on a phone. On desktop it takes one.", {
    x: 8.8,
    y: 4.9,
    w: 3.8,
    h: 0.9,
    fontFace: FONT,
    fontSize: 13,
    color: C.grey,
  });

  s = frame(pptx, "Goals", 4);
  title(s, "Three things the new site must do");
  columns(
    s,
    [
      ["50%", "of online orders come from a phone, up from 34%."],
      ["1 tap", "to the nearest dealer, from every product page."],
      ["Same day", "price and stock changes, made by your own team."],
    ],
    3.8,
    C.or,
  );

  s = frame(pptx, "The question", 5);
  s.addText(
    "How might we make the phone the easiest place to buy a Northwind?",
    {
      x: 0.7,
      y: 1.8,
      w: 11.5,
      h: 3.6,
      fontFace: FONT,
      fontSize: 48,
      bold: true,
      color: C.ink,
      valign: "middle",
    },
  );

  s = frame(pptx, "Our approach", 6);
  title(s, "Four phases, one team from start to finish");
  columns(
    s,
    [
      [
        "Discovery · 2 weeks",
        "Read the numbers, talk to six dealers, agree on the site map.",
      ],
      [
        "Design · 5 weeks",
        "Two directions on real phones. You pick one, we refine it twice.",
      ],
      [
        "Build · 4 weeks",
        "Product pages, dealer finder, a CMS your team can use.",
      ],
      [
        "Launch and tune · 1 week",
        "Go live, watch the numbers, fix what we find.",
      ],
    ],
    3.8,
  );

  s = frame(pptx, "Timeline", 7);
  title(s, "12 weeks, live on 23 April");
  const day = (m: number, d: number) => ([0, 28, 59][m] + d - 1) / 120;
  const tx = 3.2;
  const tw = W - 0.7 - tx;
  const months = ["February", "March", "April", "May"];
  for (const [i, m] of months.entries()) {
    s.addText(m, {
      x: tx + (i * tw) / 4,
      y: 3.1,
      w: tw / 4,
      h: 0.35,
      fontFace: FONT,
      fontSize: 12,
      color: C.grey,
    });
  }
  const phases: [string, number, number, string, boolean][] = [
    ["Discovery", day(0, 1), day(0, 13), "2 wk", false],
    ["Design", day(0, 15), day(1, 20), "5 wk", false],
    ["Build", day(1, 22), day(2, 17), "4 wk", false],
    ["Launch and tune", day(2, 19), day(2, 24), "1 wk", true],
  ];
  phases.forEach(([name, a, b, w, hot], i) => {
    const y = 3.6 + i * 0.6;
    const color = hot ? C.or : C.ink;
    s.addText(name, {
      x: 0.7,
      y,
      w: 2.4,
      h: 0.45,
      fontFace: FONT,
      fontSize: 13,
      bold: true,
      color: C.ink,
    });
    s.addText(w, {
      x: tx + a * tw,
      y,
      w: (b - a) * tw,
      h: 0.45,
      fontFace: FONT,
      fontSize: 11,
      color: "FFFFFF",
      fill: { color },
    });
  });
  s.addText("Kick-off 1 Feb · Design sign-off 19 Mar · Live 23 Apr", {
    x: tx,
    y: 6.1,
    w: tw,
    h: 0.4,
    fontFace: FONT,
    fontSize: 12,
    color: C.grey,
  });

  s = frame(pptx, "Scope", 8);
  title(s, "What is in, and what is not");
  columns(
    s,
    [
      [
        "In",
        "Home, range, product and dealer pages\nDealer finder with opening hours\nCMS set-up and two training sessions\nTests with 5 Northwind customers on their own phones",
      ],
      [
        "Not in",
        "Checkout: we keep your current one\nDealer stock feeds\nNew photography\nHosting after launch",
      ],
    ],
    3.2,
  );

  s = frame(pptx, "Selected work", 9);
  title(s, "Brightwater Roasters: phone orders up 41%");
  s.addShape("rect", {
    x: 0.7,
    y: 3.0,
    w: 6,
    h: 3.4,
    fill: { color: "2E4A3B" },
    line: { color: "2E4A3B" },
  });
  s.addText("Fresh beans, every Friday", {
    x: 1.1,
    y: 3.4,
    w: 4.5,
    h: 1,
    fontFace: FONT,
    fontSize: 24,
    bold: true,
    color: C.paper,
  });
  s.addText(
    "A new shop for a coffee roaster with 3 cafés. Built phone first, live in 10 weeks.",
    {
      x: 7.2,
      y: 3.0,
      w: 5.4,
      h: 1,
      fontFace: FONT,
      fontSize: 15,
      color: C.ink,
    },
  );
  s.addText(
    "“Halftone asked better questions about our customers than we did.”\nInes Moreau, Founder, Brightwater Roasters",
    {
      x: 7.2,
      y: 4.3,
      w: 5.4,
      h: 1.6,
      fontFace: FONT,
      fontSize: 15,
      color: C.grey,
    },
  );

  s = frame(pptx, "Team", 10);
  title(s, "The people you will work with");
  columns(
    s,
    [
      ["Maya Lindqvist", "Partner, design lead"],
      ["Tom Brandt", "Project lead, your daily contact"],
      ["Elif Kaya", "Product designer"],
      ["Jonas Weber", "Developer"],
    ],
    3.8,
  );

  s = frame(pptx, "Estimate", 11);
  title(s, "€24,800 for the whole project");
  const head = { fontFace: FONT, fontSize: 12, color: C.grey };
  const cell = { fontFace: FONT, fontSize: 13, color: C.ink };
  const total = { fontFace: FONT, fontSize: 16, bold: true, color: C.ink };
  s.addTable(
    [
      [
        { text: "Phase", options: head },
        { text: "Days", options: { ...head, align: "right" } },
        { text: "Fee", options: { ...head, align: "right" } },
      ],
      ...[
        ["Discovery", "6", "€4,800"],
        ["Design", "12", "€9,600"],
        ["Build (Dutch and German)", "10", "€8,000"],
        ["Launch and tune", "3", "€2,400"],
      ].map(([p, d, f]) => [
        { text: p, options: cell },
        { text: d, options: { ...cell, align: "right" as const } },
        { text: f, options: { ...cell, align: "right" as const } },
      ]),
      [
        { text: "Total", options: total },
        { text: "31", options: { ...total, align: "right" } },
        { text: "€24,800", options: { ...total, align: "right" } },
      ],
    ],
    {
      x: 0.7,
      y: 2.6,
      w: W - 1.4,
      colW: [8.3, 1.5, 2.13],
      border: { type: "solid", pt: 0.75, color: C.line },
    },
  );
  s.addText(
    "Day rate €800, excl. VAT. 40% at kick-off, 30% at design sign-off, 30% at launch. Valid until 12 February 2027.",
    {
      x: 0.7,
      y: 6.1,
      w: 11.5,
      h: 0.5,
      fontFace: FONT,
      fontSize: 13,
      color: C.grey,
    },
  );

  s = frame(pptx, "What happens next", 12);
  title(s, "What happens next");
  columns(
    s,
    [
      ["21 January", "A 30-minute call for your questions."],
      ["28 January", "You confirm the scope and sign."],
      ["1 February", "Kick-off at your office in Utrecht."],
    ],
    3.4,
    C.or,
  );
  s.addText("Maya Lindqvist · maya@halftone.example", {
    x: 0.7,
    y: 5.8,
    w: 8,
    h: 0.5,
    fontFace: FONT,
    fontSize: 15,
    bold: true,
    color: C.ink,
  });

  await pptx.writeFile({ fileName: outFile });
}
