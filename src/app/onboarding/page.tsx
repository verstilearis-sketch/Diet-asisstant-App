'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { getSession, savePlan } from '@/lib/storage';
import { computeAll, calculateBMI, getBMICategory, calculateWater, isAdultAge, ageFromDateOfBirth, MINIMUM_AGE } from '@/lib/calculations';
import { groupedHealthyAdditions, defaultHealthyAdditionIds } from '@/lib/healthy-additions';
import {
  waterGap, googleCalendarWaterLink, buildWaterIcs, formatWater, glassesToLiters,
  DEFAULT_WATER_REMINDER, type WaterReminderPref,
} from '@/lib/water';
import type { UserProfile, Gender, ActivityLevel, Goal, BudgetTier, CuisineMix } from '@/lib/calculations';
import {
  UserIcon, TargetIcon, ActivityIcon, GlobeIcon, SparklesIcon,
  FlameIcon, DumbbellIcon, ScaleIcon, LeafIcon, TrophyIcon,
  CheckIcon, ArrowRightIcon, ArrowLeftIcon, BrainIcon, AlertIcon,
} from '@/components/icons';
import { LoaderRing } from '@/components/ZaiqLoader';
import { LocationPicker } from '@/components/LocationPicker';
import { PhotoUpload } from '@/components/PhotoUpload';
import { BodyTypePicker } from '@/components/BodyTypePicker';
import { ChipSelectWithOther } from '@/components/ChipSelectWithOther';
import {
  USUAL_SLOTS, mergeUsualMealSuggestions, usualMealsToLegacy,
  inferUsualMealStructure,
} from '@/lib/usual-meals';
import type { UsualMealCard, UsualMealSlot } from '@/lib/calculations';
import { MicButton } from '@/components/VoiceInput';
import { RELIGIONS } from '@/lib/occasions';
import { requestCoarseLocation, deviceTimezone, type CoarseLocation } from '@/lib/local-time';
import { authedFetch } from '@/lib/api-client';
import { bodyPhotoPayload, parseBodyTypeEstimate, parseBodyAnalysis } from '@/lib/body-photo';
import { MedicalHealth } from '@/components/MedicalHealth';
import { WaterUnitToggle, useWaterUnit } from '@/components/WaterUnit';
import { ftInFieldsFromCm, heightCmFromFtIn } from '@/lib/height-input';

const CUISINE_CHIPS = ['Kashmiri', 'North Indian', 'South Indian', 'Punjabi', 'Mughlai', 'Chinese', 'Continental', 'Middle Eastern'];

/** Type, tap Add (or Enter), tap a chip to remove it. Stored comma-joined. */
function ChipTagInput({
  label, hint, value, onChange, placeholder,
}: {
  label: string; hint?: string; value: string;
  onChange: (v: string) => void; placeholder: string;
}) {
  const [draft, setDraft] = useState('');
  const tags = value.split(',').map((t) => t.trim()).filter(Boolean);
  const add = () => {
    const t = draft.trim().replace(/,/g, '');
    if (!t || tags.some((x) => x.toLowerCase() === t.toLowerCase())) { setDraft(''); return; }
    onChange([...tags, t].join(', '));
    setDraft('');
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
            <button key={t} type="button" className="chip" aria-label={`Remove ${t}`}
              onClick={() => onChange(tags.filter((x) => x !== t).join(', '))}>
              {t} <span aria-hidden="true">×</span>
            </button>
          ))}
        </div>
      )}
      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <input className="input-field" style={{ marginBottom: 0, flex: 1 }} value={draft}
          placeholder={placeholder} maxLength={40} aria-label={label}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <MicButton value={draft} onValue={setDraft} label={`Dictate: ${label}`} polish polishContext="food-preferences" />
        <button type="button" className="btn-secondary" onClick={add} disabled={!draft.trim()}
          style={{ padding: '0.6rem 1.1rem', flexShrink: 0 }}>
          Add
        </button>
      </div>
    </div>
  );
}

/**
 * Usual-meal cards for the chosen region: generalized patterns
 * ("Rice + veg side"), not specific dishes — the main dish is what
 * counts, the exact sabzi usually does not. Keep what sounds like
 * your life, discard the rest, edit any card, add your own, and
 * only if you want, name the exact dish on a card. Kept cards
 * anchor the plan; nothing here is forced.
 */
function UsualMealCards({
  cards, location, onChange,
}: {
  cards: UsualMealCard[]; location: string;
  onChange: (cards: UsualMealCard[]) => void;
}) {
  const [openSlot, setOpenSlot] = useState<UsualMealSlot>('breakfast');
  const [drafts, setDrafts] = useState<Partial<Record<UsualMealSlot, string>>>({});
  const patch = (index: number, changes: Partial<UsualMealCard>) =>
    onChange(cards.map((c, i) => (i === index ? { ...c, ...changes } : c)));
  const addOwn = (slot: UsualMealSlot) => {
    const text = (drafts[slot] || '').trim();
    if (!text) return;
    onChange([...cards, { slot, text, source: 'custom', kept: true, ...inferUsualMealStructure(text) }]);
    setDrafts((d) => ({ ...d, [slot]: '' }));
  };
  if (!location) {
    return (
      <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65 }}>
        Pick your country and state above and we will suggest what people
        there usually eat — keep the cards that sound like you, discard the rest.
      </p>
    );
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
      {USUAL_SLOTS.map(({ slot, label }) => {
        const slotCards = cards.map((c, i) => ({ c, i })).filter(({ c }) => c.slot === slot);
        const keptCount = slotCards.filter(({ c }) => c.kept).length;
        const open = openSlot === slot;
        return (
          <div key={slot} className="glass-card" style={{ padding: '0.9rem 1rem' }}>
            <button type="button" aria-expanded={open}
              onClick={() => setOpenSlot(open ? 'breakfast' : slot)}
              style={{
                display: 'flex', width: '100%', alignItems: 'center', gap: '0.6rem',
                background: 'none', border: 'none', cursor: 'pointer', font: 'inherit',
                color: 'var(--color-text)', padding: '0.2rem 0', textAlign: 'left',
              }}>
              <span style={{ fontWeight: 750, fontSize: 'var(--fs-body)', flex: 1 }}>{label}</span>
              <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>
                {keptCount} kept
              </span>
              <span aria-hidden="true" style={{ color: 'var(--color-faint)' }}>{open ? '−' : '+'}</span>
            </button>
            {open && (
              <div className="fade-in-up" style={{ marginTop: '0.8rem', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                {slotCards.map(({ c, i }) => (
                  <div key={i}>
                    <div className={`usual-card ${c.kept ? 'is-kept' : 'is-discarded'}`}>
                      <input
                        className="usual-card-input" value={c.text} maxLength={80}
                        aria-label={`${label} card`}
                        onChange={(e) => patch(i, {
                          text: e.target.value, edited: true, kept: true,
                          base: undefined, side: undefined,
                        })}
                      />
                      <button type="button"
                        className={`usual-card-toggle ${c.kept ? 'is-kept' : ''}`}
                        aria-pressed={c.kept}
                        aria-label={c.kept ? `Discard ${c.text}` : `Keep ${c.text}`}
                        onClick={() => patch(i, { kept: !c.kept })}>
                        {c.kept ? 'Kept' : 'Discarded'}
                      </button>
                    </div>
                    {c.kept && (
                      <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.35rem', paddingLeft: '0.2rem' }}>
                        <input className="input-field" style={{ marginBottom: 0, flex: 1, fontSize: 'var(--fs-caption)', padding: '0.45rem 0.7rem' }}
                          placeholder="Make it specific (optional) — e.g. haak, rajma, chicken"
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
                    value={drafts[slot] || ''}
                    onChange={(e) => setDrafts((d) => ({ ...d, [slot]: e.target.value }))}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addOwn(slot); } }} />
                  <MicButton value={drafts[slot] || ''} onValue={(t) => setDrafts((d) => ({ ...d, [slot]: t }))}
                    label={`Dictate your own ${label.toLowerCase()}`} polish polishContext="meal-card" />
                  <button type="button" className="btn-secondary" onClick={() => addOwn(slot)}
                    disabled={!(drafts[slot] || '').trim()}
                    style={{ padding: '0.6rem 1.1rem', flexShrink: 0 }}>
                    Add card
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}
      <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-faint)', lineHeight: 1.6 }}>
        These are general patterns, not exact dishes — rice with a veg side,
        roti with dal. The main dish is what counts for your plan; the exact
        sabzi usually does not matter, so there is nothing to type unless you
        want to name a dish yourself. Your plan is built around the cards you
        keep, portion-adjusted to your targets. Foods you avoid and allergies
        always win over a card.
      </p>
    </div>
  );
}

/**
 * Location, consent first: precise local timings (sehri/iftar,
 * fasting windows, reminders) vary across a big province and IP
 * location is often wrong. Only coarse coordinates + timezone are
 * stored. Skipping falls back to province + device timezone.
 */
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
            Are you comfortable sharing your location? Timings like sehri,
            iftar and reminders shift across a big province, and IP location
            is often wrong. Zaiq stores only a coarse area and your timezone
            ({deviceTimezone()}) — never a precise pin, never background tracking.
          </p>
          <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn-primary" style={{ padding: '0.6rem 1.2rem' }}
              onClick={() => void ask()}>
              Comfortable — use my location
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
          Local time synced ({value.timezone}, coarse area {value.lat}, {value.lng}).
          Timings will follow your local clock.{' '}
          <button type="button" className="mic-note-btn"
            onClick={() => { onChange(undefined); setStage('ask'); }}>
            Remove
          </button>
        </p>
      )}
      {stage === 'skipped' && (
        <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65 }}>
          No problem — Zaiq will use your selected province and device
          timezone, and label timings approximate. You can add location
          later from the Festival tab.
        </p>
      )}
      {stage === 'denied' && (
        <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65 }}>
          Location is blocked in this browser, so no pop-up can appear.
          Zaiq will use your province and device timezone instead — or
          allow location from the tune / lock icon in the address bar
          (Site settings → Location → Allow) and try again.
        </p>
      )}
    </div>
  );
}

/**
 * Religion, consent first: ask whether they are comfortable sharing
 * before showing any options. Skipping stores nothing — no religion
 * value, no occasion prompts — and it is never re-asked here;
 * settings (Festival tab) can add it later.
 */
function ReligionQuestion({
  value, onChange,
}: {
  value?: string;
  onChange: (religion: string | undefined) => void;
}) {
  const [stage, setStage] = useState<'ask' | 'options' | 'skipped'>(
    value ? 'options' : 'ask',
  );
  return (
    <div>
      <span className="input-label" style={{ marginBottom: '0.35rem', display: 'block' }}>
        Religion <span style={{ color: 'var(--color-faint)', fontWeight: 500 }}>(optional)</span>
      </span>
      {stage === 'ask' && (
        <>
          <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65, marginBottom: '0.7rem' }}>
            Are you comfortable sharing your religion? It only helps Zaiq
            plan around your fasting days and festivals — always asking
            first before adapting anything. You can skip this, and change
            or remove it anytime. It is never guessed from your name or food.
          </p>
          <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn-primary" style={{ padding: '0.6rem 1.2rem' }}
              onClick={() => setStage('options')}>
              Comfortable
            </button>
            <button type="button" className="btn-secondary" style={{ padding: '0.6rem 1.2rem' }}
              onClick={() => { onChange(undefined); setStage('skipped'); }}>
              Skip
            </button>
          </div>
        </>
      )}
      {stage === 'skipped' && (
        <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65 }}>
          No problem — nothing stored, no occasion prompts, and your plan
          works fully without it. You can add it later from the Festival
          tab if you ever want to.
        </p>
      )}
      {stage === 'options' && (
        <>
          <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.6, marginBottom: '0.6rem' }}>
            Thank you. Zaiq will only offer occasions for what you pick,
            and always confirm before adapting your plan.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }} role="group" aria-label="Religion (optional)">
            {RELIGIONS.map((r) => (
              <button key={r} type="button" aria-pressed={value === r}
                className={`chip ${value === r ? 'chip-selected' : ''}`}
                onClick={() => onChange(value === r ? undefined : r)}>
                {r}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Healthy additions: friendly yes/no cards shaped by goal + diet.
 * Sensible defaults start on; toggling anything materialises the
 * chosen list onto the profile.
 */
function HealthyAdditions({
  profile, onChange,
}: {
  profile: Partial<UserProfile>;
  onChange: (ids: string[]) => void;
}) {
  const [filter, setFilter] = useState('');
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  if (!profile.goal) return null;
  const groups = groupedHealthyAdditions(profile as UserProfile);
  const chosen = new Set(profile.healthyAdditions ?? defaultHealthyAdditionIds(profile as UserProfile));
  const toggle = (id: string) => {
    const next = new Set(chosen);
    if (next.has(id)) next.delete(id); else next.add(id);
    onChange([...next]);
  };
  const q = filter.trim().toLowerCase();
  return (
    <div>
      <span className="input-label" style={{ marginBottom: '0.35rem', display: 'block' }}>
        Healthy additions
      </span>
      <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.6, marginBottom: '0.7rem' }}>
        A few good things we can weave into your plan — drinks included.
        Keep the ones you like, switch off the rest. Groups that fit your
        goal are open; everything else is one tap away.
      </p>
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.7rem' }}>
        <input className="input-field" style={{ marginBottom: 0, flex: 1 }}
          placeholder="Search additions — e.g. tea, paneer, salad"
          aria-label="Search healthy additions" maxLength={40}
          value={filter} onChange={(e) => setFilter(e.target.value)} />
        <MicButton value={filter} onValue={setFilter} label="Dictate a search for healthy additions" />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
        {groups.map(({ group, additions, relevant }) => {
          const visible = q
            ? additions.filter((a) => `${a.question} ${a.benefit} ${group}`.toLowerCase().includes(q))
            : additions;
          if (!visible.length) return null;
          const open = q ? true : (openGroups[group] ?? relevant);
          const keptInGroup = additions.filter((a) => chosen.has(a.id)).length;
          return (
            <div key={group} className="glass-card" style={{ padding: '0.85rem 1rem' }}>
              <button type="button" aria-expanded={open}
                onClick={() => setOpenGroups((o) => ({ ...o, [group]: !open }))}
                style={{
                  display: 'flex', width: '100%', alignItems: 'center', gap: '0.6rem',
                  background: 'none', border: 'none', cursor: 'pointer', font: 'inherit',
                  color: 'var(--color-text)', padding: '0.15rem 0', textAlign: 'left',
                }}>
                <span style={{ fontWeight: 750, fontSize: 'var(--fs-body)', flex: 1 }}>{group}</span>
                <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>
                  {keptInGroup} kept
                </span>
                <span aria-hidden="true" style={{ color: 'var(--color-faint)' }}>{open ? '−' : '+'}</span>
              </button>
              {open && (
                <div className="fade-in-up" style={{
                  display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: '0.55rem', marginTop: '0.7rem',
                }}>
                  {visible.map((c) => {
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
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Usual water intake + reminder opt-in. Calendar reminders are the
 * dependable phone route today; browser notifications work while
 * the app is alive (background push comes with the APK). One
 * opt-in, easy off, never nagging.
 */
function WaterIntake({
  profile, onChange,
}: {
  profile: Partial<UserProfile>;
  onChange: (patch: Partial<UserProfile>) => void;
}) {
  const glasses = profile.waterGlassesPerDay ?? 6;
  const [waterUnit] = useWaterUnit();
  const pref: WaterReminderPref = profile.waterReminder ?? DEFAULT_WATER_REMINDER;
  const [notifNote, setNotifNote] = useState('');
  const target = profile.weightKg && profile.activityLevel
    ? calculateWater(profile.weightKg, profile.activityLevel)
    : null;
  const gap = target ? waterGap(glasses, target) : null;

  const setPref = (patch: Partial<WaterReminderPref>) =>
    onChange({ waterReminder: { ...pref, ...patch } });

  const downloadIcs = () => {
    const blob = new Blob([buildWaterIcs(pref)], { type: 'text/calendar' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'zaiq-water-reminders.ics';
    a.click();
    URL.revokeObjectURL(url);
  };

  const enableNotifications = async () => {
    if (!('Notification' in window)) {
      setNotifNote('This browser does not support notifications — the calendar route above will still work on your phone.');
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      setNotifNote('Notifications are blocked in this browser. You can allow them from the lock / site-settings icon, or use the calendar reminders instead.');
      return;
    }
    try {
      const reg = await navigator.serviceWorker.register('/sw.js');
      await reg.showNotification('Water reminders on', {
        body: 'A gentle nudge to drink a glass of water, while Zaiq is open.',
      });
      setNotifNote('Notifications on. On the web they arrive while Zaiq is open; for reminders that always reach your phone, add the calendar ones too.');
    } catch {
      setNotifNote('Notifications could not be set up here — the calendar reminders above are the reliable route.');
    }
  };

  return (
    <div>
      <span className="input-label" style={{ marginBottom: '0.35rem', display: 'block' }}>
        What is your usual water intake?
      </span>
      <div style={{ marginBottom: '0.6rem' }}><WaterUnitToggle /></div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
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
        <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>
          {waterUnit === 'glasses'
            ? `about ${formatWater(glassesToLiters(glasses), 'litres')} (1 glass = 250 ml)`
            : `${glasses} glasses (1 glass = 250 ml)`}
        </span>
      </div>
      {gap && (
        <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65, marginTop: '0.6rem' }}>
          {gap.message}
        </p>
      )}

      <div style={{ marginTop: '1rem' }}>
        <button type="button" aria-pressed={pref.enabled}
          className={`option-card ${pref.enabled ? 'selected' : ''}`}
          onClick={() => setPref({ enabled: !pref.enabled })}
          style={{ width: '100%', justifyContent: 'space-between' }}>
          <span style={{ fontWeight: 700, fontSize: 'var(--fs-caption)' }}>Remind me to drink water</span>
          <span style={{ fontSize: 'var(--fs-caption)', fontWeight: 700, color: pref.enabled ? 'var(--color-accent)' : 'var(--color-faint)' }}>
            {pref.enabled ? 'On' : 'Off'}
          </span>
        </button>
        {pref.enabled && (
          <div className="fade-in-up" style={{ marginTop: '0.8rem', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>Every</span>
              <span className="segmented" role="group" aria-label="Reminder interval" style={{ padding: '0.2rem' }}>
                {[1, 2, 3].map((h) => (
                  <button key={h} type="button" aria-pressed={pref.intervalHours === h}
                    className={`tab-btn ${pref.intervalHours === h ? 'tab-btn-active' : 'tab-btn-inactive'}`}
                    style={{ padding: '0.35rem 0.9rem', fontSize: 'var(--fs-caption)' }}
                    onClick={() => setPref({ intervalHours: h })}>
                    {h}h
                  </button>
                ))}
              </span>
              <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>from</span>
              <select aria-label="First reminder hour" value={pref.startHour}
                onChange={(e) => setPref({ startHour: Number(e.target.value) })}
                style={{ padding: '0.4rem 0.5rem', borderRadius: '0.6rem' }}>
                {[6, 7, 8, 9, 10].map((h) => <option key={h} value={h}>{h}:00</option>)}
              </select>
              <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>to</span>
              <select aria-label="Last reminder hour" value={pref.endHour}
                onChange={(e) => setPref({ endHour: Number(e.target.value) })}
                style={{ padding: '0.4rem 0.5rem', borderRadius: '0.6rem' }}>
                {[18, 19, 20, 21, 22].map((h) => <option key={h} value={h}>{h}:00</option>)}
              </select>
            </div>
            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              <a className="btn-secondary" style={{ padding: '0.6rem 1.1rem', textDecoration: 'none' }}
                href={googleCalendarWaterLink(pref)} target="_blank" rel="noreferrer"
                onClick={() => setPref({ method: pref.method === 'notification' ? 'both' : 'calendar' })}>
                Add to Google Calendar
              </a>
              <button type="button" className="btn-secondary" style={{ padding: '0.6rem 1.1rem' }}
                onClick={downloadIcs}>
                Download calendar file (.ics)
              </button>
              <button type="button" className="btn-secondary" style={{ padding: '0.6rem 1.1rem' }}
                onClick={() => { setPref({ method: pref.method === 'calendar' ? 'both' : 'notification' }); void enableNotifications(); }}>
                Enable browser notifications
              </button>
            </div>
            <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-faint)', lineHeight: 1.6 }}>
              Calendar reminders reach your phone reliably, even with Zaiq
              closed. Browser notifications work while Zaiq is open — always-on
              phone push arrives with the app version later. Switch this off
              any time; we will not keep asking.
            </p>
            {notifNote && (
              <p role="status" style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.6 }}>
                {notifNote}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Step definitions ──────────────────────────────────────────

const STEPS = [
  { id: 1, label: 'Profile', icon: UserIcon },
  { id: 2, label: 'Goals', icon: TargetIcon },
  { id: 3, label: 'Lifestyle', icon: ActivityIcon },
  { id: 4, label: 'Preferences', icon: GlobeIcon },
  { id: 5, label: 'Health', icon: LeafIcon },
  { id: 6, label: 'Your plan', icon: SparklesIcon },
];

const GOALS: { value: Goal; label: string; desc: string; icon: typeof FlameIcon }[] = [
  { value: 'lose_weight', label: 'Lose weight', desc: 'Burn fat with a sustainable calorie deficit', icon: FlameIcon },
  { value: 'gain_weight', label: 'Gain weight / muscle', desc: 'Build lean mass with a steady calorie surplus', icon: DumbbellIcon },
  { value: 'maintain', label: 'Maintain weight', desc: 'Stay where you are while eating well', icon: ScaleIcon },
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
  { value: 'very-fast', label: 'Very fast', desc: 'I could eat a feast and still not gain weight' },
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
  name: '',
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
  const [showIntro, setShowIntro] = useState(true);
  const [profile, setProfile] = useState<Partial<UserProfile>>(initProfile);
  const [generating, setGenerating] = useState(false);
  const [userId, setUserId] = useState('');
  const [saveError, setSaveError] = useState('');
  const [estimatingBodyType, setEstimatingBodyType] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [heightUnit, setHeightUnit] = useState<'cm' | 'ft'>('cm');
  // Feet/inches hold the typed text itself, not a value derived from
  // heightCm — deriving them wrote a 0 into the inches field as soon
  // as feet were typed. Blank counts as zero in the cm calculation.
  const [heightFeet, setHeightFeet] = useState('');
  const [heightInches, setHeightInches] = useState('');
  const [weightUnit, setWeightUnit] = useState<'kg' | 'lb'>('kg');
  const [googlePhoto, setGooglePhoto] = useState('');
  const [aiEstimatedBodyType, setAiEstimatedBodyType] = useState(false);
  // Body photo lives only in this component's state — analysed once for
  // the body-type estimate, never written to the profile or cloud.
  const [bodyPhoto, setBodyPhoto] = useState<string | undefined>(undefined);
  const [bodyEstimateFailed, setBodyEstimateFailed] = useState(false);
  const estimateSeq = useRef(0);

  // AI body-type estimate from the body photo — pre-selects the closest
  // figure. The user always confirms or changes it. The profile photo
  // (Google or uploaded) is never sent here.
  const estimateBodyType = async (photoDataUrl: string | undefined) => {
    const payload = bodyPhotoPayload(photoDataUrl);
    if (!payload) return;
    const seq = ++estimateSeq.current;
    setEstimatingBodyType(true);
    setAiEstimatedBodyType(false);
    setBodyEstimateFailed(false);
    try {
      const res = await authedFetch('/api/estimate-body-type', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(40000),
      });
      if (seq !== estimateSeq.current) return; // a newer photo superseded this
      if (!res.ok) { setBodyEstimateFailed(true); return; }
      const data = await res.json();
      const t = parseBodyTypeEstimate(data);
      const analysis = parseBodyAnalysis(data);
      if (t) {
        setProfile((p) => ({ ...p, bodyType: t, ...(analysis ? { bodyAnalysis: analysis } : {}) }));
        setAiEstimatedBodyType(true);
      } else {
        setBodyEstimateFailed(true);
      }
    } catch {
      if (seq === estimateSeq.current) setBodyEstimateFailed(true);
    } finally {
      if (seq === estimateSeq.current) setEstimatingBodyType(false);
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
      setEstimatingBodyType(false);
      setAiEstimatedBodyType(false);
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
      if (session.photoUrl) setGooglePhoto(session.photoUrl);
      setProfile((p) => ({
        ...p,
        name: session.name,
        photoUrl: p.photoUrl ?? session.photoUrl,
      }));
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

  const handleGenerate = useCallback(async () => {
    // Adults-only hard stop — no plan is generated or submitted under 18,
    // even if step state was somehow advanced past step 1.
    if (!isAdultAge(profile.age)) {
      setSaveError('Zaiq is for adults aged 18 and over, so we can\'t create a plan.');
      setStep(1);
      return;
    }
    setGenerating(true);
    setSaveError('');
    try {
      const fullProfile = {
        ...profile,
        // Untouched healthy-addition cards keep their sensible defaults;
        // anything the user toggled is already materialised on profile.
        healthyAdditions: profile.healthyAdditions
          ?? (profile.goal ? defaultHealthyAdditionIds(profile as UserProfile) : []),
        waterGlassesPerDay: profile.waterGlassesPerDay ?? 6,
      } as UserProfile;
      // Reminder preference also lives locally so the dashboard can
      // honour it; reset clears zaiq_ keys.
      try {
        if (fullProfile.waterReminder?.enabled) {
          localStorage.setItem('zaiq_water_reminder', JSON.stringify(fullProfile.waterReminder));
        }
      } catch { /* private mode — profile copy still saved */ }
      const calculations = computeAll(fullProfile);
      // The meal engine (all regional food databases) is heavy — load it
      // only now, so steps 1–4 stay light and fast on mobile.
      const { generateDietPlan } = await import('@/lib/ai-engine');
      const plan = await generateDietPlan(fullProfile, calculations, undefined, undefined, userId);
      await savePlan(userId, fullProfile, plan);
      router.push('/dashboard');
    } catch (err) {
      setGenerating(false);
      setSaveError(err instanceof Error ? err.message : 'Could not save your plan. Please try again.');
    }
  }, [profile, userId, router]);

  useEffect(() => {
    if (step === 6) handleGenerate();
  }, [step, handleGenerate]);

  // Reset scroll when the step changes — otherwise the new step's heading
  // can end up hidden under the sticky header.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [step]);

  // Range checks run on the typed values, not just HTML min/max —
  // typed input bypasses those. BMI only appears from real, in-range
  // height and weight.
  const inRange = (v: number | undefined, lo: number, hi: number) =>
    v != null && Number.isFinite(v) && v >= lo && v <= hi;
  const step1Errors: string[] = [
    ...(!profile.name?.trim() ? ['Add your name.'] : []),
    ...(!profile.gender ? ['Pick a gender — the calorie equations differ.'] : []),
    ...(profile.age != null && Number.isFinite(profile.age) && profile.age < MINIMUM_AGE
      ? ['Zaiq is for adults aged 18 and over.']
      : !inRange(profile.age, MINIMUM_AGE, 100) ? ['Date of birth needs to give an age between 18 and 100.'] : []),
    ...(!inRange(profile.heightCm, 120, 230) ? [heightUnit === 'ft' ? 'Height needs to be between 3\u203211\u2033 and 7\u20327\u2033.' : 'Height needs to be between 120 and 230 cm.'] : []),
    ...(!inRange(profile.weightKg, 30, 300) ? [weightUnit === 'lb' ? 'Weight needs to be between 66 and 661 lb.' : 'Weight needs to be between 30 and 300 kg.'] : []),
    ...(profile.targetWeightKg != null && !inRange(profile.targetWeightKg, 30, 300)
      ? [weightUnit === 'lb' ? 'Target weight needs to be between 66 and 661 lb, or left blank.' : 'Target weight needs to be between 30 and 300 kg, or left blank.'] : []),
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
        title: 'Let’s talk about this target',
        body: `At ${targetWeightKg} kg and ${heightCm} cm, your BMI would be ${targetBmi.toFixed(1)} — below the healthy range of 18.5–24.9. Under 18.5 is classed as underweight, which is linked to nutrient deficiencies, loss of muscle and bone density, weakened immunity and hormonal disruption — and chasing it with a steep deficit can do real harm.`,
        suggestion: `For your height, a healthy weight sits around ${lowKg}–${highKg} kg.`,
        foot: 'If you have a medical reason for this target, please work with a doctor or dietitian. Your plan will still be paced safely.',
      };
    }
    const changeKg = Math.abs(weightKg - targetWeightKg);
    if ((changeKg / weightKg) * 100 >= 25 && changeKg >= 15) {
      const weeks = Math.ceil(changeKg / 0.5);
      const losing = targetWeightKg < weightKg;
      return {
        level: 'caution' as const,
        title: 'A big journey — let’s pace it right',
        body: `${changeKg} kg is a major ${losing ? 'weight loss' : 'weight gain'}. At a safe rate of about 0.5 kg per week, that’s roughly a ${weeks}-week path.`,
        suggestion: `Your plan paces it so you ${losing ? 'lose fat, not muscle' : 'gain lean mass, not just weight'} — and keep the result.`,
        foot: null as string | null,
      };
    }
    return null;
  })();

  const stepErrors = (): string[] => {
    if (step === 1) return step1Errors;
    if (step === 2) return profile.goal ? [] : ['Pick the goal your plan should be built around.'];
    if (step === 3) return profile.activityLevel ? [] : ['Pick the activity level closest to your week.'];
    return [];
  };
  const canProceed = (): boolean => stepErrors().length === 0;
  const goNext = () => {
    if (!canProceed()) { setShowErrors(true); return; }
    setShowErrors(false);
    setStep((s) => s + 1);
  };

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
            Six short steps. Your food, your body, your rules —
            the plan bends around you, never the other way.
          </p>
          <button type="button" className="btn-primary onboard-intro-begin"
            onClick={() => setShowIntro(false)} autoFocus>
            Begin
          </button>
          <p className="onboard-intro-note">
            Photo optional and never analysed. Skip anything you like.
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
        <div style={{ maxWidth: 760, margin: '0 auto', padding: '1rem 1rem 0.9rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem', marginBottom: '0.8rem' }}>
            {STEPS.map((s, i) => (
              <div key={s.id} style={{ display: 'flex', alignItems: 'center' }}>
                <div
                  className={`step-dot ${step > s.id ? 'step-dot-done' : step === s.id ? 'step-dot-active' : 'step-dot-pending'}`}
                  title={s.label}
                >
                  {step > s.id ? <CheckIcon size={15} /> : <s.icon size={15} />}
                </div>
                {i < STEPS.length - 1 && (
                  <div style={{
                    height: 2, width: 'clamp(12px, 6vw, 36px)', borderRadius: 1, margin: '0 0.2rem',
                    background: step > s.id ? 'var(--color-accent)' : 'var(--color-border)',
                    transition: 'background 300ms ease',
                  }} />
                )}
              </div>
            ))}
          </div>
          <button type="button" className="onboard-identity" onClick={() => setStep(1)}
            aria-label="Your profile photo and name — back to step 1 to edit">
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
              <small>Profile photo is optional — never analysed</small>
            </span>
          </button>
          <div className="progress-bar-track">
            <div className="progress-bar-fill" style={{ width: `${((step - 1) / (STEPS.length - 1)) * 100}%` }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.45rem' }}>
            <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>Step {step} of {STEPS.length}</span>
            <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-accent)', fontWeight: 700 }}>{STEPS[step - 1]?.label}</span>
          </div>
        </div>
      </header>

      {/* ── Main ───────────────────────────────────────────── */}
      <main style={{ maxWidth: 700, margin: '0 auto', padding: '2.5rem 1.5rem 4rem', position: 'relative', zIndex: 1 }}>

        {step === 1 && (
          <div className="fade-in-up" key="s1">
            <h2 style={{ fontSize: 'var(--fs-title)', marginBottom: 'var(--sp-1)' }}>Tell us about yourself</h2>
            <p style={{ color: 'var(--color-muted)', marginBottom: '1.75rem', fontSize: 'var(--fs-body)' }}>
              Used to calculate your precise calorie and nutrition needs.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
              <div>
                <label className="input-label" htmlFor="profile-name">Full name</label>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  <input id="profile-name" className="input-field" placeholder="Your name" style={{ marginBottom: 0, flex: 1 }}
                    value={profile.name || ''} onChange={(e) => update('name', e.target.value)} />
                  <MicButton value={profile.name || ''} onValue={(t) => update('name', t)} label="Dictate your name" />
                </div>
              </div>

              <div>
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
                <div className="body-field dob-field">
                  <div className="body-field-head">
                    <label className="input-label" style={{ marginBottom: 0 }}>🎂 Date of birth</label>
                    {profile.age != null && Number.isFinite(profile.age) && (
                      <span className="dob-age-pill">{profile.age} yrs young</span>
                    )}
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
                <div className="body-field">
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
                <div className="body-field">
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
                <div className="body-field">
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

              {profile.age != null && Number.isFinite(profile.age) && profile.age < MINIMUM_AGE && (
                <div role="alert" className="glass-card" style={{
                  padding: '1rem 1.2rem', borderLeft: '4px solid #dc2626',
                  fontSize: 'var(--fs-caption)', lineHeight: 1.65,
                }}>
                  <strong>Zaiq is for adults aged 18 and over.</strong>{' '}
                  Calorie targets here are adult equations, so we can&apos;t create a plan
                  for anyone under 18 — and nothing you entered is submitted. If
                  you&apos;re under 18, please talk to a doctor or dietitian about
                  nutrition guidance that fits your age.
                </div>
              )}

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
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.35rem', fontSize: 'var(--fs-caption)', color: 'var(--color-faint)' }}>
                    <span>Underweight</span><span>Healthy</span><span>Overweight</span><span>Obese</span>
                  </div>
                </div>
              )}

              <div>
                <span className="input-label" style={{ marginBottom: '0.6rem', display: 'block' }}>
                  Profile photo
                </span>
                <PhotoUpload value={profile.photoUrl} onChange={(v) => update('photoUrl', v)} />
                <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', marginTop: 'var(--sp-1)', lineHeight: 1.5 }}>
                  {googlePhoto && profile.photoUrl === googlePhoto
                    ? 'This is your Google profile photo — replace or remove it anytime. '
                    : ''}
                  Your profile photo is only shown in the app. It is never analysed.
                </p>
              </div>

              <div>
                <span className="input-label" style={{ marginBottom: '0.6rem', display: 'block' }}>
                  Body photo <span style={{ color: 'var(--color-faint)', fontWeight: 500 }}>(optional, separate from your profile photo)</span>
                </span>
                <PhotoUpload variant="body" value={bodyPhoto} onChange={handleBodyPhoto} />
                <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', marginTop: 'var(--sp-1)', lineHeight: 1.5 }}>
                  A full-figure photo helps the AI estimate your body type and pre-select
                  the closest figure below — you confirm or change it. It&apos;s an estimate,
                  not a measurement. The photo is analysed once and discarded; it is never
                  stored in your profile or the cloud, only the body type you confirm is saved.
                  Skip it and pick a figure yourself if you prefer.
                </p>
                {bodyEstimateFailed && !estimatingBodyType && (
                  <p style={{ fontSize: 'var(--fs-caption)', color: '#d97706', marginTop: 'var(--sp-1)', lineHeight: 1.5 }}>
                    We couldn&apos;t estimate from that photo — no problem, just pick the
                    closest figure below yourself.
                  </p>
                )}
              </div>

              {profile.bodyAnalysis && !estimatingBodyType && (
                <div style={{ background: 'var(--color-surface2)', borderRadius: '0.8rem', padding: '0.9rem 1rem', fontSize: 'var(--fs-caption)', lineHeight: 1.6 }}>
                  <div style={{ fontWeight: 700, marginBottom: '0.35rem' }}>Body analysis from your photo</div>
                  {profile.bodyAnalysis.summary && <p style={{ margin: '0 0 0.5rem' }}>{profile.bodyAnalysis.summary}</p>}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.3rem 1rem' }}>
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
                  Which figure is closest to your body type?
                </span>
                <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', marginBottom: 'var(--sp-1)', lineHeight: 1.6 }}>
                  This refines your calorie math — the figure maps to an estimated body-fat percentage,
                  which tunes your BMR beyond height and weight alone.
                  {estimatingBodyType && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', marginLeft: '0.5rem', color: 'var(--color-accent)', fontWeight: 600 }}>
                      <span className="spinner" style={{ width: 12, height: 12, borderWidth: 2 }} />
                      Analyzing your body photo…
                    </span>
                  )}
                  {!estimatingBodyType && aiEstimatedBodyType && (
                    <span style={{ display: 'block', marginTop: '0.4rem', color: 'var(--color-accent)', fontWeight: 600 }}>
                      AI estimate from your body photo — confirm it or pick a different figure.
                    </span>
                  )}
                </p>
                <BodyTypePicker value={profile.bodyType} gender={profile.gender} onChange={(v) => { setAiEstimatedBodyType(false); update('bodyType', v); }} />
              </div>

              <div>
                <span className="input-label" style={{ marginBottom: '0.35rem', display: 'block' }}>
                  How is your metabolism?
                </span>
                <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', marginBottom: 'var(--sp-1)', lineHeight: 1.6 }}>
                  Pick the one that sounds most like you — for example, do you eat very little and stay
                  the same, or could you eat a feast and still not gain? Your answer nudges your daily
                  calorie target up or down.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {METABOLISM_OPTIONS.map((m) => (
                    <button key={m.value} type="button"
                      className={`option-card ${profile.metabolism === m.value ? 'selected' : ''}`}
                      onClick={() => update('metabolism', m.value)}
                      style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.2rem' }}>
                      <span style={{ fontWeight: 700, fontSize: 'var(--fs-caption)' }}>{m.label}</span>
                      <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.5 }}>{m.desc}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="fade-in-up" key="s2">
            <h2 style={{ fontSize: 'var(--fs-title)', marginBottom: 'var(--sp-1)' }}>What's your main goal?</h2>
            <p style={{ color: 'var(--color-muted)', marginBottom: '1.75rem', fontSize: 'var(--fs-body)' }}>
              Your entire plan is built around this objective.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem', marginBottom: '1.75rem' }}>
              {GOALS.map((g) => (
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

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.9rem' }}>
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
          <div className="fade-in-up" key="s4">
            <h2 style={{ fontSize: 'var(--fs-title)', marginBottom: 'var(--sp-1)' }}>Preferences & location</h2>
            <p style={{ color: 'var(--color-muted)', marginBottom: '1.75rem', fontSize: 'var(--fs-body)' }}>
              We'll shape meals around your budget, taste and what's available near you.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.4rem' }}>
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
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.6rem' }}>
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
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.6rem' }}>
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

              <div>
                <span className="input-label" style={{ marginBottom: '0.6rem', display: 'block' }}>
                  What you usually eat <span style={{ color: 'var(--color-faint)', fontWeight: 500 }}>— keep, discard, edit or add cards; your plan is built around the kept ones</span>
                </span>
                <UsualMealCards
                  cards={profile.usualMeals ?? []}
                  location={profile.location || ''}
                  onChange={(cards) => setProfile((p) => ({ ...p, usualMeals: cards, ...usualMealsToLegacy(cards) }))}
                />
              </div>

              <ChipTagInput
                label="Foods you love"
                hint="tap × to remove"
                value={profile.favoriteFoods || ''}
                onChange={(v) => update('favoriteFoods', v)}
                placeholder="e.g. paneer"
              />

              <div>
                <label className="input-label" htmlFor="habit-cuisine" style={{ marginBottom: '0.5rem', display: 'block' }}>Favourite cuisines <span style={{ fontWeight: 400, opacity: 0.7 }}>(pick as many as you like)</span></label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginBottom: '0.6rem' }}>
                  {CUISINE_CHIPS.map((c) => {
                    const chosen = (profile.favoriteCuisine || '').split(',').map((x) => x.trim()).filter(Boolean);
                    const on = chosen.includes(c);
                    return (
                      <button key={c} type="button" aria-pressed={on}
                        className={`chip ${on ? 'chip-selected' : ''}`}
                        onClick={() => update('favoriteCuisine', (on ? chosen.filter((x) => x !== c) : [...chosen, c]).join(', '))}>
                        {c}
                      </button>
                    );
                  })}
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  <input id="habit-cuisine" className="input-field" style={{ marginBottom: 0, flex: 1 }}
                    value={profile.favoriteCuisine || ''} onChange={(e) => update('favoriteCuisine', e.target.value)}
                    placeholder="Or type your own, comma-separated" maxLength={120} />
                  <MicButton value={profile.favoriteCuisine || ''} onValue={(t) => update('favoriteCuisine', t)} label="Dictate your favourite cuisines" />
                </div>
              </div>

              <ChipSelectWithOther
                label="Diet preference"
                options={DIETARY_OPTIONS}
                values={profile.dietaryRestrictions || []}
                onToggle={(v) => toggleArray('dietaryRestrictions', v)}
                placeholder="e.g. Jain, pescatarian…"
              />

              <ChipTagInput
                label="Foods you avoid"
                hint="never in your plan, even if a card mentions them"
                value={profile.foodsToAvoid || ''}
                onChange={(v) => update('foodsToAvoid', v)}
                placeholder="e.g. mushroom"
              />

              <ChipSelectWithOther
                label="Food allergies"
                options={ALLERGY_OPTIONS}
                values={profile.allergies || []}
                onToggle={(v) => toggleArray('allergies', v)}
                placeholder="e.g. sesame, mustard…"
              />

              <ReligionQuestion
                value={profile.religion}
                onChange={(r) => update('religion', r)}
              />

              <HealthyAdditions
                profile={profile}
                onChange={(ids) => update('healthyAdditions', ids)}
              />

              <WaterIntake
                profile={profile}
                onChange={(patch) => setProfile((p) => ({ ...p, ...patch }))}
              />
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="fade-in-up" key="s5">
            <h2 style={{ fontSize: 'var(--fs-title)', marginBottom: 'var(--sp-1)' }}>Health, if you want to share it</h2>
            <p style={{ color: 'var(--color-muted)', marginBottom: '1.75rem', fontSize: 'var(--fs-body)' }}>
              Optional — skip anything. It only helps Zaiq encourage the
              right foods and limit the wrong ones for you.
            </p>
            <MedicalHealth
              value={profile}
              onChange={(patch) => setProfile((p) => ({ ...p, ...patch }))}
            />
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
              {profile.name ? `Building ${profile.name.split(' ')[0]}'s personalized plan` : 'Building your personalized plan'}
            </h2>
            <p style={{ color: 'var(--color-muted)', marginBottom: '2.25rem', fontSize: 'var(--fs-body)' }}>
              Analyzing your profile and crafting your 7-day meal plan.
            </p>

            <div style={{ margin: '0 auto 1.25rem', width: 34, height: 34 }}>
              <LoaderRing size={34} />
            </div>
            {generating && <div style={{ marginTop: '1rem', fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>Putting your week together…</div>}
            {saveError && (
              <div className="error-box" style={{ maxWidth: 380, margin: '1.5rem auto 0', textAlign: 'left' }}>
                {saveError}
                <div style={{ marginTop: '0.75rem' }}>
                  <button className="btn-secondary" onClick={handleGenerate} style={{ padding: '0.6rem 1.2rem' }}>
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
              <strong>Almost there:</strong>
              <ul style={{ margin: '0.35rem 0 0', paddingLeft: '1.1rem' }}>
                {stepErrors().map((e) => <li key={e}>{e}</li>)}
              </ul>
            </div>
          </div>
        )}

        {/* ── Nav ──────────────────────────────────────────── */}
        {step < 6 && (
          <div style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            marginTop: '2.25rem', paddingTop: '1.4rem',
            borderTop: '1px solid var(--color-border)',
          }}>
            <button type="button" className="btn-secondary" id="onboarding-back"
              onClick={() => { setShowErrors(false); if (step > 1) setStep((s) => s - 1); else router.push('/'); }}
              style={{ padding: '0.7rem 1.4rem' }}>
              <ArrowLeftIcon size={16} /> {step === 1 ? 'Home' : 'Back'}
            </button>
            <button type="button" className="btn-primary" id="onboarding-next"
              onClick={goNext} aria-disabled={!canProceed()}
              style={{ padding: '0.7rem 1.6rem' }}>
              {step === 5 ? <><SparklesIcon size={16} /> Generate my plan</> : <>Continue <ArrowRightIcon size={16} /></>}
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
