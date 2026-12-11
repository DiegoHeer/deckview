import { requireAdmin } from "@/lib/session";
import { SettingsNav } from "./settings-nav";

export default async function SettingsLayout({
  children,
}: LayoutProps<"/settings">) {
  await requireAdmin();
  return (
    <main className="mx-auto grid w-full max-w-[1100px] grid-cols-[170px_minmax(0,1fr)] gap-6 px-[max(16px,3vw)] py-5 max-[700px]:grid-cols-[minmax(0,1fr)] max-[700px]:gap-4">
      <SettingsNav />
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
    </main>
  );
}
