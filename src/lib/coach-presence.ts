// Coach presence line: one deterministic sentence from yesterday's
// actual tracker data. No AI call, never fabricated — every claim
// below is computed from numbers the caller read out of the log.
// Priority: welcome (no data) → missed day → protein → water →
// streak praise → balanced praise.

export interface CoachDaySummary {
  /** Any log row exists for yesterday at all. */
  hasLog: boolean;
  mealsLogged: number;
  proteinG: number;
  proteinTargetG: number;
  waterLiters: number;
  waterTargetL: number;
  /** Consecutive logged days ending yesterday. */
  streakDays: number;
}

export function coachMorningLine(
  firstName: string,
  yesterday: CoachDaySummary | null,
): string {
  const name = (firstName || '').trim();
  const hi = name ? `${name}, ` : '';
  if (!yesterday || !yesterday.hasLog) {
    return `Assalamualaikum${name ? `, ${name}` : ''} — I'm here with you today. Log your first meal and I'll start watching the pattern.`;
  }
  if (yesterday.mealsLogged === 0) {
    return `${hi}yesterday went unlogged — no stress. One honest log today and we're back on track.`;
  }
  const proteinPct = yesterday.proteinTargetG > 0
    ? yesterday.proteinG / yesterday.proteinTargetG
    : 1;
  if (proteinPct < 0.7) {
    const short = Math.max(1, Math.round(yesterday.proteinTargetG - yesterday.proteinG));
    return `${hi}yesterday's protein fell about ${short}g short. An extra egg or a katori of dal today closes that gap.`;
  }
  const waterPct = yesterday.waterTargetL > 0
    ? yesterday.waterLiters / yesterday.waterTargetL
    : 1;
  if (waterPct < 0.6) {
    return `${hi}water was low yesterday (${yesterday.waterLiters.toFixed(1)}L of ${yesterday.waterTargetL.toFixed(1)}L). Keep a bottle close today.`;
  }
  if (yesterday.streakDays >= 3) {
    return `${yesterday.streakDays} days logged in a row${name ? `, ${name}` : ''} — that's real momentum. Same again today?`;
  }
  if (proteinPct >= 0.95) {
    return `${hi}protein target smashed yesterday. Repeat that plate today and you're golden.`;
  }
  return `${hi}yesterday looked balanced. Let's make today just as steady — breakfast first.`;
}
