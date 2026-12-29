import type { UserProfile } from './calculations';
import type { DailyLog } from './storage';

/**
 * Account data: session/security log + full data export.
 *
 * Session records exist for security (unusual-login awareness) and
 * product usage only. Device/IP data is never used to estimate
 * earnings, income or wealth, and no sensitive attribute is ever
 * inferred from it. User-agent parsing is honest: iOS Safari does
 * not reveal the exact iPhone model, so the model stays "unknown"
 * rather than being invented.
 */

export interface SessionRecord {
  event: 'login' | 'logout';
  /** ISO timestamp. */
  at: string;
  /** Coarse place from IP headers, e.g. "Srinagar, IN" — may be absent. */
  place?: string;
  /** Masked IP (last octet/group hidden), for recognising your own logins. */
  ipMasked?: string;
  deviceType: 'phone' | 'tablet' | 'computer' | 'unknown';
  /** Only when the user-agent honestly provides it, else "unknown". */
  deviceModel: string;
  browser: string;
  os: string;
  /** Consented coarse geolocation label, if the user granted it. */
  coarsePlace?: string;
}

export const SESSION_LOG_CAP = 50;

export function maskIp(ip: string | null | undefined): string | undefined {
  if (!ip) return undefined;
  const first = ip.split(',')[0].trim();
  if (/^\d+\.\d+\.\d+\.\d+$/.test(first)) {
    return first.replace(/\.\d+$/, '.•••');
  }
  if (first.includes(':')) {
    return `${first.split(':').slice(0, 3).join(':')}:•••`;
  }
  return undefined;
}

export function parseUserAgent(ua: string): {
  deviceType: SessionRecord['deviceType'];
  deviceModel: string;
  browser: string;
  os: string;
} {
  const s = ua || '';
  const browser = /Edg\//.test(s) ? 'Edge'
    : /OPR\/|Opera/.test(s) ? 'Opera'
    : /Chrome\//.test(s) && !/Chromium/.test(s) ? 'Chrome'
    : /Firefox\//.test(s) ? 'Firefox'
    : /Safari\//.test(s) ? 'Safari'
    : 'unknown';
  const os = /iPhone|iPad|iPod/.test(s) ? 'iOS'
    : /Android/.test(s) ? 'Android'
    : /Mac OS X/.test(s) ? 'macOS'
    : /Windows/.test(s) ? 'Windows'
    : /Linux/.test(s) ? 'Linux'
    : 'unknown';
  const deviceType: SessionRecord['deviceType'] = /iPad|Tablet/.test(s) ? 'tablet'
    : /iPhone|Android.*Mobile|Mobile/.test(s) ? 'phone'
    : /Macintosh|Windows|Linux|X11/.test(s) ? 'computer'
    : 'unknown';
  // Android UAs often carry a model token; iOS UAs never carry the
  // exact iPhone model, so it stays honestly unknown there.
  let deviceModel = 'unknown';
  const androidModel = s.match(/Android [^;]+; ([^;)]+?)(?: Build\/|\))/);
  if (androidModel && !/^(wv|Mobile)$/i.test(androidModel[1].trim())) {
    deviceModel = androidModel[1].trim();
  }
  return { deviceType, deviceModel, browser, os };
}

export function shapeSessionRecord(input: {
  event: 'login' | 'logout';
  at?: string;
  ip?: string | null;
  city?: string | null;
  region?: string | null;
  country?: string | null;
  userAgent?: string | null;
  coarsePlace?: string;
}): SessionRecord {
  const place = [input.city, input.region, input.country]
    .map((x) => x?.trim()).filter(Boolean).join(', ') || undefined;
  return {
    event: input.event,
    at: input.at ?? new Date().toISOString(),
    place,
    ipMasked: maskIp(input.ip),
    ...parseUserAgent(input.userAgent ?? ''),
    coarsePlace: input.coarsePlace,
  };
}

/** Append with capped retention: newest last, oldest dropped. */
export function appendSession(
  existing: SessionRecord[] | undefined,
  record: SessionRecord,
  cap = SESSION_LOG_CAP,
): SessionRecord[] {
  return [...(existing ?? []), record].slice(-cap);
}

export interface DataExport {
  exportedAt: string;
  account: { name?: string; email?: string };
  profile: UserProfile;
  plan: unknown;
  dailyLogs: DailyLog[];
  consents: {
    religion?: string;
    coarseLocation?: UserProfile['coarseLocation'];
    waterReminder?: UserProfile['waterReminder'];
    occasionResponses?: UserProfile['occasionResponses'];
  };
  sessions: SessionRecord[];
}

/** Everything Zaiq stores about the user, in one honest bundle. */
export function buildDataExport(input: {
  name?: string;
  email?: string;
  profile: UserProfile;
  plan: unknown;
  dailyLogs: DailyLog[];
  exportedAt?: string;
}): DataExport {
  return {
    exportedAt: input.exportedAt ?? new Date().toISOString(),
    account: { name: input.name, email: input.email },
    profile: input.profile,
    plan: input.plan,
    dailyLogs: input.dailyLogs,
    consents: {
      religion: input.profile.religion,
      coarseLocation: input.profile.coarseLocation,
      waterReminder: input.profile.waterReminder,
      occasionResponses: input.profile.occasionResponses,
    },
    sessions: input.profile.sessionLog ?? [],
  };
}

/** Start date (YYYY-MM-DD) for a full data export, ~2 years back. */
export function exportRangeStart(today: string): string {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 730);
  return d.toISOString().slice(0, 10);
}
