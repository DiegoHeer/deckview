import Link from "next/link";
import { Suspense } from "react";
import { AccountMenu, type MenuUser } from "./account-menu";
import { HeaderSearch } from "./header-search";
import { Logo } from "./logo";
import { UploadButton } from "./upload/upload-button";

export function AppHeader({
  user,
  logoutUrl,
}: {
  user: MenuUser;
  logoutUrl?: string;
}) {
  return (
    <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-bd bg-bg px-[max(16px,3vw)] py-2.5">
      <Link
        href="/"
        className="inline-flex flex-none items-center gap-2 text-[17px] font-semibold tracking-tight"
      >
        <Logo size={24} />
        DeckView
      </Link>
      <Suspense>
        <HeaderSearch />
      </Suspense>
      <span className="flex-1" />
      <UploadButton />
      <AccountMenu user={user} logoutUrl={logoutUrl} />
    </header>
  );
}
