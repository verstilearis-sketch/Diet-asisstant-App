// ── Theme choice ────────────────────────────────────────────────
// Light is the default on every device, whatever the system says
// (Slex, 31 Dec 2026: phone was dark green from system dark while
// the laptop was light — he wants the light theme everywhere).
// Dark or match-system only when the person explicitly picks it
// in the theme toggle; the pick is remembered on this device only.

export type ThemeChoice = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'zaiq-theme';
export const THEME_EVENT = 'zaiq-theme-change';

export function parseThemeChoice(value: unknown): ThemeChoice {
  return value === 'light' || value === 'dark' || value === 'system' ? value : 'light';
}

export function resolveTheme(choice: ThemeChoice, systemDark: boolean): ResolvedTheme {
  if (choice === 'light' || choice === 'dark') return choice;
  return systemDark ? 'dark' : 'light';
}

/** Runs before first paint so the page never flashes the wrong theme.
 *  No stored choice → light, even on a system-dark phone. */
export const THEME_INIT_SCRIPT = `(function(){try{var c=localStorage.getItem('${THEME_STORAGE_KEY}');var d=c==='dark'||(c==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light';}catch(e){}})();`;
