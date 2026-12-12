// Light / dark / system appearance. The choice is saved on the profile and mirrored in the browser,
// so the sign-in screen and the first paint use it too.
import { isDarkTheme, parseTheme, type Theme } from "./domain";

export const THEME_KEY = "worldyagent.theme";

/** Runs in <head> before the first paint so the page never flashes the wrong theme. */
export const themeScript = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");var d=t==="light"?false:t==="system"?matchMedia("(prefers-color-scheme: dark)").matches:true;document.documentElement.classList.toggle("dark",d)}catch(e){}})()`;

function paint(theme: Theme) {
  document.documentElement.classList.toggle("dark", isDarkTheme(theme, window.matchMedia("(prefers-color-scheme: dark)").matches));
}

/** Browser only: call from an effect or an event handler. */
export function applyTheme(theme: Theme) {
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage can be blocked; the theme still applies for this visit.
  }
  paint(theme);
}

/** Browser only: keeps "System" in step with the device setting. Returns the cleanup. */
export function watchSystemTheme() {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const sync = () => {
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(THEME_KEY);
    } catch {
      stored = null;
    }
    paint(parseTheme(stored));
  };
  sync();
  media.addEventListener("change", sync);
  return () => media.removeEventListener("change", sync);
}
