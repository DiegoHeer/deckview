"use client";

import { SwitchButton } from "@/components/share/option-switch";
import type { LinkOptionsInput, PublicLinkInfo } from "@/lib/link-change";

export function EmailOption({
  link,
  disabled,
  setOptions,
}: {
  link: PublicLinkInfo;
  disabled: boolean;
  setOptions: (options: LinkOptionsInput) => void;
}) {
  const open = link.requireEmail;
  const needsSetup = !link.mailReady;

  return (
    <div className="border-b border-bd">
      <SwitchButton
        label="Ask for email"
        hint="Viewers enter an email before the deck opens"
        on={link.requireEmail}
        disabled={disabled}
        onChange={(requireEmail) => setOptions({ requireEmail })}
      />
      <div
        className="reveal motion-reduce:transition-none"
        data-open={open}
        inert={!open}
      >
        <div>
          <SwitchButton
            nested
            label={
              <>
                Verify the email
                {needsSetup && <SetupChip />}
              </>
            }
            hint="We email a code to check it"
            on={link.verifyEmail}
            disabled={disabled || (needsSetup && !link.verifyEmail)}
            onChange={(verifyEmail) => setOptions({ verifyEmail })}
          />
        </div>
      </div>
      <SwitchButton
        nested
        label="Allow comments"
        hint={
          open
            ? "Viewers who gave their email can comment"
            : "Turn on “Ask for email” first."
        }
        on={link.allowComments}
        disabled={disabled || !open}
        onChange={(allowComments) => setOptions({ allowComments })}
      />
    </div>
  );
}

function SetupChip() {
  return (
    <span className="ml-1.5 rounded-full bg-warns px-1.5 py-px text-[11px] font-medium text-warn">
      Needs email setup
    </span>
  );
}
