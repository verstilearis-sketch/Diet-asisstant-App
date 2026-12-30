// ── Body-photo estimate helpers ──────────────────────────────────
// Pure functions for the optional body-photo flow in onboarding. The
// body photo itself is never stored in the profile or cloud: it is
// analysed once, discarded, and only the resulting bodyType is saved.
// The profile photo is a separate thing and is never analysed.

export const BODY_TYPES = ['lean', 'athletic', 'average', 'soft', 'plus'] as const;
export type BodyTypeEstimate = (typeof BODY_TYPES)[number];

export interface BodyAnalysis {
  fatDistribution: 'central' | 'even' | 'lower-body' | 'upper-body' | 'minimal';
  muscleLevel: 'low' | 'moderate' | 'high';
  frame: 'narrow' | 'medium' | 'broad';
  waistDefinition: 'defined' | 'moderate' | 'soft';
  summary: string;
  focusAreas: string[];
}

const FAT_DISTRIBUTIONS = ['central', 'even', 'lower-body', 'upper-body', 'minimal'];
const MUSCLE_LEVELS = ['low', 'moderate', 'high'];
const FRAMES = ['narrow', 'medium', 'broad'];
const WAIST = ['defined', 'moderate', 'soft'];

/** Parse + validate the detailed body analysis; null on anything odd. */
export function parseBodyAnalysis(data: unknown): BodyAnalysis | null {
  if (!data || typeof data !== 'object') return null;
  const a = (data as { analysis?: unknown }).analysis;
  if (!a || typeof a !== 'object') return null;
  const o = a as Record<string, unknown>;
  const pick = (v: unknown, allowed: string[]) =>
    typeof v === 'string' && allowed.includes(v) ? v : null;
  const fatDistribution = pick(o.fatDistribution, FAT_DISTRIBUTIONS);
  const muscleLevel = pick(o.muscleLevel, MUSCLE_LEVELS);
  const frame = pick(o.frame, FRAMES);
  const waistDefinition = pick(o.waistDefinition, WAIST);
  if (!fatDistribution || !muscleLevel || !frame || !waistDefinition) return null;
  const summary = typeof o.summary === 'string' ? o.summary.slice(0, 300) : '';
  const focusAreas = Array.isArray(o.focusAreas)
    ? o.focusAreas.filter((x): x is string => typeof x === 'string').slice(0, 3).map((x) => x.slice(0, 80))
    : [];
  return {
    fatDistribution: fatDistribution as BodyAnalysis['fatDistribution'],
    muscleLevel: muscleLevel as BodyAnalysis['muscleLevel'],
    frame: frame as BodyAnalysis['frame'],
    waistDefinition: waistDefinition as BodyAnalysis['waistDefinition'],
    summary,
    focusAreas,
  };
}

export function isBodyTypeEstimate(value: unknown): value is BodyTypeEstimate {
  return typeof value === 'string'
    && (BODY_TYPES as readonly string[]).includes(value);
}

/** Parse the /api/estimate-body-type response; null on anything odd. */
export function parseBodyTypeEstimate(data: unknown): BodyTypeEstimate | null {
  if (!data || typeof data !== 'object') return null;
  const t = (data as { bodyType?: unknown }).bodyType;
  return isBodyTypeEstimate(t) ? t : null;
}

/**
 * Turn an uploaded photo data URL into the estimate request payload.
 * Only real uploaded images qualify — a Google profile photo URL
 * (https://…) returns null, so it can never be sent for analysis.
 */
export function bodyPhotoPayload(
  dataUrl: string | undefined,
): { imageBase64: string; mimeType: 'image/jpeg' | 'image/png' } | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  if (!dataUrl.startsWith('data:image/jpeg') && !dataUrl.startsWith('data:image/png')) {
    return null;
  }
  const base64 = dataUrl.includes(',') ? dataUrl.split(',').pop()! : '';
  if (!base64) return null;
  return {
    imageBase64: base64,
    mimeType: dataUrl.startsWith('data:image/png') ? 'image/png' : 'image/jpeg',
  };
}
