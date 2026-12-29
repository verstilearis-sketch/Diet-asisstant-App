'use client';

import { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import type { DailyLog } from '@/lib/storage';
import {
  adherenceSeries,
  buildMilestones,
  buildWrapped,
  loggedDays,
  streaks,
} from '@/lib/milestones';
import { CalorieGauge, CountUp } from './CalorieGauge';

const EXPO = [0.16, 1, 0.3, 1] as const;
type Scope = 'today' | 'week' | 'month';

export interface ShowcaseMeal {
  label: string;
  name: string;
  calories: number;
  done: boolean;
}

interface Props {
  logs: DailyLog[];
  today: string;
  todayLog: DailyLog;
  calorieGoal: number;
  proteinTargetG: number;
  proteinTodayG: number;
  waterTargetL: number;
  meals: ShowcaseMeal[];
  onOpenTracker: () => void;
  onOpenMeals: () => void;
}

function Tile({
  tone, label, value, decimals = 0, suffix = '', sub, delay,
}: {
  tone: string; label: string; value: number; decimals?: number;
  suffix?: string; sub: string; delay: number;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={`tile ${tone}`}
      initial={reduce ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.9, ease: EXPO, delay }}
    >
      <div className="metric-label">{label}</div>
      <div style={{ fontSize: 'clamp(1.7rem, 3vw, 2.3rem)', fontWeight: 800, letterSpacing: '-0.035em', lineHeight: 1.15, marginTop: '0.3rem' }}>
        <CountUp value={value} decimals={decimals} suffix={suffix} />
      </div>
      <div style={{ fontSize: '0.8rem', color: 'var(--color-muted)', marginTop: '0.25rem', lineHeight: 1.5 }}>{sub}</div>
    </motion.div>
  );
}

export function DashboardShowcase({
  logs, today, todayLog, calorieGoal, proteinTargetG, proteinTodayG,
  waterTargetL, meals, onOpenTracker, onOpenMeals,
}: Props) {
  const [scope, setScope] = useState<Scope>('today');
  const [lens, setLens] = useState<number | null>(null);
  const reduce = useReducedMotion();

  const allLogs = useMemo(() => {
    const byDate = new Map(logs.map((l) => [l.date, l]));
    byDate.set(todayLog.date, todayLog);
    return [...byDate.values()];
  }, [logs, todayLog]);

  const days = loggedDays(allLogs);
  const { current: currentStreak, best: bestStreak } = streaks(allLogs, today);
  const milestones = buildMilestones(allLogs, today, waterTargetL);
  const earned = milestones.filter((m) => m.earned);
  const nextMilestone = milestones.find((m) => !m.earned);
  const wrapped = buildWrapped(allLogs, today, waterTargetL);
  const bars = adherenceSeries(allLogs, today, calorieGoal, 14);
  const heatDays = bars.slice(-7);
  const byDate = new Map(allLogs.map((l) => [l.date, l]));

  const scopeDays = scope === 'today' ? 1 : scope === 'week' ? 7 : 30;
  const windowLogs = days.filter((l) => {
    const age = (Date.parse(today) - Date.parse(l.date)) / 86_400_000;
    return age >= 0 && age < scopeDays;
  });
  const windowMeals = windowLogs.reduce(
    (n, l) => n + l.mealsCompleted.filter(Boolean).length + (l.extraMeals?.length ?? 0), 0,
  );
  const windowWater = windowLogs.filter((l) => waterTargetL > 0 && l.waterLiters >= waterTargetL).length;
  const consumedToday = meals.filter((m) => m.done).reduce((n, m) => n + m.calories, 0)
    + (todayLog.extraMeals ?? []).reduce((n, m) => n + m.calories, 0);
  const nextMeal = meals.find((m) => !m.done);

  const kpis = scope === 'today'
    ? [
        { tone: 'tile-sky', label: 'Calories today', value: consumedToday, suffix: '', sub: `of ${calorieGoal.toLocaleString('en-IN')} kcal target` },
        { tone: 'tile-mint', label: 'Protein today', value: Math.round(proteinTodayG), suffix: 'g', sub: `of ${proteinTargetG}g target` },
        { tone: 'tile-lemon', label: 'Water today', value: todayLog.waterLiters, decimals: 1, suffix: 'L', sub: `of ${waterTargetL}L target` },
        { tone: 'tile-coral', label: 'Day streak', value: currentStreak, suffix: currentStreak === 1 ? ' day' : ' days', sub: bestStreak > currentStreak ? `best so far: ${bestStreak} days` : 'your best run yet — keep it gentle' },
      ]
    : [
        { tone: 'tile-sky', label: scope === 'week' ? 'Days logged this week' : 'Days logged this month', value: windowLogs.length, suffix: '', sub: `out of the last ${scopeDays} days` },
        { tone: 'tile-mint', label: 'Meals logged', value: windowMeals, suffix: '', sub: 'real meals on the record' },
        { tone: 'tile-lemon', label: 'Water-target days', value: windowWater, suffix: '', sub: `hit ${waterTargetL}L on those days` },
        { tone: 'tile-coral', label: 'Best streak', value: bestStreak, suffix: bestStreak === 1 ? ' day' : ' days', sub: currentStreak > 0 ? `current run: ${currentStreak} days` : 'log today to start a new run' },
      ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Scope segmented control */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div className="segmented" role="tablist" aria-label="Dashboard scope">
          {(['today', 'week', 'month'] as Scope[]).map((s) => (
            <button
              key={s}
              type="button"
              role="tab"
              aria-selected={scope === s}
              className={`tab-btn ${scope === s ? 'tab-btn-active' : 'tab-btn-inactive'}`}
              onClick={() => setScope(s)}
              style={{ textTransform: 'capitalize' }}
            >
              {s}
            </button>
          ))}
        </div>
        {nextMeal && (
          <button type="button" className="btn-ghost" onClick={onOpenMeals} style={{ fontSize: '0.85rem' }}>
            Next up: {nextMeal.label} — {nextMeal.name}
          </button>
        )}
      </div>

      {/* KPI tiles */}
      <div className="showcase-kpis">
        {kpis.map((k, i) => <Tile key={k.label} {...k} delay={0.05 + i * 0.07} />)}
      </div>

      <div className="showcase-grid">
        {/* Gauge */}
        <section className="glass-card" style={{ padding: '1.4rem' }} aria-label="Today's calorie progress">
          <h3 style={{ fontSize: '0.98rem', marginBottom: '0.4rem' }}>Today&apos;s plate</h3>
          <CalorieGauge consumed={consumedToday} goal={calorieGoal} />
          <button type="button" className="btn-primary" onClick={onOpenTracker} style={{ width: '100%', marginTop: '1rem' }}>
            Update today&apos;s progress
          </button>
        </section>

        {/* Adherence bars with travelling lens */}
        <section className="glass-card" style={{ padding: '1.4rem' }} aria-label="Calorie adherence, last 14 days">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '1rem', flexWrap: 'wrap' }}>
            <h3 style={{ fontSize: '0.98rem' }}>Showing up, day by day</h3>
            <span style={{ fontSize: '0.8rem', color: 'var(--color-muted)', fontVariantNumeric: 'tabular-nums' }}>
              {lens != null && bars[lens]?.kcal != null
                ? `${bars[lens].date}: ${bars[lens].kcal!.toLocaleString('en-IN')} kcal`
                : 'last 14 days vs target'}
            </span>
          </div>
          <div className="adherence-bars" onMouseLeave={() => setLens(null)}>
            {bars.map((b, i) => (
              <button
                key={b.date}
                type="button"
                className="adherence-col"
                aria-label={b.kcal != null ? `${b.date}: ${b.kcal} kilocalories` : `${b.date}: nothing logged`}
                onMouseEnter={() => setLens(i)}
                onFocus={() => setLens(i)}
                onBlur={() => setLens(null)}
              >
                <span className="adherence-track">
                  <motion.span
                    className={`adherence-fill ${b.pct == null ? 'is-empty' : ''} ${lens === i ? 'is-lens' : ''}`}
                    initial={reduce ? false : { height: 0 }}
                    animate={{ height: `${b.pct == null ? 6 : Math.max(8, Math.min(100, b.pct * 100))}%` }}
                    transition={{ duration: 0.9, ease: EXPO, delay: 0.1 + i * 0.03 }}
                  />
                </span>
                <span className="adherence-day">{b.label}</span>
              </button>
            ))}
          </div>
          <p style={{ fontSize: '0.8rem', color: 'var(--color-muted)', lineHeight: 1.6, marginTop: '0.8rem' }}>
            Bars are logged intake against your daily target. A quiet day is just a quiet day — the next one counts the same.
          </p>
        </section>

        {/* Consistency heatmap: 7 days × 5 meal slots */}
        <section className="glass-card" style={{ padding: '1.4rem' }} aria-label="Meal consistency, last 7 days">
          <h3 style={{ fontSize: '0.98rem', marginBottom: '0.9rem' }}>Consistency map</h3>
          <div className="heat-grid" role="img" aria-label={`Meals logged on ${windowLogs.length} of the last ${scopeDays} days`}>
            {heatDays.map((d) => {
              const log = byDate.get(d.date);
              return (
                <div key={d.date} className="heat-col">
                  {[0, 1, 2, 3, 4].map((slot) => (
                    <span
                      key={slot}
                      className={`heat-cell ${log?.mealsCompleted[slot] ? 'is-on' : ''}`}
                      title={`${d.date} meal ${slot + 1}: ${log?.mealsCompleted[slot] ? 'logged' : 'not logged'}`}
                    />
                  ))}
                  <span className="adherence-day">{d.label}</span>
                </div>
              );
            })}
          </div>
          <p style={{ fontSize: '0.8rem', color: 'var(--color-muted)', lineHeight: 1.6, marginTop: '0.8rem' }}>
            Each column is a day, each cell a meal slot. Green means you logged it — that is the whole game.
          </p>
        </section>

        {/* Today's meals queue */}
        <section className="glass-card" style={{ padding: '1.4rem' }} aria-label="Today's meals">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <h3 style={{ fontSize: '0.98rem' }}>Today&apos;s meals</h3>
            <button type="button" className="btn-ghost" onClick={onOpenMeals} style={{ fontSize: '0.82rem', padding: '0.35rem 0.8rem' }}>
              Full plan
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', marginTop: '0.6rem' }}>
            {meals.map((m, i) => {
              const isNext = !m.done && meals.findIndex((x) => !x.done) === i;
              return (
                <div key={m.label} className="meal-queue-row">
                  <span className={`meal-queue-dot ${m.done ? 'is-done' : isNext ? 'is-next' : ''}`} aria-hidden="true" />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block', fontWeight: 650, fontSize: '0.9rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.name}</span>
                    <span style={{ display: 'block', fontSize: '0.78rem', color: 'var(--color-muted)' }}>{m.label} · {m.calories} kcal</span>
                  </span>
                  <span className={`badge ${m.done ? 'badge-green' : isNext ? 'badge-amber' : 'badge-grey'}`}>
                    {m.done ? 'Logged' : isNext ? 'Next up' : 'Later'}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Milestones */}
      <section className="glass-card" style={{ padding: '1.4rem' }} aria-label="Your milestones">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: '0.5rem' }}>
          <h3 style={{ fontSize: '0.98rem' }}>Milestones</h3>
          <span style={{ fontSize: '0.8rem', color: 'var(--color-muted)' }}>
            {earned.length} earned{nextMilestone ? ` · next: ${nextMilestone.label}` : ' · every badge earned'}
          </span>
        </div>
        {earned.length === 0 ? (
          <p style={{ fontSize: '0.88rem', color: 'var(--color-muted)', lineHeight: 1.65, marginTop: '0.7rem' }}>
            Your first badge is one honest log away. Log a meal, water, or a weigh-in today and it is yours.
          </p>
        ) : (
          <div className="milestone-row">
            {earned.map((m, i) => (
              <motion.div
                key={m.id}
                className={`tile ${['tile-sky', 'tile-mint', 'tile-lemon', 'tile-coral'][i % 4]}`}
                style={{ padding: '0.95rem 1.05rem' }}
                initial={reduce ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, ease: EXPO, delay: i * 0.05 }}
              >
                <div style={{ fontWeight: 800, fontSize: '0.92rem' }}>{m.label}</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--color-muted)', lineHeight: 1.55, marginTop: '0.2rem' }}>{m.detail}</div>
              </motion.div>
            ))}
          </div>
        )}
      </section>

      {/* Monthly Wrapped */}
      <section className="wrapped-card" aria-label="Your last 30 days, wrapped">
        <div className="eyebrow" style={{ color: 'var(--tile-lemon)' }}>Your month, wrapped</div>
        <h3 style={{ fontSize: 'clamp(1.4rem, 3vw, 2rem)', color: '#f7faf5', marginBottom: '0.6rem' }}>
          {wrapped.daysLogged === 0
            ? 'Your story starts with one log.'
            : wrapped.daysLogged <= 2
              ? 'You showed up. That is the achievement.'
              : `${wrapped.daysLogged} days of showing up for yourself.`}
        </h3>
        <p style={{ color: 'rgba(242,246,240,0.85)', lineHeight: 1.7, fontSize: '0.94rem', maxWidth: 620 }}>
          {wrapped.daysLogged === 0
            ? 'Log today — a meal, a glass of water, anything real — and this card starts telling your story back to you.'
            : `In the last 30 days you logged ${wrapped.mealsLogged} meals across ${wrapped.daysLogged} ${wrapped.daysLogged === 1 ? 'day' : 'days'}, with a best run of ${wrapped.bestStreak} ${wrapped.bestStreak === 1 ? 'day' : 'days'} in a row.`}
        </p>
        <div className="wrapped-stats">
          <div><strong><CountUp value={wrapped.daysLogged} /></strong><span>days logged</span></div>
          <div><strong><CountUp value={wrapped.mealsLogged} /></strong><span>meals logged</span></div>
          <div><strong><CountUp value={wrapped.bestStreak} /></strong><span>best streak</span></div>
          <div><strong><CountUp value={wrapped.waterGoalDays} /></strong><span>water-target days</span></div>
          <div><strong><CountUp value={wrapped.exerciseDays} /></strong><span>active days</span></div>
          {wrapped.avgIntakeKcal != null && (
            <div><strong><CountUp value={wrapped.avgIntakeKcal} /></strong><span>avg kcal / logged day</span></div>
          )}
          {wrapped.weightChangeKg != null && (
            <div>
              <strong>{wrapped.weightChangeKg > 0 ? '+' : ''}{wrapped.weightChangeKg} kg</strong>
              <span>across your weigh-ins</span>
            </div>
          )}
          {wrapped.mostLoggedFood && (
            <div><strong style={{ fontSize: '1.05rem' }}>{wrapped.mostLoggedFood}</strong><span>most-logged extra</span></div>
          )}
        </div>
      </section>
    </div>
  );
}
