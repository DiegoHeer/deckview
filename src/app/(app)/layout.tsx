import { AppHeader } from "@/components/app-header";
import { readAuthEnv } from "@/lib/env";
import { requireUser } from "@/lib/session";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  return (
    <>
      <AppHeader
        user={{
          name: user.name,
          email: user.email,
          role: user.role === "admin" ? "admin" : "member",
        }}
        logoutUrl={readAuthEnv().logoutUrl}
      />
      {children}
    </>
  );
}
