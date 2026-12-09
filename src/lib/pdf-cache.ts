type Loading<T> = { promise: Promise<T>; destroy: () => void };

// Open documents keyed by a stable id (the version), not by the signed URL,
// which changes on every page load. Past `max`, the least used is destroyed.
export function createPdfCache<T>(
  open: (src: string) => Loading<T>,
  max: number,
) {
  const entries = new Map<string, Loading<T>>();

  function drop(id: string, entry: Loading<T>) {
    if (entries.get(id) === entry) entries.delete(id);
    entry.destroy();
  }

  return {
    get(id: string, src: string): Promise<T> {
      const found = entries.get(id);
      if (found) {
        entries.delete(id);
        entries.set(id, found);
        return found.promise;
      }
      const entry = open(src);
      entries.set(id, entry);
      entry.promise.catch(() => drop(id, entry));
      if (entries.size > max) {
        const [oldId, oldest] = entries.entries().next().value as [
          string,
          Loading<T>,
        ];
        drop(oldId, oldest);
      }
      return entry.promise;
    },
  };
}
