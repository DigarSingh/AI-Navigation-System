export const THEME_STORAGE_KEY = "ai_nav_theme";
export const SYSTEM_DARK_QUERY = "(prefers-color-scheme: dark)";

export type Theme = "light" | "dark";

export function readTheme(): Theme | null {
  try {
    const value = window.localStorage.getItem(THEME_STORAGE_KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}
