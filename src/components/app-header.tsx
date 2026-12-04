import Link from "next/link";
import { AccountMenu, type MenuUser } from "./account-menu";
import { Logo } from "./logo";

export function AppHeader({
  user,
  logoutUrl,
}: {
  user: MenuUser;
  logoutUrl?: string;
}) {
  return (
    <header className="flex items-center gap-3 border-b border-bd px-[max(16px,3vw)] py-2.5">
      <Link
        href="/"
        className="inline-flex items-center gap-2 text-[17px] font-semibold tracking-tight"
      >
        <Logo size={24} />
        DeckView
      </Link>
      <span className="flex-1" />
      <AccountMenu user={user} logoutUrl={logoutUrl} />
    </header>
  );
}
