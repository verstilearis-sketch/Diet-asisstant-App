'use client';

import { useEffect, useRef, useState } from 'react';
import { authedFetch } from '@/lib/api-client';
import { photoItemsTotal, type PhotoMealItem, type MealSlot, SLOT_LABEL } from '@/lib/meal-hero';
import {
  type PackagedProduct, packagedDisplayName, packagedSearchQuery,
  packSizeChips, nutritionForGrams, packagedVerdict,
} from '@/lib/packaged';
import { currentInAppGuidance } from '@/lib/browser-env';

// ── Camera food capture, mobile-first ───────────────────────────
// Full-screen sheet on small screens, rear camera preferred, big
// thumb-reach shutter, one-handed confirm. Desktop: webcam or
// upload. The photo goes to the named vision providers for
// analysis only — Zaiq does not store it. Every number is an
// estimate the user edits before anything is logged.

export function FoodCapture({
  slot, goal, remainingKcal, restrictions, onLog, onClose,
}: {
  slot: MealSlot;
  goal?: string;
  remainingKcal: number;
  restrictions?: string[];
  onLog: (name: string, calories: number, proteinG: number, carbsG: number, fatG: number) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [items, setItems] = useState<PhotoMealItem[] | null>(null);
  const [mealName, setMealName] = useState('');
  const [packaged, setPackaged] = useState<PackagedProduct | null>(null);
  const [grams, setGrams] = useState('');
  const [labelPer100, setLabelPer100] = useState<{ kcal: number; proteinG: number; carbsG: number; fatG: number } | null>(null);
  const [labelSource, setLabelSource] = useState('');

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setStreaming(false);
  };
  useEffect(() => stopStream, []);

  // Called directly from the tap so Chrome shows the permission
  // pop-up inside the user gesture.
  const startCamera = () => {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('This browser cannot open the camera — upload a photo instead.');
      return;
    }
    const promise = navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    }).catch((e: unknown) => {
      // Safari rejects some constraint sets outright; retry plain.
      if (e instanceof DOMException && e.name === 'OverconstrainedError') {
        return navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      throw e;
    });
    promise.then((stream) => {
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        void videoRef.current.play().catch(() => {});
      }
      setStreaming(true);
    }).catch((e: unknown) => {
      const name = e instanceof DOMException ? e.name : '';
      setError(
        name === 'NotAllowedError' || name === 'SecurityError'
          ? 'Camera is blocked for this site. Tap the tune/lock icon in the address bar → Site settings → Camera → Allow, then tap Start camera again. Or upload a photo below.'
          : currentInAppGuidance('camera') ?? 'Could not start the camera — upload a photo instead.',
      );
    });
  };

  const analyze = async (base64: string) => {
    setBusy(true);
    setError('');
    try {
      const res = await authedFetch('/api/parse-meal-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64, mimeType: 'image/jpeg', goal,
          remainingKcal: Math.max(0, remainingKcal), restrictions,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.meal) throw new Error(data?.error || 'Could not read this photo');
      const m = data.meal as { name: string; calories: number; proteinG: number; carbsG: number; fatG: number; items?: PhotoMealItem[]; packaged?: PackagedProduct | null };
      setMealName(m.name);
      if (m.packaged) {
        setPackaged(m.packaged);
        setGrams('');
        setLabelPer100(null);
        setLabelSource('');
        stopStream();
        // Real label data first: Open Food Facts by product name.
        try {
          const q = packagedSearchQuery(m.packaged);
          const look = await authedFetch(`/api/food-lookup?q=${encodeURIComponent(q)}&world=off`);
          const lookData = await look.json();
          const entry = (lookData?.results ?? [])[0] as
            | { name: string; per100g: { kcal: number; proteinG: number; carbsG: number; fatG: number } }
            | undefined;
          if (entry?.per100g) {
            setLabelPer100(entry.per100g);
            setLabelSource(`Open Food Facts label data (${entry.name})`);
          }
        } catch { /* estimate fallback below */ }
        return;
      }
      setItems(
        m.items?.length
          ? m.items
          : [{ name: m.name, portion: 'whole plate', calories: m.calories, proteinG: m.proteinG, carbsG: m.carbsG, fatG: m.fatG, confidence: 'medium' }],
      );
      stopStream();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read this photo — try again.');
    } finally {
      setBusy(false);
    }
  };

  const capture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const scale = Math.min(1, 768 / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
    void analyze(dataUrl.slice(dataUrl.indexOf(',') + 1));
  };

  const upload = (file: File | undefined) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 768 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
      void analyze(dataUrl.slice(dataUrl.indexOf(',') + 1));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setError('Could not read that photo — try a JPG or PNG.');
    };
    img.src = url;
  };

  const total = items ? photoItemsTotal(items) : null;

  return (
    <div className="capture-sheet-backdrop" role="dialog" aria-modal="true" aria-label={`Photograph your ${slot}`}>
      <div className="capture-sheet">
        <div className="capture-sheet-head">
          <h2>Photograph your {SLOT_LABEL[slot].toLowerCase()}</h2>
          <button type="button" className="btn-secondary" onClick={() => { stopStream(); onClose(); }}>Close</button>
        </div>
        <p className="capture-privacy">
          The photo is sent to Zaiq&apos;s vision providers (Gemini, then OpenRouter) only to identify
          the food and estimate portions. Zaiq does not store the photo. Numbers are estimates —
          you edit them before logging.
        </p>
        {!items && !packaged && (
          <>
            <div className="viewfinder">
              <video ref={videoRef} playsInline muted aria-label="Camera viewfinder" />
              {!streaming && <p>Rear camera opens here on your phone.</p>}
            </div>
            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="capture-actions">
              {!streaming ? (
                <button type="button" className="btn-primary capture-big" onClick={startCamera}>
                  Start camera
                </button>
              ) : (
                <button type="button" className="btn-primary capture-big" disabled={busy} onClick={capture}>
                  {busy ? 'Reading your plate…' : 'Take photo'}
                </button>
              )}
              <label className="btn-secondary capture-big capture-upload">
                Upload from gallery
                <input type="file" accept="image/*" hidden onChange={(e) => upload(e.target.files?.[0])} />
              </label>
            </div>
          </>
        )}
        {packaged && (() => {
          const per100 = labelPer100 ?? packaged.per100gEstimate;
          const g = parseFloat(grams) || 0;
          const nutrition = per100 && g > 0 ? nutritionForGrams(per100, g) : null;
          const verdict = nutrition ? packagedVerdict(nutrition.calories, remainingKcal, goal) : null;
          return (
            <div className="photo-items">
              <h3>{packagedDisplayName(packaged)}</h3>
              <p className="capture-privacy">
                Identified from the wrapper (confidence {packaged.confidence}).{' '}
                {labelPer100
                  ? `Nutrition: ${labelSource}.`
                  : 'No label match found — nutrition below is a typical estimate for this kind of product.'}
              </p>
              <p><strong>How many grams?</strong></p>
              <div className="capture-actions" role="group" aria-label="Common pack sizes">
                {packSizeChips(packaged).map((size) => (
                  <button
                    key={size} type="button"
                    className={g === size ? 'btn-primary capture-big' : 'btn-secondary capture-big'}
                    aria-pressed={g === size}
                    onClick={() => setGrams(String(size))}
                  >
                    {size}g
                  </button>
                ))}
              </div>
              <label className="packaged-grams">
                Or exact grams
                <input
                  type="number" inputMode="numeric" min={1} max={2000}
                  value={grams} onChange={(e) => setGrams(e.target.value)}
                  placeholder="e.g. 52"
                />
              </label>
              {nutrition && verdict && (
                <>
                  <p className="photo-total">
                    {nutrition.grams}g = <strong>{nutrition.calories} kcal</strong> · {nutrition.proteinG}g protein ·{' '}
                    {nutrition.carbsG}g carbs · {nutrition.fatG}g fat
                    {labelPer100 ? '' : ' (estimate)'}
                  </p>
                  <p className={`packaged-verdict verdict-${verdict.verdict}`} role="status">
                    <strong>{verdict.verdict === 'yes' ? 'Yes — fits' : verdict.verdict === 'okay' ? 'Okay — occasionally' : 'Skip this size'}</strong>
                    {' · '}{verdict.why}
                  </p>
                </>
              )}
              {!per100 && (
                <p className="form-error" role="alert">
                  No nutrition data for this product yet — scan its barcode or log it manually instead of guessing.
                </p>
              )}
              <div className="capture-actions">
                <button
                  type="button" className="btn-primary capture-big"
                  disabled={!nutrition}
                  onClick={() => {
                    if (!nutrition) return;
                    onLog(
                      `${packagedDisplayName(packaged)} (${nutrition.grams}g)`,
                      nutrition.calories, nutrition.proteinG, nutrition.carbsG, nutrition.fatG,
                    );
                    onClose();
                  }}
                >
                  Log as {slot}
                </button>
                <button type="button" className="btn-secondary capture-big" onClick={() => setPackaged(null)}>
                  Retake
                </button>
              </div>
            </div>
          );
        })()}
        {items && total && (
          <div className="photo-items">
            <h3>{mealName} — estimated items</h3>
            {items.map((item, i) => (
              <div key={`${item.name}-${i}`} className="photo-item">
                <div>
                  <strong>{item.name}</strong>
                  <span> · confidence {item.confidence}</span>
                  <label>
                    Portion
                    <input
                      value={item.portion}
                      onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, portion: e.target.value } : x)))}
                    />
                  </label>
                </div>
                <label>
                  kcal est.
                  <input
                    type="number" min={0} max={2000} value={item.calories}
                    onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, calories: Math.max(0, Number(e.target.value) || 0) } : x)))}
                  />
                </label>
                <button type="button" className="btn-secondary" onClick={() => setItems(items.filter((_, j) => j !== i))}>
                  Remove
                </button>
              </div>
            ))}
            <p className="photo-total">
              Total estimate: <strong>{total.calories} kcal</strong> · {total.proteinG}g protein ·{' '}
              {total.carbsG}g carbs · {total.fatG}g fat
            </p>
            <div className="capture-actions">
              <button
                type="button"
                className="btn-primary capture-big"
                disabled={items.length === 0}
                onClick={() => {
                  onLog(mealName || `${SLOT_LABEL[slot]} (photo)`, total.calories, total.proteinG, total.carbsG, total.fatG);
                  onClose();
                }}
              >
                Log as {slot}
              </button>
              <button type="button" className="btn-secondary capture-big" onClick={() => setItems(null)}>
                Retake
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
