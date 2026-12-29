/**
 * Microphone permission, asked for explicitly.
 *
 * SpeechRecognition.start() alone does not reliably surface the
 * browser permission pop-up — on some browsers nothing appears and
 * dictation just fails. So on mic tap we first call
 * getUserMedia({ audio: true }), which forces the pop-up, then
 * immediately stop the tracks: Zaiq records nothing, it only needed
 * the permission granted before recognition starts.
 *
 * After a denial browsers will not re-pop-up; the only route back
 * is the site settings / lock icon, and the guidance says so.
 */

export type MicPermissionOutcome = 'granted' | 'denied' | 'unsupported' | 'error';

export interface MicPermissionDeps {
  getUserMedia?: (constraints: { audio: boolean }) => Promise<{
    getTracks: () => { stop: () => void }[];
  }>;
  /** A getUserMedia promise started synchronously in the click
   *  handler, so Chrome's user-gesture context is never lost. */
  streamPromise?: Promise<{ getTracks: () => { stop: () => void }[] }>;
  queryPermission?: () => Promise<{ state: string }>;
}

export const MIC_DENIED_GUIDANCE =
  'Microphone is blocked for Zaiq in Chrome, so no pop-up can appear. Tap the tune / lock icon in the address bar → Site settings → Microphone → Allow, then tap the mic again.';

export function classifyMicError(name: string | undefined): MicPermissionOutcome {
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'unsupported';
  return 'error';
}

/**
 * Ask for the microphone, stopping the stream the moment it is
 * granted. Dependencies are injectable so the flow is testable
 * without a browser.
 */
export async function ensureMicPermission(
  deps: MicPermissionDeps = {},
): Promise<MicPermissionOutcome> {
  const getUserMedia = deps.getUserMedia
    ?? (typeof navigator !== 'undefined'
      ? navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices)
      : undefined);
  if (!deps.streamPromise && !getUserMedia) return 'unsupported';
  try {
    const stream = await (deps.streamPromise ?? getUserMedia!({ audio: true }));
    stream.getTracks().forEach((t) => t.stop());
    return 'granted';
  } catch (err) {
    return classifyMicError((err as { name?: string } | null)?.name);
  }
}

/** Current permission state where the browser exposes it, else null. */
export async function micPermissionState(
  deps: MicPermissionDeps = {},
): Promise<'granted' | 'denied' | 'prompt' | null> {
  const query = deps.queryPermission
    ?? (typeof navigator !== 'undefined' && navigator.permissions?.query
      ? () => navigator.permissions.query({ name: 'microphone' as PermissionName })
      : undefined);
  if (!query) return null;
  try {
    const status = await query();
    return status.state === 'granted' || status.state === 'denied' || status.state === 'prompt'
      ? status.state
      : null;
  } catch {
    return null;
  }
}
