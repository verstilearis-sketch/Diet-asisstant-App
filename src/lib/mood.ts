import type { DailyLog } from './storage';

/**
 * Mood through the day: morning, day and night check-ins on a
 * five-emoji scale. The legacy single `mood` value stays readable
 * and is derived from the parts (rounded average), so older readers
 * keep working. Empty days stay honestly blank — no mood is ever
 * invented, and nothing here makes medical claims.
 */

export type MoodPart = 'morning' | 'day' | 'night';
export type MoodScore = 1 | 2 | 3 | 4 | 5;

export const MOOD_PARTS: { part: MoodPart; label: string }[] = [
  { part: 'morning', label: 'Morning' },
  { part: 'day', label: 'Day' },
  { part: 'night', label: 'Night' },
];

export const MOOD_SCALE: { score: MoodScore; emoji: string; label: string }[] = [
  { score: 1, emoji: '😖', label: 'Rough' },
  { score: 2, emoji: '😕', label: 'Low' },
  { score: 3, emoji: '😐', label: 'Okay' },
  { score: 4, emoji: '🙂', label: 'Good' },
  { score: 5, emoji: '😄', label: 'Great' },
];

export function moodEmoji(score: number): string {
  const rounded = Math.min(5, Math.max(1, Math.round(score))) as MoodScore;
  return MOOD_SCALE[rounded - 1].emoji;
}

export function moodLabel(score: number): string {
  const rounded = Math.min(5, Math.max(1, Math.round(score))) as MoodScore;
  return MOOD_SCALE[rounded - 1].label;
}

/** Which part of the day a check-in defaults to, by local hour. */
export function moodPartForHour(hour: number): MoodPart {
  if (hour < 12) return 'morning';
  if (hour < 18) return 'day';
  return 'night';
}

const LEGACY_SCORE: Record<NonNullable<DailyLog['mood']>, number> = {
  bad: 2, okay: 3, good: 4, great: 5,
};

/** Scores recorded for a day, from parts or the legacy single value. */
export function moodScores(log: DailyLog): Partial<Record<MoodPart, number>> {
  const parts = log.moodByPart ?? {};
  const out: Partial<Record<MoodPart, number>> = {};
  for (const { part } of MOOD_PARTS) {
    const v = parts[part];
    if (typeof v === 'number' && v >= 1 && v <= 5) out[part] = v;
  }
  if (Object.keys(out).length === 0 && log.mood) {
    out.day = LEGACY_SCORE[log.mood];
  }
  return out;
}

/** Day average across recorded parts, or null when nothing logged. */
export function moodAverage(log: DailyLog): number | null {
  const values = Object.values(moodScores(log));
  if (!values.length) return null;
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
}

/** Legacy single mood derived from the parts' average. */
export function legacyMoodFromParts(
  parts: Partial<Record<MoodPart, number>>,
): DailyLog['mood'] {
  const values = Object.values(parts).filter((v) => typeof v === 'number');
  if (!values.length) return undefined;
  const avg = values.reduce((a, b) => a + b, 0) / values.length;
  if (avg >= 4.5) return 'great';
  if (avg >= 3.5) return 'good';
  if (avg >= 2.5) return 'okay';
  return 'bad';
}

/** Log with one part set (or cleared) and legacy mood re-derived. */
export function withMoodPart(
  log: DailyLog,
  part: MoodPart,
  score: MoodScore | null,
): DailyLog {
  const moodByPart = { ...(log.moodByPart ?? {}) };
  if (score == null) delete moodByPart[part];
  else moodByPart[part] = score;
  return { ...log, moodByPart, mood: legacyMoodFromParts(moodByPart) };
}

export interface MoodCell {
  date: string;
  /** Short weekday label, e.g. "Mo". */
  label: string;
  isToday: boolean;
  /** Day average, null when nothing was logged that day. */
  average: number | null;
  emoji: string | null;
  parts: Partial<Record<MoodPart, number>>;
}

/** Grid cells for the last `days` days ending today, oldest first. */
export function moodGrid(logs: DailyLog[], today: string, days: number): MoodCell[] {
  const byDate = new Map(logs.map((l) => [l.date, l]));
  const [y, m, d] = today.split('-').map(Number);
  const cells: MoodCell[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) - i));
    const key = date.toISOString().slice(0, 10);
    const log = byDate.get(key);
    const average = log ? moodAverage(log) : null;
    cells.push({
      date: key,
      label: date.toLocaleDateString('en-GB', { weekday: 'narrow', timeZone: 'UTC' }),
      isToday: key === today,
      average,
      emoji: average != null ? moodEmoji(average) : null,
      parts: log ? moodScores(log) : {},
    });
  }
  return cells;
}

/** Real-entry mood stats for Wrapped — counts only, no correlations. */
export function moodStats(logs: DailyLog[]): { checkIns: number; brightDays: number } {
  let checkIns = 0;
  let brightDays = 0;
  for (const log of logs) {
    const parts = moodScores(log);
    checkIns += Object.keys(parts).length;
    const avg = moodAverage(log);
    if (avg != null && avg >= 4) brightDays++;
  }
  return { checkIns, brightDays };
}
