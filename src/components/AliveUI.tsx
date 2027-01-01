'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { adjustPortion, portionRange, type AdjustedPortion } from '@/lib/portions';

// ── Coach orb ───────────────────────────────────────────────────
// A breathing gradient orb with a leaf-heart core. Idle breathes;
// `celebrate` flips it into a happy bounce (food just logged).
// Reduced-motion users get a still orb (CSS handles it).

export function CoachOrb({ size = 56, celebrate = false }: { size?: number; celebrate?: boolean }) {
  return (
    <span
      className={`coach-orb${celebrate ? ' is-celebrating' : ''}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <span className="coach-orb-core">
        <svg width={size * 0.44} height={size * 0.44} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 21c-4.5-2.6-7-5.6-7-9.2C5 8.4 7.2 6 10 6c.8 0 1.5.2 2 .6C12.5 6.2 13.2 6 14 6c2.8 0 5 2.4 5 5.8 0 3.6-2.5 6.6-7 9.2Z"
            fill="currentColor" opacity="0.95"
          />
          <path d="M12 6.6c.3-1.6 1.3-2.8 3-3.4-.2 1.8-1.1 3-2.6 3.7" fill="currentColor" opacity="0.75" />
        </svg>
      </span>
      <span className="coach-orb-ring" />
    </span>
  );
}

// ── Coach presence (home) ───────────────────────────────────────
// Orb + one-line thought bubble from yesterday's real data.
// Bounces when today's logged count rises. Tap opens the coach.

export function CoachPresence({
  line, loggedCount, onOpen,
}: {
  line: string;
  loggedCount: number;
  onOpen: () => void;
}) {
  const [celebrate, setCelebrate] = useState(false);
  const prev = useRef(loggedCount);
  useEffect(() => {
    if (loggedCount > prev.current) {
      setCelebrate(true);
      const t = window.setTimeout(() => setCelebrate(false), 1400);
      prev.current = loggedCount;
      return () => window.clearTimeout(t);
    }
    prev.current = loggedCount;
  }, [loggedCount]);

  return (
    <button type="button" className="coach-presence" onClick={onOpen} aria-label="Open your health coach">
      <CoachOrb size={58} celebrate={celebrate} />
      <span className="coach-bubble">
        <span className="coach-bubble-eyebrow">Your coach</span>
        <span className="coach-bubble-line">{line}</span>
        <span className="coach-bubble-cta">Tap to talk →</span>
      </span>
    </button>
  );
}

// ── Progress rings ──────────────────────────────────────────────
// Concentric Apple-Watch-style rings. Values are real tracker
// numbers passed in; a ring at 100% glows and earns its tick.

export interface RingDatum {
  id: string;
  label: string;
  value: number;
  target: number;
  display: string;
  color: string;
}

export function ProgressRings({ rings }: { rings: RingDatum[] }) {
  const size = 168;
  const stroke = 13;
  const gap = 5;
  const closed = rings.filter((r) => r.target > 0 && r.value >= r.target).length;
  return (
    <div className="progress-rings">
      <div className="progress-rings-svg" role="img"
        aria-label={rings.map((r) => `${r.label} ${r.display}`).join(', ')}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          {rings.map((r, i) => {
            const radius = size / 2 - stroke / 2 - i * (stroke + gap);
            const circ = 2 * Math.PI * radius;
            const pct = r.target > 0 ? Math.min(1, Math.max(0, r.value / r.target)) : 0;
            const done = pct >= 1;
            return (
              <g key={r.id} transform={`rotate(-90 ${size / 2} ${size / 2})`}>
                <circle cx={size / 2} cy={size / 2} r={radius} fill="none"
                  stroke="var(--color-surface2)" strokeWidth={stroke} />
                <circle
                  cx={size / 2} cy={size / 2} r={radius} fill="none"
                  stroke={r.color} strokeWidth={stroke} strokeLinecap="round"
                  strokeDasharray={circ}
                  strokeDashoffset={circ * (1 - pct)}
                  className={`progress-ring-arc${done ? ' is-closed' : ''}`}
                />
              </g>
            );
          })}
        </svg>
        <div className="progress-rings-center" aria-hidden="true">
          <strong>{closed}/{rings.length}</strong>
          <span>rings closed</span>
        </div>
      </div>
      <ul className="progress-rings-legend">
        {rings.map((r) => {
          const pct = r.target > 0 ? Math.round(Math.min(1, r.value / r.target) * 100) : 0;
          const done = r.target > 0 && r.value >= r.target;
          return (
            <li key={r.id}>
              <span className="progress-ring-dot" style={{ background: r.color }} aria-hidden="true" />
              <span className="progress-ring-label">{r.label}</span>
              <span className="progress-ring-value">{r.display}</span>
              <span className={`progress-ring-pct${done ? ' is-closed' : ''}`}>{done ? '✓ 100%' : `${pct}%`}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ── Portion visualizer ──────────────────────────────────────────
// A thali plate that fills as you drag. Grams snap to 10g; home
// units, kcal and protein update live. Parent logs the adjusted
// numbers via onChange — the user's portion is what's honoured.

const SLICE_COLORS = ['#2f6b4f', '#d97706', '#7fb069', '#c1666b'];

function slicePath(cx: number, cy: number, r: number, a0: number, a1: number): string {
  if (a1 - a0 >= Math.PI * 2 - 0.001) {
    return `M ${cx - r} ${cy} a ${r} ${r} 0 1 0 ${r * 2} 0 a ${r} ${r} 0 1 0 ${-r * 2} 0`;
  }
  const x0 = cx + r * Math.cos(a0); const y0 = cy + r * Math.sin(a0);
  const x1 = cx + r * Math.cos(a1); const y1 = cy + r * Math.sin(a1);
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M ${cx} ${cy} L ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1} Z`;
}

export function PortionVisualizer({
  name, calories, proteinG, onChange,
}: {
  name: string;
  calories: number;
  proteinG: number;
  onChange?: (adj: AdjustedPortion) => void;
}) {
  const range = useMemo(() => portionRange(name, calories), [name, calories]);
  const [grams, setGrams] = useState(range.base);
  useEffect(() => { setGrams(range.base); }, [range.base, name]);
  const adj = useMemo(
    () => adjustPortion(name, calories, proteinG, grams),
    [name, calories, proteinG, grams],
  );
  const changed = adj.grams !== range.base;

  const totalGrams = adj.components.reduce((a, c) => a + c.grams, 0) || 1;
  // Plate area fills with portion: base portion ≈ two-thirds full.
  const fillR = 52 * Math.sqrt(Math.min(1, adj.factor / 1.5));
  let angle = -Math.PI / 2;
  const slices = adj.components.map((c, i) => {
    const sweep = (c.grams / totalGrams) * Math.PI * 2;
    const d = slicePath(70, 70, Math.max(6, fillR), angle, angle + sweep);
    angle += sweep;
    return { d, color: SLICE_COLORS[i % SLICE_COLORS.length], name: c.name };
  });

  return (
    <div className="portion-viz">
      <div className="portion-viz-plate" aria-hidden="true">
        <svg width="140" height="140" viewBox="0 0 140 140">
          <circle cx="70" cy="70" r="66" className="portion-plate-rim" />
          <circle cx="70" cy="70" r="54" className="portion-plate-well" />
          {slices.map((s, i) => (
            <path key={`${s.name}-${i}`} d={s.d} fill={s.color} opacity="0.88" className="portion-slice" />
          ))}
          <circle cx="70" cy="70" r="7" className="portion-plate-center" />
        </svg>
        <span className="portion-steam" />
      </div>
      <div className="portion-viz-body">
        <div className="portion-viz-head">
          <strong>How much will you eat?</strong>
          <span className="portion-viz-grams">~{adj.grams}g</span>
        </div>
        <input
          type="range"
          className="portion-slider"
          min={range.min}
          max={range.max}
          step={10}
          value={adj.grams}
          aria-label={`Portion size for ${name}, grams`}
          onChange={(e) => {
            const g = Number(e.target.value);
            setGrams(g);
            onChange?.(adjustPortion(name, calories, proteinG, g));
          }}
        />
        <div className="portion-viz-scale" aria-hidden="true">
          <span>Less</span><span>Planned ~{range.base}g</span><span>More</span>
        </div>
        <p className="portion-viz-line">
          Eat ~{adj.components.map((c) => `${c.unit} ${c.name.toLowerCase()} (~${c.grams}g)`).join(' + ')}
        </p>
        <div className="portion-viz-stats">
          <span><strong>~{adj.calories}</strong> kcal</span>
          <span><strong>{adj.proteinG}g</strong> protein</span>
          {changed && (
            <button type="button" className="portion-reset"
              onClick={() => { setGrams(range.base); onChange?.(adjustPortion(name, calories, proteinG, range.base)); }}>
              Reset to planned
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
