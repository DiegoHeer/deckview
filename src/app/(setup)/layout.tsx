import { requireAdmin } from "@/lib/session";

// Signed-in setup steps: admin only, without the app header.
export default async function SetupLayout({ children }: LayoutProps<"/">) {
  await requireAdmin();
  return children;
}
