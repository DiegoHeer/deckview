import { requireUser } from "@/lib/session";

export default async function HomePage() {
  await requireUser();
  return (
    <main className="flex flex-1 flex-col gap-1 px-[max(16px,3vw)] py-5">
      <h1 className="text-2xl font-semibold tracking-tight">Your decks</h1>
      <p className="text-[13px] text-mu">Decks you upload will show here.</p>
    </main>
  );
}
