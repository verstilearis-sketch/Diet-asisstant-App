'use client';

/**
 * Microphone voice input for every free-text field.
 *
 * Uses the browser's Web Speech API: interim words stream into the
 * field as you speak, the final transcript stays there for you to
 * edit and confirm — voice never submits anything by itself.
 * Recognition is done by the browser vendor's service; Zaiq never
 * records or uploads audio, it only receives the text you keep.
 *
 * On longer-form fields (polish prop), stopping dictation runs one
 * cleanup pass through Zaiq's AI providers, because raw recognition
 * mishears and misspells: misheard words and punctuation are fixed,
 * numbers are kept verbatim, and the original transcript stays one
 * tap away. Only the newly dictated segment is sent, never the
 * whole field. If polish fails for any reason the raw transcript
 * simply stays. (The later APK will swap in native speech
 * recognition behind this same component interface.)
 */

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { authedFetch } from '@/lib/api-client';
import { shouldPolish, type PolishContext } from '@/lib/dictation-polish';
import { ensureMicPermission, MIC_DENIED_GUIDANCE } from '@/lib/mic-permission';

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: {
    resultIndex: number;
    results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
  }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function recognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null) as
    | (new () => SpeechRecognitionLike)
    | null;
}

const ERROR_TEXT: Record<string, string> = {
  'not-allowed': MIC_DENIED_GUIDANCE,
  'service-not-allowed': 'Speech recognition is blocked in this browser.',
  'no-speech': 'Nothing heard — tap the mic and try again.',
  network: 'Speech service unreachable — check your connection and try again.',
  'audio-capture': 'No microphone found on this device.',
};

const POLISH_PREF_KEY = 'zaiq_voice_polish';

interface PolishState {
  /** Field text before the dictated segment. */
  base: string;
  raw: string;
  polished: string;
  showingOriginal: boolean;
}

export function MicButton({
  value,
  onValue,
  label = 'Dictate with your voice',
  polish = false,
  polishContext = 'general',
}: {
  /** Current field text; dictation appends to it. */
  value: string;
  onValue: (text: string) => void;
  label?: string;
  /** Run the AI cleanup pass when dictation stops (long-form fields). */
  polish?: boolean;
  polishContext?: PolishContext;
}) {
  const supported = useSyncExternalStore(
    () => () => {},
    () => !!recognitionCtor(),
    () => null,
  );
  const [listening, setListening] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [polishing, setPolishing] = useState(false);
  const [polishState, setPolishState] = useState<PolishState | null>(null);
  const [polishOn, setPolishOn] = useState(true);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const baseRef = useRef('');
  const finalRef = useRef('');
  const erroredRef = useRef(false);
  const valueRef = useRef(value);
  const onValueRef = useRef(onValue);
  useEffect(() => {
    valueRef.current = value;
    onValueRef.current = onValue;
  });
  useEffect(() => () => recRef.current?.abort(), []);

  if (supported === false) {
    return (
      <span
        className="mic-btn is-unsupported"
        role="img"
        aria-label="Voice input is not supported in this browser"
        title="Voice input isn't supported in this browser — open in Chrome or Safari, or type instead"
      >
        <MicIcon />
      </span>
    );
  }

  const polishPrefOn = () => {
    try {
      return localStorage.getItem(POLISH_PREF_KEY) !== 'off';
    } catch {
      return true;
    }
  };

  const setPolishPref = (on: boolean) => {
    setPolishOn(on);
    try {
      localStorage.setItem(POLISH_PREF_KEY, on ? 'on' : 'off');
    } catch {
      /* private mode — the toggle just won't persist */
    }
  };

  /** Swap the dictated segment between raw and polished, preserving
   *  anything the user typed after it. If they edited inside the
   *  segment itself, leave their text alone. */
  const toggleOriginal = () => {
    if (!polishState) return;
    const current = valueRef.current;
    const from = polishState.base + (polishState.showingOriginal ? polishState.raw : polishState.polished);
    const to = polishState.base + (polishState.showingOriginal ? polishState.polished : polishState.raw);
    if (!current.startsWith(from)) {
      setNote('You edited that text, so it stays as you left it.');
      setPolishState(null);
      return;
    }
    onValueRef.current(to + current.slice(from.length));
    setPolishState({ ...polishState, showingOriginal: !polishState.showingOriginal });
  };

  const runPolish = async (base: string, rawSegment: string) => {
    const rawFull = base + rawSegment;
    setPolishing(true);
    try {
      const res = await authedFetch('/api/polish-dictation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: rawSegment, context: polishContext }),
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { text?: unknown; polished?: unknown };
      if (data.polished !== true || typeof data.text !== 'string' || !data.text.trim()) return;
      const polishedSegment = data.text.trim();
      if (polishedSegment === rawSegment) return;
      // Only replace if the field still holds the raw transcript —
      // the user may have submitted, cleared or edited it meanwhile.
      const current = valueRef.current;
      if (!current.startsWith(rawFull)) return;
      onValueRef.current(base + polishedSegment + current.slice(rawFull.length));
      setPolishState({ base, raw: rawSegment, polished: polishedSegment, showingOriginal: false });
      setNote('');
    } catch {
      // Polish is best-effort: the raw transcript stays, no error shown.
    } finally {
      setPolishing(false);
    }
  };

  const stop = () => recRef.current?.stop();

  const start = async () => {
    const Ctor = recognitionCtor();
    if (!Ctor || requesting) return;
    setError('');
    setNote('');
    setPolishState(null);
    setPolishOn(polishPrefOn());
    // Ask for the microphone explicitly: recognition alone does not
    // reliably trigger the browser permission pop-up. getUserMedia
    // forces it; tracks are stopped immediately — nothing is recorded.
    setRequesting(true);
    // Start getUserMedia synchronously, inside the tap, so Chrome
    // shows its permission pop-up ("diet-asisstant-app.vercel.app
    // wants to use your microphone") with the gesture intact.
    const streamPromise = navigator.mediaDevices?.getUserMedia
      ? navigator.mediaDevices.getUserMedia({ audio: true })
      : undefined;
    const permission = await ensureMicPermission({ streamPromise });
    setRequesting(false);
    if (permission === 'denied') {
      setError(MIC_DENIED_GUIDANCE);
      return;
    }
    if (permission === 'unsupported') {
      setError('No microphone found on this device.');
      return;
    }
    if (permission === 'error') {
      setError('Microphone could not be opened — check it is not busy in another app, then try again.');
      return;
    }
    if (!localStorage.getItem('zaiq_voice_hint_seen')) {
      setNote(
        polish
          ? 'Your browser turns speech into text, then Zaiq cleans up misheard words — you can always switch back to the original.'
          : 'Your browser turns speech into text; Zaiq only keeps the words you leave in the field.',
      );
      localStorage.setItem('zaiq_voice_hint_seen', '1');
    }
    const rec = new Ctor();
    rec.lang = 'en-IN';
    rec.continuous = false;
    rec.interimResults = true;
    baseRef.current = valueRef.current.trim() ? `${valueRef.current.trim()} ` : '';
    finalRef.current = '';
    erroredRef.current = false;
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalRef.current += r[0].transcript;
        else interim += r[0].transcript;
      }
      const spoken = `${finalRef.current} ${interim}`.trim();
      if (spoken) onValueRef.current(baseRef.current + spoken);
    };
    rec.onerror = (e) => {
      erroredRef.current = true;
      if (e.error !== 'aborted') setError(ERROR_TEXT[e.error] ?? 'Voice input hit a snag — try again.');
      setListening(false);
    };
    rec.onend = () => {
      setListening(false);
      const rawSegment = finalRef.current.trim();
      if (!rawSegment || erroredRef.current) return;
      // Settle the field on the final transcript (interim text may
      // have shown words recognition later revised).
      onValueRef.current(baseRef.current + rawSegment);
      if (!polish) return;
      if (!polishPrefOn()) {
        if (shouldPolish(rawSegment)) setNote('Raw transcript kept — polish is off.');
        return;
      }
      if (shouldPolish(rawSegment)) void runPolish(baseRef.current, rawSegment);
    };
    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      setError('Voice input could not start — try again.');
    }
  };

  const showNote = error || polishing || polishState || note;

  return (
    <span className="mic-wrap">
      <button
        type="button"
        className={`mic-btn ${listening ? 'is-listening' : ''} ${polishing ? 'is-polishing' : ''}`}
        aria-label={listening ? 'Stop dictating' : requesting ? 'Asking for microphone permission' : polishing ? 'Polishing your dictation' : label}
        aria-pressed={listening}
        title={listening ? 'Listening… tap to stop' : requesting ? 'Allow the microphone in the browser pop-up…' : polishing ? 'Polishing…' : label}
        onClick={listening ? stop : () => void start()}
        disabled={polishing || requesting}
      >
        <MicIcon />
        {listening && <span className="mic-pulse" aria-hidden="true" />}
      </button>
      {showNote && (
        <span className="mic-note" role={error ? 'alert' : 'status'} aria-live="polite">
          {error ? (
            error
          ) : polishing ? (
            'Polishing…'
          ) : polishState ? (
            <>
              {polishState.showingOriginal ? 'Showing your original words.' : 'Polished — misheard words fixed.'}{' '}
              <button type="button" className="mic-note-btn" onClick={toggleOriginal}>
                {polishState.showingOriginal ? 'Use polished' : 'Show original'}
              </button>{' '}
              <button
                type="button"
                className="mic-note-btn"
                onClick={() => {
                  setPolishPref(false);
                  setPolishState(null);
                  setNote('Polish off — dictation will stay exactly as heard.');
                }}
              >
                Turn polish off
              </button>
            </>
          ) : (
            <>
              {note}
              {polish && !polishOn && (
                <>
                  {' '}
                  <button
                    type="button"
                    className="mic-note-btn"
                    onClick={() => {
                      setPolishPref(true);
                      setNote('Polish on — longer dictation will be cleaned up when you stop.');
                    }}
                  >
                    Turn polish on
                  </button>
                </>
              )}
            </>
          )}
        </span>
      )}
    </span>
  );
}

function MicIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M5 10a7 7 0 0 0 14 0" />
      <line x1="12" y1="19" x2="12" y2="22" />
    </svg>
  );
}
