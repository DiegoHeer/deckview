import { readFileSync } from "node:fs";
import { join } from "node:path";

// The Halftone × Northwind proposal: the example deck of the demo clips.
// All names, numbers and dates are made up.

export type DeckVersion = 1 | 2;

const FONT = join(
  process.cwd(),
  "clips/deck/fonts/InstrumentSans-Variable.woff2",
);

type Line = { phase: string; scope: string; days: number };

const DAY_RATE = 800;
const euro = (n: number) => `€${n.toLocaleString("en-GB")}`;

function estimate(version: DeckVersion): Line[] {
  return [
    {
      phase: "Discovery",
      scope: "Analytics review, interviews with 6 dealers, site map",
      days: 6,
    },
    {
      phase: "Design",
      scope: "Two directions, two rounds of feedback, phone first",
      days: 12,
    },
    version === 1
      ? {
          phase: "Build",
          scope: "Dealer finder, product pages, Dutch and German",
          days: 10,
        }
      : {
          phase: "Build",
          scope: "Dealer finder, product pages, Dutch at launch",
          days: 7,
        },
    {
      phase: "Launch and tune",
      scope: "Go live, two weeks of fixes, training for your team",
      days: 3,
    },
  ];
}

const MARK = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="5" r="4"/><circle cx="14" cy="5" r="3"/><circle cx="21" cy="5" r="1.8"/><circle cx="5" cy="14" r="3"/><circle cx="14" cy="14" r="1.8"/><circle cx="5" cy="21" r="1.8"/></svg>`;

function coverDots(): string {
  let out = "";
  for (let y = 0; y < 10; y++) {
    for (let x = 0; x < 10; x++) {
      const r = Math.max(0, 4.6 * ((x + (9 - y)) / 18) ** 1.4);
      if (r > 0.35)
        out += `<circle cx="${x * 10 + 5}" cy="${y * 10 + 5}" r="${r.toFixed(2)}"/>`;
    }
  }
  return `<svg class="dots" viewBox="0 0 100 100" aria-hidden="true">${out}</svg>`;
}

const top = (label: string) =>
  `<div class="top"><span class="mark">${label}</span><span>Northwind × Halftone</span></div>`;

function slide(n: number, body: string, extra = ""): string {
  return `<section class="slide${extra}" id="${n}">${body}${n > 1 ? `<span class="pg">${n}</span>` : ""}</section>`;
}

// Day of the Feb–May axis as a percentage; 1 Feb 2027 is a Monday.
const at = (month: 0 | 1 | 2, day: number) =>
  ((([0, 28, 59] as const)[month] + day - 1) / 120) * 100;

function timeline(): string {
  const phases: [string, number, number, string, boolean?][] = [
    ["Discovery", at(0, 1), at(0, 13), "2 wk"],
    ["Design", at(0, 15), at(1, 20), "5 wk"],
    ["Build", at(1, 22), at(2, 17), "4 wk"],
    ["Launch and tune", at(2, 19), at(2, 24), "1 wk", true],
  ];
  const rows = phases
    .map(
      ([name, from, to, weeks, hot]) =>
        `<div class="row"><b>${name}</b><div class="track"><i class="${hot ? "hot" : ""}" style="left:${from.toFixed(2)}%;width:${(to - from).toFixed(2)}%">${hot ? `<span>${weeks}</span>` : weeks}</i></div></div>`,
    )
    .join("");
  const milestones: [string, number][] = [
    ["Kick-off 1 Feb", at(0, 1)],
    ["Design sign-off 19 Mar", at(1, 19)],
    ["Live 23 Apr", at(2, 23)],
  ];
  const marks = milestones
    .map(
      ([text, x]) =>
        `<span style="left:${Math.max(x, 4).toFixed(2)}%">${text}</span>`,
    )
    .join("");
  return `<div class="tl">
<div class="axis"><div></div><div><span>February</span><span>March</span><span>April</span><span>May</span></div></div>
${rows}
<div class="ms"><div></div><div class="track">${marks}</div></div>
</div>`;
}

function estimateSlide(version: DeckVersion): string {
  const lines = estimate(version);
  const days = lines.reduce((sum, l) => sum + l.days, 0);
  const total = euro(days * DAY_RATE);
  const rows = lines
    .map(
      (l) =>
        `<tr><td>${l.phase}<small>${l.scope}</small></td><td class="n">${l.days}</td><td class="n">${euro(l.days * DAY_RATE)}</td></tr>`,
    )
    .join("");
  const title =
    version === 1
      ? `${total} for the whole project`
      : `${total} with Dutch at launch`;
  return `${top("Estimate")}
<h2>${title}</h2>
<table class="est">
<thead><tr><th>Phase</th><th class="n">Days</th><th class="n">Fee</th></tr></thead>
<tbody>${rows}</tbody>
<tfoot><tr><td>Total</td><td class="n">${days}</td><td class="n">${total}</td></tr></tfoot>
</table>
<p class="terms">Day rate €800, excl. VAT. 40% at kick-off, 30% at design sign-off, 30% at launch. Valid until 12 February 2027.</p>`;
}

function slides(version: DeckVersion): string[] {
  return [
    `<div class="top"><span class="mark">${MARK}Halftone</span><span>Proposal</span></div>
${coverDots()}
<h2>A Northwind site that sells on a phone</h2>
<p class="meta"><b>Website redesign proposal</b> for Sam Carter, Head of Digital, Northwind Bikes<br>14 January 2027</p>`,

    `${top("What we heard")}
<h2>What we heard on our first call</h2>
<div class="quotes">
<blockquote><p>“People find us on Instagram, then give up on the site.”</p><cite>Sam Carter, Head of Digital</cite></blockquote>
<blockquote><p>“Customers walk in with a screenshot of last year’s model.”</p><cite>Lotte de Vries, Dealer manager</cite></blockquote>
<blockquote><p>“A price change still needs a ticket to the agency.”</p><cite>Emma Fischer, E-commerce lead</cite></blockquote>
</div>`,

    `${top("Where things stand")}
<h2>Most visits are on a phone. Most orders are not.</h2>
<div class="chart">
<div>
<div class="grp"><h3>Share of visits</h3>
<div class="bar">Phone<i class="hot" style="width:71%"><span>71%</span></i></div>
<div class="bar">Desktop<i style="width:29%"><span>29%</span></i></div>
</div>
<div class="grp"><h3>Share of online orders</h3>
<div class="bar">Phone<i class="hot" style="width:34%"><span>34%</span></i></div>
<div class="bar">Desktop<i style="width:66%"><span>66%</span></i></div>
</div>
<p class="src">Northwind analytics, October to December 2026</p>
</div>
<div class="big"><strong>4 taps</strong><p>to find the nearest dealer on a phone. On desktop it takes one.</p></div>
</div>`,

    `${top("Goals")}
<h2>Three things the new site must do</h2>
<ol class="goals">
<li><strong>50%</strong><p>of online orders come from a phone, up from 34%.</p></li>
<li><strong>1 tap</strong><p>to the nearest dealer, from every product page.</p></li>
<li><strong>Same day</strong><p>price and stock changes, made by your own team.</p></li>
</ol>`,

    `${top("The question")}
<h2 class="huge">How might we make the phone the easiest place to buy a Northwind?</h2>`,

    `${top("Our approach")}
<h2>Four phases, one team from start to finish</h2>
<ol class="phases">
<li><b>Discovery</b><span>2 weeks</span><p>Read the numbers, talk to six dealers, agree on the site map.</p></li>
<li><b>Design</b><span>5 weeks</span><p>Two directions on real phones. You pick one, we refine it twice.</p></li>
<li><b>Build</b><span>4 weeks</span><p>Product pages, dealer finder, a CMS your team can use.</p></li>
<li><b>Launch and tune</b><span>1 week</span><p>Go live, watch the numbers, fix what we find.</p></li>
</ol>`,

    `${top("Timeline")}
<h2>12 weeks, live on 23 April</h2>
${timeline()}`,

    `${top("Scope")}
<h2>What is in, and what is not</h2>
<div class="scope">
<div><h3>In</h3><ul><li>Home, range, product and dealer pages</li><li>Dealer finder with opening hours</li><li>CMS set-up and two training sessions</li><li>Tests with 5 Northwind customers on their own phones</li></ul></div>
<div><h3>Not in</h3><ul><li>Checkout: we keep your current one</li><li>Dealer stock feeds</li><li>New photography</li><li>Hosting after launch</li></ul></div>
</div>`,

    `${top("Selected work")}
<h2>Brightwater Roasters: phone orders up 41%</h2>
<div class="case">
<div class="shot" aria-hidden="true"><div class="bar3"><i></i><i></i><i></i></div><div class="hero"><b>Fresh beans, every Friday</b><span>Order before Thursday noon</span><em>Shop the range</em></div><div class="tiles"><i></i><i></i><i></i></div></div>
<div><p>A new shop for a coffee roaster with 3 cafés. Built phone first, live in 10 weeks.</p>
<blockquote><p>“Halftone asked better questions about our customers than we did.”</p><cite>Ines Moreau, Founder, Brightwater Roasters</cite></blockquote></div>
</div>`,

    `${top("Team")}
<h2>The people you will work with</h2>
<ul class="team">
<li><b>Maya Lindqvist</b><span>Partner, design lead</span></li>
<li><b>Tom Brandt</b><span>Project lead, your daily contact</span></li>
<li><b>Elif Kaya</b><span>Product designer</span></li>
<li><b>Jonas Weber</b><span>Developer</span></li>
</ul>`,

    estimateSlide(version),

    `${top("What happens next")}
<h2>What happens next</h2>
<ol class="next">
<li><b>21 January</b><p>A 30-minute call for your questions.</p></li>
<li><b>28 January</b><p>You confirm the scope and sign.</p></li>
<li><b>1 February</b><p>Kick-off at your office in Utrecht.</p></li>
</ol>
<p class="contact">Maya Lindqvist · maya@halftone.example</p>`,
  ];
}

const STYLE = `
*{box-sizing:border-box}
html,body{margin:0;height:100%;background:#e9e5de;overflow:hidden}
body{display:grid;place-items:center;font-family:"Instrument Sans",system-ui,sans-serif}
main{width:min(100vw,177.78vh);aspect-ratio:16/9;position:relative;container-type:inline-size}
.slide{--paper:#f6f3ee;--ink:#141414;--grey:#6d6860;--line:#ddd7ce;--or:#ff5a1f;
  position:absolute;inset:0;display:none;flex-direction:column;overflow:hidden;
  background:var(--paper);color:var(--ink);padding:5cqw 5.5cqw;font-size:2.2cqw;line-height:1.35}
.slide.on{display:flex}
p{margin:0}
.top{position:relative;z-index:1;display:flex;justify-content:space-between;align-items:center;font-size:1.7cqw;color:var(--grey)}
.mark{display:flex;align-items:center;gap:.8cqw;color:var(--ink);font-weight:700;font-size:1.9cqw;letter-spacing:-.01em}
.mark svg{width:2.4cqw;height:2.4cqw;fill:var(--ink)}
h2{font-size:4.6cqw;line-height:1.05;letter-spacing:-.025em;margin:3.2cqw 0 0;font-weight:700;max-width:80%}
h2.huge{font-size:6.4cqw;max-width:88%;margin:auto 0}
h3{margin:0 0 1cqw;font-size:1.7cqw;font-weight:600}
.pg{position:absolute;right:6.5cqw;bottom:4cqw;font-size:1.8cqw;color:var(--grey)}
.slide:first-child h2{font-size:7cqw;max-width:58%;margin-top:auto}
.meta{margin-top:2.4cqw;color:var(--grey);font-size:1.8cqw}
.meta b{color:var(--ink);font-weight:600}
.dots{position:absolute;right:-9cqw;top:11cqw;width:42cqw;height:42cqw;fill:var(--or)}
.quotes{display:grid;grid-template-columns:repeat(3,1fr);gap:3cqw;margin-top:auto;margin-bottom:4cqw}
blockquote{margin:0;border-left:.3cqw solid var(--or);padding-left:1.8cqw}
blockquote p{font-size:2.3cqw;line-height:1.25;font-weight:500}
cite{display:block;margin-top:1.2cqw;font-style:normal;font-size:1.6cqw;color:var(--grey)}
.chart{display:grid;grid-template-columns:1fr 26cqw;gap:5cqw;margin-top:auto;align-items:end}
.grp{margin-bottom:2.6cqw}
.bar{display:grid;grid-template-columns:9cqw 1fr;align-items:center;gap:1.2cqw;margin:.7cqw 0;font-size:1.8cqw;color:var(--grey)}
.bar i{display:block;height:3.4cqw;background:var(--line);border-radius:.4cqw;position:relative}
.bar i.hot{background:var(--or)}
.bar i span{position:absolute;left:1cqw;top:50%;transform:translateY(-50%);font-style:normal;font-weight:600;color:var(--ink);font-size:1.6cqw}
.bar i.hot span{color:#fff}
.big{border-left:.3cqw solid var(--ink);padding-left:2cqw;margin-bottom:2.6cqw}
.big strong{display:block;font-size:7.6cqw;line-height:1;letter-spacing:-.04em;font-weight:700;white-space:nowrap}
.big p{margin-top:.8cqw;font-size:1.7cqw;color:var(--grey)}
.src{font-size:1.5cqw;color:var(--grey)}
.goals,.phases,.next{list-style:none;padding:0;margin:auto 0 3cqw;display:grid;gap:3cqw}
.goals{grid-template-columns:repeat(3,1fr)}
.goals strong{display:block;font-size:5.6cqw;line-height:1;letter-spacing:-.03em;color:var(--or);white-space:nowrap}
.goals p{margin-top:1cqw;font-size:1.9cqw}
.phases{grid-template-columns:repeat(4,1fr);gap:2cqw}
.phases li{border-top:.3cqw solid var(--ink);padding-top:1.4cqw}
.phases li:last-child{border-color:var(--or)}
.phases b{display:block;font-size:2.2cqw}
.phases span{display:block;color:var(--grey);font-size:1.7cqw;margin:.3cqw 0 1cqw}
.phases p{font-size:1.7cqw}
.tl{margin-top:auto;font-size:1.6cqw}
.axis,.row{display:grid;grid-template-columns:14cqw 1fr;align-items:center}
.axis div:last-child{display:grid;grid-template-columns:repeat(4,1fr);color:var(--grey);border-bottom:.15cqw solid var(--line);padding-bottom:.8cqw}
.row{border-bottom:.15cqw solid var(--line);height:5.2cqw}
.row b{font-weight:600}
.track{position:relative;height:100%}
.track i{position:absolute;top:1.2cqw;bottom:1.2cqw;background:var(--ink);border-radius:.4cqw;color:var(--paper);font-style:normal;font-size:1.6cqw;display:flex;align-items:center;padding:0 1cqw;white-space:nowrap}
.track i.hot{background:var(--or);padding:0}
.track i.hot span{position:absolute;left:calc(100% + .8cqw);color:var(--or);font-weight:600}
.ms{display:grid;grid-template-columns:14cqw 1fr;margin-top:1.6cqw;color:var(--grey);font-size:1.6cqw}
.ms .track{height:3cqw}
.ms span{position:absolute;top:0;transform:translateX(-50%);white-space:nowrap}
.ms span::before{content:"";display:block;width:1.2cqw;height:1.2cqw;background:var(--or);transform:rotate(45deg);margin:0 auto .5cqw}
.scope{display:grid;grid-template-columns:1fr 1fr;gap:4cqw;margin:auto 0 3cqw}
.scope ul{margin:0;padding:0;list-style:none}
.scope li{padding:.9cqw 0;border-bottom:.15cqw solid var(--line);font-size:1.9cqw}
.scope div:last-child li{color:var(--grey)}
.case{display:grid;grid-template-columns:1.1fr 1fr;gap:4cqw;margin:auto 0 2cqw;align-items:center}
.case>div:last-child>p{font-size:1.9cqw;margin-bottom:2.4cqw}
.shot{aspect-ratio:16/10;border-radius:.8cqw;background:#1f2a24;overflow:hidden;box-shadow:0 .4cqw 1.6cqw #0002;display:flex;flex-direction:column}
.bar3{display:flex;gap:.5cqw;padding:.8cqw;background:#e9e5de}
.bar3 i{width:.8cqw;height:.8cqw;border-radius:50%;background:#c9c2b6}
.hero{flex:1;padding:3cqw;color:#f6f3ee;display:flex;flex-direction:column;gap:.6cqw;background:linear-gradient(135deg,#2e4a3b,#1f2a24)}
.hero b{font-size:2.6cqw;line-height:1.05;max-width:70%}
.hero span{font-size:1.3cqw;opacity:.8}
.hero em{margin-top:auto;align-self:flex-start;font-style:normal;font-size:1.3cqw;background:#e8b04a;color:#1f2a24;padding:.5cqw 1.1cqw;border-radius:.4cqw;font-weight:600}
.tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:.6cqw;padding:.6cqw;background:#f6f3ee}
.tiles i{height:4cqw;border-radius:.3cqw;background:#ddd7ce}
.team{list-style:none;padding:0;margin:auto 0 3cqw;display:grid;grid-template-columns:repeat(4,1fr);gap:2cqw}
.team li{border-top:.3cqw solid var(--ink);padding-top:1.4cqw}
.team b{display:block;font-size:2.2cqw}
.team span{display:block;color:var(--grey);font-size:1.7cqw;margin-top:.4cqw}
table.est{width:100%;border-collapse:collapse;margin-top:2cqw;font-size:1.65cqw}
.est th{font-weight:500;color:var(--grey);text-align:left;padding:0 0 .7cqw;border-bottom:.15cqw solid var(--ink)}
.est td{padding:.55cqw 0;border-bottom:.15cqw solid var(--line);vertical-align:top}
.est td small{display:block;color:var(--grey);font-size:1.4cqw;margin-top:.1cqw}
.est .n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.est tfoot td{border:0;font-weight:700;font-size:2.2cqw;padding-top:.8cqw}
.terms{margin-top:.8cqw;font-size:1.5cqw;color:var(--grey);max-width:85%}
.next{grid-template-columns:repeat(3,1fr);margin-bottom:2cqw}
.next li{border-top:.3cqw solid var(--or);padding-top:1.4cqw}
.next b{display:block;font-size:2.6cqw}
.next p{margin-top:.6cqw;font-size:1.9cqw}
.contact{font-size:2cqw;font-weight:600;margin:1cqw 0}
`;

// Arrow keys, Space, Page Up/Down, Home/End and a swipe move; the hash (#1–#12) names the slide.
const SCRIPT = `
const all = [...document.querySelectorAll(".slide")];
const at = () => Math.max(1, Math.min(all.length, Number(location.hash.slice(1)) || 1));
const show = () => all.forEach((s, i) => s.classList.toggle("on", i + 1 === at()));
const go = (n) => { location.hash = "#" + Math.max(1, Math.min(all.length, n)); };
addEventListener("hashchange", show);
addEventListener("keydown", (e) => {
  if (["ArrowRight", "ArrowDown", "PageDown", " "].includes(e.key)) go(at() + 1);
  else if (["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key)) go(at() - 1);
  else if (e.key === "Home") go(1);
  else if (e.key === "End") go(all.length);
  else return;
  e.preventDefault();
});
let startX = null;
addEventListener("touchstart", (e) => { startX = e.touches[0].clientX; }, { passive: true });
addEventListener("touchend", (e) => {
  if (startX === null) return;
  const dx = e.changedTouches[0].clientX - startX;
  startX = null;
  if (Math.abs(dx) > 40) go(at() + (dx < 0 ? 1 : -1));
});
show();
`;

/** The whole deck as one self-contained HTML file: the font is embedded, nothing loads from the network. */
export function deckHtml(version: DeckVersion): string {
  const font = readFileSync(FONT).toString("base64");
  const body = slides(version)
    .map((html, i) => slide(i + 1, html))
    .join("\n");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Northwind × Halftone: website proposal</title>
<style>
@font-face{font-family:"Instrument Sans";font-weight:400 700;font-style:normal;src:url(data:font/woff2;base64,${font}) format("woff2")}
${STYLE}</style>
</head>
<body>
<main>
${body}
</main>
<script>${SCRIPT}</script>
</body>
</html>
`;
}
