// Day/night theme. Stored per device (localStorage) and applied as <html data-theme="dark">.
// The inline script in the root layout applies it before paint, so there's no flash.

export const THEME_KEY = "tb-theme";
export const THEME_EVENT = "tb-theme-change";

/** Runs before React hydrates (see RootLayout). */
export const THEME_INIT_SCRIPT = `try{if(localStorage.getItem("${THEME_KEY}")==="dark")document.documentElement.dataset.theme="dark"}catch(e){}`;

export function isNight(): boolean {
  return typeof document !== "undefined" && document.documentElement.dataset.theme === "dark";
}

export function setNight(night: boolean) {
  if (night) document.documentElement.dataset.theme = "dark";
  else delete document.documentElement.dataset.theme;
  try {
    localStorage.setItem(THEME_KEY, night ? "dark" : "light");
  } catch {
    // private mode / blocked storage: the theme still applies for this visit
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}
