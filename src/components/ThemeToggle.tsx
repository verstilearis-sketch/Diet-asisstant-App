'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { SunIcon, MoonIcon } from '@/components/icons';
import {
  parseThemeChoice, resolveTheme,
  THEME_STORAGE_KEY, THEME_EVENT, type ThemeChoice,
} from '@/lib/theme';

const OPTIONS: { id: ThemeChoice; label: string }[] = [
  { id: 'light', label: 'Light theme' },
  { id: 'system', label: 'Match system theme' },
  { id: 'dark', label: 'Dark theme' },
];

function AutoIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 3.5v17a8.5 8.5 0 0 0 0-17Z" fill="currentColor" stroke="none" />
    </svg>
  );
}

const ICONS: Record<ThemeChoice, (p: { size?: number }) => React.ReactNode> = {
  light: SunIcon,
  system: AutoIcon,
  dark: MoonIcon,
};

/**
 * Calm segmented theme switch — solid sage track, solid ink pill,
 * same language as every other segmented control. Light until the
 * person picks dark or match-system; the pick is remembered
 * locally and every toggle on the page stays in step.
 */
function subscribe(onChange: () => void) {
  window.addEventListener(THEME_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(THEME_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

export function ThemeToggle({ className = '' }: { className?: string }) {
  const choice = useSyncExternalStore(
    subscribe,
    () => parseThemeChoice(localStorage.getItem(THEME_STORAGE_KEY)),
    () => 'light' as ThemeChoice,
  );

  const apply = useCallback((next: ThemeChoice) => {
    const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.dataset.theme = resolveTheme(next, systemDark);
  }, []);

  useEffect(() => {
    apply(choice);
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onSystem = () => {
      if (parseThemeChoice(localStorage.getItem(THEME_STORAGE_KEY)) === 'system') apply('system');
    };
    media.addEventListener('change', onSystem);
    return () => media.removeEventListener('change', onSystem);
  }, [apply, choice]);

  const pick = (next: ThemeChoice) => {
    try { localStorage.setItem(THEME_STORAGE_KEY, next); } catch { /* private mode */ }
    apply(next);
    window.dispatchEvent(new CustomEvent<ThemeChoice>(THEME_EVENT, { detail: next }));
  };

  return (
    <div className={`segmented theme-toggle ${className}`} role="group" aria-label="Theme">
      {OPTIONS.map((o) => {
        const Icon = ICONS[o.id];
        const active = choice === o.id;
        return (
          <button
            key={o.id}
            type="button"
            className={`tab-btn ${active ? 'tab-btn-active' : 'tab-btn-inactive'}`}
            aria-pressed={active}
            aria-label={o.label}
            title={o.label}
            onClick={() => pick(o.id)}
          >
            <Icon size={16} />
          </button>
        );
      })}
    </div>
  );
}
