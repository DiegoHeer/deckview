import { ToastProvider } from "@/components/toast";
import { requireUser } from "@/lib/session";

// The viewer has its own toolbar: no app header, no upload drop zone.
export default async function ViewerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireUser();
  return <ToastProvider>{children}</ToastProvider>;
}
