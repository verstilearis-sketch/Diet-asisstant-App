'use client';

/* ── Body-type figure picker ─────────────────────────────────────────────
   5 illustrated figures for the gender already chosen. The user picks the
   closest figure; it maps to an estimated body-fat % (see calculations.ts)
   which refines BMR via the Katch-McArdle equation.
------------------------------------------------------------------------ */

export type BodyTypeValue = 'lean' | 'athletic' | 'average' | 'soft' | 'plus';

interface FigureSpec {
  value: BodyTypeValue;
  label: string;
  desc: string;
  src: string;
}

const MALE: FigureSpec[] = [
  { value: 'lean', label: 'Lean', desc: 'Slim, little visible fat', src: '/images/bodytypes/male-lean.png' },
  { value: 'athletic', label: 'Athletic', desc: 'Broad shoulders, toned', src: '/images/bodytypes/male-athletic.png' },
  { value: 'average', label: 'Average', desc: 'Balanced, typical build', src: '/images/bodytypes/male-average.png' },
  { value: 'soft', label: 'Soft', desc: 'Rounder midsection', src: '/images/bodytypes/male-soft.png' },
  { value: 'plus', label: 'Plus', desc: 'Fuller throughout', src: '/images/bodytypes/male-plus.png' },
];

const FEMALE: FigureSpec[] = [
  { value: 'lean', label: 'Lean', desc: 'Slim, little visible fat', src: '/images/bodytypes/female-lean.png' },
  { value: 'athletic', label: 'Athletic', desc: 'Toned, defined', src: '/images/bodytypes/female-athletic.png' },
  { value: 'average', label: 'Average', desc: 'Balanced, typical build', src: '/images/bodytypes/female-average.png' },
  { value: 'soft', label: 'Soft', desc: 'Rounder midsection', src: '/images/bodytypes/female-soft.png' },
  { value: 'plus', label: 'Plus', desc: 'Fuller throughout', src: '/images/bodytypes/female-plus.png' },
];

export function BodyTypePicker({
  value,
  estimatedValue,
  gender,
  onChange,
}: {
  value?: BodyTypeValue;
  estimatedValue?: BodyTypeValue;
  gender?: string;
  onChange: (v: BodyTypeValue) => void;
}) {
  if (gender !== 'male' && gender !== 'female') {
    return <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>Choose male or female above to see figures.</p>;
  }
  const specs = gender === 'female' ? FEMALE : MALE;
  return (
    <div>
      <div className="body-type-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '0.5rem' }}>
        {specs.map((s) => {
          const active = value === s.value;
          return (
            <button
              key={s.value}
              type="button"
              onClick={() => onChange(s.value)}
              aria-pressed={active}
              className="body-type-card"
              style={{
                border: `2px solid ${active ? 'var(--color-accent)' : 'var(--color-border)'}`,
                borderRadius: '1rem',
                padding: '0.5rem 0.25rem',
                background: active ? 'color-mix(in srgb, var(--color-accent) 8%, transparent)' : 'var(--color-surface)',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                display: 'flex', flexDirection: 'column', alignItems: 'center', position: 'relative',
              }}
            >
              {estimatedValue === s.value && (
                <span aria-label="Estimated figure" style={{
                  position: 'absolute', top: '0.35rem', right: '0.35rem', zIndex: 1,
                  padding: '0.15rem 0.4rem', borderRadius: '999px',
                  background: 'var(--color-accent)', color: '#fff',
                  fontSize: 'var(--fs-caption)', fontWeight: 800, letterSpacing: '0.04em',
                }}>EST</span>
              )}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={s.src}
                alt={`${s.label} ${gender} body type`}
                loading="lazy"
                decoding="async"
                draggable={false}
                className="body-type-img"
                style={{
                  height: 120, width: 'auto', maxWidth: '100%', objectFit: 'contain',
                  filter: active ? 'none' : 'opacity(0.75)',
                }}
              />
              <div style={{ fontSize: 'var(--fs-caption)', fontWeight: 700, marginTop: 'var(--sp-1)' }}>{s.label}</div>
              <div className="body-type-desc" style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.3, marginTop: '0.1rem' }}>{s.desc}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
