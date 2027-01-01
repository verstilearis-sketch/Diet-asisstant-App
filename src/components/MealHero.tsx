'use client';

import { useMemo, useRef, useState } from 'react';
import { MicButton } from './VoiceInput';
import { CameraIcon, BarcodeIcon, TrashIcon, UtensilsIcon } from './icons';
import { FoodIcon, stripLeadingEmoji } from './FoodIcon';
import type { UserProfile } from '@/lib/calculations';
import {
  SLOT_LABEL, greetingFor, mealOptions, orderGuidance, availableMealItems,
  type MealOption, type MealSlot,
} from '@/lib/meal-hero';
import { hourInTimezone } from '@/lib/local-time';
import { PortionVisualizer } from './AliveUI';
import type { AdjustedPortion } from '@/lib/portions';

// ── Time-aware meal hero ────────────────────────────────────────
// "Hey, it's breakfast time. What do you want to have? What is
// around you? Let's make a plan. Do you want to order something?"
// Big swipeable option cards — choice, never one forced meal.

export function MealHero({
  slot, timezone, profile, planned, logged, inventory, region, occasionNote,
  onLog, onShowRecipe, onCamera, onBarcode,
}: {
  slot: MealSlot;
  timezone: string;
  profile: UserProfile;
  planned: { name: string; description?: string; calories: number; protein: number; prepTime?: string } | null;
  logged: boolean;
  inventory: string[];
  region?: string;
  occasionNote?: string;
  /** Resolves true only when the meal is actually saved. */
  onLog: (name: string, calories: number, proteinG: number, text: string) => Promise<boolean>;
  onShowRecipe: (option: MealOption) => void;
  onCamera: () => void;
  onBarcode: () => void;
}) {
  void region; void occasionNote;
  const hour = hourInTimezone(timezone);
  const localTime = new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric', minute: '2-digit', timeZone: timezone,
  }).format(new Date());
  const [availableText, setAvailableText] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const available = useMemo(
    () => availableMealItems(picked, availableText),
    [picked, availableText],
  );
  // Logging feedback: a tap must visibly do something — saving,
  // then logged, or a plain error with the button live for retry.
  const [logState, setLogState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [logName, setLogName] = useState('');
  const logBusy = useRef(false);
  const handleLog = async (
    name: string, calories: number, proteinG: number, text: string,
    onSaved?: () => void,
  ) => {
    if (logBusy.current || !name.trim()) return;
    logBusy.current = true;
    setLogName(name);
    setLogState('saving');
    try {
      const ok = await onLog(name, calories, proteinG, text);
      if (!ok) throw new Error('not saved');
      setLogState('saved');
      onSaved?.();
    } catch {
      setLogState('error');
    } finally {
      logBusy.current = false;
    }
  };
  const options = useMemo(
    () => mealOptions({ slot, profile, planned, available }),
    [slot, profile, planned, available],
  );
  const [index, setIndex] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);
  const [showOrder, setShowOrder] = useState(false);
  const [portionFor, setPortionFor] = useState<string | null>(null);
  const [portions, setPortions] = useState<Record<string, AdjustedPortion>>({});
  const [orderedText, setOrderedText] = useState('');
  const order = useMemo(
    () => orderGuidance(slot, profile, profile.coarseLocation?.label),
    [slot, profile],
  );
  const targetKcal = planned ? Math.round(planned.calories) : slot === 'snack' ? 200 : 500;
  const targetProtein = planned ? Math.round(planned.protein) : 20;

  const goTo = (i: number) => {
    const next = Math.max(0, Math.min(options.length - 1, i));
    setIndex(next);
    const el = trackRef.current;
    if (el) el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' });
  };
  const onScroll = () => {
    const el = trackRef.current;
    if (!el || !el.clientWidth) return;
    setIndex(Math.round(el.scrollLeft / el.clientWidth));
  };

  const chips = inventory.slice(0, 12);

  return (
    <section className="glass-card meal-hero" aria-label={`${SLOT_LABEL[slot]} options`}>
      <div className="meal-hero-head">
        <div>
          <h2>{greetingFor(slot, hour)}</h2>
          <p>
            It&apos;s {localTime} your time — {SLOT_LABEL[slot].toLowerCase()} is up
            {logged ? ' and already logged. Nice.' : '.'} What do you want to have?
            Swipe through — nothing here is forced.
          </p>
        </div>
        <div className="capture-row">
          <button type="button" className="capture-btn" onClick={onCamera}>
            <CameraIcon /> Camera
          </button>
          <button type="button" className="capture-btn" onClick={onBarcode}>
            <BarcodeIcon /> Barcode
          </button>
        </div>
      </div>

      <div
        ref={trackRef}
        className="meal-carousel"
        role="region"
        aria-roledescription="carousel"
        aria-label={`${SLOT_LABEL[slot]} options, ${options.length} cards`}
        onScroll={onScroll}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') goTo(index + 1);
          if (e.key === 'ArrowLeft') goTo(index - 1);
        }}
        tabIndex={0}
      >
        {options.map((o, i) => (
          <article
            key={o.id}
            className="meal-option-card"
            role="group"
            aria-roledescription="slide"
            aria-label={`Option ${i + 1} of ${options.length}: ${o.title}`}
          >
            <span className="meal-option-icon"><FoodIcon label={o.title} size={34} /></span>
            <span className="meal-option-source">
              {o.source === 'plan' ? "Today's plan" : o.source === 'usual' ? 'Your usual' : o.source === 'addition' ? 'Healthy addition' : "What's around"}
            </span>
            <h3>{o.title}</h3>
            <p>{o.detail}</p>
            <div className="meal-option-stats">
              <span><strong>{o.calories}</strong> kcal est.</span>
              <span><strong>{o.proteinG}g</strong> protein</span>
              <span>{o.time}</span>
            </div>
            {portionFor === o.id && (
              <PortionVisualizer
                name={o.title}
                calories={o.calories}
                proteinG={o.proteinG}
                onChange={(adj) => setPortions((prev) => ({ ...prev, [o.id]: adj }))}
              />
            )}
            <div className="meal-option-actions">
              <button type="button" className="btn-primary" disabled={logState === 'saving'}
                onClick={() => {
                  const adj = portions[o.id];
                  void handleLog(
                    o.title,
                    adj ? adj.calories : o.calories,
                    adj ? adj.proteinG : o.proteinG,
                    adj ? `${SLOT_LABEL[slot]} option · portion ~${adj.grams}g` : `${SLOT_LABEL[slot]} option`,
                  );
                }}>
                {logState === 'saving' && logName === o.title
                  ? 'Logging…'
                  : portions[o.id]
                    ? `Log ~${portions[o.id].calories} kcal`
                    : `Log this ${slot}`}
              </button>
              <button type="button" className="btn-secondary"
                aria-expanded={portionFor === o.id}
                onClick={() => setPortionFor((cur) => (cur === o.id ? null : o.id))}>
                {portionFor === o.id ? 'Hide portion' : 'Portion'}
              </button>
              <button type="button" className="btn-secondary"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-1)' }}
                onClick={() => onShowRecipe(o)}>
                <UtensilsIcon size={14} /> Recipe
              </button>
            </div>
          </article>
        ))}
      </div>
      <div className="carousel-nav">
        <button type="button" aria-label="Previous option" onClick={() => goTo(index - 1)} disabled={index === 0}>‹</button>
        <div className="carousel-dots" aria-hidden="true">
          {options.map((o, i) => (
            <span key={o.id} className={i === index ? 'dot is-active' : 'dot'} />
          ))}
        </div>
        <button type="button" aria-label="Next option" onClick={() => goTo(index + 1)} disabled={index >= options.length - 1}>›</button>
      </div>

      <div className="meal-hero-available">
        <label htmlFor="available-input">
          <strong>What is around you?</strong> Tell Zaiq what&apos;s in the kitchen and log it as your {slot}.
        </label>
        {chips.length > 0 && (
          <div className="chip-row">
            {chips.map((item) => picked.includes(item) ? (
              <span key={item} className="chip is-on chip-deletable">
                <FoodIcon label={item} size={20} />
                {stripLeadingEmoji(item)}
                <button type="button" className="chip-delete"
                  aria-label={`Delete ${stripLeadingEmoji(item)}`}
                  title={`Delete ${stripLeadingEmoji(item)}`}
                  onClick={() => setPicked((p) => p.filter((x) => x !== item))}>
                  <TrashIcon size={16} />
                </button>
              </span>
            ) : (
              <button
                key={item}
                type="button"
                className="chip"
                aria-pressed={false}
                onClick={() => setPicked((p) => [...p, item])}
              >
                <FoodIcon label={item} size={20} />
                {stripLeadingEmoji(item)}
              </button>
            ))}
          </div>
        )}
        <div className="available-row">
          <input
            id="available-input"
            value={availableText}
            onChange={(e) => setAvailableText(e.target.value)}
            placeholder="e.g. rice, eggs, haak, curd"
          />
          <MicButton value={availableText} onValue={setAvailableText} label="Say what's available" polish polishContext="meal-card" />
          <button type="button" className="btn-primary"
            disabled={available.length === 0 || logState === 'saving'}
            onClick={() => void handleLog(
              available.join(', '), targetKcal, targetProtein, 'From what was around',
              () => { setPicked([]); setAvailableText(''); },
            )}>
            {logState === 'saving' ? 'Logging…' : 'Log this meal'}
          </button>
        </div>
        {logState === 'saved' && (
          <p className="meal-log-status is-saved" role="status">
            ✓ Logged — {logName} is in today&apos;s tracker.
          </p>
        )}
        {logState === 'error' && (
          <p className="meal-log-status is-error" role="alert">
            Couldn&apos;t log that — check your connection and tap Log again.
          </p>
        )}
      </div>

      <div className="meal-hero-order">
        <button type="button" className="btn-secondary" aria-expanded={showOrder} onClick={() => setShowOrder((v) => !v)}>
          Do you want to order something?
        </button>
        {showOrder && (
          <div className="order-guidance">
            <p>Healthy picks for {slot}, inside your targets:</p>
            <ul>{order.picks.map((p) => <li key={p}>{p}</li>)}</ul>
            <div className="order-links">
              {order.links.map((l) => (
                <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer">{l.label} ↗</a>
              ))}
            </div>
            <p className="order-note">{order.note}</p>
            <div className="available-row">
              <input
                value={orderedText}
                onChange={(e) => setOrderedText(e.target.value)}
                placeholder="What did you order?"
                aria-label="What did you order"
              />
              <MicButton value={orderedText} onValue={setOrderedText} label="Say what you ordered" />
              <button
                type="button"
                className="btn-primary"
                disabled={!orderedText.trim() || logState === 'saving'}
                onClick={() => void handleLog(
                  orderedText.trim(), targetKcal, targetProtein,
                  'Ordered in — estimate, edit in tracker',
                  () => setOrderedText(''),
                )}
              >
                {logState === 'saving' ? 'Logging…' : 'Log what you ordered'}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
