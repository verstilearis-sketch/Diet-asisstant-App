// Milestones and monthly recap, derived only from real logged data.
// Nothing here invents an achievement: every badge below is earned by
// an actual daily log, and stats that cannot be derived are omitted.

import type { DailyLog } from './storage';
import { moodStats } from './mood.ts';

export interface Milestone {
  id: string;
  label: string;
  detail: string;
  earned: boolean;
}

export interface WrappedSummary {
  daysLogged: number;
  mealsLogged: number;
  bestStreak: number;
  currentStreak: number;
  waterGoalDays: number;
  exerciseDays: number;
  avgIntakeKcal: number | null;
  weightChangeKg: number | null;
  mostLoggedFood: string | null;
  moodCheckIns: number;
  brightMoodDays: number;
}

const DAY_MS = 86_400_000;

function dayNumber(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return Math.floor(Date.UTC(y, (m || 1) - 1, d || 1) / DAY_MS);
}

/** A day counts as logged when the user actually recorded something. */
export function isLoggedDay(log: DailyLog): boolean {
  return (
    log.mealsCompleted.some(Boolean) ||
    (log.extraMeals?.length ?? 0) > 0 ||
    log.waterLiters > 0 ||
    log.exerciseDone ||
    (log.exercises?.length ?? 0) > 0 ||
    log.weight != null ||
    log.mood != null ||
    Object.keys(log.moodByPart ?? {}).length > 0 ||
    (log.intakeKcal ?? 0) > 0
  );
}

export function loggedDays(logs: DailyLog[]): DailyLog[] {
  const byDate = new Map<string, DailyLog>();
  for (const log of logs) if (log.date && isLoggedDay(log)) byDate.set(log.date, log);
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function streaks(logs: DailyLog[], today: string): { current: number; best: number } {
  const days = loggedDays(logs).map((l) => dayNumber(l.date));
  if (days.length === 0) return { current: 0, best: 0 };
  let best = 1;
  let run = 1;
  for (let i = 1; i < days.length; i++) {
    run = days[i] === days[i - 1] + 1 ? run + 1 : 1;
    best = Math.max(best, run);
  }
  // Current streak survives until end of today: yesterday still counts.
  const todayN = dayNumber(today);
  let current = 0;
  if (days[days.length - 1] >= todayN - 1) {
    current = 1;
    for (let i = days.length - 1; i > 0 && days[i - 1] === days[i] - 1; i--) current++;
  }
  return { current, best };
}

export function buildMilestones(
  logs: DailyLog[],
  today: string,
  waterTargetL: number,
): Milestone[] {
  const days = loggedDays(logs);
  const { best } = streaks(logs, today);
  const meals = days.reduce(
    (n, l) => n + l.mealsCompleted.filter(Boolean).length + (l.extraMeals?.length ?? 0),
    0,
  );
  const waterDays = days.filter((l) => waterTargetL > 0 && l.waterLiters >= waterTargetL).length;
  const exerciseDays = days.filter((l) => l.exerciseDone || (l.exercises?.length ?? 0) > 0).length;
  const weighIns = days.filter((l) => l.weight != null).length;

  const all: Milestone[] = [
    { id: 'first-log', label: 'First log', detail: 'You showed up and recorded day one.', earned: days.length >= 1 },
    { id: 'day-two', label: 'Came back', detail: 'Two days in — the hardest part is returning.', earned: days.length >= 2 },
    { id: 'streak-3', label: '3-day streak', detail: 'Three logged days in a row.', earned: best >= 3 },
    { id: 'week', label: 'First week', detail: 'Seven days logged with Zaiq.', earned: days.length >= 7 },
    { id: 'streak-7', label: '7-day streak', detail: 'A full week, day after day.', earned: best >= 7 },
    { id: 'meals-25', label: '25 meals logged', detail: 'Twenty-five real meals on the record.', earned: meals >= 25 },
    { id: 'water-5', label: 'Hydration habit', detail: 'Hit your water target on 5 days.', earned: waterDays >= 5 },
    { id: 'move-5', label: 'On the move', detail: 'Exercise logged on 5 days.', earned: exerciseDays >= 5 },
    { id: 'streak-14', label: '14-day streak', detail: 'Two weeks without missing a log.', earned: best >= 14 },
    { id: 'month', label: '30 days logged', detail: 'A month of showing up for yourself.', earned: days.length >= 30 },
    { id: 'streak-30', label: '30-day streak', detail: 'Thirty logged days in a row.', earned: best >= 30 },
    { id: 'weigh-ins', label: 'Tracking honestly', detail: 'Weighed in at least 4 times.', earned: weighIns >= 4 },
  ];
  return all;
}

/** Last-30-days recap. Null fields mean the data does not support them. */
export function buildWrapped(
  logs: DailyLog[],
  today: string,
  waterTargetL: number,
): WrappedSummary {
  const todayN = dayNumber(today);
  const window = loggedDays(logs).filter((l) => dayNumber(l.date) > todayN - 30);
  const { current, best } = streaks(logs, today);

  const intakes = window
    .map((l) => l.intakeKcal)
    .filter((v): v is number => typeof v === 'number' && v > 0);
  const weights = window.filter((l) => l.weight != null);
  const foodCounts = new Map<string, number>();
  for (const log of window) {
    for (const meal of log.extraMeals ?? []) {
      const name = meal.name?.trim();
      if (name) foodCounts.set(name, (foodCounts.get(name) ?? 0) + 1);
    }
  }
  const topFood = [...foodCounts.entries()].sort((a, b) => b[1] - a[1])[0];

  return {
    daysLogged: window.length,
    mealsLogged: window.reduce(
      (n, l) => n + l.mealsCompleted.filter(Boolean).length + (l.extraMeals?.length ?? 0),
      0,
    ),
    bestStreak: best,
    currentStreak: current,
    waterGoalDays: window.filter((l) => waterTargetL > 0 && l.waterLiters >= waterTargetL).length,
    exerciseDays: window.filter((l) => l.exerciseDone || (l.exercises?.length ?? 0) > 0).length,
    avgIntakeKcal: intakes.length
      ? Math.round(intakes.reduce((a, b) => a + b, 0) / intakes.length)
      : null,
    weightChangeKg:
      weights.length >= 2
        ? Math.round((weights[weights.length - 1].weight! - weights[0].weight!) * 10) / 10
        : null,
    mostLoggedFood: topFood && topFood[1] >= 2 ? topFood[0] : null,
    moodCheckIns: moodStats(window).checkIns,
    brightMoodDays: moodStats(window).brightDays,
  };
}

/** Per-day adherence for the bar chart: intake vs target, last N days. */
export function adherenceSeries(
  logs: DailyLog[],
  today: string,
  calorieGoal: number,
  days = 14,
): { date: string; label: string; pct: number | null; kcal: number | null }[] {
  const byDate = new Map(loggedDays(logs).map((l) => [l.date, l]));
  const out = [];
  const todayN = dayNumber(today);
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date((todayN - i) * DAY_MS);
    const iso = d.toISOString().slice(0, 10);
    const log = byDate.get(iso);
    const kcal = typeof log?.intakeKcal === 'number' && log.intakeKcal > 0 ? log.intakeKcal : null;
    out.push({
      date: iso,
      label: d.toLocaleDateString('en-IN', { weekday: 'narrow', timeZone: 'UTC' }),
      pct: kcal != null && calorieGoal > 0 ? Math.min(1.25, kcal / calorieGoal) : null,
      kcal,
    });
  }
  return out;
}
