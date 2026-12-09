export function CommentMark({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span
      role="img"
      aria-label={`${count} ${count === 1 ? "comment" : "comments"}`}
      className="ml-2 whitespace-nowrap font-sans text-xs text-mu"
    >
      💬 {count}
    </span>
  );
}
