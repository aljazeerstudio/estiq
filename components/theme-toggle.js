"use client";

import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { cx } from "@/components/ui";

const subscribe = () => () => {};

/** Light / dark switch: a small square track with a sliding block, mono labels. */
export function ThemeToggle({ className, withLabel }) {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const dark = mounted && resolvedTheme === "dark";
  const label = dark ? "Switch to light theme" : "Switch to dark theme";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label={label}
      title={label}
      onClick={() => setTheme(dark ? "light" : "dark")}
      className={cx("group inline-flex h-8 shrink-0 items-center gap-2.5 px-1.5 text-ink-3 transition-colors hover:text-ink", className)}
    >
      {withLabel && <span className="label">{dark ? "Dark" : "Light"}</span>}
      <span className="relative flex h-[18px] w-[34px] items-center border border-line-strong">
        <span
          className={cx(
            "absolute top-[2px] h-3 w-3 transition-[left,background-color] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]",
            dark ? "left-[18px] bg-accent" : "left-[2px] bg-ink"
          )}
        />
      </span>
    </button>
  );
}
