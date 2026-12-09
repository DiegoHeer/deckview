import type { Seen } from "@/db/analytics";

// "5/8" with a ring when the version's slide count is known, else "5 seen".
export function SeenRing({ seen }: { seen: Seen }) {
  if (seen.total === null) {
    return <span className="font-mono text-[13px]">{seen.slides} seen</span>;
  }
  const share = Math.min(100, Math.round((seen.slides / seen.total) * 100));
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-[13px]">
      <span
        aria-hidden
        className="inline-block size-4 rounded-full"
        style={{
          background: `conic-gradient(var(--ac) ${share}%, var(--bd) 0)`,
        }}
      />
      <span>
        {seen.slides}/{seen.total}
      </span>
    </span>
  );
}
