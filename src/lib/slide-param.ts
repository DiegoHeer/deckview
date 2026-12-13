/** The 1-based slide number from `?slide=`, or null when it is missing or not a positive whole number. */
export function slideParam(raw: string | string[] | undefined): number | null {
  if (typeof raw !== "string" || !/^[1-9]\d*$/.test(raw)) return null;
  return Number(raw);
}

/** The viewer address of a version, opened on the given 1-based slide. */
export function versionHref(
  home: string,
  number: number,
  current: number,
  slide: number | null,
): string {
  const params = new URLSearchParams();
  if (number !== current) params.set("v", String(number));
  if (slide !== null && slide > 1) params.set("slide", String(slide));
  const query = params.toString();
  return query ? `${home}?${query}` : home;
}
