'use client';

import { useEffect, useId, useState } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion';

// Arrive fast, settle long — one expo curve for every figure motion.
const EXPO = [0.16, 1, 0.3, 1] as const;

/** Animated figure that tweens to its real value; static under reduced motion. */
export function CountUp({
  value,
  decimals = 0,
  suffix = '',
}: {
  value: number;
  decimals?: number;
  suffix?: string;
}) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(reduce ? value : 0);
  const spring = useSpring(mv, { stiffness: 55, damping: 18, mass: 0.9 });
  const text = useTransform(spring, (v) =>
    `${v.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}${suffix}`,
  );
  const [shown, setShown] = useState(() =>
    reduce ? `${value.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}${suffix}` : `0${suffix}`,
  );

  useEffect(() => { mv.set(value); }, [mv, value]);
  useEffect(() => text.on('change', setShown), [text]);

  return <span style={{ fontVariantNumeric: 'tabular-nums' }}>{shown}</span>;
}

/**
 * Semicircle calorie gauge driven by one tweened value: the arc and the
 * number move together, so the figure never disagrees with the shape.
 */
export function CalorieGauge({ consumed, goal }: { consumed: number; goal: number }) {
  const reduce = useReducedMotion();
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const pct = goal > 0 ? Math.min(1, Math.max(0, consumed / goal)) : 0;
  const mv = useMotionValue(reduce ? pct : 0);
  const spring = useSpring(mv, { stiffness: 45, damping: 17, mass: 1 });
  const [arc, setArc] = useState(reduce ? pct : 0);

  useEffect(() => { mv.set(pct); }, [mv, pct]);
  useEffect(() => spring.on('change', (v) => setArc(Math.min(1, Math.max(0, v)))), [spring]);

  return (
    <div style={{ textAlign: 'center' }} role="img" aria-label={`${consumed} of ${goal} kilocalories logged today`}>
      <svg viewBox="0 0 240 138" style={{ width: '100%', maxWidth: 320, display: 'block', margin: '0 auto' }} aria-hidden="true">
        <defs>
          <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#9ccdb2" />
            <stop offset="55%" stopColor="#2f6b4f" />
            <stop offset="100%" stopColor="#245640" />
          </linearGradient>
        </defs>
        <path d="M30 125 A90 90 0 0 1 210 125" fill="none" stroke="var(--color-surface2)" strokeWidth={18} strokeLinecap="round" />
        <motion.path
          d="M30 125 A90 90 0 0 1 210 125"
          fill="none"
          stroke={`url(#${id}g)`}
          strokeWidth={18}
          strokeLinecap="round"
          strokeDasharray={283}
          initial={false}
          animate={{ strokeDashoffset: 283 * (1 - arc) }}
          transition={{ duration: reduce ? 0 : 0.9, ease: EXPO }}
        />
      </svg>
      <div style={{ marginTop: '-3.1rem' }}>
        <div style={{ fontSize: 'var(--fs-title)', fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.1, whiteSpace: 'nowrap' }}>
          <CountUp value={consumed} />
          <span style={{ fontSize: 'var(--fs-caption)', fontWeight: 650, color: 'var(--color-muted)' }}> / {goal.toLocaleString('en-IN')} kcal</span>
        </div>
        <div className="metric-label" style={{ marginTop: '0.2rem' }}>
          {Math.round(pct * 100)}% of today&apos;s target
        </div>
      </div>
    </div>
  );
}
