import type { Metadata } from "next";
import { getDb } from "@/db/client";
import { readSmtpEnv, smtpEnvIssues } from "@/lib/mail/config";
import { readMailSettings } from "@/lib/mail/settings";
import { requireAdmin } from "@/lib/session";
import { EmailSettingsView } from "./email-settings-view";

export const metadata: Metadata = { title: "Email" };

export default async function EmailSettingsPage() {
  await requireAdmin();
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Email</h1>
        <p className="text-[13px] text-mu">
          Choose which emails DeckView sends. This is for everyone on the team.
        </p>
      </div>
      <EmailSettingsView
        settings={readMailSettings(getDb())}
        smtpHost={readSmtpEnv()?.host ?? null}
        smtpIssues={smtpEnvIssues()}
      />
    </>
  );
}
