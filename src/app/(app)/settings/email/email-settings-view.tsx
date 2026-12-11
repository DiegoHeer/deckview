"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { Switch } from "@/components/share/option-switch";
import { useNotify } from "@/components/toast";
import type { MailSettingKey, MailSettings } from "@/lib/mail/settings";
import { setMailSwitchAction } from "./actions";

type Row = { key: MailSettingKey; label: string; hint: string };

const GROUPS: { title: string; rows: Row[] }[] = [
  {
    title: "Team",
    rows: [
      {
        key: "invite",
        label: "Invites",
        hint: "Someone is invited to DeckView, also by sharing a deck",
      },
      {
        key: "share",
        label: "Shared decks",
        hint: "A deck is shared with a teammate",
      },
    ],
  },
  {
    title: "Activity on decks",
    rows: [
      {
        key: "comment",
        label: "Comments",
        hint: "New comments and replies. Also goes to verified guests in the thread.",
      },
      {
        key: "link_opened",
        label: "Link opened",
        hint: "The deck owner hears when a public link is opened. At most one email per link every 15 minutes.",
      },
    ],
  },
];

export function EmailSettingsView({
  settings: saved,
  smtpHost,
  smtpIssues,
}: {
  settings: MailSettings;
  smtpHost: string | null;
  smtpIssues: string[];
}) {
  const say = useNotify();
  const [settings, setSettings] = useState(saved);
  const smtpOff = smtpHost === null;
  // One save at a time, so a failed save can safely flip its switch back.
  const [saving, setSaving] = useState(false);
  const groupsOff = smtpOff || !settings.enabled;

  async function change(key: MailSettingKey, on: boolean) {
    setSaving(true);
    setSettings((s) => ({ ...s, [key]: on }));
    const result = await setMailSwitchAction(key, on).catch(() => null);
    setSaving(false);
    if (result?.ok) return say(result.message);
    setSettings((s) => ({ ...s, [key]: !on }));
    say(result?.error ?? "Could not save. Try again.", true);
  }

  return (
    <>
      {smtpOff && <SmtpBanner issues={smtpIssues} />}
      <Card>
        <div className="flex items-center gap-3.5">
          <span className="grid size-9 flex-none place-items-center rounded-lg border border-bd">
            <Icon name="mail" size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <Switch
              label="Send email"
              hint={smtpHost ? `via ${smtpHost}` : "SMTP is not set"}
              on={!smtpOff && settings.enabled}
              disabled={smtpOff || saving}
              onChange={(on) => change("enabled", on)}
            />
          </div>
        </div>
      </Card>
      {!smtpOff && !settings.enabled && (
        <p className="text-[13px] text-mu">
          All email is off. Your choices below are kept for when you turn it on
          again.
        </p>
      )}
      <div
        className={`flex flex-col gap-4 ${groupsOff ? "opacity-45" : ""}`}
        inert={groupsOff}
      >
        {GROUPS.map((group) => (
          <Group key={group.title} title={group.title}>
            {group.rows.map((row) => (
              <Switch
                key={row.key}
                label={row.label}
                hint={row.hint}
                on={settings[row.key]}
                disabled={groupsOff || saving}
                onChange={(on) => change(row.key, on)}
              />
            ))}
          </Group>
        ))}
      </div>
      <Group title="Guest sign-in">
        <Switch
          label={
            <>
              Link codes{" "}
              <span className="chip ml-1 align-middle">always on</span>
            </>
          }
          hint='Guests need this code to open links with "verify email". It is sent even when "Send email" is off.'
          on
          disabled
          onChange={() => {}}
        />
      </Group>
    </>
  );
}

function SmtpBanner({ issues }: { issues: string[] }) {
  return (
    <div className="rounded-lg border border-bd bg-warns px-3.5 py-3 text-sm">
      {issues.length > 0 ? (
        <>
          <b className="block font-medium">
            Email is off: SMTP is not set up right.
          </b>
          Check {issues.join(", ")}.
        </>
      ) : (
        <>
          <b className="block font-medium">Email is off: SMTP is not set.</b>
          Set <code className="font-mono text-[13px]">SMTP_HOST</code> and{" "}
          <code className="font-mono text-[13px]">SMTP_FROM</code> to send
          email. See the docs.
        </>
      )}
    </div>
  );
}

function Group({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2" aria-label={title}>
      <h2 className="font-mono text-xs font-medium tracking-[.06em] text-mu uppercase">
        {title}
      </h2>
      <Card>{children}</Card>
    </section>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-bd bg-bg px-4 py-1">
      {children}
    </div>
  );
}
