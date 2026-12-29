/**
 * Local time synchronization, coarse location, solar estimates.
 *
 * Precise timings (sehri/iftar, fasting windows, reminders) vary
 * across a big province and IP location is often wrong, so Zaiq
 * asks — consent first — for browser geolocation. Only coarse,
 * rounded coordinates and the IANA timezone are stored; no precise
 * tracking, no background location. Denied or skipped falls back
 * to the selected province + device timezone, labelled approximate.
 *
 * Solar times use the standard sunrise/sunset approximation and
 * are labelled approximate — never a religious authority. Users
 * can always adjust times manually and confirm-first still applies.
 */

export interface CoarseLocation {
  /** Rounded to 1 decimal (~11 km) — area-level, not a pin. */
  lat: number;
  lng: number;
  timezone: string;
  label?: string;
}

export function coarseCoordinates(lat: number, lng: number): { lat: number; lng: number } {
  const round1 = (n: number) => Math.round(n * 10) / 10;
  return { lat: round1(lat), lng: round1(lng) };
}

export function deviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
  } catch {
    return 'Asia/Kolkata';
  }
}

export type LocationOutcome =
  | { status: 'granted'; location: CoarseLocation }
  | { status: 'denied' | 'unsupported' | 'error' };

export interface GeolocationDeps {
  getCurrentPosition?: (
    ok: (pos: { coords: { latitude: number; longitude: number } }) => void,
    err: (e: { code: number }) => void,
    opts?: { timeout?: number; maximumAge?: number },
  ) => void;
  timezone?: () => string;
}

/** Ask the browser for location (pop-up), keep only coarse + timezone. */
export function requestCoarseLocation(deps: GeolocationDeps = {}): Promise<LocationOutcome> {
  const get = deps.getCurrentPosition
    ?? (typeof navigator !== 'undefined'
      ? navigator.geolocation?.getCurrentPosition?.bind(navigator.geolocation)
      : undefined);
  if (!get) return Promise.resolve({ status: 'unsupported' });
  return new Promise((resolve) => {
    get(
      (pos) => resolve({
        status: 'granted',
        location: {
          ...coarseCoordinates(pos.coords.latitude, pos.coords.longitude),
          timezone: deps.timezone?.() ?? deviceTimezone(),
        },
      }),
      (err) => resolve({ status: err.code === 1 ? 'denied' : 'error' }),
      { timeout: 10000, maximumAge: 600000 },
    );
  });
}

/** Local hour in a timezone (for mood part-of-day, reminders). */
export function hourInTimezone(timezone: string, at: Date = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone, hour: 'numeric', hour12: false,
    }).formatToParts(at);
    const hour = Number(parts.find((p) => p.type === 'hour')?.value);
    return Number.isFinite(hour) ? hour % 24 : at.getHours();
  } catch {
    return at.getHours();
  }
}

// ── Solar approximation (standard sunrise/sunset algorithm) ─────

const rad = (deg: number) => (deg * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

function solarTimeUtcHours(
  date: string,
  lat: number,
  lng: number,
  sunrise: boolean,
): number | null {
  const [y, m, d] = date.split('-').map(Number);
  const start = Date.UTC(y, 0, 0);
  const dayOfYear = Math.floor((Date.UTC(y, (m || 1) - 1, d || 1) - start) / 86_400_000);
  const lngHour = lng / 15;
  const t = dayOfYear + (((sunrise ? 6 : 18) - lngHour) / 24);
  const meanAnomaly = (0.9856 * t) - 3.289;
  let trueLongitude = meanAnomaly
    + (1.916 * Math.sin(rad(meanAnomaly)))
    + (0.020 * Math.sin(rad(2 * meanAnomaly)))
    + 282.634;
  trueLongitude = ((trueLongitude % 360) + 360) % 360;
  let rightAscension = deg(Math.atan(0.91764 * Math.tan(rad(trueLongitude))));
  rightAscension = ((rightAscension % 360) + 360) % 360;
  rightAscension += (Math.floor(trueLongitude / 90) * 90) - (Math.floor(rightAscension / 90) * 90);
  rightAscension /= 15;
  const sinDec = 0.39782 * Math.sin(rad(trueLongitude));
  const cosDec = Math.cos(Math.asin(sinDec));
  const cosHourAngle = (Math.cos(rad(90.833)) - (sinDec * Math.sin(rad(lat))))
    / (cosDec * Math.cos(rad(lat)));
  if (cosHourAngle > 1 || cosHourAngle < -1) return null; // polar day/night
  let hourAngle = sunrise ? 360 - deg(Math.acos(cosHourAngle)) : deg(Math.acos(cosHourAngle));
  hourAngle /= 15;
  const localMeanTime = hourAngle + rightAscension - (0.06571 * t) - 6.622;
  const utc = localMeanTime - lngHour;
  return ((utc % 24) + 24) % 24;
}

function formatInTimezone(date: string, utcHours: number, timezone: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const instant = new Date(Date.UTC(y, (m || 1) - 1, d || 1) + utcHours * 3_600_000);
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone, hour: '2-digit', minute: '2-digit', hour12: false,
    }).format(instant);
  } catch {
    const h = Math.floor(utcHours);
    const min = Math.round((utcHours - h) * 60);
    return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }
}

export interface SolarTimes {
  sunrise: string;
  sunset: string;
  /** Approximate sehri end (Fajr estimate, before sunrise). */
  sehriEndsApprox: string;
  /** Iftar at sunset. */
  iftarApprox: string;
  approximate: true;
}

/**
 * Approximate sunrise/sunset + fasting window for a coarse location.
 * Sehri end is estimated ~70 minutes before sunrise as a planning
 * guide only — local masjid/committee timings are the authority.
 */
export function solarTimes(
  date: string,
  location: CoarseLocation,
): SolarTimes | null {
  const sunriseUtc = solarTimeUtcHours(date, location.lat, location.lng, true);
  const sunsetUtc = solarTimeUtcHours(date, location.lat, location.lng, false);
  if (sunriseUtc == null || sunsetUtc == null) return null;
  const tz = location.timezone || deviceTimezone();
  return {
    sunrise: formatInTimezone(date, sunriseUtc, tz),
    sunset: formatInTimezone(date, sunsetUtc, tz),
    sehriEndsApprox: formatInTimezone(date, sunriseUtc - 70 / 60, tz),
    iftarApprox: formatInTimezone(date, sunsetUtc, tz),
    approximate: true,
  };
}
