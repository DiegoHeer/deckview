// pdf.js touches browser globals when it loads, so it is imported on demand.
export function loadPdf(src: string) {
  let destroyed = false;
  let inner: { destroy: () => Promise<void> } | undefined;
  const promise = import("pdfjs-dist").then((pdfjs) => {
    if (destroyed) throw new Error("destroyed");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url,
    ).toString();
    const task = pdfjs.getDocument({ url: src, enableXfa: false });
    inner = task;
    return task.promise;
  });
  return {
    promise,
    destroy: () => {
      destroyed = true;
      inner?.destroy();
    },
  };
}
