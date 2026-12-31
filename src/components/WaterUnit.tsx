'use client';

import { useCallback, useSyncExternalStore } from 'react';
import {
  parseWaterUnit, WATER_UNIT_STORAGE_KEY, WATER_UNIT_EVENT, type WaterUnit,
} from '@/lib/water';

function subscribe(onChange: () => void) {
  window.addEventListener(WATER_UNIT_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(WATER_UNIT_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** Persisted litres/glasses preference, synced across every toggle. */
export function useWaterUnit(): [WaterUnit, (u: WaterUnit) => void] {
  const unit = useSyncExternalStore(
    subscribe,
    () => parseWaterUnit(localStorage.getItem(WATER_UNIT_STORAGE_KEY)),
    () => 'litres' as WaterUnit,
  );
  const setUnit = useCallback((next: WaterUnit) => {
    try { localStorage.setItem(WATER_UNIT_STORAGE_KEY, next); } catch { /* private mode */ }
    window.dispatchEvent(new CustomEvent<WaterUnit>(WATER_UNIT_EVENT, { detail: next }));
  }, []);
  return [unit, setUnit];
}

/** Calm segmented litres ⇄ glasses switch, same language as cm/ft. */
export function WaterUnitToggle() {
  const [unit, setUnit] = useWaterUnit();
  return (
    <span className="segmented" role="group" aria-label="Water unit" style={{ padding: '0.15rem' }}>
      {(['litres', 'glasses'] as const).map((u) => (
        <button
          key={u}
          type="button"
          aria-pressed={unit === u}
          className={`tab-btn ${unit === u ? 'tab-btn-active' : 'tab-btn-inactive'}`}
          style={{ padding: '0.3rem 0.75rem', fontSize: 'var(--fs-caption)' }}
          onClick={() => setUnit(u)}
        >
          {u === 'litres' ? 'Litres' : 'Glasses'}
        </button>
      ))}
    </span>
  );
}
