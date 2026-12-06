const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const DAY_MS = 86_400_000;

export function formatWhen(date: Date, now: Date): string {
  if (now.getTime() - date.getTime() < 60_000) return "just now";
  const days = calendarDaysBetween(date, now);
  if (days === 0)
    return `today ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  if (days === 1) return "yesterday";
  if (days < 7) return DAYS[date.getDay()];
  const dayMonth = `${date.getDate()} ${MONTHS[date.getMonth()]}`;
  return date.getFullYear() === now.getFullYear()
    ? dayMonth
    : `${dayMonth} ${date.getFullYear()}`;
}

export function formatMb(bytes: number): string {
  return (bytes / 1_048_576).toFixed(1);
}

function calendarDaysBetween(earlier: Date, later: Date): number {
  const start = new Date(
    earlier.getFullYear(),
    earlier.getMonth(),
    earlier.getDate(),
  );
  const end = new Date(later.getFullYear(), later.getMonth(), later.getDate());
  return Math.round((end.getTime() - start.getTime()) / DAY_MS);
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}
