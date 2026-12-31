'use client';

import { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import type { DailyLog } from '@/lib/storage';
import {
  adherenceSeries,
  buildMilestones,
  buildWrapped,
  loggedDays,
  streaks,
} from '@/lib/milestones';
import { CountUp } from './CalorieGauge';
import { PencilIcon, SparklesIcon, XIcon } from './icons';
import { FoodIcon } from './FoodIcon';
import {
  MOOD_PARTS, MOOD_SCALE, moodGrid, moodLabel, moodPartForHour,
  moodScores, type MoodPart, type MoodScore,
} from '@/lib/mood';
import type { MealChangeOption } from '@/lib/usual-meals';

const EXPO = [0.16, 1, 0.3, 1] as const;
type Scope = 'today' | 'week' | 'tomorrow';

export interface ShowcaseMeal {
  label: string;
  name: string;
  calories: number;
  protein?: number;
  time?: string;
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
  onMoodCheckIn?: (part: MoodPart, score: MoodScore) => void;
  /** Per meal index: usual options and home inventory choices. */
  changeOptions?: { usual: MealChangeOption[]; inventory: MealChangeOption[] }[];
  onChangeMeal?: (index: number, option: MealChangeOption) => void;
  /** Returns a plain reason when the suggestion is not possible. */
  onOwnSuggestion?: (index: number, text: string) => string | null;
  onGeneratePlan?: () => void;
  generateBusy?: boolean;
  onEditProtein?: () => void;
  onEditWater?: () => void;
  tomorrowMeals?: ShowcaseMeal[];
  /** home = compact dashboard + Wrapped entry; insights = maps,
   *  milestones and Wrapped; full = everything (default). */
  variant?: 'home' | 'insights' | 'mood' | 'wrapped' | 'full';
}

function Tile({
  tone, label, value, decimals = 0, suffix = '', sub, delay, display, onEdit, editLabel,
}: {
  tone: string; label: string; value: number; decimals?: number;
  suffix?: string; sub?: string; delay: number; display?: string;
  onEdit?: () => void; editLabel?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={`tile ${tone}`}
      style={{ position: 'relative' }}
      initial={reduce ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.9, ease: EXPO, delay }}
    >
      {onEdit && (
        <button type="button" onClick={onEdit} aria-label={editLabel || `Edit ${label}`}
          title={editLabel || `Edit ${label}`}
          style={{
            position: 'absolute', left: 6, top: 6, width: 36, height: 36,
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            border: '1px solid var(--color-border)', borderRadius: 999,
            background: 'rgba(255,255,255,0.55)', color: 'var(--color-text)', cursor: 'pointer',
          }}>
          <PencilIcon size={15} />
        </button>
      )}
      <div className="metric-label" style={onEdit ? { paddingLeft: '2.2rem' } : undefined}>{label}</div>
      <div className="kpi-tile-value">
        {display ?? <CountUp value={value} decimals={decimals} suffix={suffix} />}
      </div>
      {sub && <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', marginTop: 'var(--sp-1)', lineHeight: 1.5 }}>{sub}</div>}
    </motion.div>
  );
}

export function DashboardShowcase({
  logs, today, todayLog, calorieGoal, proteinTargetG, proteinTodayG,
  waterTargetL, meals, onOpenMeals, onMoodCheckIn,
  changeOptions, onChangeMeal, onOwnSuggestion, onGeneratePlan, generateBusy,
  onEditProtein, onEditWater, tomorrowMeals = [], variant = 'full',
}: Props) {
  const [scope, setScope] = useState<Scope>('today');
  const [changeState, setChangeState] = useState<{ key: string; index: number | null }>({ key: '', index: null });
  const [comfortState, setComfortState] = useState<{ key: string; value: 'yes' | 'change' | null }>({ key: '', value: null });
  const [ownText, setOwnText] = useState('');
  const [ownError, setOwnError] = useState('');
  const [lens, setLens] = useState<number | null>(null);
  const [moodPart, setMoodPart] = useState<MoodPart>(() => moodPartForHour(new Date().getHours()));
  const [moodCell, setMoodCell] = useState<string | null>(null);
  const [wrappedOpen, setWrappedOpen] = useState(false);
  const [wrappedStage, setWrappedStage] = useState(0);
  const reduce = useReducedMotion();

  const mealPlanKey = meals.map((m) => m.name).join('|');
  const changeOpen = changeState.key === mealPlanKey ? changeState.index : null;
  const setChangeOpen = (index: number | null) => setChangeState({ key: mealPlanKey, index });
  const planComfort = comfortState.key === mealPlanKey ? comfortState.value : null;
  const setPlanComfort = (value: 'yes' | 'change' | null) => setComfortState({ key: mealPlanKey, value });

  useEffect(() => {
    if (!wrappedOpen || reduce || wrappedStage >= 4) return;
    const t = setTimeout(() => setWrappedStage((v) => Math.min(4, v + 1)), 2600);
    return () => clearTimeout(t);
  }, [wrappedOpen, wrappedStage, reduce]);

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

  const scopeDays = scope === 'today' || scope === 'tomorrow' ? 1 : 7;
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

  const tomorrowKcal = tomorrowMeals.reduce((n, m) => n + m.calories, 0);
  const tomorrowProtein = tomorrowMeals.reduce((n, m) => n + (m.protein ?? 0), 0);
  const kpis = scope === 'today'
    ? [
        { tone: 'tile-sky', label: 'Calories today', value: consumedToday, suffix: '', display: `${consumedToday.toLocaleString('en-IN')} / ${calorieGoal.toLocaleString('en-IN')}` },
        { tone: 'tile-mint', label: 'Protein today', value: Math.round(proteinTodayG), suffix: 'g', display: `${Math.round(proteinTodayG)} / ${proteinTargetG}g`, onEdit: onEditProtein, editLabel: 'Edit protein today' },
        { tone: 'tile-lemon', label: 'Water today', value: todayLog.waterLiters, decimals: 1, suffix: '', display: `${todayLog.waterLiters.toFixed(1)} / ${waterTargetL.toFixed(1)}`, sub: 'litres', onEdit: onEditWater, editLabel: 'Edit water today' },
        { tone: 'tile-coral', label: 'Day streak', value: currentStreak, suffix: currentStreak === 1 ? ' day' : ' days', sub: bestStreak > currentStreak ? `best so far: ${bestStreak} days` : 'your best run yet' },
      ]
    : scope === 'tomorrow'
    ? [
        { tone: 'tile-sky', label: 'Calories tomorrow', value: tomorrowKcal, suffix: '', display: `${tomorrowKcal.toLocaleString('en-IN')} / ${calorieGoal.toLocaleString('en-IN')}` },
        { tone: 'tile-mint', label: 'Protein tomorrow', value: Math.round(tomorrowProtein), suffix: 'g', display: `${Math.round(tomorrowProtein)} / ${proteinTargetG}g` },
        { tone: 'tile-lemon', label: 'Water tomorrow', value: waterTargetL, decimals: 1, suffix: '', display: waterTargetL.toFixed(1), sub: 'litres' },
        { tone: 'tile-coral', label: 'Day streak', value: currentStreak, suffix: currentStreak === 1 ? ' day' : ' days', sub: 'log today to keep it going' },
      ]
    : [
        { tone: 'tile-sky', label: 'Days logged this week', value: windowLogs.length, suffix: '', display: `${windowLogs.length} / 7`, sub: 'days logged / days' },
        { tone: 'tile-mint', label: 'Meals logged', value: windowMeals, suffix: '', sub: 'real meals on the record' },
        { tone: 'tile-lemon', label: 'Water-target days', value: windowWater, suffix: '', display: `${windowWater} / ${windowLogs.length || 0}`, sub: `hit ${waterTargetL.toFixed(1)} litres on those days` },
        { tone: 'tile-coral', label: 'Best streak', value: bestStreak, suffix: bestStreak === 1 ? ' day' : ' days', sub: currentStreak > 0 ? `current run: ${currentStreak} days` : 'log today to start a new run' },
      ];

  const planCalories = meals.reduce((n, m) => n + m.calories, 0);
  const planProtein = meals.reduce((n, m) => n + (m.protein ?? 0), 0);
  const proteinShort = Math.max(0, Math.round(proteinTargetG - planProtein));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {(variant === 'home' || variant === 'full') && (<>
      {/* Scope segmented control */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div className="segmented" role="tablist" aria-label="Dashboard scope">
          {(['today', 'week', 'tomorrow'] as Scope[]).map((s) => (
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
      </div>

      {/* KPI tiles */}
      <div className="showcase-kpis">
        {kpis.map((k, i) => <Tile key={k.label} {...k} delay={0.05 + i * 0.07} />)}
      </div>
      </>)}

      <div className="showcase-grid">
        {variant === 'home' && (<>
        {/* Generated meal plan first: log only */}
        <section className="glass-card" style={{ padding: '1.4rem' }} aria-label="Your meal plan starts tomorrow">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <h3 style={{ fontSize: 'var(--fs-body)' }}>Your plan starts tomorrow</h3>
            <button type="button" className="btn-ghost" onClick={onOpenMeals} style={{ fontSize: 'var(--fs-caption)', padding: '0.35rem 0.8rem' }}>
              Full week
            </button>
          </div>
          <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.6, marginTop: '0.5rem' }}>
            Breakfast, snacks, lunch and dinner from your usual and liked food.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.7rem' }}>
            <span className="badge badge-green">{planCalories.toLocaleString('en-IN')} / {calorieGoal.toLocaleString('en-IN')} kcal</span>
            <span className="badge badge-green">{Math.round(planProtein)} / {proteinTargetG}g protein</span>
          </div>
          {proteinShort > 2 && (
            <p role="status" style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-danger)', lineHeight: 1.6, marginTop: '0.6rem' }}>
              Protein is {proteinShort}g short with the food given. Change a meal or add a liked protein food.
            </p>
          )}
          <div style={{ marginTop: '0.9rem' }}>
            <p style={{ fontWeight: 700, fontSize: 'var(--fs-caption)', marginBottom: '0.55rem' }}>
              Comfortable with this plan?
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              <button type="button" className={planComfort === 'yes' ? 'btn-primary' : 'btn-secondary'}
                style={{ padding: '0.55rem 1rem', fontSize: 'var(--fs-caption)' }}
                aria-pressed={planComfort === 'yes'}
                onClick={() => { setPlanComfort('yes'); setChangeOpen(null); }}>
                Looks good
              </button>
              <button type="button" className={planComfort === 'change' ? 'btn-primary' : 'btn-secondary'}
                style={{ padding: '0.55rem 1rem', fontSize: 'var(--fs-caption)' }}
                aria-pressed={planComfort === 'change'}
                onClick={() => { setPlanComfort('change'); setChangeOpen(0); }}>
                Change something
              </button>
              {onGeneratePlan && (
                <button type="button" className="btn-ghost" disabled={generateBusy}
                  style={{ padding: '0.55rem 1rem', fontSize: 'var(--fs-caption)' }}
                  onClick={onGeneratePlan}>
                  {generateBusy ? 'Generating…' : 'Generate again'}
                </button>
              )}
            </div>
            {planComfort === 'yes' && (
              <p role="status" style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', marginTop: '0.55rem' }}>
                Good. This plan starts tomorrow.
              </p>
            )}
            {planComfort === 'change' && (
              <p role="status" style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', marginTop: '0.55rem' }}>
                Tap Change on any meal.
              </p>
            )}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', marginTop: '0.6rem' }}>
            {meals.map((m, i) => {
              const options = changeOptions?.[i];
              const usual = (options?.usual ?? []).filter((o) => o.name !== m.name);
              const inventory = (options?.inventory ?? []).filter((o) => o.name !== m.name);
              const open = changeOpen === i;
              const pick = (option: MealChangeOption) => {
                onChangeMeal?.(i, option);
                setChangeOpen(null);
                setOwnText('');
                setOwnError('');
              };
              return (
                <div key={m.label}>
                  <div className="meal-queue-row">
                    <span className={`meal-queue-dot ${m.done ? 'is-done' : ''}`} aria-hidden="true" />
                    <FoodIcon label={m.name} size={30} />
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: 'block', fontWeight: 650, fontSize: 'var(--fs-caption)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.name}</span>
                      <span style={{ display: 'block', fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>{m.label}{m.time ? ` · ${m.time}` : ''} · {m.calories} kcal{m.protein ? ` · ${Math.round(m.protein)}g protein` : ''}</span>
                    </span>
                    {onChangeMeal && (
                      <button type="button" className="btn-ghost"
                        style={{ padding: '0.4rem 0.7rem', fontSize: 'var(--fs-caption)', flexShrink: 0 }}
                        aria-expanded={open}
                        onClick={() => { setChangeOpen(open ? null : i); setOwnError(''); }}>
                        Change
                      </button>
                    )}
                  </div>
                  {open && (
                    <div className="fade-in-up" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', padding: '0.6rem 0 0.9rem' }}>
                      {usual.length > 0 && (
                        <button type="button" className="btn-secondary"
                          style={{ padding: '0.55rem 1rem', fontSize: 'var(--fs-caption)', alignSelf: 'flex-start' }}
                          onClick={() => pick(usual[0])}>
                          Regenerate this meal
                        </button>
                      )}
                      {usual.map((o) => (
                        <button key={o.name} type="button" className="inset-pane"
                          style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', padding: '0.6rem 0.8rem', textAlign: 'left', cursor: 'pointer', width: '100%' }}
                          onClick={() => pick(o)}>
                          <FoodIcon label={o.name} size={28} />
                          <span style={{ flex: 1, minWidth: 0 }}>
                            <span style={{ display: 'block', fontWeight: 650, fontSize: 'var(--fs-caption)' }}>{o.name}</span>
                            <span style={{ display: 'block', fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>{o.calories} kcal · usual</span>
                          </span>
                        </button>
                      ))}
                      {inventory.length > 0 && (
                        <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-faint)', fontWeight: 650, marginTop: '0.3rem' }}>
                          From your inventory
                        </div>
                      )}
                      {inventory.map((o) => (
                        <button key={o.name} type="button" className="inset-pane"
                          style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', padding: '0.6rem 0.8rem', textAlign: 'left', cursor: 'pointer', width: '100%' }}
                          onClick={() => pick(o)}>
                          <FoodIcon label={o.name} size={28} />
                          <span style={{ flex: 1, minWidth: 0 }}>
                            <span style={{ display: 'block', fontWeight: 650, fontSize: 'var(--fs-caption)' }}>{o.name}</span>
                            <span style={{ display: 'block', fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>{o.calories} kcal · at home</span>
                          </span>
                        </button>
                      ))}
                      {onOwnSuggestion && (
                        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.3rem' }}>
                          <input className="input" value={ownText} onChange={(e) => setOwnText(e.target.value)}
                            placeholder="Your own suggestion" aria-label={`Your own suggestion for ${m.label}`}
                            style={{ flex: 1, minWidth: 0 }} />
                          <button type="button" className="btn-secondary"
                            style={{ padding: '0.55rem 1rem', fontSize: 'var(--fs-caption)', flexShrink: 0 }}
                            onClick={() => {
                              const reason = onOwnSuggestion(i, ownText);
                              if (reason) setOwnError(reason);
                              else { setChangeOpen(null); setOwnText(''); setOwnError(''); }
                            }}>
                            Use mine
                          </button>
                        </div>
                      )}
                      {ownError && (
                        <p role="status" style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-danger)', margin: 0 }}>{ownError}</p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.6, marginTop: '0.8rem' }}>
            Portions are set to cover your calories and protein.
          </p>
        </section>
        </>)}
        {variant !== 'home' && (<>
        {/* Adherence bars with travelling lens */}
        <section className="glass-card" style={{ padding: '1.4rem' }} aria-label="Calorie adherence, last 14 days">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '1rem', flexWrap: 'wrap' }}>
            <h3 style={{ fontSize: 'var(--fs-body)' }}>Showing up, day by day</h3>
            <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', fontVariantNumeric: 'tabular-nums' }}>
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
          <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.6, marginTop: '0.8rem' }}>
            Bars are logged intake against your daily target. A quiet day is just a quiet day — the next one counts the same.
          </p>
        </section>

        {/* Consistency heatmap: 7 days × 5 meal slots */}
        <section className="glass-card" style={{ padding: '1.4rem' }} aria-label="Meal consistency, last 7 days">
          <h3 style={{ fontSize: 'var(--fs-body)', marginBottom: 'var(--sp-1)' }}>Consistency map</h3>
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
          <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.6, marginTop: '0.8rem' }}>
            Each column is a day, each cell a meal slot. Green means you logged it — that is the whole game.
          </p>
        </section>

        </>)}
        {(variant === 'mood' || variant === 'full') && (<>
        {/* Mood check-in + mood map */}
        <section className="glass-card" style={{ padding: '1.4rem' }} aria-label="Mood check-in and mood map">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: '0.5rem' }}>
            <h3 style={{ fontSize: 'var(--fs-body)' }}>How&apos;s your mood?</h3>
            <span className="segmented" role="group" aria-label="Time of day" style={{ padding: '0.2rem' }}>
              {MOOD_PARTS.map(({ part, label }) => (
                <button key={part} type="button" aria-pressed={moodPart === part}
                  className={`tab-btn ${moodPart === part ? 'tab-btn-active' : 'tab-btn-inactive'}`}
                  style={{ padding: '0.35rem 0.8rem', fontSize: 'var(--fs-caption)' }}
                  onClick={() => setMoodPart(part)}>
                  {label}
                </button>
              ))}
            </span>
          </div>
          <div style={{ display: 'flex', gap: '0.45rem', marginTop: '0.9rem' }} role="group" aria-label={`${moodPart} mood`}>
            {MOOD_SCALE.map(({ score, emoji, label }) => {
              const selected = moodScores(todayLog)[moodPart] === score;
              return (
                <button key={score} type="button" aria-pressed={selected}
                  aria-label={`${label} (${score} of 5)`} title={label}
                  className={`option-card ${selected ? 'selected' : ''}`}
                  style={{ flex: 1, padding: '0.55rem 0', justifyContent: 'center', alignItems: 'center', flexDirection: 'column', gap: '0.15rem' }}
                  onClick={() => onMoodCheckIn?.(moodPart, score)}>
                  <span style={{ fontSize: 'var(--fs-title)', lineHeight: 1 }} aria-hidden="true">{emoji}</span>
                  <span style={{ fontSize: 'var(--fs-caption)', fontWeight: 600 }}>{label}</span>
                </button>
              );
            })}
          </div>
          <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.6, marginTop: '0.7rem' }}>
            One tap, three times a day — morning, day and night. Tap again any time to change it.
          </p>

          {<>
          <h4 style={{ fontSize: 'var(--fs-caption)', margin: '1.2rem 0 0.7rem' }}>Mood map</h4>
          {(() => {
            const cells = moodGrid(allLogs, today, 35);
            const active = cells.find((c) => c.date === moodCell);
            return (
              <>
                <div className="mood-grid" role="group" aria-label={`Mood map, last ${cells.length} days`}>
                  {cells.map((c) => (
                    <button key={c.date} type="button"
                      className={`mood-cell ${c.average == null ? 'is-empty' : ''} ${c.isToday ? 'is-today' : ''}`}
                      aria-label={c.average == null
                        ? `${c.date}: no mood logged`
                        : `${c.date}: ${moodLabel(c.average)} on average`}
                      title={c.average == null ? `${c.date}: nothing logged` : `${c.date}: ${moodLabel(c.average)}`}
                      onMouseEnter={() => setMoodCell(c.date)}
                      onFocus={() => setMoodCell(c.date)}
                      onClick={() => setMoodCell(c.date)}>
                      <span aria-hidden="true">{c.emoji ?? '·'}</span>
                      <span className="adherence-day">{c.label}</span>
                    </button>
                  ))}
                </div>
                <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.6, marginTop: '0.7rem' }} aria-live="polite">
                  {active
                    ? active.average == null
                      ? `${active.date} — nothing logged, and that is fine.`
                      : `${active.date} — ${MOOD_PARTS.map(({ part, label }) =>
                          `${label.toLowerCase()} ${active.parts[part] != null ? moodLabel(active.parts[part]!) : '—'}`,
                        ).join(' · ')}`
                    : 'Each cell is a day, showing its average mood. Blank means nothing logged — never guessed.'}
                </p>
                <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-faint)', marginTop: 'var(--sp-1)' }} aria-label="Mood legend">
                  {MOOD_SCALE.map(({ emoji, label }) => `${emoji} ${label}`).join('   ')}
                </p>
              </>
            );
          })()}
          </>}
        </section>
        </>)}

      </div>

      {variant !== 'home' && (<>
      {/* Milestones */}
      <section className="glass-card" style={{ padding: '1.4rem' }} aria-label="Your milestones">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: '0.5rem' }}>
          <h3 style={{ fontSize: 'var(--fs-body)' }}>Milestones</h3>
          <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>
            {earned.length} earned{nextMilestone ? ` · next: ${nextMilestone.label}` : ' · every badge earned'}
          </span>
        </div>
        {earned.length === 0 ? (
          <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65, marginTop: '0.7rem' }}>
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
                <div style={{ fontWeight: 800, fontSize: 'var(--fs-body)' }}>{m.label}</div>
                <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.55, marginTop: '0.2rem' }}>{m.detail}</div>
              </motion.div>
            ))}
          </div>
        )}
      </section>

      </>)}
      {(variant === 'wrapped' || variant === 'full') && (<>
      {/* Monthly Wrapped — exclusive reveal */}
      <section className="wrapped-card" aria-label="Your monthly wrapped">
        <div className="eyebrow" style={{ color: 'var(--tile-lemon)' }}>Your month, wrapped</div>
        <h3 style={{ fontSize: 'var(--fs-display)', color: '#f7faf5', marginBottom: 'var(--sp-1)' }}>
          {wrapped.daysLogged === 0
            ? 'Your story starts with one log.'
            : wrapped.daysLogged <= 2
              ? 'You showed up. That is the achievement.'
              : `${wrapped.daysLogged} days of showing up for yourself.`}
        </h3>
        <p style={{ color: 'rgba(242,246,240,0.85)', lineHeight: 1.7, fontSize: 'var(--fs-body)', maxWidth: 620, marginBottom: 'var(--sp-2)' }}>
          {wrapped.daysLogged === 0
            ? 'Log today — a meal, a glass of water, a mood tap — and your first reveal unlocks.'
            : 'Your last 30 days, told back to you: the days, the meals, the moods, the milestones. Only what you really logged.'}
        </p>
        <button type="button" className="wrapped-reveal-btn"
          onClick={() => { setWrappedStage(reduce ? 4 : 0); setWrappedOpen(true); }}>
          <SparklesIcon size={16} /> Reveal my month
        </button>
      </section>

      {wrappedOpen && (
        <div className="wrapped-overlay" role="dialog" aria-modal="true" aria-label="Your monthly wrapped reveal"
          onClick={() => setWrappedOpen(false)}>
          <motion.div className="wrapped-stage-card"
            initial={reduce ? false : { opacity: 0, scale: 0.96, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.7, ease: EXPO }}
            onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
              <span className="eyebrow" style={{ color: 'var(--tile-lemon)' }}>
                Your month, wrapped · {Math.min(wrappedStage + 1, 5)} of 5
              </span>
              <button type="button" className="btn-ghost" aria-label="Close wrapped reveal"
                style={{ color: '#f7faf5', padding: '0.4rem 0.8rem' }}
                onClick={() => setWrappedOpen(false)}>
                Close <XIcon size={14} />
              </button>
            </div>

            {wrappedStage === 0 && (
              <div className="wrapped-stage">
                <div aria-hidden="true" style={{ color: 'var(--tile-lemon)', display: 'flex', justifyContent: 'center' }}><SparklesIcon size={44} /></div>
                <h3>{wrapped.daysLogged === 0 ? 'A blank page, ready when you are.' : 'Ready? This is your month.'}</h3>
                <p>Thirty days, exactly as you lived and logged them. Nothing invented, nothing judged.</p>
              </div>
            )}

            {wrappedStage === 1 && (
              <div className="wrapped-stage">
                <h3>
                  {wrapped.daysLogged <= 2 && wrapped.daysLogged > 0
                    ? 'You showed up. That is the achievement.'
                    : `${wrapped.daysLogged} days of showing up.`}
                </h3>
                <div className="wrapped-stats">
                  <div><strong><CountUp value={wrapped.daysLogged} /></strong><span>days logged</span></div>
                  <div><strong><CountUp value={wrapped.mealsLogged} /></strong><span>meals logged</span></div>
                  <div><strong><CountUp value={wrapped.bestStreak} /></strong><span>best streak</span></div>
                  <div><strong><CountUp value={wrapped.waterGoalDays} /></strong><span>water-target days</span></div>
                  <div><strong><CountUp value={wrapped.exerciseDays} /></strong><span>active days</span></div>
                  {wrapped.avgIntakeKcal != null && (
                    <div><strong><CountUp value={wrapped.avgIntakeKcal} /></strong><span>avg kcal / logged day</span></div>
                  )}
                </div>
              </div>
            )}

            {wrappedStage === 2 && (
              <div className="wrapped-stage">
                <h3>Your days, lighting up.</h3>
                <div className="mood-grid" aria-label="Mood map, last 35 days">
                  {moodGrid(allLogs, today, 35).map((c, i) => (
                    <motion.span key={c.date} className={`mood-cell ${c.average == null ? 'is-empty' : ''} ${c.isToday ? 'is-today' : ''}`}
                      initial={reduce ? false : { opacity: 0, scale: 0.6 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.45, ease: EXPO, delay: reduce ? 0 : i * 0.035 }}
                      title={c.average == null ? `${c.date}: nothing logged` : `${c.date}: ${moodLabel(c.average)}`}>
                      <span aria-hidden="true">{c.emoji ?? '·'}</span>
                      <span className="adherence-day">{c.label}</span>
                    </motion.span>
                  ))}
                </div>
                <p>
                  {wrapped.moodCheckIns > 0
                    ? `${wrapped.brightMoodDays} bright mood ${wrapped.brightMoodDays === 1 ? 'day' : 'days'} across ${wrapped.moodCheckIns} check-ins. Blank cells are just unlogged days.`
                    : 'No mood check-ins yet — one tap on the dashboard starts your mood map.'}
                </p>
              </div>
            )}

            {wrappedStage === 3 && (
              <div className="wrapped-stage">
                <h3>{earned.length ? 'Look what you earned.' : 'Your first badge is close.'}</h3>
                {earned.length ? (
                  <div className="milestone-row" style={{ justifyContent: 'center' }}>
                    {earned.map((m, i) => (
                      <motion.div key={m.id}
                        className={`tile ${['tile-sky', 'tile-mint', 'tile-lemon', 'tile-coral'][i % 4]}`}
                        style={{ padding: '0.95rem 1.05rem', textAlign: 'left' }}
                        initial={reduce ? false : { opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6, ease: EXPO, delay: reduce ? 0 : i * 0.12 }}>
                        <div style={{ fontWeight: 800, fontSize: 'var(--fs-body)' }}>{m.label}</div>
                        <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.55, marginTop: '0.2rem' }}>{m.detail}</div>
                      </motion.div>
                    ))}
                  </div>
                ) : (
                  <p>Log a meal, water, or a mood today and the first one is yours.</p>
                )}
                {wrapped.mostLoggedFood && <p>Most-logged extra: <strong>{wrapped.mostLoggedFood}</strong>.</p>}
                {wrapped.weightChangeKg != null && (
                  <p>Across your weigh-ins: <strong>{wrapped.weightChangeKg > 0 ? '+' : ''}{wrapped.weightChangeKg} kg</strong>.</p>
                )}
              </div>
            )}

            {wrappedStage >= 4 && (
              <div className="wrapped-stage">
                <div aria-hidden="true" style={{ color: 'var(--tile-lemon)', display: 'flex', justifyContent: 'center' }}><SparklesIcon size={44} /></div>
                <h3>That was your month. The next one starts today.</h3>
                <p>
                  {wrapped.daysLogged === 0
                    ? 'One honest log today and next month has a story to tell.'
                    : 'Same gentle game: show up, log what is real, and let the map fill itself in.'}
                </p>
                <button type="button" className="wrapped-reveal-btn" onClick={() => setWrappedOpen(false)}>
                  Back to my dashboard
                </button>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1.4rem' }}>
              <button type="button" className="btn-ghost" style={{ color: 'rgba(242,246,240,0.85)' }}
                onClick={() => setWrappedStage(4)}>
                Skip to the end
              </button>
              <span aria-hidden="true" style={{ display: 'flex', gap: '0.35rem' }}>
                {[0, 1, 2, 3, 4].map((i) => (
                  <span key={i} style={{
                    width: 8, height: 8, borderRadius: '50%',
                    background: i <= wrappedStage ? 'var(--tile-lemon)' : 'rgba(242,246,240,0.3)',
                  }} />
                ))}
              </span>
              <button type="button" className="btn-ghost" style={{ color: '#f7faf5' }}
                disabled={wrappedStage >= 4}
                onClick={() => setWrappedStage((v) => Math.min(4, v + 1))}>
                Next →
              </button>
            </div>
          </motion.div>
        </div>
      )}
      </>)}
    </div>
  );
}
