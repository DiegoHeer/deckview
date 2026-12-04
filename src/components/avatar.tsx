export function initials(person: { name: string; email: string }): string {
  return (person.name || person.email)
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

export function Avatar({
  person,
}: {
  person: { name: string; email: string };
}) {
  return (
    <span
      aria-hidden="true"
      className="grid size-7 flex-none place-items-center rounded-full bg-ac text-xs font-semibold text-white"
    >
      {initials(person)}
    </span>
  );
}
