"use client";

import { useState } from "react";
import { parseTheme, THEMES, type Theme } from "@/lib/theme";
import { Icon } from "./icon";
import { setThemeAction } from "./theme-actions";

const OPTIONS: Record<
  Theme,
  { label: string; icon: "system" | "sun" | "moon" }
> = {
  system: { label: "System", icon: "system" },
  light: { label: "Light", icon: "sun" },
  dark: { label: "Dark", icon: "moon" },
};

// Rendered only inside the open menu, so it never runs on the server.
export function ThemePicker() {
  const [theme, setTheme] = useState(readPageTheme);

  function pick(next: Theme) {
    setTheme(next);
    applyPageTheme(next);
    void setThemeAction(next);
  }

  return (
    <div className="mb-1 flex items-center justify-between border-b border-bd px-2 pt-1 pb-2 text-sm">
      <span className="flex items-center gap-2">
        <Icon name="theme" />
        Theme
      </span>
      <fieldset className="seg p-0.5" aria-label="Theme">
        {THEMES.map((option) => (
          <button
            key={option}
            type="button"
            aria-label={OPTIONS[option].label}
            data-tip={OPTIONS[option].label}
            role="menuitemradio"
            aria-checked={theme === option}
            onClick={() => pick(option)}
            className="grid h-6 w-7 place-items-center p-0 hover:text-ink"
          >
            <Icon name={OPTIONS[option].icon} size={14} />
          </button>
        ))}
      </fieldset>
    </div>
  );
}

function readPageTheme(): Theme {
  return parseTheme(document.documentElement.dataset.theme);
}

function applyPageTheme(theme: Theme) {
  const root = document.documentElement;
  if (theme === "system") delete root.dataset.theme;
  else root.dataset.theme = theme;
}
