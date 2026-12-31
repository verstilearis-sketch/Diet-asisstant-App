'use client';

/* ── Chip multi-select with an "Others" free-text option ────────────────── */

import { useState } from 'react';
import { CheckIcon, TrashIcon } from '@/components/icons';
import { MicButton } from '@/components/VoiceInput';

export function ChipSelectWithOther({
  options,
  values,
  onToggle,
  label,
  placeholder = 'Type your own…',
}: {
  options: string[];
  values: string[];
  onToggle: (value: string) => void;
  label: string;
  placeholder?: string;
}) {
  const [showOther, setShowOther] = useState(false);
  const [otherText, setOtherText] = useState('');
  const lower = values.map((v) => v.toLowerCase());
  const customValues = values.filter((v) => !options.map((o) => o.toLowerCase()).includes(v.toLowerCase()));

  const addOther = () => {
    const t = otherText.trim();
    if (t && !lower.includes(t.toLowerCase())) onToggle(t);
    setOtherText('');
    setShowOther(false);
  };

  return (
    <div>
      <span className="input-label" style={{ marginBottom: '0.6rem', display: 'block' }}>
        {label} <span style={{ color: 'var(--color-faint)', fontWeight: 500 }}>— select all that apply</span>
      </span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
        {options.map((o) => {
          const isChecked = lower.includes(o.toLowerCase());
          if (isChecked) {
            return (
              <span key={o} className="checkbox-item checked chip-deletable">
                <CheckIcon size={13} /> {o}
                <button type="button" className="chip-delete" aria-label={`Delete ${o}`}
                  title={`Delete ${o}`} onClick={() => onToggle(o)}>
                  <TrashIcon size={16} />
                </button>
              </span>
            );
          }
          return (
            <button key={o} type="button" className="checkbox-item"
              onClick={() => onToggle(o)}>
              {o}
            </button>
          );
        })}
        {customValues.map((v) => (
          <span key={v} className="checkbox-item checked chip-deletable">
            <CheckIcon size={13} /> {v}
            <button type="button" className="chip-delete" aria-label={`Delete ${v}`}
              title={`Delete ${v}`} onClick={() => onToggle(v)}>
              <TrashIcon size={16} />
            </button>
          </span>
        ))}
        <button type="button" className={`checkbox-item ${showOther ? 'checked' : ''}`}
          onClick={() => setShowOther((s) => !s)}>
          Others
        </button>
      </div>
      {showOther && (
        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.6rem' }}>
          <input
            className="input-field"
            style={{ marginBottom: 0, flex: 1 }}
            value={otherText}
            onChange={(e) => setOtherText(e.target.value)}
            placeholder={placeholder}
            maxLength={60}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addOther(); } }}
          />
          <MicButton value={otherText} onValue={setOtherText} label={`Dictate: ${label}`} />
          <button type="button" className="btn-primary" style={{ padding: '0.6rem 1.1rem', fontSize: 'var(--fs-caption)' }}
            onClick={addOther}>
            Add
          </button>
        </div>
      )}
    </div>
  );
}
