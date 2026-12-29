// ── Browser environment ───────────────────────────────────────
// In-app webviews (Google app, Instagram, Facebook…) often block or
// silently fail camera/microphone access even when the same page
// works in Chrome/Safari. Detect them so the UI can say "open in
// Chrome/Safari" instead of failing mysteriously, and always offer
// the fallback that works everywhere (manual digits, photo upload,
// typing).

export function isInAppBrowser(ua: string): boolean {
  return /\bGSA\/|FBAN|FBAV|Instagram|Line\/|MicroMessenger|Snapchat|Twitter|; wv\)/i.test(ua);
}

export function inAppGuidance(feature: 'camera' | 'microphone'): string {
  return `This in-app browser may block the ${feature}. Open this page in Chrome or Safari for ${feature} access — or use the fallback below, which works here too.`;
}

export function currentInAppGuidance(feature: 'camera' | 'microphone'): string | null {
  if (typeof navigator === 'undefined') return null;
  return isInAppBrowser(navigator.userAgent) ? inAppGuidance(feature) : null;
}
