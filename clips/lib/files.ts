import { join } from "node:path";
import { OUT } from "./record";

// The deck title comes from the file name, so these names show on camera.
export const DECK = {
  html: join(OUT, "Northwind website proposal.html"),
  v2: join(OUT, "Northwind website proposal v2.html"),
  pptx: join(OUT, "Northwind proposal.pptx"),
};

export const TITLE = {
  html: "Northwind website proposal",
  pptx: "Northwind proposal",
};

export const LINK_NAME = "brave-otter";
