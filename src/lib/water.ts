/**
 * Water intake, the gap to target, and reminder scheduling.
 *
 * Reminders have two honest routes on the web today:
 *  - Calendar (Google Calendar template link or a downloadable
 *    .ics): lands on the phone's own calendar, so reminders fire
 *    reliably even when Zaiq is closed. No OAuth needed.
 *  - Browser notifications: work while the app/PWA is alive.
 *    Reliable background push needs the later APK — the copy in
 *    onboarding says so plainly instead of overpromising.
 */

export const GLASS_ML = 250;

export interface WaterReminderPref {
  enabled: boolean;
  /** Hours between reminders, e.g. 2. */
  intervalHours: number;
  /** First reminder hour, 0–23 local. */
  startHour: number;
  /** Last reminder hour, 0–23 local. */
  endHour: number;
  method: 'calendar' | 'notification' | 'both';
}

export const DEFAULT_WATER_REMINDER: WaterReminderPref = {
  enabled: false,
  intervalHours: 2,
  startHour: 8,
  endHour: 20,
  method: 'both',
};

export function glassesToLiters(glasses: number): number {
  return Math.round(glasses * GLASS_ML) / 1000;
}

export interface WaterGap {
  usualLiters: number;
  targetLiters: number;
  gapLiters: number;
  /** Extra glasses a day to reach the target (0 when already there). */
  glassesToAdd: number;
  message: string;
}

/** Kind, concrete gap between usual intake and the calculated target. */
export function waterGap(usualGlasses: number, targetLiters: number): WaterGap {
  const usualLiters = glassesToLiters(Math.max(0, usualGlasses));
  const gapLiters = Math.round((targetLiters - usualLiters) * 10) / 10;
  const glassesToAdd = gapLiters > 0 ? Math.ceil((gapLiters * 1000) / GLASS_ML) : 0;
  const message = gapLiters <= 0
    ? `You are already around your ${targetLiters}L target — lovely, just keep that rhythm.`
    : `That is about ${usualLiters}L a day. Your target is ${targetLiters}L, so roughly ${glassesToAdd} more glass${glassesToAdd === 1 ? '' : 'es'} spread through the day gets you there — no need to force it all at once.`;
  return { usualLiters, targetLiters, gapLiters, glassesToAdd, message };
}

/** Reminder clock times for a day, e.g. ["08:00","10:00",...,"20:00"]. */
export function reminderTimes(pref: Pick<WaterReminderPref, 'intervalHours' | 'startHour' | 'endHour'>): string[] {
  const interval = Math.max(1, Math.round(pref.intervalHours));
  const start = Math.min(23, Math.max(0, Math.round(pref.startHour)));
  const end = Math.min(23, Math.max(start, Math.round(pref.endHour)));
  const times: string[] = [];
  for (let h = start; h <= end; h += interval) {
    times.push(`${String(h).padStart(2, '0')}:00`);
  }
  return times;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** Floating local datetime for calendar formats: YYYYMMDDTHHMMSS. */
function localStamp(date: Date, hour: number): string {
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T${pad(hour)}0000`;
}

/**
 * Google Calendar recurring-event template link — one daily event
 * with a popup reminder at each interval is not expressible in a
 * template, so this creates the first reminder of the day recurring
 * daily, and the .ics below carries the full set. Honest and simple.
 */
export function googleCalendarWaterLink(
  pref: WaterReminderPref,
  from: Date = new Date(),
): string {
  const start = localStamp(from, pref.startHour);
  const end = localStamp(from, Math.min(23, pref.startHour));
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: 'Drink a glass of water',
    dates: `${start}/${end}`,
    details: `A gentle Zaiq reminder: a glass of water now, then every ${pref.intervalHours} hour${pref.intervalHours === 1 ? '' : 's'} until ${pad(pref.endHour)}:00.`,
    recur: 'RRULE:FREQ=DAILY',
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/** Full .ics: one daily-recurring event per reminder time, each with an alarm. */
export function buildWaterIcs(
  pref: WaterReminderPref,
  from: Date = new Date(),
): string {
  const stamp = `${from.getUTCFullYear()}${pad(from.getUTCMonth() + 1)}${pad(from.getUTCDate())}T${pad(from.getUTCHours())}${pad(from.getUTCMinutes())}${pad(from.getUTCSeconds())}Z`;
  const events = reminderTimes(pref).map((time, i) => {
    const hour = Number(time.slice(0, 2));
    const start = localStamp(from, hour);
    return [
      'BEGIN:VEVENT',
      `UID:zaiq-water-${hour}-${i}@zaiq`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${start}`,
      `DTEND:${start}`,
      'RRULE:FREQ=DAILY',
      'SUMMARY:Drink a glass of water',
      'DESCRIPTION:A gentle Zaiq reminder to have a glass of water.',
      'BEGIN:VALARM',
      'TRIGGER:PT0M',
      'ACTION:DISPLAY',
      'DESCRIPTION:Drink a glass of water',
      'END:VALARM',
      'END:VEVENT',
    ].join('\r\n');
  });
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Zaiq//Water reminders//EN',
    ...events,
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

/* ── Display unit: litres ⇄ glasses (1 glass = 250 ml) ──────────
   Display only — the stored value never changes when toggling,
   so conversion is lossless both ways. */
export type WaterUnit = 'litres' | 'glasses';
export const WATER_UNIT_STORAGE_KEY = 'zaiq-water-unit';
export const WATER_UNIT_EVENT = 'zaiq-water-unit-change';

export function parseWaterUnit(raw: string | null | undefined): WaterUnit {
  return raw === 'glasses' ? 'glasses' : 'litres';
}

export function litersToGlasses(liters: number): number {
  return (liters * 1000) / GLASS_ML;
}

function trimNum(n: number): string {
  return String(Math.round(n * 100) / 100);
}

/** "2.5L" or "10 glasses" — same water, either unit. */
export function formatWater(liters: number, unit: WaterUnit): string {
  if (unit === 'glasses') {
    const g = litersToGlasses(liters);
    return `${trimNum(g)} glass${Math.abs(g - 1) < 0.001 ? '' : 'es'}`;
  }
  return `${trimNum(liters)}L`;
}
