'use client';

import { useState, useEffect, useCallback, useRef, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { getSession, savePlan, getLatestPlan, updatePlan, updatePlanProfile } from '@/lib/storage';
import { computeAll, calculateBMI, getBMICategory, isAdultAge, ageFromDateOfBirth, MINIMUM_AGE } from '@/lib/calculations';
import { groupedHealthyAdditions, defaultHealthyAdditionIds } from '@/lib/healthy-additions';
import { formatWater, glassesToLiters } from '@/lib/water';
import type { UserProfile, Gender, ActivityLevel, PrimaryGoal, SecondaryGoal, BudgetTier, CuisineMix } from '@/lib/calculations';
import {
  UserIcon, TargetIcon, ActivityIcon, GlobeIcon, SparklesIcon,
  FlameIcon, DumbbellIcon, ScaleIcon, LeafIcon, TrophyIcon,
  CheckIcon, ArrowRightIcon, ArrowLeftIcon, BrainIcon, AlertIcon, TrashIcon, SkipNextIcon,
} from '@/components/icons';
import { LoaderRing } from '@/components/ZaiqLoader';
import { LocationPicker } from '@/components/LocationPicker';
import { PhotoUpload } from '@/components/PhotoUpload';
import { BodyTypePicker, type BodyTypeValue } from '@/components/BodyTypePicker';
import { FoodIcon } from '@/components/FoodIcon';
import {
  USUAL_SLOTS, mergeUsualMealSuggestions, usualMealsToLegacy,
  inferUsualMealStructure,
} from '@/lib/usual-meals';
import type { UsualMealCard, UsualMealSlot } from '@/lib/calculations';
import { MicButton } from '@/components/VoiceInput';
import { RELIGIONS } from '@/lib/occasions';
import { requestCoarseLocation, type CoarseLocation } from '@/lib/local-time';
import { authedFetch } from '@/lib/api-client';
import { bodyPhotoPayload, parseBodyTypeEstimate, parseBodyAnalysis } from '@/lib/body-photo';
import { WaterUnitToggle, useWaterUnit } from '@/components/WaterUnit';
import { ftInFieldsFromCm, heightCmFromFtIn } from '@/lib/height-input';
import { parseFoodList } from '@/lib/food-library';
import { withProfileCompletion } from '@/lib/profile-completion';
import { MEDICAL_CONDITIONS } from '@/lib/medical';

/**
 * Bold skip for every swipe deck. It sits on the left, above the
 * card and clear of it, with the skip-next triangle, so nobody
 * has to hunt for it on the card itself.
 */
function SwipeSkip({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="swipe-skip" onClick={onClick} aria-label={label}>
      <SkipNextIcon size={22} />
      <strong>Skip</strong>
    </button>
  );
}

/**
 * One shared Tinder-feel swipe card for every deck (foods you love,
 * drinks, health). The card follows the finger 1:1, tilts as it
 * travels, stamps fade in with the drag, and on release it either
 * flings off-screen (past ~100px, or a velocity flick) while the
 * next card rises underneath, or springs back to centre. Buttons
 * and arrow keys trigger the same fling. Decisions commit only
 * after the card has left, so the deck never swaps mid-gesture.
 * Transform/opacity only, driven straight on the DOM nodes, so the
 * drag stays at 60fps without re-rendering the card contents.
 */
const SWIPE_THRESHOLD = 100; // px of travel that commits a decision
const SWIPE_FLICK_VELOCITY = 0.45; // px/ms flick that commits early
const SWIPE_FLING_MS = 300;
const clampSwipe = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function SwipeCard({
  ariaLabel, className, yesLabel, noLabel, yesButton, noButton,
  under, showGhost, onDecide, children,
}: {
  ariaLabel: string;
  className?: string;
  yesLabel: string;
  noLabel: string;
  yesButton: string;
  noButton: string;
  /** Next card's content, shown rising underneath. */
  under: ReactNode;
  /** A plain third card peeking out for stack depth. */
  showGhost: boolean;
  onDecide: (yes: boolean) => void;
  children: ReactNode;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const underRef = useRef<HTMLDivElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const yesStampRef = useRef<HTMLSpanElement>(null);
  const noStampRef = useRef<HTMLSpanElement>(null);
  const yesTintRef = useRef<HTMLSpanElement>(null);
  const noTintRef = useRef<HTMLSpanElement>(null);
  const drag = useRef<{ id: number; startX: number; startY: number; dx: number; dy: number; samples: { x: number; t: number }[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const decideRef = useRef(onDecide);
  decideRef.current = onDecide;

  // Cached once — querying matchMedia on every pointermove was
  // needless work in the drag hot path.
  const reducedMotionRef = useRef<boolean | null>(null);
  const reducedMotion = () => {
    if (reducedMotionRef.current === null) {
      reducedMotionRef.current =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return reducedMotionRef.current;
  };

  const paint = useCallback((dx: number, dy: number) => {
    const card = cardRef.current;
    if (!card) return;
    const rotate = reducedMotionRef.current ? 0 : clampSwipe(dx / 18, -14, 14);
    card.style.transform = `translate3d(${dx}px, ${dy}px, 0) rotate(${rotate}deg)`;
    const yes = clampSwipe((dx - 18) / 72, 0, 1);
    const no = clampSwipe((-dx - 18) / 72, 0, 1);
    if (yesStampRef.current) {
      yesStampRef.current.style.opacity = String(yes);
      yesStampRef.current.style.transform = `rotate(-10deg) scale(${0.8 + yes * 0.25})`;
    }
    if (noStampRef.current) {
      noStampRef.current.style.opacity = String(no);
      noStampRef.current.style.transform = `rotate(10deg) scale(${0.8 + no * 0.25})`;
    }
    if (yesTintRef.current) yesTintRef.current.style.opacity = String(yes * 0.55);
    if (noTintRef.current) noTintRef.current.style.opacity = String(no * 0.45);
    const progress = clampSwipe(Math.abs(dx) / SWIPE_THRESHOLD, 0, 1);
    if (underRef.current) {
      underRef.current.style.transform =
        `translateY(${10 - progress * 10}px) scale(${0.94 + progress * 0.06})`;
    }
    if (ghostRef.current) {
      ghostRef.current.style.transform =
        `translateY(${18 - progress * 8}px) scale(${0.9 + progress * 0.04})`;
    }
  }, []);

  const resetPaint = useCallback(() => {
    for (const el of [cardRef.current, underRef.current, ghostRef.current]) {
      if (el) { el.style.transition = 'none'; el.style.transform = ''; }
    }
    if (cardRef.current) cardRef.current.style.opacity = '';
    for (const el of [yesStampRef.current, noStampRef.current, yesTintRef.current, noTintRef.current]) {
      if (el) { el.style.transition = 'none'; el.style.opacity = '0'; }
    }
  }, []);

  const fling = useCallback((yes: boolean) => {
    const card = cardRef.current;
    if (!card || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    const dir = yes ? 1 : -1;
    const finish = () => {
      decideRef.current(yes);
      resetPaint();
      busyRef.current = false;
      setBusy(false);
    };
    if (reducedMotion()) {
      card.style.transition = 'opacity 140ms ease';
      card.style.opacity = '0';
      window.setTimeout(finish, 150);
      return;
    }
    const travel = Math.max(card.offsetWidth + 180, 440);
    const dy = drag.current?.dy ?? 0;
    card.style.transition = `transform ${SWIPE_FLING_MS}ms cubic-bezier(0.22, 0.61, 0.36, 1)`;
    card.style.transform =
      `translate3d(${dir * travel}px, ${dy + 24}px, 0) rotate(${dir * 16}deg)`;
    for (const el of [underRef.current, ghostRef.current]) {
      if (el) el.style.transition = `transform ${SWIPE_FLING_MS}ms cubic-bezier(0.22, 0.61, 0.36, 1)`;
    }
    if (underRef.current) underRef.current.style.transform = 'translateY(0px) scale(1)';
    if (ghostRef.current) ghostRef.current.style.transform = 'translateY(10px) scale(0.94)';
    const stamp = yes ? yesStampRef.current : noStampRef.current;
    if (stamp) { stamp.style.opacity = '1'; stamp.style.transform = `rotate(${yes ? -10 : 10}deg) scale(1.05)`; }
    window.setTimeout(finish, SWIPE_FLING_MS - 10);
  }, [resetPaint]);

  const snapBack = useCallback(() => {
    const card = cardRef.current;
    if (!card) return;
    if (reducedMotion()) { resetPaint(); return; }
    card.style.transition = 'transform 380ms cubic-bezier(0.2, 1.4, 0.36, 1)';
    card.style.transform = 'translate3d(0px, 0px, 0) rotate(0deg)';
    for (const el of [underRef.current, ghostRef.current]) {
      if (el) el.style.transition = 'transform 380ms cubic-bezier(0.2, 1.4, 0.36, 1)';
    }
    if (underRef.current) underRef.current.style.transform = '';
    if (ghostRef.current) ghostRef.current.style.transform = '';
    for (const el of [yesStampRef.current, noStampRef.current, yesTintRef.current, noTintRef.current]) {
      if (el) { el.style.transition = 'opacity 200ms ease'; el.style.opacity = '0'; }
    }
  }, [resetPaint]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); fling(true); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); fling(false); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fling]);

  return (
    <>
      <div className="swipe-stack">
        {showGhost && <div ref={ghostRef} className={`glass-card health-swipe-card swipe-ghost ${className ?? ''}`} aria-hidden="true" />}
        {under && (
          <div ref={underRef} className={`glass-card health-swipe-card swipe-under ${className ?? ''}`} aria-hidden="true">
            {under}
          </div>
        )}
        <div
          ref={cardRef}
          className={`glass-card health-swipe-card ${className ?? ''}`}
          role="group"
          aria-label={ariaLabel}
          onPointerDown={(e) => {
            if (busyRef.current || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
            reducedMotion();
            try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* capture is best-effort */ }
            drag.current = {
              id: e.pointerId, startX: e.clientX, startY: e.clientY, dx: 0, dy: 0,
              samples: [{ x: e.clientX, t: performance.now() }],
            };
            const card = cardRef.current;
            if (card) card.style.transition = 'none';
            for (const el of [underRef.current, ghostRef.current]) {
              if (el) el.style.transition = 'none';
            }
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d || e.pointerId !== d.id) return;
            d.dx = e.clientX - d.startX;
            d.dy = clampSwipe((e.clientY - d.startY) * 0.45, -56, 72);
            d.samples.push({ x: e.clientX, t: performance.now() });
            if (d.samples.length > 8) d.samples.shift();
            paint(d.dx, d.dy);
          }}
          onPointerUp={(e) => {
            const d = drag.current;
            if (!d || e.pointerId !== d.id) return;
            const now = performance.now();
            const recent = d.samples.filter((s) => now - s.t <= 110);
            const first = recent[0];
            const velocity = first && now > first.t ? (e.clientX - first.x) / (now - first.t) : 0;
            const flick = Math.abs(velocity) >= SWIPE_FLICK_VELOCITY &&
              Math.abs(d.dx) >= 28 && Math.sign(velocity) === Math.sign(d.dx);
            if (d.dx >= SWIPE_THRESHOLD || (flick && velocity > 0)) fling(true);
            else if (d.dx <= -SWIPE_THRESHOLD || (flick && velocity < 0)) fling(false);
            else snapBack();
            drag.current = null;
          }}
          onPointerCancel={() => { drag.current = null; if (!busyRef.current) snapBack(); }}
          onDragStart={(e) => e.preventDefault()}
        >
          <span ref={yesTintRef} className="swipe-tint is-yes" aria-hidden="true" />
          <span ref={noTintRef} className="swipe-tint is-no" aria-hidden="true" />
          {children}
          <span ref={yesStampRef} className="health-swipe-stamp is-yes">{yesLabel}</span>
          <span ref={noStampRef} className="health-swipe-stamp is-no">{noLabel}</span>
        </div>
      </div>
      <div className="health-swipe-actions">
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => fling(false)}>
          {noButton}
        </button>
        <button type="button" className="btn-primary" disabled={busy} onClick={() => fling(true)}>
          {yesButton}
        </button>
      </div>
    </>
  );
}

/** Type, tap Add (or Enter), tap the trash icon to delete a chip. Stored comma-joined.
 *  Commas and spaces both separate entries; known multiword foods stay
 *  one chip, and near-miss spellings get a did-you-mean offer. */
function ChipTagInput({
  label, hint, value, onChange, placeholder,
}: {
  label: string; hint?: string; value: string;
  onChange: (v: string) => void; placeholder: string;
}) {
  const [draft, setDraft] = useState('');
  const [suggestions, setSuggestions] = useState<{ typed: string; suggestion: string }[]>([]);
  const tags = value.split(',').map((t) => t.trim()).filter(Boolean);
  const add = () => {
    const parsed = parseFoodList(draft);
    if (!parsed.foods.length) { setDraft(''); return; }
    const merged = [...tags];
    for (const f of parsed.foods) {
      if (!merged.some((x) => x.toLowerCase() === f.toLowerCase())) merged.push(f);
    }
    onChange(merged.join(', '));
    setSuggestions(parsed.suggestions);
    setDraft('');
  };
  const acceptSuggestion = (typed: string, suggestion: string) => {
    onChange(tags.map((t) => (t.toLowerCase() === typed ? suggestion : t)).join(', '));
    setSuggestions((list) => list.filter((x) => x.typed !== typed));
  };
  return (
    <div>
      <span className="input-label" style={{ marginBottom: '0.5rem', display: 'block' }}>
        {label}
        {hint && <span style={{ color: 'var(--color-faint)', fontWeight: 500 }}> — {hint}</span>}
      </span>
      {tags.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginBottom: '0.6rem' }}>
          {tags.map((t) => (
            <span key={t} className="chip chip-selected chip-deletable">
              {t}
              <button type="button" className="chip-delete" aria-label={`Delete ${t}`}
                title={`Delete ${t}`}
                onClick={() => onChange(tags.filter((x) => x !== t).join(', '))}>
                <TrashIcon size={16} />
              </button>
            </span>
          ))}
        </div>
      )}
      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <input className="input-field" style={{ marginBottom: 0, flex: 1 }} value={draft}
          placeholder={placeholder} maxLength={120} aria-label={label}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <MicButton value={draft} onValue={setDraft} label={`Dictate: ${label}`} polish polishContext="food-preferences" />
        <button type="button" className="btn-secondary" onClick={add} disabled={!draft.trim()}
          style={{ padding: '0.6rem 1.1rem', flexShrink: 0 }}>
          Add
        </button>
      </div>
      {suggestions.map(({ typed, suggestion }) => (
        <p key={typed} role="status" style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', marginTop: '0.5rem' }}>
          Did you mean{' '}
          <button type="button" className="mic-note-btn" style={{ fontWeight: 700 }}
            onClick={() => acceptSuggestion(typed, suggestion)}>
            {suggestion}
          </button>
          {' '}instead of {typed}?
        </p>
      ))}
    </div>
  );
}


const FOOD_SWIPE_DECK = [
  'Fish', 'Carrot', 'Eggs', 'Milk', 'Bread', 'Rice', 'Dal', 'Chicken',
  'Paneer', 'Yogurt', 'Apple', 'Banana', 'Greens', 'Tomato', 'Potato',
  'Onion', 'Chili', 'Green tea', 'Coffee', 'Almonds', 'Walnuts', 'Honey',
  'Olive oil', 'Butter',
];

/**
 * Foods you love, Tinder style, one deck: swipe right for love,
 * left for avoid. Every card uses the same consistent 3D food
 * render set. Bold Skip sits left above the card and works at any turn.
 */
function FoodSwipe({
  favoriteFoods, foodsToAvoid, onChange,
}: {
  favoriteFoods: string;
  foodsToAvoid: string;
  onChange: (patch: { favoriteFoods: string; foodsToAvoid: string }) => void;
}) {
  const split = (v: string) => v.split(',').map((x) => x.trim()).filter(Boolean);
  const [deck] = useState(() => {
    const answered = new Set([...split(favoriteFoods), ...split(foodsToAvoid)]
      .map((x) => x.toLowerCase()));
    return FOOD_SWIPE_DECK.filter((food) => !answered.has(food.toLowerCase()));
  });
  const [index, setIndex] = useState(0);
  const [skipped, setSkipped] = useState(false);
  const card = deck[index];
  const next = deck[index + 1];

  const answer = useCallback((love: boolean) => {
    if (!card) return;
    const loved = split(favoriteFoods).filter((x) => x.toLowerCase() !== card.toLowerCase());
    const avoided = split(foodsToAvoid).filter((x) => x.toLowerCase() !== card.toLowerCase());
    if (love) loved.push(card); else avoided.push(card);
    onChange({ favoriteFoods: loved.join(', '), foodsToAvoid: avoided.join(', ') });
    setIndex((i) => i + 1);
  }, [card, favoriteFoods, foodsToAvoid, onChange]);

  if (skipped || !card) return null;
  const face = (name: string, at: number) => (
    <>
      <p className="health-swipe-group">Foods you love</p>
      <FoodIcon label={name} size={190} />
      <h3 className="health-swipe-title food-swipe-title">{name}</h3>
      <p className="health-swipe-count">{at + 1} of {deck.length}</p>
    </>
  );
  return (
    <div className="health-swipe-wrap food-swipe-wrap">
      <SwipeSkip label="Skip foods you love" onClick={() => setSkipped(true)} />
      <SwipeCard
        className="food-swipe-card"
        ariaLabel={`${card}. Swipe right if you love it, left if you avoid it.`}
        yesLabel="Love" noLabel="Avoid"
        yesButton="Love →" noButton="← Avoid"
        under={next ? face(next, index + 1) : null}
        showGhost={index + 2 < deck.length}
        onDecide={answer}
      >
        {face(card, index)}
      </SwipeCard>
    </div>
  );
}

/** Card grid selection, trash deletes a selected card. Not Tinder. */
function ChoiceCards({
  label, options, values, answered, placeholder, noLabel, onToggle, onNoPreference,
}: {
  label: string;
  options: string[];
  values: string[];
  answered: boolean;
  placeholder: string;
  noLabel: string;
  onToggle: (value: string) => void;
  onNoPreference: () => void;
}) {
  const [draft, setDraft] = useState('');
  const lower = values.map((v) => v.toLowerCase());
  const customValues = values.filter(
    (v) => !options.map((o) => o.toLowerCase()).includes(v.toLowerCase()),
  );
  const addOwn = () => {
    const text = draft.trim();
    if (text && !lower.includes(text.toLowerCase())) onToggle(text);
    setDraft('');
  };
  const card = (label: string, selected: boolean, onSelect: () => void) => selected ? (
    <div key={label} className="option-card selected diet-card">
      <span>{label}</span>
      <button type="button" className="chip-delete" aria-label={`Delete ${label}`}
        title={`Delete ${label}`} onClick={onSelect}>
        <TrashIcon size={18} />
      </button>
    </div>
  ) : (
    <button key={label} type="button" aria-pressed={false}
      className="option-card diet-card" onClick={onSelect}>
      <span>{label}</span>
    </button>
  );
  return (
    <div>
      <span className="input-label" style={{ marginBottom: '0.6rem', display: 'block' }}>
        {label}
      </span>
      <div className="diet-card-grid">
        {options.map((o) => card(o, lower.includes(o.toLowerCase()), () => onToggle(o)))}
        {customValues.map((v) => card(v, true, () => onToggle(v)))}
        {card(noLabel, answered && values.length === 0, onNoPreference)}
      </div>
      <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.6rem' }}>
        <input className="input-field" style={{ marginBottom: 0, flex: 1 }}
          value={draft} placeholder={placeholder}
          maxLength={60} aria-label={`Your own ${label.toLowerCase()}`}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addOwn(); } }} />
        <MicButton value={draft} onValue={setDraft} label={`Dictate: ${label}`} />
        <button type="button" className="btn-secondary" onClick={addOwn}
          disabled={!draft.trim()} style={{ padding: '0.6rem 1.1rem', flexShrink: 0 }}>
          Add
        </button>
      </div>
    </div>
  );
}

/**
 * One usual-meal slot at a time: breakfast card, Continue to lunch,
 * then snack, then dinner. Tap to select what sounds like your life,
 * unselect the rest, edit any card, add your own, name an exact dish
 * only if you want. Selected cards anchor the plan; nothing forced.
 */
function UsualMealCards({
  cards, location, slot, onChange,
}: {
  cards: UsualMealCard[]; location: string; slot: UsualMealSlot;
  onChange: (cards: UsualMealCard[]) => void;
}) {
  const [draft, setDraft] = useState('');
  const label = USUAL_SLOTS.find((x) => x.slot === slot)?.label ?? slot;
  const patch = (index: number, changes: Partial<UsualMealCard>) =>
    onChange(cards.map((c, i) => (i === index ? { ...c, ...changes } : c)));
  const addOwn = () => {
    const text = draft.trim();
    if (!text) return;
    onChange([...cards, { slot, text, source: 'custom', kept: true, ...inferUsualMealStructure(text) }]);
    setDraft('');
  };
  if (!location) {
    return (
      <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65 }}>
        Pick your country and state first and we will suggest what people
        there usually eat.
      </p>
    );
  }
  const slotCards = cards.map((c, i) => ({ c, i })).filter(({ c }) => c.slot === slot && !c.deleted);
  return (
    <section className="glass-card seq-card" aria-label={label}>
      <h3 className="seq-card-title">{label}</h3>
      <p className="usual-card-hint">Tap the meals you usually eat. Tap again to unselect.</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
        {slotCards.map(({ c, i }) => (
          <div key={i}>
            {/* Whole row is the checkbox: tap anywhere (except the
                editable name) to select/unselect. edited:true records
                the user's decision so a region refresh never
                resurrects an unselected suggestion. */}
            <div
              className={`usual-card ${c.kept ? 'is-selected' : 'is-unselected'}`}
              role="checkbox" aria-checked={c.kept} tabIndex={0}
              aria-label={`${c.text} — ${c.kept ? 'selected' : 'not selected'}`}
              onClick={() => patch(i, { kept: !c.kept, edited: true })}
              onKeyDown={(e) => {
                if (e.target !== e.currentTarget) return;
                if (e.key === ' ' || e.key === 'Enter') {
                  e.preventDefault();
                  patch(i, { kept: !c.kept, edited: true });
                }
              }}>
              <span className="usual-card-check" aria-hidden="true">
                {c.kept && <CheckIcon size={16} />}
              </span>
              <input
                className="usual-card-input" value={c.text} maxLength={80}
                aria-label={`${label} card`}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => patch(i, {
                  text: e.target.value, edited: true, kept: true,
                  base: undefined, side: undefined,
                })}
              />
              <span className="usual-card-state" aria-hidden="true">
                {c.kept ? 'Selected' : 'Tap to select'}
              </span>
            </div>
            {c.kept && (
              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.35rem', paddingLeft: '0.2rem' }}>
                <input className="input-field" style={{ marginBottom: 0, flex: 1, fontSize: 'var(--fs-caption)', padding: '0.45rem 0.7rem' }}
                  placeholder="Make it specific (optional)"
                  maxLength={60}
                  aria-label={`Exact dish for ${c.text} (optional)`}
                  value={c.specific || ''}
                  onChange={(e) => patch(i, { specific: e.target.value, edited: true })} />
                <MicButton value={c.specific || ''}
                  onValue={(t) => patch(i, { specific: t, edited: true })}
                  label={`Dictate exact dish for ${c.text}`} polish polishContext="meal-card" />
              </div>
            )}
          </div>
        ))}
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <input className="input-field" style={{ marginBottom: 0, flex: 1 }}
            placeholder="Add your own…" maxLength={80}
            aria-label={`Add your own ${label.toLowerCase()}`}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addOwn(); } }} />
          <MicButton value={draft} onValue={setDraft}
            label={`Dictate your own ${label.toLowerCase()}`} polish polishContext="meal-card" />
          <button type="button" className="btn-secondary" onClick={addOwn}
            disabled={!draft.trim()}
            style={{ padding: '0.6rem 1.1rem', flexShrink: 0 }}>
            Add card
          </button>
        </div>
      </div>
    </section>
  );
}

/** Location is asked for only with consent. */
function LocationConsent({
  value, onChange,
}: {
  value?: CoarseLocation;
  onChange: (loc: CoarseLocation | undefined) => void;
}) {
  const [stage, setStage] = useState<'ask' | 'done' | 'skipped' | 'denied'>(
    value ? 'done' : 'ask',
  );
  const ask = async () => {
    const outcome = await requestCoarseLocation();
    if (outcome.status === 'granted') {
      onChange(outcome.location);
      setStage('done');
    } else if (outcome.status === 'denied') {
      setStage('denied');
    } else {
      setStage('skipped');
    }
  };
  return (
    <div style={{ marginTop: '0.8rem' }}>
      {stage === 'ask' && (
        <>
          <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65, marginBottom: '0.7rem' }}>
            Share your location?
          </p>
          <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn-primary" style={{ padding: '0.6rem 1.2rem' }}
              onClick={() => void ask()}>
              Use my location
            </button>
            <button type="button" className="btn-secondary" style={{ padding: '0.6rem 1.2rem' }}
              onClick={() => { onChange(undefined); setStage('skipped'); }}>
              Skip
            </button>
          </div>
        </>
      )}
      {stage === 'done' && value && (
        <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65 }}>
          Location saved.{' '}
          <button type="button" className="mic-note-btn"
            onClick={() => { onChange(undefined); setStage('ask'); }}>
            Remove
          </button>
        </p>
      )}
      {stage === 'skipped' && (
        <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65 }}>
          Location skipped.
        </p>
      )}
      {stage === 'denied' && (
        <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65 }}>
          Location is blocked in this browser. Allow it in site settings and try again.
        </p>
      )}
    </div>
  );
}

/**
 * Religion, optional tabs: Hindu, Muslim, Christian, Sikh, Others
 * (Jain, Buddhist and the rest inside Others). Skip stores nothing
 * but the skip itself; religion is never inferred, and occasions
 * are always confirm-first.
 */
function ReligionQuestion({
  value, skipped, onChange,
}: {
  value?: string;
  skipped?: boolean;
  onChange: (patch: { religion?: string; religionSkipped?: boolean }) => void;
}) {
  const main = ['Hindu', 'Muslim', 'Christian', 'Sikh'];
  const others = RELIGIONS.filter((r) => !main.includes(r));
  const [showOthers, setShowOthers] = useState(!!value && !main.includes(value));
  const pick = (r: string) => onChange(
    value === r
      ? { religion: undefined, religionSkipped: false }
      : { religion: r, religionSkipped: false },
  );
  return (
    <section className="glass-card seq-card" aria-label="Religion (optional)">
      <h3 className="seq-card-title">Religion <span className="seq-optional">optional</span></h3>
      <div className="religion-tabs" role="group" aria-label="Religion (optional)">
        {main.map((r) => (
          <button key={r} type="button" aria-pressed={value === r}
            className={`chip ${value === r ? 'chip-selected' : ''}`}
            onClick={() => pick(r)}>
            {r}
          </button>
        ))}
        <button type="button" aria-expanded={showOthers}
          className={`chip ${showOthers ? 'chip-selected' : ''}`}
          onClick={() => setShowOthers((v) => !v)}>
          Others
        </button>
        <button type="button" aria-pressed={!!skipped}
          className={`chip ${skipped ? 'chip-selected' : ''}`}
          onClick={() => onChange({ religion: undefined, religionSkipped: true })}>
          Skip
        </button>
      </div>
      {showOthers && (
        <div className="religion-tabs fade-in-up" role="group" aria-label="Other religions" style={{ marginTop: '0.6rem' }}>
          {others.map((r) => (
            <button key={r} type="button" aria-pressed={value === r}
              className={`chip ${value === r ? 'chip-selected' : ''}`}
              onClick={() => pick(r)}>
              {r}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}


const DRINK_CARDS: Record<string, { name: string; image: string }> = {
  milk: { name: 'Milk', image: 'milk' },
  'green-tea': { name: 'Green tea', image: 'green tea' },
  coffee: { name: 'Coffee', image: 'coffee' },
  kahwa: { name: 'Kahwa', image: 'kahwa' },
  'nun-chai': { name: 'Nun chai', image: 'nun chai' },
  'herbal-tea': { name: 'Herbal tea', image: 'herbal tea' },
  chaas: { name: 'Chaas', image: 'chaas' },
  'coconut-water': { name: 'Coconut water', image: 'coconut water' },
  'masala-chai': { name: 'Masala chai', image: 'masala chai' },
  lassi: { name: 'Lassi', image: 'lassi' },
  matcha: { name: 'Matcha', image: 'matcha' },
  ayran: { name: 'Ayran', image: 'ayran' },
};

/**
 * Drinks for your country and region, Tinder style. Name and the
 * best matching consistent 3D image only. No explanations.
 * Swipe right for yes, left for no. Bold Skip sits left above the card, any turn.
 */
function DrinkSwipe({
  deck, chosen, onChange,
}: {
  deck: { id: string }[];
  chosen: Set<string>;
  onChange: (ids: string[]) => void;
}) {
  const [index, setIndex] = useState(0);
  const [skipped, setSkipped] = useState(false);
  const card = deck[index];
  const info = card ? DRINK_CARDS[card.id] ?? { name: card.id, image: card.id } : null;
  const nextCard = deck[index + 1];
  const nextInfo = nextCard ? DRINK_CARDS[nextCard.id] ?? { name: nextCard.id, image: nextCard.id } : null;

  const answer = useCallback((yes: boolean) => {
    if (!card) return;
    const next = new Set(chosen);
    if (yes) next.add(card.id); else next.delete(card.id);
    onChange([...next]);
    setIndex((i) => i + 1);
  }, [card, chosen, onChange]);

  const selected = deck.filter((d) => chosen.has(d.id));
  const face = (drink: { name: string; image: string }, at: number) => (
    <>
      <FoodIcon label={drink.image} size={190} />
      <h3 className="health-swipe-title food-swipe-title">{drink.name}</h3>
      <p className="health-swipe-count">{at + 1} of {deck.length}</p>
    </>
  );
  return (
    <div>
      {!skipped && card && info && (
        <div className="health-swipe-wrap food-swipe-wrap">
          <SwipeSkip label="Skip drinks" onClick={() => setSkipped(true)} />
          <SwipeCard
            className="food-swipe-card"
            ariaLabel={`${info.name}. Swipe right for yes, left for no.`}
            yesLabel="Yes" noLabel="No"
            yesButton="Yes →" noButton="← No"
            under={nextInfo ? face(nextInfo, index + 1) : null}
            showGhost={index + 2 < deck.length}
            onDecide={answer}
          >
            {face(info, index)}
          </SwipeCard>
        </div>
      )}
      {selected.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginTop: '1rem' }}>
          {selected.map((d) => {
            const name = DRINK_CARDS[d.id]?.name ?? d.id;
            return (
              <span key={d.id} className="chip chip-selected chip-deletable">
                {name}
                <button type="button" className="chip-delete" aria-label={`Delete ${name}`}
                  title={`Delete ${name}`}
                  onClick={() => onChange([...chosen].filter((x) => x !== d.id))}>
                  <TrashIcon size={16} />
                </button>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Healthy additions, one group card at a time: Drinks, then Protein,
 * then Fibre & volume, then Healthy fats. Yes/no cards shaped by
 * goal, diet and allergies; sensible defaults start on.
 */
function HealthyAdditions({
  profile, group, onChange,
}: {
  profile: Partial<UserProfile>;
  group: string;
  onChange: (ids: string[]) => void;
}) {
  if (!profile.goal) return null;
  const groups = groupedHealthyAdditions(profile as UserProfile);
  const found = groups.find((g) => g.group === group);
  const chosen = new Set(profile.healthyAdditions ?? defaultHealthyAdditionIds(profile as UserProfile));
  const toggle = (id: string) => {
    const next = new Set(chosen);
    if (next.has(id)) next.delete(id); else next.add(id);
    onChange([...next]);
  };
  if (!found || !found.additions.length) {
    return (
      <section className="glass-card seq-card" aria-label={group}>
        <h3 className="seq-card-title">{group}</h3>
        <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>
          Nothing here fits your diet and allergies, so we skip it.
        </p>
      </section>
    );
  }
  if (group === 'Drinks') {
    return (
      <section className="glass-card seq-card" aria-label={group}>
        <h3 className="seq-card-title">{group}</h3>
        <DrinkSwipe deck={found.additions} chosen={chosen} onChange={onChange} />
      </section>
    );
  }
  return (
    <section className="glass-card seq-card" aria-label={group}>
      <h3 className="seq-card-title">{group}</h3>
      <div className="seq-options">
        {found.additions.map((c) => {
          const on = chosen.has(c.id);
          return (
            <button key={c.id} type="button" aria-pressed={on}
              className={`option-card ${on ? 'selected' : ''}`}
              onClick={() => toggle(c.id)}
              style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.25rem' }}>
              <span style={{ display: 'flex', justifyContent: 'space-between', width: '100%', gap: '0.5rem' }}>
                <span style={{ fontWeight: 700, fontSize: 'var(--fs-caption)' }}>{c.question}</span>
                <span style={{ fontSize: 'var(--fs-caption)', fontWeight: 700, color: on ? 'var(--color-accent)' : 'var(--color-faint)' }}>
                  {on ? 'Yes' : 'No'}
                </span>
              </span>
              <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.5 }}>{c.benefit}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** Usual water intake, litres or glasses. Nothing else. */
function WaterIntake({
  profile, onChange,
}: {
  profile: Partial<UserProfile>;
  onChange: (patch: Partial<UserProfile>) => void;
}) {
  const glasses = profile.waterGlassesPerDay ?? 6;
  const [waterUnit] = useWaterUnit();
  return (
    <section className="glass-card seq-card water-intake-card" aria-label="Water intake">
      <h3 className="seq-card-title">What is your usual water intake?</h3>
      <div style={{ marginBottom: '0.6rem' }}><WaterUnitToggle /></div>
      <div className="water-row" style={{ display: 'flex', alignItems: 'center', gap: '0.8rem', flexWrap: 'wrap' }}>
        <div className="water-stepper" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <button type="button" className="btn-secondary" aria-label="One glass less"
            style={{ padding: '0.45rem 0.8rem' }}
            onClick={() => onChange({ waterGlassesPerDay: Math.max(0, glasses - 1) })}>−</button>
          <span style={{ fontWeight: 750, minWidth: '7.5rem', textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>
            {formatWater(glassesToLiters(glasses), waterUnit)}/day
          </span>
          <button type="button" className="btn-secondary" aria-label="One glass more"
            style={{ padding: '0.45rem 0.8rem' }}
            onClick={() => onChange({ waterGlassesPerDay: Math.min(20, glasses + 1) })}>+</button>
        </div>
        <span className="water-note" style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>
          {waterUnit === 'glasses'
            ? `about ${formatWater(glassesToLiters(glasses), 'litres')} (1 glass = 250 ml)`
            : `${glasses} glasses (1 glass = 250 ml)`}
        </span>
      </div>
    </section>
  );
}

/**
 * Health, Tinder style: one big card at a time, grouped metabolic &
 * heart first, then digestion, skin, nose. Swipe right = I have it,
 * swipe left = I don't. Touch drag, arrow keys, and buttons all do
 * the same thing. Bold Skip sits left above the card and skips the whole step. No lab
 * values are asked here.
 */
function HealthSwipe({
  profile, onChange, onSkip, onDone,
}: {
  profile: Partial<UserProfile>;
  onChange: (patch: Partial<UserProfile>) => void;
  onSkip: () => void;
  onDone: () => void;
}) {
  const deck = MEDICAL_CONDITIONS;
  const [index, setIndex] = useState(0);
  const card = deck[index];
  const nextCard = deck[index + 1];

  const answer = useCallback((haveIt: boolean) => {
    if (!card) return;
    const next = new Set(profile.medicalConditions ?? []);
    if (haveIt) next.add(card.id); else next.delete(card.id);
    const last = index >= deck.length - 1;
    onChange({
      medicalConditions: [...next],
      medicalNone: last && next.size === 0,
      medicalNotSure: false,
      healthAnswered: last,
      healthSkipped: false,
    });
    if (last) onDone();
    else setIndex(index + 1);
  }, [card, profile.medicalConditions, deck.length, index, onChange, onDone]);

  if (!card) return null;
  const face = (c: typeof card, at: number) => (
    <>
      <p className="health-swipe-group">{c.group}</p>
      <h3 className="health-swipe-title">{c.label}</h3>
      <p className="health-swipe-hint">{c.hint}</p>
      <p className="health-swipe-count">{at + 1} of {deck.length}</p>
    </>
  );
  return (
    <div className="health-swipe-wrap">
      <SwipeSkip label="Skip health step" onClick={onSkip} />
      <SwipeCard
        ariaLabel={`${card.group}: ${card.label}. Swipe right if you have it, left if you do not.`}
        yesLabel="I have it" noLabel="I don't"
        yesButton="I have it →" noButton="← I don't have it"
        under={nextCard ? face(nextCard, index + 1) : null}
        showGhost={index + 2 < deck.length}
        onDecide={answer}
      >
        {face(card, index)}
      </SwipeCard>
    </div>
  );
}

// ── Step definitions ──────────────────────────────────────────

// Step 4 runs as sequential cards: basics, usual meals one slot at
// a time, tastes, religion, healthy additions one group at a time,
// then water. Back and Continue name the neighbouring card.
const PREF_STAGES = [
  { id: 'basics', label: 'Location & budget' },
  { id: 'breakfast', label: 'Usual breakfast' },
  { id: 'lunch', label: 'Usual lunch' },
  { id: 'snack', label: 'Usual snack' },
  { id: 'dinner', label: 'Usual dinner' },
  { id: 'tastes', label: 'Foods you love' },
  { id: 'religion', label: 'Religion' },
  { id: 'drinks', label: 'Drinks' },
  { id: 'protein', label: 'Protein' },
  { id: 'fibre', label: 'Fibre & volume' },
  { id: 'fats', label: 'Healthy fats' },
  { id: 'water', label: 'Water' },
] as const;

const STEPS = [
  { id: 1, label: 'Profile', icon: UserIcon },
  { id: 2, label: 'Goals', icon: TargetIcon },
  { id: 3, label: 'Lifestyle', icon: ActivityIcon },
  { id: 4, label: 'Preferences', icon: GlobeIcon },
  { id: 5, label: 'Health', icon: LeafIcon },
  { id: 6, label: 'Create profile', icon: SparklesIcon },
];

const PRIMARY_GOALS: { value: PrimaryGoal; label: string; desc: string; icon: typeof FlameIcon }[] = [
  { value: 'lose_weight', label: 'Lose weight', desc: 'Burn fat with a sustainable calorie deficit', icon: FlameIcon },
  { value: 'gain_weight', label: 'Gain weight / muscle', desc: 'Build lean mass with a steady calorie surplus', icon: DumbbellIcon },
  { value: 'maintain', label: 'Maintain weight', desc: 'Stay where you are while eating well', icon: ScaleIcon },
];
const SECONDARY_GOALS: { value: SecondaryGoal; label: string; desc: string; icon: typeof FlameIcon }[] = [
  { value: 'improve_health', label: 'Improve overall health', desc: 'More energy, better immunity, longevity', icon: LeafIcon },
  { value: 'athletic', label: 'Athletic performance', desc: 'Fuel training, performance and recovery', icon: TrophyIcon },
];

const ACTIVITY_LEVELS: { value: ActivityLevel; label: string; desc: string }[] = [
  { value: 'sedentary', label: 'Sedentary', desc: 'Little to no exercise, mostly desk work' },
  { value: 'light', label: 'Lightly active', desc: 'Light exercise 1–3 days per week' },
  { value: 'moderate', label: 'Moderately active', desc: 'Moderate exercise 3–5 days per week' },
  { value: 'active', label: 'Very active', desc: 'Hard exercise 6–7 days per week' },
  { value: 'very_active', label: 'Extremely active', desc: 'Physical job plus intense daily training' },
];

const DIETARY_OPTIONS = ['Vegetarian', 'Vegan', 'High-protein', 'Low-carb', 'Keto', 'Gluten-free'];
const ALLERGY_OPTIONS = ['Nuts', 'Shellfish', 'Dairy', 'Eggs', 'Soy', 'Wheat', 'Fish', 'Peanuts'];

const METABOLISM_OPTIONS: { value: 'very-slow' | 'slow' | 'average' | 'fast' | 'very-fast'; label: string; desc: string }[] = [
  { value: 'very-slow', label: 'Very slow', desc: 'I gain weight easily, even when I eat little' },
  { value: 'slow', label: 'Slow', desc: 'I eat little but my weight barely moves' },
  { value: 'average', label: 'Average', desc: 'What I eat is roughly what I get' },
  { value: 'fast', label: 'Fast', desc: 'I can eat quite a bit and stay steady' },
];

const BUDGET_OPTIONS: { value: BudgetTier; label: string; desc: string }[] = [
  { value: 'budget', label: 'Budget-friendly', desc: 'Everyday staples, easy on the wallet' },
  { value: 'moderate', label: 'Moderate', desc: 'Balanced cost and variety' },
  { value: 'premium', label: 'Premium', desc: 'The best ingredients, no compromises' },
];

const CUISINE_OPTIONS: { value: CuisineMix; label: string; desc: string }[] = [
  { value: 'local', label: 'Local favorites', desc: 'Mostly dishes from your region' },
  { value: 'mixed', label: 'Mixed cuisines', desc: 'Your region plus international variety' },
  { value: 'international', label: 'International', desc: 'Flavors from around the world' },
];

// ── Initial state ─────────────────────────────────────────────

// No pre-filled body numbers, gender, goal or activity level: a plan
// built on defaults is a plan for somebody else's body. Budget/cuisine
// keep visible defaults because they only shape food choice, and the
// sleep/stress sliders always show their current value.
const initProfile: Partial<UserProfile> = {
  name: '', secondaryGoals: [],
  dietaryRestrictions: [], allergies: [], location: '',
  budget: 'moderate', cuisineMix: 'local',
  sleepHours: 7, stressLevel: 3,
  // Timeline defaults to a set 3 months, slider visible; switching to
  // "No timeline" is the user's choice, not the starting state.
  timelineMonths: 3,
  // No exerciseFrequency/Duration/Type here: the Activity level choice
  // already covers exercise (its labels say "1–3 days/week" etc.), so
  // asking again would be an input that changes nothing.
};

// ── Main component ────────────────────────────────────────────

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [prefStage, setPrefStage] = useState(0);
  const [existingPlanId, setExistingPlanId] = useState<string | undefined>(undefined);
  const [healthStage, setHealthStage] = useState<'swipe' | 'other'>('swipe');
  const [showIntro, setShowIntro] = useState(true);
  const [profile, setProfile] = useState<Partial<UserProfile>>(initProfile);
  const [generating, setGenerating] = useState(false);
  const [userId, setUserId] = useState('');
  const [saveError, setSaveError] = useState('');
  const [bodyEstimateStage, setBodyEstimateStage] = useState<'idle' | 'checking' | 'analyzing' | 'done' | 'failed'>('idle');
  const estimatingBodyType = bodyEstimateStage === 'checking' || bodyEstimateStage === 'analyzing';
  const [showErrors, setShowErrors] = useState(false);
  const [heightUnit, setHeightUnit] = useState<'cm' | 'ft'>('cm');
  // Feet/inches hold the typed text itself, not a value derived from
  // heightCm — deriving them wrote a 0 into the inches field as soon
  // as feet were typed. Blank counts as zero in the cm calculation.
  const [heightFeet, setHeightFeet] = useState('');
  const [heightInches, setHeightInches] = useState('');
  const [weightUnit, setWeightUnit] = useState<'kg' | 'lb'>('kg');
  const [aiEstimatedBodyType, setAiEstimatedBodyType] = useState(false);
  const [estimatedBodyType, setEstimatedBodyType] = useState<BodyTypeValue | undefined>(undefined);
  // Body photo lives only in this component's state — analysed once for
  // the body-type estimate, never written to the profile or cloud.
  const [bodyPhoto, setBodyPhoto] = useState<string | undefined>(undefined);
  const [bodyEstimateFailed, setBodyEstimateFailed] = useState(false);
  const [bodyEstimateFailedStage, setBodyEstimateFailedStage] = useState<'checking' | 'analyzing'>('analyzing');
  const estimateSeq = useRef(0);

  // AI body-type estimate from the body photo — pre-selects the closest
  // figure. The user always confirms or changes it. The profile photo
  // (Google or uploaded) is never sent here.
  const estimateBodyType = async (photoDataUrl: string | undefined) => {
    const seq = ++estimateSeq.current;
    // Real stages only: checking while the photo is prepared locally,
    // analyzing while the request is in flight, done when its result
    // has been parsed. No invented progress.
    setBodyEstimateStage('checking');
    setAiEstimatedBodyType(false);
    setEstimatedBodyType(undefined);
    setBodyEstimateFailed(false);
    const payload = bodyPhotoPayload(photoDataUrl);
    if (!payload) {
      if (seq === estimateSeq.current) { setBodyEstimateFailedStage('checking'); setBodyEstimateFailedStage('analyzing'); setBodyEstimateStage('failed'); setBodyEstimateFailed(true); }
      return;
    }
    // Let the checking state paint before the request starts.
    await new Promise((resolve) => requestAnimationFrame(resolve));
    if (seq !== estimateSeq.current) return;
    try {
      setBodyEstimateStage('analyzing');
      const res = await authedFetch('/api/estimate-body-type', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(40000),
      });
      if (seq !== estimateSeq.current) return; // a newer photo superseded this
      if (!res.ok) { setBodyEstimateFailedStage('analyzing'); setBodyEstimateStage('failed'); setBodyEstimateFailed(true); return; }
      const data = await res.json();
      const t = parseBodyTypeEstimate(data);
      const analysis = parseBodyAnalysis(data);
      if (t) {
        setProfile((p) => ({ ...p, bodyType: t, ...(analysis ? { bodyAnalysis: analysis } : {}) }));
        setEstimatedBodyType(t);
        setAiEstimatedBodyType(true);
        setBodyEstimateStage('done');
      } else {
        setBodyEstimateFailedStage('analyzing'); setBodyEstimateStage('failed');
        setBodyEstimateFailed(true);
      }
    } catch {
      if (seq === estimateSeq.current) { setBodyEstimateFailedStage('analyzing'); setBodyEstimateStage('failed'); setBodyEstimateFailed(true); }
    }
  };

  const handleBodyPhoto = (dataUrl: string | undefined) => {
    setBodyPhoto(dataUrl);
    setBodyEstimateFailed(false);
    if (dataUrl) {
      void estimateBodyType(dataUrl);
    } else {
      // Removed: cancel any in-flight estimate; the figure selection
      // stays as the user's own choice from here.
      estimateSeq.current += 1;
      setBodyEstimateStage('idle');
      setAiEstimatedBodyType(false);
      setEstimatedBodyType(undefined);
    }
  };

  const [authChecked, setAuthChecked] = useState(false);
  useEffect(() => {
    let cancelled = false;
    getSession().then((session) => {
      if (cancelled) return;
      if (!session) { router.replace('/auth'); return; }
      setAuthChecked(true);
      setUserId(session.userId);
      // Prefill what Google actually gives: name and profile photo.
      // Gender and age are not in the openid/email/profile scopes, so
      // they are asked below — never guessed.
      // Returning to finish a profile: load what is already saved so
      // only the missing pieces need answers.
      getLatestPlan(session.userId).then((saved) => {
        if (cancelled) return;
        if (saved) {
          setExistingPlanId(saved.id);
          setProfile((p) => ({ ...saved.profile, photoUrl: saved.profile.photoUrl ?? p.photoUrl }));
        } else {
          setProfile((p) => ({
            ...p,
            name: session.name,
            photoUrl: p.photoUrl ?? session.photoUrl,
          }));
        }
      }).catch(() => {
        if (!cancelled) {
          setProfile((p) => ({ ...p, name: session.name, photoUrl: p.photoUrl ?? session.photoUrl }));
        }
      });
    });
    return () => { cancelled = true; };
  }, [router]);

  const update = (key: keyof UserProfile, value: unknown) =>
    setProfile((p) => ({ ...p, [key]: value }));

  // Switching units never rewrites heightCm, so cm → ft/in → cm keeps
  // the exact typed centimetres; the ft/in fields are seeded from it
  // (zero parts blank) and only an edit there recomputes heightCm.
  const switchHeightUnit = (unit: 'cm' | 'ft') => {
    if (unit === 'ft') {
      const fields = ftInFieldsFromCm(profile.heightCm);
      setHeightFeet(fields.feet);
      setHeightInches(fields.inches);
    }
    setHeightUnit(unit);
  };

  const changeHeightFtIn = (feet: string, inches: string) => {
    setHeightFeet(feet);
    setHeightInches(inches);
    update('heightCm', heightCmFromFtIn(feet, inches));
  };

  const toggleArray = (key: 'dietaryRestrictions' | 'allergies', value: string) => {
    setProfile((p) => {
      const arr = p[key] || [];
      const lower = value.toLowerCase();
      return {
        ...p,
        [key]: arr.map((v) => v.toLowerCase()).includes(lower)
          ? arr.filter((v) => v.toLowerCase() !== lower)
          : [...arr, value],
      };
    });
  };

  // Final step creates the profile. A plan is personalized only at
  // 100% information; below that the profile records exactly what is
  // missing and the dashboard prompts for it before personalizing.
  const handleCreateProfile = useCallback(async () => {
    if (!isAdultAge(profile.age)) {
      setSaveError('Zaiq is for adults aged 18 and over, so we can\'t create a profile.');
      setStep(1);
      return;
    }
    setGenerating(true);
    setSaveError('');
    try {
      const base = {
        ...profile,
        healthyAdditions: profile.healthyAdditions
          ?? (profile.goal ? defaultHealthyAdditionIds(profile as UserProfile) : []),
        waterGlassesPerDay: profile.waterGlassesPerDay ?? 6,
        waterReminder: { ...(profile.waterReminder ?? { intervalHours: 2, startHour: 8, endHour: 20, method: 'calendar' as const }), enabled: false },
      } as UserProfile;
      const fullProfile = withProfileCompletion(base);
      const complete = fullProfile.profileCompletion!.percent >= 100;
      const calculations = computeAll(fullProfile);
      const { generateDietPlan } = await import('@/lib/ai-engine');
      const plan = await generateDietPlan(fullProfile, calculations, undefined, undefined, userId);
      if (complete) {
        fullProfile.profileCompletion = {
          ...fullProfile.profileCompletion!,
          personalizedAt: new Date().toISOString(),
        };
      }
      if (existingPlanId) {
        await updatePlanProfile(existingPlanId, fullProfile);
        await updatePlan(existingPlanId, plan);
      } else {
        await savePlan(userId, fullProfile, plan);
      }
      router.push('/dashboard');
    } catch (err) {
      setGenerating(false);
      setSaveError(err instanceof Error ? err.message : 'Could not create your profile. Please try again.');
    }
  }, [profile, userId, router, existingPlanId]);

  useEffect(() => {
    if (step === 6) handleCreateProfile();
  }, [step, handleCreateProfile]);

  // Reset scroll when the step changes — otherwise the new step's heading
  // can end up hidden under the sticky header.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [step, prefStage]);

  // Range checks run on the typed values, not just HTML min/max —
  // typed input bypasses those. BMI only appears from real, in-range
  // height and weight.
  const inRange = (v: number | undefined, lo: number, hi: number) =>
    v != null && Number.isFinite(v) && v >= lo && v <= hi;
  const missingStep1 = {
    name: !profile.name?.trim(),
    gender: !profile.gender,
    dob: !inRange(profile.age, MINIMUM_AGE, 100),
    height: !inRange(profile.heightCm, 120, 230),
    weight: !inRange(profile.weightKg, 30, 300),
    targetWeight: profile.targetWeightKg != null && !inRange(profile.targetWeightKg, 30, 300),
  };
  const step1Errors: string[] = [
    ...(missingStep1.name ? ['Full name'] : []),
    ...(missingStep1.gender ? ['Gender'] : []),
    ...(missingStep1.dob ? ['Date of birth'] : []),
    ...(missingStep1.height ? ['Height'] : []),
    ...(missingStep1.weight ? ['Weight'] : []),
    ...(missingStep1.targetWeight ? ['Target weight'] : []),
  ];
  const bmi = inRange(profile.weightKg, 30, 300) && inRange(profile.heightCm, 120, 230)
    ? calculateBMI(profile.weightKg!, profile.heightCm!) : null;

  // ── Target-weight consultation ──
  // Warns (with explanation) when the target is outside a healthy range
  // or represents an extreme change. Advisory only — never blocks.
  const targetConsult = (() => {
    const { weightKg, targetWeightKg, heightCm } = profile;
    if (!weightKg || !targetWeightKg || !heightCm || targetWeightKg <= 0) return null;
    const targetBmi = calculateBMI(targetWeightKg, heightCm);
    const lowKg = Math.round(18.5 * (heightCm / 100) ** 2);
    const highKg = Math.round(24.9 * (heightCm / 100) ** 2);
    if (targetBmi < 18.5) {
      return {
        level: 'danger' as const,
        title: 'Target below healthy range',
        body: `Healthy for your height is around ${lowKg} to ${highKg} kg.`,
        suggestion: 'Your plan stays paced safely.',
        foot: 'See a doctor if this target is medical.',
      };
    }
    const changeKg = Math.abs(weightKg - targetWeightKg);
    if ((changeKg / weightKg) * 100 >= 25 && changeKg >= 15) {
      const weeks = Math.ceil(changeKg / 0.5);
      return {
        level: 'caution' as const,
        title: 'A big change. Pace it safely.',
        body: `${changeKg} kg at about 0.5 kg a week is roughly ${weeks} weeks.`,
        suggestion: 'Your plan paces it safely.',
        foot: null as string | null,
      };
    }
    return null;
  })();

  const stepErrors = (): string[] => {
    if (step === 1) return step1Errors;
    if (step === 2) return profile.goal ? [] : ['Goal'];
    if (step === 3) return profile.activityLevel ? [] : ['Activity level'];
    return [];
  };
  const canProceed = (): boolean => stepErrors().length === 0;
  const goNext = () => {
    if (!canProceed()) { setShowErrors(true); return; }
    setShowErrors(false);
    if (step === 4 && prefStage < PREF_STAGES.length - 1) {
      setPrefStage(prefStage + 1);
      return;
    }
    setStep((s) => s + 1);
  };
  const goBack = () => {
    setShowErrors(false);
    if (step === 4 && prefStage > 0) { setPrefStage(prefStage - 1); return; }
    if (step > 1) setStep((s) => s - 1);
    else router.push('/');
  };
  const backLabel = step === 4 && prefStage > 0
    ? `Back to ${PREF_STAGES[prefStage - 1].label.toLowerCase()}`
    : step === 1 ? 'Home' : 'Back';
  const nextLabel = step === 5
    ? 'Create profile'
    : step === 4 && prefStage < PREF_STAGES.length - 1
      ? `Continue to ${PREF_STAGES[prefStage + 1].label.toLowerCase()}`
      : 'Continue';

  const MOODS = ['Calm', 'Okay', 'Stressed', 'High', 'Burned out'];

  if (!authChecked) {
    return (
      <div className="page-shell" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60svh' }}>
        <p style={{ color: 'var(--color-muted)', fontSize: 'var(--fs-body)' }}>Checking your sign-in…</p>
      </div>
    );
  }

  if (showIntro) {
    const firstName = (profile.name || '').trim().split(' ')[0];
    return (
      <div className="page-shell onboard-intro">
        <div className="bg-orb bg-orb-1" />
        <div className="bg-orb bg-orb-2" />
        <main className="onboard-intro-card">
          <div className="onboard-intro-ring">
            {profile.photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={profile.photoUrl} alt="" className="onboard-intro-photo" />
            ) : (
              <span className="onboard-intro-photo onboard-avatar-fallback" aria-hidden="true">
                {(profile.name || 'Z').trim().charAt(0).toUpperCase()}
              </span>
            )}
          </div>
          <p className="onboard-intro-kicker">{firstName ? `Hey ${firstName}` : 'Welcome to Zaiq'}</p>
          <h1 className="onboard-intro-title">Let&apos;s create<br />your <em>profile</em></h1>
          <p className="onboard-intro-sub">
            Six short steps. Your food, your body, your rules. The plan bends around you, never the other way.
          </p>
          <button type="button" className="btn-primary onboard-intro-begin"
            onClick={() => setShowIntro(false)} autoFocus>
            Begin
          </button>
          <p className="onboard-intro-note">
            Skip anything you like.
          </p>
        </main>
      </div>
    );
  }

  return (
    <div className="page-shell">
      <div className="bg-orb bg-orb-1" />
      <div className="bg-orb bg-orb-2" />

      {/* ── Stepper header ─────────────────────────────────── */}
      <header className="site-nav">
        <div className="onboard-header-inner" style={{ maxWidth: 760, margin: '0 auto', padding: '1rem 1rem 0.9rem' }}>
          <div className="onboard-steps" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem', marginBottom: '0.8rem' }}>
            {STEPS.map((s, i) => (
              <div key={s.id} style={{ display: 'flex', alignItems: 'center' }}>
                <div
                  className={`step-dot ${step > s.id ? 'step-dot-done' : step === s.id ? 'step-dot-active' : 'step-dot-pending'}`}
                  title={s.label}
                >
                  {step > s.id ? <CheckIcon size={15} /> : <s.icon size={15} />}
                </div>
                {i < STEPS.length - 1 && (
                  <div className="step-connector" style={{
                    height: 2, width: 'clamp(12px, 6vw, 36px)', borderRadius: 1, margin: '0 0.2rem',
                    background: step > s.id ? 'var(--color-accent)' : 'var(--color-border)',
                    transition: 'background 300ms ease',
                  }} />
                )}
              </div>
            ))}
          </div>
          <button type="button" className="onboard-identity" onClick={() => setStep(1)}
            aria-label="Your name, back to step 1 to edit">
            {profile.photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={profile.photoUrl} alt="" className="onboard-avatar" />
            ) : (
              <span className="onboard-avatar onboard-avatar-fallback" aria-hidden="true">
                {(profile.name || 'Z').trim().charAt(0).toUpperCase()}
              </span>
            )}
            <span className="onboard-identity-text">
              <strong>{profile.name || 'Your profile'}</strong>
              <small>Back to step 1</small>
            </span>
          </button>
          <div className="progress-bar-track">
            <div className="progress-bar-fill" style={{ width: `${((step - 1) / (STEPS.length - 1)) * 100}%` }} />
          </div>
          <div className="onboard-step-meta" style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.45rem' }}>
            <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>Step {step} of {STEPS.length}</span>
            <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-accent)', fontWeight: 700 }}>{STEPS[step - 1]?.label}</span>
          </div>
        </div>
      </header>

      {/* ── Main ───────────────────────────────────────────── */}
      <main className="onboard-main" style={{ maxWidth: 700, margin: '0 auto', padding: '2.5rem 1.5rem 4rem', position: 'relative', zIndex: 1 }}>

        {step === 1 && (
          <div className="fade-in-up" key="s1">
            <h2 style={{ fontSize: 'var(--fs-title)', marginBottom: 'var(--sp-1)' }}>Tell us about yourself</h2>
            <p style={{ color: 'var(--color-muted)', marginBottom: '1.75rem', fontSize: 'var(--fs-body)' }}>
              Used to calculate your precise calorie and nutrition needs.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
              <section className="glass-card" aria-label="Your details" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
              <div className={showErrors && missingStep1.name ? 'field-error' : undefined}>
                <label className="input-label" htmlFor="profile-name">Full name</label>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  <input id="profile-name" className="input-field" placeholder="Your name" style={{ marginBottom: 0, flex: 1 }}
                    value={profile.name || ''} onChange={(e) => update('name', e.target.value)} />
                  <MicButton value={profile.name || ''} onValue={(t) => update('name', t)} label="Dictate your name" />
                </div>
              </div>

              <div className={showErrors && missingStep1.gender ? 'field-error' : undefined}>
                <span className="input-label">Gender</span>
                <div style={{ display: 'flex', gap: '0.6rem' }}>
                  {(['male', 'female', 'other'] as Gender[]).map((g) => (
                    <button key={g} type="button" aria-pressed={profile.gender === g}
                      className={`option-card ${profile.gender === g ? 'selected' : ''}`}
                      onClick={() => update('gender', g)}
                      style={{ flex: 1, justifyContent: 'center', textTransform: 'capitalize', padding: '0.7rem', fontWeight: 600, fontSize: 'var(--fs-caption)' }}>
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              <div className="body-grid">
                <div className={`body-field dob-field ${showErrors && missingStep1.dob ? 'field-error' : ''}`}>
                  <div className="body-field-head">
                    <label className="input-label" style={{ marginBottom: 0 }}>🎂 Date of birth</label>
                  </div>
                  <div className="dob-selects">
                    {(() => {
                      const [yy, mm, dd] = (profile.dateOfBirth || '').split('-');
                      const setDob = (y: string, m: string, d: string) => {
                        const dob = `${y}-${m}-${d}`; // partial kept so selects don't reset
                        setProfile((p) => ({ ...p, dateOfBirth: dob === '--' ? undefined : dob, age: ageFromDateOfBirth(dob) as number }));
                      };
                      const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
                      const thisYear = new Date().getFullYear();
                      return (<>
                        <select aria-label="Birth day" className="dob-select" value={dd || ''} onChange={(e) => setDob(yy, mm, e.target.value)}>
                          <option value="">Day</option>
                          {Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0')).map((d) => <option key={d} value={d}>{+d}</option>)}
                        </select>
                        <select aria-label="Birth month" className="dob-select" value={mm || ''} onChange={(e) => setDob(yy, e.target.value, dd)}>
                          <option value="">Month</option>
                          {months.map((name, i) => { const v = String(i + 1).padStart(2, '0'); return <option key={v} value={v}>{name}</option>; })}
                        </select>
                        <select aria-label="Birth year" className="dob-select" value={yy || ''} onChange={(e) => setDob(e.target.value, mm, dd)}>
                          <option value="">Year</option>
                          {Array.from({ length: 90 }, (_, i) => String(thisYear - 17 - i)).map((y) => <option key={y} value={y}>{y}</option>)}
                        </select>
                      </>);
                    })()}
                  </div>
                </div>
                <div className={`body-field ${showErrors && missingStep1.height ? 'field-error' : ''}`}>
                  <div className="body-field-head">
                    <label className="input-label" htmlFor="profile-height" style={{ marginBottom: 0 }}>Height</label>
                    <span className="segmented" role="group" aria-label="Height unit" style={{ padding: '0.15rem' }}>
                      {(['cm', 'ft'] as const).map((u) => (
                        <button key={u} type="button" aria-pressed={heightUnit === u}
                          className={`tab-btn ${heightUnit === u ? 'tab-btn-active' : 'tab-btn-inactive'}`}
                          style={{ padding: '0.25rem 0.7rem', fontSize: 'var(--fs-caption)' }}
                          onClick={() => switchHeightUnit(u)}>
                          {u === 'cm' ? 'cm' : 'ft / in'}
                        </button>
                      ))}
                    </span>
                  </div>
                  {heightUnit === 'cm' ? (
                    <input id="profile-height" className="input-field" type="number" min={120} max={230} inputMode="numeric"
                      placeholder="e.g. 172" value={profile.heightCm ?? ''}
                      onChange={(e) => update('heightCm', e.target.value === '' ? undefined : +e.target.value)} />
                  ) : (
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <input id="profile-height" className="input-field" type="number" min={3} max={7} inputMode="numeric"
                        aria-label="Height, feet" placeholder="ft"
                        value={heightFeet}
                        onChange={(e) => changeHeightFtIn(e.target.value, heightInches)} />
                      <input className="input-field" type="number" min={0} max={11} inputMode="numeric"
                        aria-label="Height, inches" placeholder="in"
                        value={heightInches}
                        onChange={(e) => changeHeightFtIn(heightFeet, e.target.value)} />
                    </div>
                  )}
                </div>
                <div className={`body-field ${showErrors && missingStep1.weight ? 'field-error' : ''}`}>
                  <div className="body-field-head">
                    <label className="input-label" htmlFor="profile-weight" style={{ marginBottom: 0 }}>Weight</label>
                    <span className="segmented" role="group" aria-label="Weight unit" style={{ padding: '0.15rem' }}>
                      {(['kg', 'lb'] as const).map((u) => (
                        <button key={u} type="button" aria-pressed={weightUnit === u}
                          className={`tab-btn ${weightUnit === u ? 'tab-btn-active' : 'tab-btn-inactive'}`}
                          style={{ padding: '0.25rem 0.7rem', fontSize: 'var(--fs-caption)' }}
                          onClick={() => setWeightUnit(u)}>
                          {u}
                        </button>
                      ))}
                    </span>
                  </div>
                  <input id="profile-weight" className="input-field" type="number" inputMode="decimal"
                    min={weightUnit === 'kg' ? 30 : 66} max={weightUnit === 'kg' ? 300 : 661}
                    placeholder={weightUnit === 'kg' ? 'e.g. 72' : 'e.g. 159'}
                    value={profile.weightKg == null ? '' : weightUnit === 'kg' ? profile.weightKg : Math.round(profile.weightKg * 2.20462)}
                    onChange={(e) => update('weightKg', e.target.value === '' ? undefined
                      : weightUnit === 'kg' ? +e.target.value
                      : Math.round((+e.target.value / 2.20462) * 10) / 10)} />
                </div>
                <div className={`body-field ${showErrors && missingStep1.targetWeight ? 'field-error' : ''}`}>
                  <div className="body-field-head">
                    <label className="input-label" htmlFor="profile-target-weight" style={{ marginBottom: 0 }}>Target weight</label>
                    <span className="body-field-unit">{weightUnit} · optional</span>
                  </div>
                  <input id="profile-target-weight" className="input-field" type="number" inputMode="decimal"
                    min={weightUnit === 'kg' ? 30 : 66} max={weightUnit === 'kg' ? 300 : 661}
                    placeholder="Optional"
                    value={profile.targetWeightKg == null ? '' : weightUnit === 'kg' ? profile.targetWeightKg : Math.round(profile.targetWeightKg * 2.20462)}
                    onChange={(e) => update('targetWeightKg', e.target.value === '' ? undefined
                      : weightUnit === 'kg' ? +e.target.value
                      : Math.round((+e.target.value / 2.20462) * 10) / 10)} />
                </div>
              </div>

              </section>


              {targetConsult && (
                <div className="glass-card" style={{
                  padding: '1.25rem 1.4rem',
                  borderLeft: `4px solid ${targetConsult.level === 'danger' ? '#dc2626' : '#d97706'}`,
                }}>
                  <div style={{ display: 'flex', gap: '0.7rem', alignItems: 'center', marginBottom: '0.6rem' }}>
                    <span style={{
                      width: 34, height: 34, borderRadius: 10, flexShrink: 0,
                      background: targetConsult.level === 'danger' ? 'rgba(220,38,38,0.12)' : 'rgba(217,119,6,0.14)',
                      color: targetConsult.level === 'danger' ? '#dc2626' : '#d97706',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      <AlertIcon size={18} />
                    </span>
                    <div style={{ fontWeight: 750, fontSize: 'var(--fs-body)' }}>{targetConsult.title}</div>
                  </div>
                  <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.7, marginBottom: '0.6rem' }}>
                    {targetConsult.body}
                  </p>
                  <p style={{ fontSize: 'var(--fs-caption)', lineHeight: 1.7, marginBottom: targetConsult.foot ? '0.6rem' : 0 }}>
                    <strong style={{ color: 'var(--color-accent)' }}>{targetConsult.suggestion}</strong>
                  </p>
                  {targetConsult.foot && (
                    <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65, fontStyle: 'italic' }}>
                      {targetConsult.foot}
                    </p>
                  )}
                </div>
              )}

              {bmi && (
                <div className="glass-card" style={{ padding: '1.25rem 1.4rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.8rem' }}>
                    <div>
                      <div className="metric-label">Your BMI</div>
                      <div style={{ fontSize: 'var(--fs-display)', fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--color-accent)' }}>{bmi}</div>
                    </div>
                    <span className={`badge ${bmi < 18.5 ? 'badge-indigo' : bmi < 25 ? 'badge-green' : 'badge-amber'}`}>
                      {getBMICategory(bmi)}
                    </span>
                  </div>
                  <div className="progress-bar-track" style={{ height: 8 }}>
                    <div className="progress-bar-fill" style={{
                      width: `${Math.min(100, (bmi / 40) * 100)}%`,
                      background: bmi < 18.5 ? '#4f46e5' : bmi < 25 ? 'var(--color-accent)' : bmi < 30 ? '#d97706' : '#dc2626',
                    }} />
                  </div>
                  <div className="bmi-scale" style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.35rem', fontSize: 'var(--fs-caption)', color: 'var(--color-faint)' }}>
                    <span>Underweight</span><span>Healthy</span><span>Overweight</span><span>Obese</span>
                  </div>
                </div>
              )}

              <section className="glass-card" aria-label="Body type" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
              <div>
                <span className="input-label" style={{ marginBottom: '0.35rem', display: 'block' }}>
                  Which figure is closest to your body type?
                </span>
                {estimatingBodyType && (
                <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-accent)', fontWeight: 600, marginBottom: 'var(--sp-1)', lineHeight: 1.6 }}>
                  Thinking…
                </p>
                )}
                <BodyTypePicker value={profile.bodyType} estimatedValue={estimatedBodyType} gender={profile.gender} onChange={(v) => { setAiEstimatedBodyType(v === estimatedBodyType); update('bodyType', v); }} />
                {estimatedBodyType && !estimatingBodyType && (
                  <div role="status" style={{ marginTop: 'var(--sp-2)', padding: 'var(--sp-2)', borderRadius: '1rem', background: 'var(--color-surface2)', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--sp-1)' }}>
                    <span style={{ padding: '0.15rem 0.45rem', borderRadius: '999px', background: 'var(--color-accent)', color: '#fff', fontSize: 'var(--fs-caption)', fontWeight: 800 }}>EST</span>
                    <strong style={{ fontSize: 'var(--fs-body)', textTransform: 'capitalize' }}>{estimatedBodyType}</strong>
                    <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>
                      {profile.bodyType === estimatedBodyType ? 'This figure is picked.' : 'Your pick is different.'}
                    </span>
                    <span style={{ display: 'inline-flex', gap: 'var(--sp-1)', marginLeft: 'auto' }}>
                      <button type="button" className="btn-primary" style={{ padding: '0.5rem 1rem' }} onClick={() => { update('bodyType', estimatedBodyType); setAiEstimatedBodyType(true); }}>Confirm</button>
                      <button type="button" className="btn-secondary" style={{ padding: '0.5rem 1rem' }} onClick={() => setAiEstimatedBodyType(false)}>Change</button>
                    </span>
                    <span style={{ flexBasis: '100%', fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>Change means pick any other figure above. Your pick wins.</span>
                  </div>
                )}
              </div>


              <div>
                <span className="input-label" style={{ marginBottom: '0.6rem', display: 'block' }}>
                  Optional: share a photo
                </span>
                <PhotoUpload variant="body" value={bodyPhoto} onChange={handleBodyPhoto} />
                <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', marginTop: 'var(--sp-1)', lineHeight: 1.5 }}>
                  Only for an estimate. Separate from profile photo. Analysed once, discarded, never stored.
                </p>
                {bodyEstimateStage !== 'idle' && (
                  <ol className="body-estimate-status" aria-live="polite" aria-label="Body photo analysis status">
                    {([
                      ['checking', 'Checking photo'],
                      ['analyzing', 'Analyzing body'],
                      ['done', 'Done'],
                    ] as const).map(([stage, label], i) => {
                      const order = ['checking', 'analyzing', 'done'];
                      const current = bodyEstimateStage === 'failed' ? order.indexOf(bodyEstimateFailedStage) : order.indexOf(bodyEstimateStage);
                      const state = bodyEstimateStage === 'failed' && i === current ? 'failed' : i < current || bodyEstimateStage === 'done' ? 'complete' : i === current ? 'active' : 'waiting';
                      return (
                        <li key={stage} className={`body-estimate-step is-${state}`} aria-current={state === 'active' ? 'step' : undefined}>
                          <span className="body-estimate-marker" aria-hidden="true">{state === 'complete' ? '✓' : state === 'failed' ? '!' : ''}</span>
                          <span>{state === 'failed' ? 'Could not finish' : label}{state === 'active' ? '…' : ''}</span>
                        </li>
                      );
                    })}
                  </ol>
                )}
                {bodyEstimateFailed && !estimatingBodyType && (
                  <p style={{ fontSize: 'var(--fs-caption)', color: '#d97706', marginTop: 'var(--sp-1)', lineHeight: 1.5 }}>
                    We couldn&apos;t estimate from that photo — no problem, just pick the
                    closest figure above yourself.
                  </p>
                )}
              </div>


              {profile.bodyAnalysis && !estimatingBodyType && (
                <div style={{ background: 'var(--color-surface2)', borderRadius: '0.8rem', padding: '0.9rem 1rem', fontSize: 'var(--fs-caption)', lineHeight: 1.6 }}>
                  <div style={{ fontWeight: 700, marginBottom: '0.35rem' }}>Body analysis from your photo</div>
                  {profile.bodyAnalysis.summary && <p style={{ margin: '0 0 0.5rem' }}>{profile.bodyAnalysis.summary}</p>}
                  <div className="body-analysis-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.3rem 1rem' }}>
                    <span>Fat carried: <strong>{profile.bodyAnalysis.fatDistribution.replace('-', ' ')}</strong></span>
                    <span>Muscle: <strong>{profile.bodyAnalysis.muscleLevel}</strong></span>
                    <span>Frame: <strong>{profile.bodyAnalysis.frame}</strong></span>
                    <span>Waist: <strong>{profile.bodyAnalysis.waistDefinition}</strong></span>
                  </div>
                  {profile.bodyAnalysis.focusAreas.length > 0 && (
                    <p style={{ margin: '0.5rem 0 0' }}>Plan focus: {profile.bodyAnalysis.focusAreas.join(' · ')}</p>
                  )}
                  <p style={{ margin: '0.5rem 0 0', color: 'var(--color-muted)', fontSize: 'var(--fs-caption)' }}>
                    Rough visual estimate, not a measurement. Your photo was discarded — only this analysis is saved, and your plan and coach use it.
                  </p>
                </div>
              )}


              <div>
                <span className="input-label" style={{ marginBottom: '0.35rem', display: 'block' }}>
                  How is your metabolism?
                </span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {METABOLISM_OPTIONS.map((m) => (
                    <button key={m.value} type="button"
                      aria-pressed={profile.metabolism === m.value}
                      className={`option-card metabolism-option ${profile.metabolism === m.value ? 'selected' : ''}`}
                      onClick={() => update('metabolism', m.value)}
                      style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.2rem' }}>
                      <span style={{ fontWeight: 700, fontSize: 'var(--fs-caption)' }}>{m.label}</span>
                      <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.5 }}>{m.desc}</span>
                    </button>
                  ))}
                </div>
              </div>
              </section>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="fade-in-up" key="s2">
            <h2 style={{ fontSize: 'var(--fs-title)', marginBottom: 'var(--sp-1)' }}>What's your goal?</h2>
            <p style={{ color: 'var(--color-muted)', marginBottom: '1.75rem', fontSize: 'var(--fs-body)' }}>
              Your entire plan is built around this objective.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem', marginBottom: '1.75rem' }}>
              {PRIMARY_GOALS.map((g) => (
                <button key={g.value} type="button"
                  className={`option-card ${profile.goal === g.value ? 'selected' : ''}`}
                  onClick={() => update('goal', g.value)}>
                  <span style={{
                    width: 40, height: 40, borderRadius: 11, flexShrink: 0,
                    background: profile.goal === g.value ? 'var(--color-accent)' : 'var(--color-surface2)',
                    color: profile.goal === g.value ? '#fff' : 'var(--color-muted)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    transition: 'all 140ms ease',
                  }}>
                    <g.icon size={19} />
                  </span>
                  <span>
                    <span style={{ display: 'block', fontWeight: 650, marginBottom: '0.15rem', fontSize: 'var(--fs-body)' }}>{g.label}</span>
                    <span style={{ display: 'block', fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>{g.desc}</span>
                  </span>
                  {profile.goal === g.value && (
                    <span style={{ marginLeft: 'auto', color: 'var(--color-accent)' }}><CheckIcon size={18} /></span>
                  )}
                </button>
              ))}
              {SECONDARY_GOALS.map((g) => {
                const on = (profile.secondaryGoals ?? []).includes(g.value);
                return (
                <button key={g.value} type="button" aria-pressed={on}
                  className={`option-card ${on ? 'selected' : ''}`}
                  onClick={() => update('secondaryGoals', on
                    ? (profile.secondaryGoals ?? []).filter((x) => x !== g.value)
                    : [...(profile.secondaryGoals ?? []), g.value])}>
                  <span style={{
                    width: 40, height: 40, borderRadius: 11, flexShrink: 0,
                    background: on ? 'var(--color-accent)' : 'var(--color-surface2)',
                    color: on ? '#fff' : 'var(--color-muted)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    transition: 'all 140ms ease',
                  }}>
                    <g.icon size={19} />
                  </span>
                  <span>
                    <span style={{ display: 'block', fontWeight: 650, marginBottom: '0.15rem', fontSize: 'var(--fs-body)' }}>{g.label}</span>
                    <span style={{ display: 'block', fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>{g.desc}</span>
                  </span>
                  {on && (
                    <span style={{ marginLeft: 'auto', color: 'var(--color-accent)' }}><CheckIcon size={18} /></span>
                  )}
                </button>
                );
              })}
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem', flexWrap: 'wrap', gap: '0.6rem' }}>
                <span className="input-label" style={{ marginBottom: 0 }}>
                  Timeline <span style={{ color: 'var(--color-faint)', fontWeight: 500 }}>(optional)</span>
                </span>
                <span className="segmented" role="group" aria-label="Timeline" style={{ padding: '0.2rem' }}>
                  <button type="button" aria-pressed={profile.timelineMonths != null}
                    className={`tab-btn ${profile.timelineMonths != null ? 'tab-btn-active' : 'tab-btn-inactive'}`}
                    style={{ padding: '0.35rem 0.9rem', fontSize: 'var(--fs-caption)' }}
                    onClick={() => update('timelineMonths', profile.timelineMonths ?? 3)}>
                    Set months
                  </button>
                  <button type="button" aria-pressed={profile.timelineMonths == null}
                    className={`tab-btn ${profile.timelineMonths == null ? 'tab-btn-active' : 'tab-btn-inactive'}`}
                    style={{ padding: '0.35rem 0.9rem', fontSize: 'var(--fs-caption)' }}
                    onClick={() => update('timelineMonths', undefined)}>
                    No timeline
                  </button>
                </span>
              </div>
              {profile.timelineMonths != null ? (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <input id="goal-timeline" type="range" min={1} max={12} step={1}
                      aria-label="Timeline in months"
                      value={profile.timelineMonths}
                      onChange={(e) => update('timelineMonths', +e.target.value)} style={{ flex: 1 }} />
                    <span style={{ minWidth: '5.5rem', textAlign: 'right', fontWeight: 700, color: 'var(--color-accent)', fontVariantNumeric: 'tabular-nums' }}>
                      {profile.timelineMonths} {profile.timelineMonths === 1 ? 'month' : 'months'}
                    </span>
                  </div>
                  {profile.weightKg != null && profile.targetWeightKg != null && profile.targetWeightKg !== profile.weightKg && (() => {
                    const perMonth = Math.abs(profile.weightKg - profile.targetWeightKg) / profile.timelineMonths;
                    return (
                      <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.6, marginTop: '0.55rem' }}>
                        That is about <strong style={{ color: 'var(--color-text)' }}>{perMonth.toFixed(1)} kg a month</strong>.
                        {perMonth > 2.2
                          ? ' Faster than roughly 0.5 kg a week usually costs muscle, not just fat — your plan will pace itself safely either way.'
                          : ' A steady, sustainable pace.'}
                      </p>
                    );
                  })()}
                </>
              ) : (
                <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.6 }}>
                  No deadline — your plan uses the standard safe pace for your goal.
                </p>
              )}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="fade-in-up" key="s3">
            <h2 style={{ fontSize: 'var(--fs-title)', marginBottom: 'var(--sp-1)' }}>Your lifestyle</h2>
            <p style={{ color: 'var(--color-muted)', marginBottom: '1.75rem', fontSize: 'var(--fs-body)' }}>
              The more accurate you are, the better your plan.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.4rem' }}>
              <div>
                <span className="input-label" style={{ marginBottom: '0.6rem', display: 'block' }}>Activity level</span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                  {ACTIVITY_LEVELS.map((a) => (
                    <button key={a.value} type="button"
                      className={`option-card ${profile.activityLevel === a.value ? 'selected' : ''}`}
                      onClick={() => update('activityLevel', a.value)}>
                      <span>
                        <span style={{ display: 'block', fontWeight: 650, fontSize: 'var(--fs-body)', marginBottom: 'var(--sp-1)' }}>{a.label}</span>
                        <span style={{ display: 'block', fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>{a.desc}</span>
                      </span>
                      {profile.activityLevel === a.value && (
                        <span style={{ marginLeft: 'auto', color: 'var(--color-accent)' }}><CheckIcon size={18} /></span>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              <div className="lifestyle-sliders" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.9rem' }}>
                <div>
                  <label className="input-label" htmlFor="lifestyle-sleep">Sleep <span style={{ color: 'var(--color-faint)', fontWeight: 500 }}>(hrs/night)</span></label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
                    <input id="lifestyle-sleep" type="range" min={4} max={12} step={0.5}
                      value={profile.sleepHours ?? 7}
                      onChange={(e) => update('sleepHours', +e.target.value)} style={{ flex: 1 }} />
                    <span style={{ color: 'var(--color-accent)', fontWeight: 700, minWidth: '2.2rem', fontVariantNumeric: 'tabular-nums' }}>{profile.sleepHours ?? 7}h</span>
                  </div>
                </div>
                <div>
                  <label className="input-label" htmlFor="lifestyle-stress">Stress level</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
                    <input id="lifestyle-stress" type="range" min={1} max={5} step={1}
                      value={profile.stressLevel ?? 3}
                      onChange={(e) => update('stressLevel', +e.target.value)} style={{ flex: 1 }} />
                    <span style={{ color: 'var(--color-accent)', fontWeight: 650, minWidth: '4.5rem', fontSize: 'var(--fs-caption)' }}>
                      {MOODS[(profile.stressLevel ?? 3) - 1]}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <span className="input-label">Work type</span>
                <div style={{ display: 'flex', gap: '0.6rem' }}>
                  {[
                    { v: 'desk', l: 'Desk job' },
                    { v: 'physical', l: 'Physical job' },
                    { v: 'mixed', l: 'Mixed' },
                  ].map((w) => (
                    <button key={w.v} type="button"
                      className={`option-card ${profile.workType === w.v ? 'selected' : ''}`}
                      style={{ flex: 1, justifyContent: 'center', padding: '0.7rem 0.5rem', fontSize: 'var(--fs-caption)', fontWeight: 600 }}
                      onClick={() => update('workType', w.v)}>
                      {w.l}
                    </button>
                  ))}
                </div>
                {profile.workType === 'mixed' && (
                  <div className="fade-in-up" style={{ marginTop: '0.7rem' }}>
                    <span className="input-label" style={{ fontSize: 'var(--fs-caption)' }}>How does your week split?</span>
                    <div style={{ display: 'flex', gap: '0.6rem' }}>
                      {[
                        { v: 'mostly_desk', l: 'Mostly desk' },
                        { v: 'balanced', l: 'Half & half' },
                        { v: 'mostly_physical', l: 'Mostly physical' },
                      ].map((m) => (
                        <button key={m.v} type="button"
                          className={`option-card ${(profile.workMix || 'balanced') === m.v ? 'selected' : ''}`}
                          style={{ flex: 1, justifyContent: 'center', padding: '0.6rem 0.4rem', fontSize: 'var(--fs-caption)', fontWeight: 600 }}
                          onClick={() => update('workMix', m.v)}>
                          {m.l}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="fade-in-up" key={`s4-${PREF_STAGES[prefStage].id}`}>
            <h2 style={{ fontSize: 'var(--fs-title)', marginBottom: 'var(--sp-1)' }}>{PREF_STAGES[prefStage].label}</h2>
            <p style={{ color: 'var(--color-muted)', marginBottom: '1.75rem', fontSize: 'var(--fs-body)' }}>
              Card {prefStage + 1} of {PREF_STAGES.length}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.4rem' }}>
              {PREF_STAGES[prefStage].id === 'basics' && (<>
              <div>
                <span className="input-label" id="pref-location-label">Country / city / region</span>
                <div role="group" aria-labelledby="pref-location-label" style={{ marginTop: '0.45rem' }}>
                  <LocationPicker value={profile.location || ''} onChange={(v) => {
                    const cards = v ? mergeUsualMealSuggestions(profile.usualMeals, v) : (profile.usualMeals ?? []);
                    setProfile((p) => ({ ...p, location: v, usualMeals: cards, ...usualMealsToLegacy(cards) }));
                  }} />
                </div>
                <LocationConsent
                  value={profile.coarseLocation}
                  onChange={(loc) => update('coarseLocation', loc)}
                />
              </div>
              <div>
                <span className="input-label" style={{ marginBottom: '0.6rem', display: 'block' }}>Food budget</span>
                <div className="pref-option-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.6rem' }}>
                  {BUDGET_OPTIONS.map((b) => (
                    <button key={b.value} type="button"
                      className={`option-card ${(profile.budget || 'moderate') === b.value ? 'selected' : ''}`}
                      onClick={() => update('budget', b.value)}
                      style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.2rem' }}>
                      <span style={{ fontWeight: 700, fontSize: 'var(--fs-caption)' }}>{b.label}</span>
                      <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.5 }}>{b.desc}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <span className="input-label" style={{ marginBottom: '0.6rem', display: 'block' }}>Cuisine style</span>
                <div className="pref-option-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.6rem' }}>
                  {CUISINE_OPTIONS.map((c) => (
                    <button key={c.value} type="button"
                      className={`option-card ${(profile.cuisineMix || 'local') === c.value ? 'selected' : ''}`}
                      onClick={() => update('cuisineMix', c.value)}
                      style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.2rem' }}>
                      <span style={{ fontWeight: 700, fontSize: 'var(--fs-caption)' }}>{c.label}</span>
                      <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.5 }}>{c.desc}</span>
                    </button>
                  ))}
                </div>
              </div>
              </>)}

              {(['breakfast', 'lunch', 'snack', 'dinner'] as const).includes(PREF_STAGES[prefStage].id as never) && (
                <UsualMealCards
                  cards={profile.usualMeals ?? []}
                  location={profile.location || ''}
                  slot={PREF_STAGES[prefStage].id as UsualMealSlot}
                  onChange={(cards) => setProfile((p) => ({ ...p, usualMeals: cards, ...usualMealsToLegacy(cards) }))}
                />
              )}

              {PREF_STAGES[prefStage].id === 'tastes' && (<>
              <FoodSwipe
                favoriteFoods={profile.favoriteFoods || ''}
                foodsToAvoid={profile.foodsToAvoid || ''}
                onChange={(patch) => setProfile((p) => ({
                  ...p, ...patch,
                  allergyAnswered: p.allergyAnswered || !!patch.foodsToAvoid,
                }))}
              />
              <ChipTagInput
                label="Foods you love"
                hint="comma or space separated"
                value={profile.favoriteFoods || ''}
                onChange={(v) => update('favoriteFoods', v)}
                placeholder="Add your own, e.g. paneer, cucumber rajma"
              />
              <ChoiceCards
                label="Diet preference"
                placeholder="Type your own, e.g. Jain, pescatarian"
                noLabel="No preference"
                options={DIETARY_OPTIONS}
                values={profile.dietaryRestrictions || []}
                answered={!!profile.dietAnswered}
                onToggle={(v) => { toggleArray('dietaryRestrictions', v); update('dietAnswered', true); }}
                onNoPreference={() => setProfile((p) => ({ ...p, dietaryRestrictions: [], dietAnswered: true }))}
              />
              <ChipTagInput
                label="Foods you avoid"
                hint="never in your plan, even if a card mentions them"
                value={profile.foodsToAvoid || ''}
                onChange={(v) => { update('foodsToAvoid', v); if (v) update('allergyAnswered', true); }}
                placeholder="e.g. mushroom"
              />
              <ChoiceCards
                label="Food allergies"
                placeholder="Type your own, e.g. sesame, mustard"
                noLabel="No allergies"
                options={ALLERGY_OPTIONS}
                values={profile.allergies || []}
                answered={!!profile.allergyAnswered && !profile.foodsToAvoid}
                onToggle={(v) => { toggleArray('allergies', v); update('allergyAnswered', true); }}
                onNoPreference={() => setProfile((p) => ({ ...p, allergies: [], foodsToAvoid: '', allergyAnswered: true }))}
              />
              </>)}

              {PREF_STAGES[prefStage].id === 'religion' && (
                <ReligionQuestion
                  value={profile.religion}
                  skipped={profile.religionSkipped}
                  onChange={(patch) => setProfile((p) => ({ ...p, ...patch }))}
                />
              )}

              {PREF_STAGES[prefStage].id === 'drinks' && (
                <HealthyAdditions profile={profile} group="Drinks" onChange={(ids) => update('healthyAdditions', ids)} />
              )}
              {PREF_STAGES[prefStage].id === 'protein' && (
                <HealthyAdditions profile={profile} group="Protein" onChange={(ids) => update('healthyAdditions', ids)} />
              )}
              {PREF_STAGES[prefStage].id === 'fibre' && (
                <HealthyAdditions profile={profile} group="Fibre & volume" onChange={(ids) => update('healthyAdditions', ids)} />
              )}
              {PREF_STAGES[prefStage].id === 'fats' && (<>
                <HealthyAdditions profile={profile} group="Healthy fats" onChange={(ids) => update('healthyAdditions', ids)} />
                <HealthyAdditions profile={profile} group="Everyday staples" onChange={(ids) => update('healthyAdditions', ids)} />
              </>)}

              {PREF_STAGES[prefStage].id === 'water' && (
                <WaterIntake
                  profile={profile}
                  onChange={(patch) => setProfile((p) => ({ ...p, ...patch }))}
                />
              )}
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="fade-in-up" key="s5">
            <h2 style={{ fontSize: 'var(--fs-title)', marginBottom: 'var(--sp-1)' }}>Health, if you want to share it</h2>
            <p style={{ color: 'var(--color-muted)', marginBottom: '1.75rem', fontSize: 'var(--fs-body)' }}>
              Swipe right if you have it, left if you don&apos;t. Arrow keys work too.
            </p>
            {healthStage === 'swipe' && !profile.healthSkipped ? (
              <HealthSwipe
                profile={profile}
                onChange={(patch) => setProfile((p) => ({ ...p, ...patch }))}
                onSkip={() => {
                  setProfile((p) => ({ ...p, healthSkipped: true, healthAnswered: false }));
                  setHealthStage('other');
                }}
                onDone={() => setHealthStage('other')}
              />
            ) : (
              <section className="glass-card seq-card" aria-label="Anything else">
                <h3 className="seq-card-title">Anything else?</h3>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  <input className="input-field" style={{ marginBottom: 0, flex: 1 }}
                    value={profile.medicalConditionsOther || ''}
                    onChange={(e) => update('medicalConditionsOther', e.target.value)}
                    placeholder="Type it here, optional" maxLength={200}
                    aria-label="Anything else about your health" />
                  <MicButton value={profile.medicalConditionsOther || ''}
                    onValue={(t) => update('medicalConditionsOther', t)}
                    label="Dictate other conditions" />
                </div>
                {!profile.healthSkipped && (
                  <button type="button" className="btn-secondary" style={{ marginTop: '1rem', padding: '0.6rem 1.1rem' }}
                    onClick={() => setHealthStage('swipe')}>
                    Back to health cards
                  </button>
                )}
              </section>
            )}
          </div>
        )}

        {step === 6 && (
          <div className="fade-in-up" key="s6" style={{ textAlign: 'center', padding: '2.5rem 1rem' }}>
            <div style={{
              width: 84, height: 84, borderRadius: '50%',
              background: 'var(--color-accent-soft)', color: 'var(--color-accent)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              margin: '0 auto 1.75rem',
            }}>
              <BrainIcon size={36} />
            </div>
            <h2 style={{ fontSize: 'var(--fs-title)', marginBottom: 'var(--sp-1)' }}>
              {profile.name ? `Creating ${profile.name.split(' ')[0]}'s profile` : 'Creating your profile'}
            </h2>
            <p style={{ color: 'var(--color-muted)', marginBottom: '2.25rem', fontSize: 'var(--fs-body)' }}>
              Saving your answers and checking what is still missing.
            </p>

            <div style={{ margin: '0 auto 1.25rem', width: 34, height: 34 }}>
              <LoaderRing size={34} />
            </div>
            {generating && <div style={{ marginTop: '1rem', fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>Creating your profile…</div>}
            {saveError && (
              <div className="error-box" style={{ maxWidth: 380, margin: '1.5rem auto 0', textAlign: 'left' }}>
                {saveError}
                <div style={{ marginTop: '0.75rem' }}>
                  <button className="btn-secondary" onClick={handleCreateProfile} style={{ padding: '0.6rem 1.2rem' }}>
                    Try again
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {showErrors && stepErrors().length > 0 && (
          <div className="error-box" role="alert" style={{ marginTop: '1.75rem', alignItems: 'flex-start' }}>
            <div>
              <strong>Can&apos;t proceed, please fill all the required boxes</strong>
              <ul style={{ margin: '0.35rem 0 0', paddingLeft: '1.1rem' }}>
                {stepErrors().map((e) => <li key={e}>{e}</li>)}
              </ul>
            </div>
          </div>
        )}

        {/* ── Nav ──────────────────────────────────────────── */}
        {step < 6 && (
          <div className="onboard-nav" style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            marginTop: '2.25rem', paddingTop: '1.4rem',
            borderTop: '1px solid var(--color-border)',
          }}>
            <button type="button" className="btn-secondary" id="onboarding-back"
              onClick={goBack}
              style={{ padding: '0.7rem 1.4rem' }}>
              <ArrowLeftIcon size={16} /> {backLabel}
            </button>
            <button type="button" className="btn-primary" id="onboarding-next"
              onClick={goNext} aria-disabled={!canProceed()}
              style={{ padding: '0.7rem 1.6rem' }}>
              {step === 5 ? <><SparklesIcon size={16} /> Create profile</> : <>{nextLabel} <ArrowRightIcon size={16} /></>}
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
