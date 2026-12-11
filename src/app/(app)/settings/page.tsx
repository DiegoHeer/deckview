import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/session";

export default async function SettingsPage() {
  await requireAdmin();
  redirect("/settings/users");
}
