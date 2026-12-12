import type { StarlightRouteData } from "@astrojs/starlight/route-data";

type SidebarEntry = StarlightRouteData["sidebar"][number];

const holdsCurrent = (entry: SidebarEntry): boolean =>
  entry.type === "link" ? entry.isCurrent : entry.entries.some(holdsCurrent);

/** The label of the top-level sidebar group that holds the current page. */
export function currentGroupLabel(sidebar: SidebarEntry[]): string | undefined {
  return sidebar.find((entry) => entry.type === "group" && holdsCurrent(entry))?.label;
}
