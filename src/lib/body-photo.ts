// ── Body-photo estimate helpers ──────────────────────────────────
// Pure functions for the optional body-photo flow in onboarding. The
// body photo itself is never stored in the profile or cloud: it is
// analysed once, discarded, and only the resulting bodyType is saved.
// The profile photo is a separate thing and is never analysed.

export const BODY_TYPES = ['lean', 'athletic', 'average', 'soft', 'plus'] as const;
export type BodyTypeEstimate = (typeof BODY_TYPES)[number];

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
