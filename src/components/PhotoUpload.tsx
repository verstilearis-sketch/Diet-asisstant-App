'use client';

/* ── Photo upload (profile photo and body photo) ─────────────────────────
   JPEG/PNG only — validated by file magic bytes (not just the extension),
   so a renamed malicious file can't slip through. The image is compressed
   client-side (max 512px, JPEG 0.75) and handed back as a data URL.
   The two variants are deliberately distinct:
   - profile: round preview, stored with the plan, never analysed.
   - body: full-figure preview, camera + gallery buttons, analysed once
     for a body-type estimate and then discarded by the caller — the
     caller must not store it in the profile or cloud.
------------------------------------------------------------------------ */

import { useRef, useState } from 'react';
import { PencilIcon } from './icons';

const JPEG_MAGIC = [0xff, 0xd8, 0xff];
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47];

async function detectImageType(file: File): Promise<'jpeg' | 'png' | null> {
  const buf = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  if (JPEG_MAGIC.every((b, i) => buf[i] === b)) return 'jpeg';
  if (PNG_MAGIC.every((b, i) => buf[i] === b)) return 'png';
  return null;
}

function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 512;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Canvas not supported'));
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.75));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read that image.'));
    };
    img.src = url;
  });
}

export function PhotoUpload({
  value,
  onChange,
  variant = 'profile',
  name,
}: {
  value?: string;
  onChange: (dataUrl: string | undefined) => void;
  variant?: 'profile' | 'body' | 'avatar';
  name?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const isBody = variant === 'body';
  const isAvatar = variant === 'avatar';
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleFile = async (file: File | undefined) => {
    setError('');
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setError('That file is over 10 MB — please pick a smaller photo.');
      return;
    }
    setBusy(true);
    try {
      const kind = await detectImageType(file);
      if (!kind) {
        setError('Only JPEG or PNG photos can be uploaded.');
        return;
      }
      const dataUrl = await compressImage(file);
      onChange(dataUrl);
    } catch {
      setError('Could not process that photo — try another one.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,.jpg,.jpeg,.png"
        style={{ display: 'none' }}
        aria-label={isBody ? 'Choose a body photo from your gallery' : 'Upload your profile photo'}
        onChange={(e) => {
          void handleFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {isBody && (
        <input
          ref={cameraRef}
          type="file"
          accept="image/jpeg,image/png,.jpg,.jpeg,.png"
          capture="environment"
          style={{ display: 'none' }}
          aria-label="Take a body photo with your camera"
          onChange={(e) => {
            void handleFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      )}
      {isAvatar ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.6rem' }}>
          <div style={{ position: 'relative', width: 112, height: 112 }}>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              aria-label="Change your profile photo"
              style={{
                width: 112, height: 112, borderRadius: '50%', padding: 0,
                background: 'var(--color-accent-soft)', color: 'var(--color-accent)',
                border: '2px solid var(--color-border-strong)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                overflow: 'hidden', cursor: 'pointer',
                fontSize: 'var(--fs-display)', fontWeight: 750,
              }}
            >
              {value ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={value} alt="Your profile photo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <span aria-hidden="true">{(name || '?').trim().charAt(0).toUpperCase() || '?'}</span>
              )}
            </button>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              aria-label="Edit profile photo"
              style={{
                position: 'absolute', right: 0, bottom: 0, width: 36, height: 36,
                borderRadius: '50%', border: '2px solid var(--color-surface)',
                background: 'var(--color-accent)', color: '#fff', cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}
            >
              <PencilIcon size={16} />
            </button>
          </div>
          {busy && <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>Processing…</span>}
          {value && !busy && (
            <button type="button" className="btn-ghost"
              style={{ padding: '0.35rem 0.8rem', fontSize: 'var(--fs-caption)' }}
              onClick={() => onChange(undefined)}>
              Remove photo
            </button>
          )}
        </div>
      ) : (
      <div className="photo-upload-row" style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
        <div
          style={{
            width: isBody ? 84 : 84, height: isBody ? 118 : 84,
            borderRadius: isBody ? '1rem' : '50%', flexShrink: 0,
            background: 'var(--color-surface)',
            border: '2px dashed var(--color-border-strong)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            overflow: 'hidden', cursor: 'pointer',
          }}
          onClick={() => inputRef.current?.click()}
          role="button"
          aria-label={isBody ? 'Upload a body photo' : 'Upload your profile photo'}
        >
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt={isBody ? 'Your body photo' : 'Your profile photo'} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          ) : (
            <span style={{ fontSize: 'var(--fs-title)', color: 'var(--color-faint)' }}>+</span>
          )}
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 650, fontSize: 'var(--fs-body)', marginBottom: 'var(--sp-1)' }}>
            {isBody
              ? (value ? 'Body photo added' : 'Add a body photo')
              : (value ? 'Profile photo added' : 'Add your profile photo')}
            <span style={{ color: 'var(--color-faint)', fontWeight: 500, fontSize: 'var(--fs-caption)' }}> (optional)</span>
          </div>
          <div className="photo-upload-actions" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {isBody && (
              <button
                type="button"
                className="option-card"
                style={{ padding: '0.6rem 0.9rem', fontSize: 'var(--fs-caption)', fontWeight: 600, minHeight: 44 }}
                onClick={() => cameraRef.current?.click()}
                disabled={busy}
              >
                {busy ? 'Processing…' : 'Take photo'}
              </button>
            )}
            <button
              type="button"
              className="option-card"
              style={{ padding: '0.6rem 0.9rem', fontSize: 'var(--fs-caption)', fontWeight: 600, minHeight: 44 }}
              onClick={() => inputRef.current?.click()}
              disabled={busy}
            >
              {busy && !isBody ? 'Processing…'
                : isBody ? 'Choose from gallery'
                : value ? 'Change photo' : 'Upload photo'}
            </button>
            {value && (
              <button
                type="button"
                className="option-card"
                style={{ padding: '0.6rem 0.9rem', fontSize: 'var(--fs-caption)', fontWeight: 600, minHeight: 44 }}
                onClick={() => onChange(undefined)}
              >
                Remove
              </button>
            )}
          </div>
          <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-faint)', marginTop: 'var(--sp-1)' }}>
            {isBody
              ? 'JPEG or PNG · analysed once, then discarded — never stored'
              : 'JPEG or PNG only · stored securely with your plan · never analysed'}
          </div>
        </div>
      </div>
      )}
      {error && (
        <div style={{ fontSize: 'var(--fs-caption)', color: '#dc2626', marginTop: 'var(--sp-1)' }}>{error}</div>
      )}
    </div>
  );
}
