'use client';

import { useMemo, useRef, useState } from 'react';
import { MicButton } from './VoiceInput';
import { CameraIcon, BarcodeIcon } from './icons';
import { FoodIcon, stripLeadingEmoji } from './FoodIcon';
import { authedFetch } from '@/lib/api-client';
import type { UserProfile } from '@/lib/calculations';
import {
  SLOT_LABEL, greetingFor, mealOptions, orderGuidance, recipeRequest,
  type MealOption, type MealSlot,
} from '@/lib/meal-hero';
import { hourInTimezone } from '@/lib/local-time';

// ── Time-aware meal hero ────────────────────────────────────────
// "Hey, it's breakfast time. What do you want to have? What is
// around you? Let's make a plan. Do you want to order something?"
// Big swipeable option cards — choice, never one forced meal.

interface RecipeResult {
  ingredients: string[];
  steps: string[];
  servings: number;
  prepTime: string;
}

export function MealHero({
  slot, timezone, profile, planned, logged, inventory, region, occasionNote,
  onLog, onCamera, onBarcode,
}: {
  slot: MealSlot;
  timezone: string;
  profile: UserProfile;
  planned: { name: string; description?: string; calories: number; protein: number; prepTime?: string } | null;
  logged: boolean;
  inventory: string[];
  region?: string;
  occasionNote?: string;
  onLog: (name: string, calories: number, proteinG: number, text: string) => void;
  onCamera: () => void;
  onBarcode: () => void;
}) {
  const hour = hourInTimezone(timezone);
  const localTime = new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric', minute: '2-digit', timeZone: timezone,
  }).format(new Date());
  const [availableText, setAvailableText] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const available = useMemo(
    () => [...picked, ...availableText.split(',').map((x) => x.trim()).filter(Boolean)],
    [picked, availableText],
  );
  const options = useMemo(
    () => mealOptions({ slot, profile, planned, available }),
    [slot, profile, planned, available],
  );
  const [index, setIndex] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);
  const [recipe, setRecipe] = useState<RecipeResult | null>(null);
  const [recipeBusy, setRecipeBusy] = useState(false);
  const [recipeError, setRecipeError] = useState('');
  const [showOrder, setShowOrder] = useState(false);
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

  const designRecipe = async (option?: MealOption) => {
    if (recipeBusy) return;
    setRecipeBusy(true);
    setRecipeError('');
    setRecipe(null);
    try {
      const res = await authedFetch('/api/recipe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(recipeRequest({
          slot, profile,
          availableIngredients: available.length ? available : [option?.title ?? planned?.name ?? SLOT_LABEL[slot]],
          targetCalories: option?.calories ?? targetKcal,
          targetProteinG: option?.proteinG ?? targetProtein,
          region, occasionNote,
        })),
      });
      const data = await res.json();
      if (!res.ok || !data.recipe) throw new Error(data?.error || 'Could not design a recipe right now');
      setRecipe(data.recipe as RecipeResult);
    } catch (e) {
      setRecipeError(e instanceof Error ? e.message : 'Could not design a recipe right now — try again.');
    } finally {
      setRecipeBusy(false);
    }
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
            <div className="meal-option-actions">
              <button type="button" className="btn-primary" onClick={() => onLog(o.title, o.calories, o.proteinG, `${SLOT_LABEL[slot]} option`)}>
                Log this {slot}
              </button>
              <button type="button" className="btn-secondary" disabled={recipeBusy} onClick={() => designRecipe(o)}>
                Design recipe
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
          <strong>What is around you?</strong> Tell Zaiq what&apos;s in the kitchen and it designs the {slot} from that.
        </label>
        {chips.length > 0 && (
          <div className="chip-row">
            {chips.map((item) => (
              <button
                key={item}
                type="button"
                className={picked.includes(item) ? 'chip is-on' : 'chip'}
                aria-pressed={picked.includes(item)}
                onClick={() => setPicked((p) => (p.includes(item) ? p.filter((x) => x !== item) : [...p, item]))}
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
          <button type="button" className="btn-primary" disabled={recipeBusy || available.length === 0} onClick={() => designRecipe()}>
            {recipeBusy ? 'Designing…' : "Let's make a plan"}
          </button>
        </div>
        {recipeError && <p className="form-error" role="alert">{recipeError}</p>}
        {recipe && (
          <div className="recipe-result">
            <h3>Your {slot} recipe <span>· {recipe.prepTime || 'home cooking'} · serves {recipe.servings}</span></h3>
            <p className="recipe-estimate">
              Target about {targetKcal} kcal / {targetProtein}g protein — an estimate, not a lab number.
              Anything marked optional wasn&apos;t in your available list.
            </p>
            <h4>Ingredients</h4>
            <ul>{recipe.ingredients.map((x) => <li key={x}>{x}</li>)}</ul>
            <h4>Steps</h4>
            <ol>{recipe.steps.map((x) => <li key={x}>{x}</li>)}</ol>
            <button
              type="button"
              className="btn-primary"
              onClick={() => onLog(`${SLOT_LABEL[slot]} recipe`, targetKcal, targetProtein, 'Designed from available ingredients')}
            >
              Log this meal
            </button>
          </div>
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
                disabled={!orderedText.trim()}
                onClick={() => {
                  onLog(orderedText.trim(), targetKcal, targetProtein, 'Ordered in — estimate, edit in tracker');
                  setOrderedText('');
                }}
              >
                Log what you ordered
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
