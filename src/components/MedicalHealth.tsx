'use client';

import { useRef, useState } from 'react';
import {
  MEDICAL_CONDITIONS, MARKER_DEFS, medicalAdjustments,
  type MedicalMarkers, type MarkerKey,
} from '@/lib/medical';
import { MicButton } from '@/components/VoiceInput';
import { CheckIcon } from '@/components/icons';
import { authedFetch } from '@/lib/api-client';

export interface MedicalValue {
  medicalConditions?: string[];
  medicalConditionsOther?: string;
  medicalNone?: boolean;
  medicalNotSure?: boolean;
  medicalMarkers?: MedicalMarkers;
}

/**
 * Medical conditions checklist grid + optional lab markers.
 * One screen, scan and tick — multi-select cards, never one-by-one.
 * Self-reported only, skippable; general nutrition guidance, no diagnosis.
 */
export function MedicalHealth({
  value,
  onChange,
}: {
  value: MedicalValue;
  onChange: (patch: MedicalValue) => void;
}) {
  const conditions = new Set(value.medicalConditions ?? []);
  const markers = value.medicalMarkers ?? {};
  const [extracting, setExtracting] = useState(false);
  const [extractNote, setExtractNote] = useState('');
  const [showMarkers, setShowMarkers] = useState(
    Object.keys(markers).length > 0,
  );
  const fileRef = useRef<HTMLInputElement | null>(null);

  const toggle = (id: string) => {
    const next = new Set(conditions);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChange({
      medicalConditions: [...next],
      medicalNone: false,
      medicalNotSure: false,
    });
  };

  const setMarker = (key: MarkerKey | 'testDate', raw: string) => {
    const next: MedicalMarkers = { ...markers };
    if (key === 'testDate') {
      if (raw) next.testDate = raw;
      else delete next.testDate;
    } else if (raw.trim() === '') {
      delete next[key];
    } else {
      const n = Number(raw);
      if (Number.isFinite(n)) next[key] = n;
    }
    onChange({ medicalMarkers: next });
  };

  const handleReport = async (file: File | undefined) => {
    if (!file) return;
    setExtracting(true);
    setExtractNote('');
    try {
      const base64 = await fileToBase64(file);
      const res = await authedFetch('/api/parse-lab-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileBase64: base64, mimeType: file.type || 'image/jpeg' }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.markers || !Object.keys(data.markers).length) {
        throw new Error(data?.error || 'Could not read values from that report.');
      }
      onChange({ medicalMarkers: { ...markers, ...data.markers } });
      setShowMarkers(true);
      setExtractNote(
        'Values filled from your report — please check each one and edit anything wrong before continuing. The report itself is not stored.',
      );
    } catch (e) {
      setExtractNote(
        `${e instanceof Error ? e.message : 'Could not read that report.'} No problem — type the values you know below instead.`,
      );
      setShowMarkers(true);
    } finally {
      setExtracting(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const adjustments = medicalAdjustments(value);
  const groups = [...new Set(MEDICAL_CONDITIONS.map((c) => c.group))];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.3rem' }}>
      <div>
        <p style={{ color: 'var(--color-muted)', fontSize: 'var(--fs-body)', lineHeight: 1.65, marginBottom: 'var(--sp-2)' }}>
          Tick anything that applies to you — it only shapes food guidance
          (what to encourage, what to limit, and why). Self-reported,
          optional, editable anytime in Accounts. Zaiq never diagnoses
          anything. Food allergies you already told us about still win
          over everything here.
        </p>
        {groups.map((group) => (
          <div key={group} style={{ marginBottom: '1rem' }}>
            <span className="input-label" style={{ display: 'block', marginBottom: '0.5rem' }}>
              {group}
            </span>
            <div
              role="group"
              aria-label={group}
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
                gap: '0.55rem',
              }}
            >
              {MEDICAL_CONDITIONS.filter((c) => c.group === group).map((c) => {
                const selected = conditions.has(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggle(c.id)}
                    className={`option-card ${selected ? 'selected' : ''}`}
                    style={{
                      flexDirection: 'column',
                      alignItems: 'flex-start',
                      gap: '0.15rem',
                      minHeight: 64,
                      textAlign: 'left',
                    }}
                  >
                    <span style={{ fontWeight: 700, fontSize: 'var(--fs-caption)', lineHeight: 1.35, display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                      {selected && <span className="check-well" aria-hidden="true"><CheckIcon size={12} /></span>}{c.label}
                    </span>
                    <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.45 }}>
                      {c.hint}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.4rem' }}>
          <button
            type="button"
            aria-pressed={!!value.medicalNone}
            className={`chip ${value.medicalNone ? 'chip-selected' : ''}`}
            onClick={() =>
              onChange({ medicalNone: !value.medicalNone, medicalNotSure: false, medicalConditions: [] })
            }
          >
            None of these
          </button>
          <button
            type="button"
            aria-pressed={!!value.medicalNotSure}
            className={`chip ${value.medicalNotSure ? 'chip-selected' : ''}`}
            onClick={() =>
              onChange({ medicalNotSure: !value.medicalNotSure, medicalNone: false, medicalConditions: [] })
            }
          >
            Not sure
          </button>
        </div>

        <div style={{ marginTop: '1rem' }}>
          <label className="input-label" htmlFor="medical-other" style={{ display: 'block', marginBottom: '0.5rem' }}>
            Anything else? <span style={{ color: 'var(--color-faint)', fontWeight: 500 }}>optional</span>
          </label>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <input
              id="medical-other"
              className="input-field"
              style={{ marginBottom: 0, flex: 1 }}
              value={value.medicalConditionsOther || ''}
              onChange={(e) => onChange({ medicalConditionsOther: e.target.value })}
              placeholder="e.g. anaemia, migraine…"
              maxLength={200}
            />
            <MicButton
              value={value.medicalConditionsOther || ''}
              onValue={(t) => onChange({ medicalConditionsOther: t })}
              label="Dictate other conditions"
            />
          </div>
        </div>
      </div>

      <div>
        <span className="input-label" style={{ display: 'block', marginBottom: '0.5rem' }}>
          Lab values <span style={{ color: 'var(--color-faint)', fontWeight: 500 }}>— optional, only what you know</span>
        </span>
        <p style={{ color: 'var(--color-muted)', fontSize: 'var(--fs-caption)', lineHeight: 1.6, marginBottom: 'var(--sp-1)' }}>
          Cholesterol, sugar, blood pressure and friends help Zaiq fine-tune
          what to encourage and limit. Upload a lab report photo or PDF and
          we fill the values for you to check — the report itself is not
          stored, only the numbers you confirm.
        </p>
        <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap', marginBottom: '0.8rem' }}>
          <label className="btn-secondary" style={{ padding: '0.6rem 1.1rem', cursor: 'pointer' }}>
            {extracting ? 'Reading your report…' : 'Upload lab report'}
            <input
              ref={fileRef}
              type="file"
              accept="image/*,application/pdf"
              capture="environment"
              hidden
              disabled={extracting}
              onChange={(e) => void handleReport(e.target.files?.[0])}
            />
          </label>
          <button
            type="button"
            className="btn-ghost"
            style={{ padding: '0.6rem 1rem' }}
            aria-expanded={showMarkers}
            onClick={() => setShowMarkers((s) => !s)}
          >
            {showMarkers ? 'Hide values' : 'Type values myself'}
          </button>
        </div>
        {extractNote && (
          <p role="status" style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.6, marginBottom: '0.8rem' }}>
            {extractNote}
          </p>
        )}
        {showMarkers && (
          <>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))',
                gap: '0.7rem',
              }}
            >
              {MARKER_DEFS.map((d) => (
                <div key={d.key}>
                  <label className="input-label" htmlFor={`marker-${d.key}`} style={{ display: 'block', marginBottom: '0.35rem' }}>
                    {d.label} <span style={{ color: 'var(--color-faint)', fontWeight: 500 }}>{d.unit}</span>
                  </label>
                  <input
                    id={`marker-${d.key}`}
                    className="input-field"
                    style={{ marginBottom: 0 }}
                    type="number"
                    inputMode="decimal"
                    min={d.min}
                    max={d.max}
                    step={d.step}
                    value={markers[d.key] ?? ''}
                    onChange={(e) => setMarker(d.key, e.target.value)}
                    placeholder="—"
                  />
                </div>
              ))}
              <div>
                <label className="input-label" htmlFor="marker-date" style={{ display: 'block', marginBottom: '0.35rem' }}>
                  Test date <span style={{ color: 'var(--color-faint)', fontWeight: 500 }}>optional</span>
                </label>
                <input
                  id="marker-date"
                  className="input-field"
                  style={{ marginBottom: 0 }}
                  type="date"
                  value={markers.testDate ?? ''}
                  onChange={(e) => setMarker('testDate', e.target.value)}
                />
              </div>
            </div>
            <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-faint)', lineHeight: 1.6, marginTop: '0.7rem' }}>
              General nutrition guidance only — not a diagnosis and not
              medical advice. Anything far out of range, please discuss
              with your doctor.
            </p>
          </>
        )}
      </div>

      {adjustments.length > 0 && (
        <div className="glass-card" style={{ padding: '1rem 1.15rem' }} aria-label="How this shapes your plan">
          <div style={{ fontWeight: 800, fontSize: 'var(--fs-body)', marginBottom: 'var(--sp-1)' }}>
            How this shapes your plan
          </div>
          <ul style={{ margin: 0, paddingLeft: '1.1rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
            {adjustments.map((a) => (
              <li key={a.reason} style={{ fontSize: 'var(--fs-caption)', lineHeight: 1.6, color: 'var(--color-muted)' }}>
                <strong style={{ color: 'var(--color-text)' }}>{a.reason}.</strong>{' '}
                Encourage: {a.encourage.join(', ')}.
                {a.limit.length > 0 && <> Limit: {a.limit.join(', ')}.</>}
                {a.doctorNote && <> Please discuss this one with your doctor.</>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

async function fileToBase64(file: File): Promise<string> {
  // Photos: downscale to a readable still (lab tables need detail, so
  // 1600px) — capture first, process after, never a live feed.
  if (file.type.startsWith('image/')) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = reject;
        i.src = url;
      });
      const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      return dataUrl.slice(dataUrl.indexOf(',') + 1);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  const buf = await file.arrayBuffer();
  let binary = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}
