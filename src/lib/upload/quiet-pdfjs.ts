// pdf.js looks for @napi-rs/canvas when it loads in Node. The standalone build leaves that
// optional package out, and the server only reads PDFs, so these lines are only noise.
const CANVAS_WARNINGS = [
  'Warning: Cannot load "@napi-rs/canvas" package',
  "Warning: Cannot polyfill `DOMMatrix`",
  "Warning: Cannot polyfill `Path2D`",
];

function isCanvasWarning(first: unknown): boolean {
  return (
    typeof first === "string" &&
    CANVAS_WARNINGS.some((prefix) => first.startsWith(prefix))
  );
}

export async function withoutCanvasWarnings<T>(
  load: () => Promise<T>,
): Promise<T> {
  const warn = console.warn;
  console.warn = (...args: unknown[]) => {
    if (!isCanvasWarning(args[0])) warn(...args);
  };
  try {
    return await load();
  } finally {
    console.warn = warn;
  }
}
