import * as m from "motion/react-m";
import { useEffect, useRef, useState } from "react";

export type FewTheme = "light" | "dark";

const THEME_KEY = "few-theme";
const DARK_THEME_COLOR = "#121416";
const LIGHT_THEME_COLOR = "#faf9f4";

export function resolveTheme(): FewTheme {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    if (saved === "dark" || saved === "light") return saved;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function applyTheme(theme: FewTheme, persist = true) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  document
    .querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    ?.setAttribute("content", theme === "dark" ? DARK_THEME_COLOR : LIGHT_THEME_COLOR);
  if (persist) {
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Storage can be unavailable in privacy-restricted contexts.
    }
  }
}

function AwakeEyes() {
  return (
    <g className="sleepy-eyes-awake" fill="currentColor">
      <rect x="21" y="18" width="4" height="10" rx="2" />
      <rect x="31" y="18" width="4" height="10" rx="2" />
    </g>
  );
}

function GroggyEyes() {
  return (
    <g className="sleepy-eyes-groggy" fill="currentColor">
      <path d="M20 20h7v5q-3 3-7 0z" />
      <path d="M30 19h7v6q-4 2-7-1z" />
    </g>
  );
}

function SleepyEyes() {
  return (
    <g className="sleepy-eyes-sleep">
      <path d="M20 24q3 4 6 0" />
      <path d="M30 24q3 4 6 0" />
    </g>
  );
}

function SleepyPeekEye() {
  return <path className="sleepy-eye-peek" d="M30 24q3 4 6 0v-2q-3-2-6 0z" />;
}

export function SleepyThemeToggle() {
  const [theme, setTheme] = useState<FewTheme>(() =>
    typeof window === "undefined" ? "light" : resolveTheme(),
  );
  const [waking, setWaking] = useState(false);
  const wakeTimer = useRef<number | null>(null);
  const isDark = theme === "dark";

  useEffect(() => {
    applyTheme(theme, false);
  }, [theme]);

  useEffect(() => {
    return () => {
      if (wakeTimer.current !== null) window.clearTimeout(wakeTimer.current);
    };
  }, []);

  function toggle() {
    const next = isDark ? "light" : "dark";
    if (
      isDark &&
      typeof window !== "undefined" &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      if (wakeTimer.current !== null) window.clearTimeout(wakeTimer.current);
      setWaking(true);
      wakeTimer.current = window.setTimeout(() => {
        setWaking(false);
        wakeTimer.current = null;
      }, 320);
    } else {
      setWaking(false);
    }
    setTheme(next);
    applyTheme(next);
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label="切换夜间模式"
      className="sleepy-toggle"
      data-theme={isDark ? "dark" : "light"}
      data-waking={waking || undefined}
      onClick={toggle}
    >
      <m.span
        className="sleepy-toggle-track"
        animate={{ backgroundColor: isDark ? "#27272a" : "#dcdcd7" }}
        transition={{ duration: 0.28 }}
      >
        <m.span
          className="sleepy-blanket"
          animate={{ x: isDark ? 0 : -42, opacity: isDark ? 1 : 0 }}
          transition={{ duration: 0.34, ease: [0.25, 0.7, 0.35, 1] }}
          aria-hidden="true"
        >
          <svg viewBox="0 0 31 30" aria-hidden="true">
            <path fill="#2563eb" d="M0 0h31v30H0z" />
            <path fill="#93b4fd" d="M22 0h9v30c-5-3-8-8-8-15s3-12-1-15z" />
          </svg>
        </m.span>
        <m.span
          className="sleepy-head"
          animate={{ x: isDark ? 22 : 0, rotate: isDark ? 90 : 0 }}
          transition={{ duration: 0.34, ease: [0.25, 0.7, 0.35, 1] }}
          aria-hidden="true"
        >
          <svg viewBox="0 0 56 46" aria-hidden="true">
            <title>{isDark ? "熟睡" : "清醒"}</title>
            {isDark ? <SleepyEyes /> : waking ? <GroggyEyes /> : <AwakeEyes />}
            {isDark ? <SleepyPeekEye /> : null}
          </svg>
        </m.span>
      </m.span>
    </button>
  );
}
