import { strToU8, zipSync } from "fflate";

const NS = {
  a: "http://schemas.openxmlformats.org/drawingml/2006/main",
  p: "http://schemas.openxmlformats.org/presentationml/2006/main",
  r: "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
  rel: "http://schemas.openxmlformats.org/package/2006/relationships",
  type: "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
  ct: "http://schemas.openxmlformats.org/package/2006/content-types",
  pml: "application/vnd.openxmlformats-officedocument.presentationml",
};
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const ROOT_NS = `xmlns:a="${NS.a}" xmlns:p="${NS.p}" xmlns:r="${NS.r}"`;

function rels(items: [id: string, type: string, target: string][]): string {
  const list = items
    .map(([id, type, target]) => {
      return `<Relationship Id="${id}" Type="${NS.type}/${type}" Target="${target}"/>`;
    })
    .join("");
  return `${XML}<Relationships xmlns="${NS.rel}">${list}</Relationships>`;
}

function contentTypes(count: number): string {
  const part = (name: string, type: string) =>
    `<Override PartName="/ppt/${name}" ContentType="${type}"/>`;
  const slides = Array.from({ length: count }, (_, i) =>
    part(`slides/slide${i + 1}.xml`, `${NS.pml}.slide+xml`),
  ).join("");
  return `${XML}<Types xmlns="${NS.ct}">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
${part("presentation.xml", `${NS.pml}.presentation.main+xml`)}
${part("slideMasters/slideMaster1.xml", `${NS.pml}.slideMaster+xml`)}
${part("slideLayouts/slideLayout1.xml", `${NS.pml}.slideLayout+xml`)}
${part("theme/theme1.xml", "application/vnd.openxmlformats-officedocument.theme+xml")}
${slides}</Types>`;
}

const SLIDE_WIDTH = { "16:9": 12192000, "4:3": 9144000 };
type Ratio = keyof typeof SLIDE_WIDTH;

function presentation(count: number, ratio: Ratio): string {
  const ids = Array.from(
    { length: count },
    (_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`,
  ).join("");
  return `${XML}<p:presentation ${ROOT_NS}>
<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>
<p:sldIdLst>${ids}</p:sldIdLst>
<p:sldSz cx="${SLIDE_WIDTH[ratio]}" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`;
}

const COLORS = ["000000", "FFFFFF", "1F2937", "F3F4F6"]
  .concat(["2563EB", "DC2626", "16A34A", "CA8A04", "9333EA", "0891B2"])
  .concat(["2563EB", "9333EA"]);
const SLOTS = ["dk1", "lt1", "dk2", "lt2"]
  .concat(["accent1", "accent2", "accent3", "accent4", "accent5", "accent6"])
  .concat(["hlink", "folHlink"]);

const THEME = `${XML}<a:theme xmlns:a="${NS.a}" name="Fixture"><a:themeElements>
<a:clrScheme name="Fixture">${SLOTS.map((s, i) => `<a:${s}><a:srgbClr val="${COLORS[i]}"/></a:${s}>`).join("")}</a:clrScheme>
<a:fontScheme name="Fixture"><a:majorFont><a:latin typeface="Carlito"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Carlito"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme>
<a:fmtScheme name="Fixture"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst>
<a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst>
<a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>
<a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme>
</a:themeElements></a:theme>`;

const EMPTY_TREE = `<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>`;

const MASTER = `${XML}<p:sldMaster ${ROOT_NS}>${EMPTY_TREE}
<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
</p:sldMaster>`;

const LAYOUT = `${XML}<p:sldLayout ${ROOT_NS} type="blank">${EMPTY_TREE}<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;

function slide(title: string): string {
  const text = title.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return `${XML}<p:sld ${ROOT_NS}><p:cSld><p:spTree>
<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>
<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>
<p:spPr><a:xfrm><a:off x="914400" y="2286000"/><a:ext cx="10363200" cy="2286000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>
<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="7200"/><a:t>${text}</a:t></a:r></a:p></p:txBody></p:sp>
</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
}

// A small but valid deck: one master, one layout, one theme, one title per slide.
export function buildPptx(
  slides: string[],
  { ratio = "16:9" }: { ratio?: Ratio } = {},
): Buffer {
  const files: Record<string, string> = {
    "[Content_Types].xml": contentTypes(slides.length),
    "_rels/.rels": rels([["rId1", "officeDocument", "ppt/presentation.xml"]]),
    "ppt/presentation.xml": presentation(slides.length, ratio),
    "ppt/_rels/presentation.xml.rels": rels([
      ["rId1", "slideMaster", "slideMasters/slideMaster1.xml"],
      ...slides.map(
        (_, i) =>
          [`rId${i + 2}`, "slide", `slides/slide${i + 1}.xml`] as [
            string,
            string,
            string,
          ],
      ),
      [`rId${slides.length + 2}`, "theme", "theme/theme1.xml"],
    ]),
    "ppt/slideMasters/slideMaster1.xml": MASTER,
    "ppt/slideMasters/_rels/slideMaster1.xml.rels": rels([
      ["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"],
      ["rId2", "theme", "../theme/theme1.xml"],
    ]),
    "ppt/slideLayouts/slideLayout1.xml": LAYOUT,
    "ppt/slideLayouts/_rels/slideLayout1.xml.rels": rels([
      ["rId1", "slideMaster", "../slideMasters/slideMaster1.xml"],
    ]),
    "ppt/theme/theme1.xml": THEME,
  };
  slides.forEach((title, i) => {
    files[`ppt/slides/slide${i + 1}.xml`] = slide(title);
    files[`ppt/slides/_rels/slide${i + 1}.xml.rels`] = rels([
      ["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"],
    ]);
  });
  const entries = Object.fromEntries(
    Object.entries(files).map(([name, xml]) => [name, strToU8(xml)]),
  );
  return Buffer.from(zipSync(entries));
}
