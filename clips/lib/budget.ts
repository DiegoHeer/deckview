const MB = 1_000_000;
const MAIN_LIMIT = 3;
const CLIP_LIMIT = 2;
const TOTAL_LIMIT = 15;

const mb = (bytes: number) => (bytes / MB).toFixed(1);

/** One message per clip over its limit, and one when all clips together are over. */
export function overBudget(sizes: Record<string, number>): string[] {
  const messages = Object.entries(sizes).flatMap(([name, bytes]) => {
    const limit = name === "main" ? MAIN_LIMIT : CLIP_LIMIT;
    return bytes > limit * MB
      ? [`${name} is ${mb(bytes)} MB (limit ${limit} MB)`]
      : [];
  });
  const total = Object.values(sizes).reduce((sum, n) => sum + n, 0);
  if (total > TOTAL_LIMIT * MB) {
    messages.push(`all clips are ${mb(total)} MB (limit ${TOTAL_LIMIT} MB)`);
  }
  return messages;
}
