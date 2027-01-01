'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { getSession, getLatestPlan, signOut, getDailyLog, saveDailyLog, getDailyLogsRange, DailyLog, resetAllData, updatePlan, updatePlanProfile } from '@/lib/storage';
import { authedFetch } from '@/lib/api-client';
import { computeAll, calculateMacros, effectiveAge } from '@/lib/calculations';
import type { UserProfile } from '@/lib/calculations';
import type { SavedPlan, ExtraMeal, ExerciseEntry } from '@/lib/storage';
import type { Meal } from '@/lib/ai-engine';
import { getMealAlternatives, generateDietPlan, mealWhy, detectRegion, type MealType } from '@/lib/ai-engine';
import { portionGuide, type AdjustedPortion } from '@/lib/portions';
import { CoachPresence, ProgressRings, PortionVisualizer } from '@/components/AliveUI';
import { coachMorningLine } from '@/lib/coach-presence';
import {
  usualPlanOptions, inventoryMealOptions, ownSuggestionMeal,
  type MealChangeOption,
} from '@/lib/usual-meals';
import type { UsualMealSlot } from '@/lib/calculations';
import { checkAdaptation, type AdaptationCheck } from '@/lib/adaptive';
import { buildWeeklyReview } from '@/lib/weekly-review';
import { type FestivalFood } from '@/lib/festivals';
import type { TasteProfile } from '@/lib/taste';
import { buildTasteConstraints, hasTasteSignal, recordSwap } from '@/lib/taste';
import { FoodIcon, stripLeadingEmoji } from '@/components/FoodIcon';
import { WaterUnitToggle, useWaterUnit } from '@/components/WaterUnit';
import { formatWater, litersToGlasses } from '@/lib/water';
import MiniCalendar from '@/components/MiniCalendar';
import MoodCalendar from '@/components/MoodCalendar';
import { LoadingScreen } from '@/components/ZaiqLoader';
import { SignInHandoffLoader, isSignInHandoff, clearSignInHandoff } from '@/components/SignInHandoffLoader';
import { WeeklyReport } from '@/components/WeeklyReport';
import { DashboardShell } from '@/components/DashboardShell';
import { HealthStatsCard } from '@/components/HealthStatsCard';
import { CountUp } from '@/components/CalorieGauge';
import { DashboardShowcase } from '@/components/DashboardShowcase';
import { withMoodPart, type MoodPart, type MoodScore } from '@/lib/mood';
import {
  RELIGIONS, upcomingOccasions, occasionToConfirm, confirmPrompt,
  occasionGuidance, type Occasion, type OccasionResponse,
} from '@/lib/occasions';
import { requestCoarseLocation, solarTimes, deviceTimezone } from '@/lib/local-time';
import { ensureMicPermission, MIC_DENIED_GUIDANCE } from '@/lib/mic-permission';
import { appendSession, buildDataExport, exportRangeStart, parseUserAgent, type SessionRecord } from '@/lib/account-data';
import { MicButton } from '@/components/VoiceInput';
import { MealHero } from '@/components/MealHero';
import { appendLoggedMeal } from '@/lib/meal-hero';
import RecipeModal, { prefetchRecipe } from '@/components/RecipeModal';
import { FoodCapture } from '@/components/FoodCapture';
import { MedicalHealth, type MedicalValue } from '@/components/MedicalHealth';
import { PhotoUpload } from '@/components/PhotoUpload';
import { profileCompletion, withProfileCompletion, canPersonalize } from '@/lib/profile-completion';
import { slotNow, barcodePortion, rotateToSlot, type MealSlot } from '@/lib/meal-hero';
import { BodyEnergyFlow } from '@/components/BodyEnergyFlow';
import { InventoryTab } from '@/components/InventoryTab';
import { FestivalMode, type FestivalModeValue } from '@/components/FestivalMode';
import { MacroDonutPlaceholder, type MacroDatum } from '@/components/MacroDonut';
// HealthAgentChat pulls in react-markdown (heavy) but isn't visible until the
// user opens it — load it after the main page so first paint stays fast.
const HealthAgentChat = dynamic(
  () => import('@/components/HealthAgentChat').then((m) => m.HealthAgentChat),
  { ssr: false },
);
// Recharts is heavy — load it lazily so it never blocks the initial dashboard
// render. The memoized donut only re-renders when its data actually changes.
const MacroDonut = dynamic(
  () => import('@/components/MacroDonut').then((m) => m.MacroDonut),
  { ssr: false, loading: () => <MacroDonutPlaceholder /> },
);
import { ChatErrorBoundary } from '@/components/ChatErrorBoundary';
const BarcodeScanner = dynamic(() => import('@/components/BarcodeScanner'), { ssr: false });
import {
  DashboardIcon, UtensilsIcon, ClipboardIcon, CartIcon,
  BulbIcon, DumbbellIcon, CoffeeIcon, AppleIcon,
  SunIcon, MoonIcon, CookieIcon, ChevronDownIcon, CheckIcon,
  LogoutIcon, RefreshIcon, LaughIcon, SmileIcon, MehIcon, FrownIcon,
  FlameIcon, TrashIcon, PlusIcon, BarcodeIcon, CameraIcon, ActivityIcon, TargetIcon, PartyIcon,
  SmartphoneIcon, TabletIcon, MonitorIcon, GlobeIcon,
} from '@/components/icons';

// ── Estimate caches: avoid repeat AI calls for the same text ──────
const ESTIMATE_CACHE_LIMIT = 50;
function readEstimateCache(key: string): Record<string, any> {
  try {
    return JSON.parse(localStorage.getItem(key) || '{}');
  } catch {
    return {};
  }
}
function writeEstimateCache(key: string, text: string, value: unknown) {
  try {
    const cache = readEstimateCache(key);
    cache[text.trim().toLowerCase()] = value;
    const keys = Object.keys(cache);
    for (const k of keys.slice(0, Math.max(0, keys.length - ESTIMATE_CACHE_LIMIT))) delete cache[k];
    localStorage.setItem(key, JSON.stringify(cache));
  } catch {
    // best-effort only
  }
}

const GOAL_LABELS: Record<string, string> = {
  lose_weight: 'Weight Loss', gain_weight: 'Muscle Gain', maintain: 'Maintenance',
  improve_health: 'Health', athletic: 'Athletic Performance',
};
const MACRO_COLORS = { protein: '#2f6b4f', carbs: '#c79a2a', fat: '#d0864f' };

const MEAL_META = [
  { key: 'breakfast', label: 'Breakfast', time: '7:00 – 9:00 AM', icon: CoffeeIcon },
  { key: 'morningSnack', label: 'Morning snack', time: '10:30 – 11:00 AM', icon: AppleIcon },
  { key: 'lunch', label: 'Lunch', time: '12:30 – 2:00 PM', icon: SunIcon },
  { key: 'afternoonSnack', label: 'Afternoon snack', time: '4:00 – 5:00 PM', icon: CookieIcon },
  { key: 'dinner', label: 'Dinner', time: '7:00 – 8:30 PM', icon: MoonIcon },
] as const;

// Wispr Flow model: Home first (login always lands here), then
// grouped Plans and Insights in the left sidebar / mobile dock.
const TABS = [
  { id: 'home', label: 'Home', icon: DashboardIcon, group: undefined, dock: true },
  { id: 'meals', label: 'Your Meal', icon: UtensilsIcon, group: 'Plans', dock: true },
  { id: 'tracker', label: 'Daily Tracker', icon: ClipboardIcon, group: 'Plans', dock: true },
  { id: 'inventory', label: 'Inventory', icon: CartIcon, group: 'Plans' },
  { id: 'mood', label: 'Mood tracker', icon: SmileIcon, group: 'Menu' },
  { id: 'insights', label: 'Tracking days', icon: ActivityIcon, group: 'Menu' },
  { id: 'wrapped', label: 'Monthly Wrapped', icon: PartyIcon, group: 'Menu' },
  { id: 'science', label: 'Science', icon: BulbIcon, group: 'Menu' },
  { id: 'festival', label: 'Festival mode', icon: PartyIcon, group: 'Menu' },
  { id: 'accounts', label: 'Profile', icon: TargetIcon, group: 'Menu', dock: true },
] as const;

const SLOT_OF: Record<string, UsualMealSlot> = {
  breakfast: 'breakfast', morningSnack: 'snack', lunch: 'lunch',
  afternoonSnack: 'snack', dinner: 'dinner',
};

const MOODS = [
  { v: 'great', label: 'Great', icon: LaughIcon },
  { v: 'good', label: 'Good', icon: SmileIcon },
  { v: 'okay', label: 'Okay', icon: MehIcon },
  { v: 'bad', label: 'Rough', icon: FrownIcon },
] as const;

function getTodayString() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function DashboardPage() {
  const [waterUnit] = useWaterUnit();
  const router = useRouter();
  const [savedPlan, setSavedPlan] = useState<SavedPlan | null>(null);
  const [activeDay, setActiveDay] = useState((new Date().getDay() + 6) % 7);
  const [activeTab, setActiveTab] = useState<'home' | 'meals' | 'tracker' | 'inventory' | 'mood' | 'insights' | 'wrapped' | 'science' | 'festival' | 'accounts'>('home');
  const [userName, setUserName] = useState('');
  const [loading, setLoading] = useState(true);
  const [dailyLog, setDailyLog] = useState<DailyLog | null>(null);
  const [draftLog, setDraftLog] = useState<DailyLog | null>(null);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [settingsNote, setSettingsNote] = useState('');
  const [extraText, setExtraText] = useState('');
  const [extraBusy, setExtraBusy] = useState(false);
  const [photoStatus, setPhotoStatus] = useState<string | null>(null);
  const [extraError, setExtraError] = useState<string | null>(null);
  const [exerciseText, setExerciseText] = useState('');
  const [exerciseBusy, setExerciseBusy] = useState(false);
  const [exerciseError, setExerciseError] = useState<string | null>(null);
  // Barcode scan: point the camera at a pack, get real label nutrition.
  const [scanOpen, setScanOpen] = useState(false);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [scanned, setScanned] = useState<{ name: string; per100g: { kcal: number; proteinG: number; carbsG: number; fatG: number }; servingG: number | null; sourceUrl?: string } | null>(null);
  const [scanGrams, setScanGrams] = useState('');
  const [scanBusy, setScanBusy] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [learnBusy, setLearnBusy] = useState(false);
  const [shuffleBusy, setShuffleBusy] = useState(false);
  const [personalizeBusy, setPersonalizeBusy] = useState(false);
  const [personalizeNote, setPersonalizeNote] = useState('');
  const [learnings, setLearnings] = useState<string[] | null>(null);
  const [adaptation, setAdaptation] = useState<AdaptationCheck | null>(null);
  const adaptCheckedFor = useRef<string | null>(null);
  const [recentLogs, setRecentLogs] = useState<DailyLog[]>([]);
  const [monthLogs, setMonthLogs] = useState<DailyLog[]>([]);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [photoVerdict, setPhotoVerdict] = useState<{
    meal: { name: string; calories: number; proteinG: number; carbsG: number; fatG: number };
    verdict: 'yes' | 'okay' | 'skip';
    verdictWhy: string;
  } | null>(null);

  const newEntryId = (prefix: string) =>
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const [savedAt, setSavedAt] = useState('');
  const [todayStr] = useState(getTodayString());
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  const [showNewPlanConfirm, setShowNewPlanConfirm] = useState(false);
  const [shuffleError, setShuffleError] = useState('');
  const [recipeMeal, setRecipeMeal] = useState<Meal | null>(null);
  const [coachOpenSignal, setCoachOpenSignal] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const session = await getSession();
      if (!session) { router.replace('/auth'); return; }
      if (cancelled) return;
      setUserName(session.name);
      // Plan and today's log are independent — fetch in parallel instead of
      // two sequential roundtrips.
      const [plan, log] = await Promise.all([
        getLatestPlan(session.userId),
        getDailyLog(session.userId, todayStr),
      ]);
      if (!plan) { router.replace('/onboarding'); return; }
      if (cancelled) return;
      setSavedPlan(plan);
      setDailyLog(log);
      setDraftLog(log);
      clearSignInHandoff();
      // Security log: one login record per browser session.
      try {
        if (!sessionStorage.getItem('zaiq_session_logged')) {
          sessionStorage.setItem('zaiq_session_logged', '1');
          const res = await authedFetch('/api/session-log', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              event: 'login',
              coarsePlace: plan.profile.coarseLocation
                ? `${plan.profile.coarseLocation.lat}, ${plan.profile.coarseLocation.lng}`
                : undefined,
            }),
          });
          if (res.ok) {
            const { record } = (await res.json()) as { record: SessionRecord };
            const updatedProfile = {
              ...plan.profile,
              sessionLog: appendSession(plan.profile.sessionLog, record),
            };
            setSavedPlan({ ...plan, profile: updatedProfile });
            await updatePlanProfile(plan.id, updatedProfile);
          }
        }
      } catch { /* security log is best-effort, never blocks the dashboard */ }
      if (!cancelled) setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [router, todayStr]);

  // Tracker edits go to a draft; the explicit Save button persists them.
  const updateDraft = (updates: Partial<DailyLog>) => {
    setDraftLog((d) => (d ? { ...d, ...updates } : d));
    setSaveState('idle');
  };

  const toggleMealDraft = (index: number) => {
    setDraftLog((d) => {
      if (!d) return d;
      const meals = [...d.mealsCompleted];
      meals[index] = !meals[index];
      return { ...d, mealsCompleted: meals };
    });
    setSaveState('idle');
  };

  // Home meal plan: one tap logs it and calories count themselves.
  const logPlannedMeal = async (index: number) => {
    if (!draftLog || !savedPlan) return;
    const meals = [...draftLog.mealsCompleted];
    meals[index] = !meals[index];
    const updated = { ...draftLog, mealsCompleted: meals };
    setDraftLog(updated);
    setDailyLog(updated);
    try { await saveDailyLog(savedPlan.userId, updated); } catch { setSaveState('error'); }
  };

  const hasUnsaved = !!draftLog && !!dailyLog && JSON.stringify(draftLog) !== JSON.stringify(dailyLog);

  const handleSaveProgress = async () => {
    if (!draftLog || !savedPlan || saveState === 'saving') return;
    setSaveState('saving');
    try {
      // Snapshot intake + burn so trends/adaptation don't depend on the plan staying unchanged.
      const dayPlan = savedPlan.plan.weeklyPlan[activeDay];
      const planMeals = dayPlan
        ? [dayPlan.breakfast, dayPlan.morningSnack, dayPlan.lunch, dayPlan.afternoonSnack, dayPlan.dinner]
        : [];
      const intakeKcal =
        planMeals.reduce((a, m, i) => a + (draftLog.mealsCompleted[i] && m ? m.calories : 0), 0) +
        (draftLog.extraMeals || []).reduce((a, m) => a + m.calories, 0);
      const burnedKcal = (draftLog.exercises || []).reduce((a, e) => a + e.caloriesBurned, 0);
      const toSave = { ...draftLog, intakeKcal, burnedKcal };
      await saveDailyLog(savedPlan.userId, toSave);
      setDailyLog(toSave);
      setDraftLog(toSave);
      setSaveState('saved');
      setSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      // Back home after saving — the day is done.
      setTimeout(() => setActiveTab('home'), 900);
    } catch (e) {
      console.error('Failed to save daily log:', e);
      setSaveState('error');
    }
  };

  // Mood check-in: one tap, saved immediately (no Save button hunt).
  const handleMoodCheckIn = async (part: MoodPart, score: MoodScore) => {
    if (!draftLog || !savedPlan) return;
    const updated = withMoodPart(draftLog, part, score);
    setDraftLog(updated);
    setDailyLog((d) => (d ? withMoodPart(d, part, score) : d));
    try {
      await saveDailyLog(savedPlan.userId, updated);
      setDailyLog(updated);
    } catch (e) {
      console.error('Failed to save mood check-in:', e);
      setSaveState('error');
    }
  };

  // Free-text meal logging: estimate nutrition via AI, add to the draft day log.
  const addExtraMealEntry = (
    m: { name: string; calories: number; proteinG: number; carbsG: number; fatG: number },
    provider: string,
    text: string,
    source?: string,
  ) => {
    const entry: ExtraMeal = {
      id: newEntryId('em'),
      name: m.name,
      text,
      calories: m.calories,
      proteinG: m.proteinG,
      carbsG: m.carbsG,
      fatG: m.fatG,
      source: 'text',
      // A mixed database estimate is NOT an offline fallback — the AI was
      // never needed. Only the local table (source 'offline') gets the
      // offline badge.
      ...(provider === 'offline' && source === 'database' ? { dbEstimate: true } : {}),
      ...(provider === 'offline' && source !== 'database' ? { offline: true } : {}),
      ...(provider === 'food-db' ? { verified: true } : {}),
    };
    setDraftLog((d) => (d ? { ...d, extraMeals: [...(d.extraMeals || []), entry] } : d));
    setSaveState('idle');
  };

  const handleEstimateMeal = async () => {
    const text = extraText.trim();
    if (!text || extraBusy || !savedPlan) return;
    // Serve repeat descriptions from the on-device cache — no API call.
    const cached = readEstimateCache('dpa_meal_estimate_cache')[text.toLowerCase()] as
      | { meal: { name: string; calories: number; proteinG: number; carbsG: number; fatG: number }; provider: string; source?: string }
      | undefined;
    if (cached?.meal) {
      addExtraMealEntry(cached.meal, cached.provider, text, cached.source);
      setExtraText('');
      return;
    }
    setExtraBusy(true);
    setExtraError(null);
    try {
      const res = await authedFetch('/api/parse-meal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          restrictions: savedPlan.profile.dietaryRestrictions,
          region: savedPlan.plan.region,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Could not estimate this meal');
      const m = data.meal as { name: string; calories: number; proteinG: number; carbsG: number; fatG: number };
      writeEstimateCache('dpa_meal_estimate_cache', text, { meal: m, provider: data.provider, source: data.source });
      addExtraMealEntry(m, data.provider, text, data.source);
      setExtraText('');
    } catch (e) {
      setExtraError(e instanceof Error ? e.message : 'Could not estimate this meal');
    } finally {
      setExtraBusy(false);
    }
  };

  const removeExtraMeal = (id: string) => {
    setDraftLog((d) => (d ? { ...d, extraMeals: (d.extraMeals || []).filter((m) => m.id !== id) } : d));
    setSaveState('idle');
  };

  // Photo meal logging: downscale client-side, estimate via vision, add to the draft log.
  const processPhotoFile = (file: File): Promise<{ base64: string; mimeType: string }> =>
    new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          // Keep photos small: 768px is plenty for food recognition, and the
          // smaller payload uploads faster and gets read faster by vision models.
          const maxDim = 768;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
          URL.revokeObjectURL(url);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
          resolve({ base64: dataUrl.slice(dataUrl.indexOf(',') + 1), mimeType: 'image/jpeg' });
        } catch (e) {
          URL.revokeObjectURL(url);
          reject(e);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Could not read that photo — try a JPG or PNG'));
      };
      img.src = url;
    });

  const handlePhotoMeal = async (file: File | undefined) => {
    if (!file || extraBusy || !savedPlan) return;
    setExtraBusy(true);
    setExtraError(null);
    setPhotoVerdict(null);
    const statusTimers: number[] = [];
    try {
      const { base64, mimeType } = await processPhotoFile(file);
      // Staged status text — a long silent spinner feels broken; narrate the wait.
      setPhotoStatus('Analyzing your meal…');
      statusTimers.push(
        window.setTimeout(() => setPhotoStatus('Still working — reading the details…'), 9000),
        window.setTimeout(() => setPhotoStatus('Almost there…'), 22000),
      );
      // Abort if the round-trip hangs — fail gracefully before the serverless
      // function itself gets killed, which would surface as a cryptic error.
      const analyzePhoto = async () => {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 55000);
        try {
          const res = await authedFetch('/api/parse-meal-photo', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              imageBase64: base64,
              mimeType,
              goal: savedPlan.profile.goal,
              remainingKcal: Math.max(0, dailyGoal - draftCalsConsumed),
              restrictions: savedPlan.profile.dietaryRestrictions,
            }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data?.error || 'Could not read this photo');
          return data;
        } finally {
          window.clearTimeout(timer);
        }
      };
      const isTimeout = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';
      const timeoutError = () => new Error('Photo analysis is taking too long — please try again');
      let data: Awaited<ReturnType<typeof analyzePhoto>>;
      try {
        data = await analyzePhoto();
      } catch (e) {
        if (isTimeout(e)) throw timeoutError();
        // One silent retry — vision providers blip under load; don't make the
        // user re-upload for a transient failure. (Timeouts don't retry.)
        await new Promise((r) => setTimeout(r, 2500));
        try {
          data = await analyzePhoto();
        } catch (e2) {
          throw isTimeout(e2) ? timeoutError() : e2;
        }
      }
      statusTimers.forEach((t) => window.clearTimeout(t));
      const m = data.meal as {
        name: string; calories: number; proteinG: number; carbsG: number; fatG: number;
        verdict: 'yes' | 'okay' | 'skip'; verdictWhy: string;
      };
      // Show the verdict first — the user decides whether to log it.
      setPhotoVerdict({ meal: m, verdict: m.verdict || 'okay', verdictWhy: m.verdictWhy || '' });
    } catch (e) {
      setExtraError(e instanceof Error ? e.message : 'Could not read this photo');
    } finally {
      statusTimers.forEach((t) => window.clearTimeout(t));
      setPhotoStatus(null);
      setExtraBusy(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const confirmPhotoMeal = () => {
    if (!photoVerdict) return;
    const m = photoVerdict.meal;
    const entry: ExtraMeal = {
      id: newEntryId('em'),
      name: m.name,
      text: 'Photo estimate',
      calories: m.calories,
      proteinG: m.proteinG,
      carbsG: m.carbsG,
      fatG: m.fatG,
      source: 'photo',
    };
    setDraftLog((d) => (d ? { ...d, extraMeals: [...(d.extraMeals || []), entry] } : d));
    setPhotoVerdict(null);
    setSaveState('idle');
  };

  // Exercise logging: estimate burn via AI, add to the draft day log.
  const addExerciseEntry = (
    e: { name: string; caloriesBurned: number; durationMin?: number },
    provider: string,
    text: string,
  ) => {
    const entry: ExerciseEntry = {
      id: newEntryId('ex'),
      name: e.name,
      description: text,
      caloriesBurned: e.caloriesBurned,
      ...(typeof e.durationMin === 'number' ? { durationMin: e.durationMin } : {}),
      ...(provider === 'offline' ? { offline: true } : {}),
    };
    setDraftLog((d) =>
      d ? { ...d, exercises: [...(d.exercises || []), entry], exerciseDone: true } : d,
    );
    setSaveState('idle');
  };

  const handleEstimateExercise = async () => {
    const text = exerciseText.trim();
    if (!text || exerciseBusy || !savedPlan) return;
    const cached = readEstimateCache('dpa_exercise_estimate_cache')[text.toLowerCase()] as
      | { exercise: { name: string; caloriesBurned: number; durationMin?: number }; provider: string }
      | undefined;
    if (cached?.exercise) {
      addExerciseEntry(cached.exercise, cached.provider, text);
      setExerciseText('');
      return;
    }
    setExerciseBusy(true);
    setExerciseError(null);
    try {
      const res = await authedFetch('/api/parse-exercise', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, weightKg: savedPlan.profile.weightKg }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Could not estimate this workout');
      const e = data.exercise as { name: string; caloriesBurned: number; durationMin?: number };
      writeEstimateCache('dpa_exercise_estimate_cache', text, { exercise: e, provider: data.provider });
      addExerciseEntry(e, data.provider, text);
      setExerciseText('');
    } catch (e) {
      setExerciseError(e instanceof Error ? e.message : 'Could not estimate this workout');
    } finally {
      setExerciseBusy(false);
    }
  };

  const removeExercise = (id: string) => {
    setDraftLog((d) => {
      if (!d) return d;
      const exercises = (d.exercises || []).filter((e) => e.id !== id);
      return { ...d, exercises, exerciseDone: exercises.length > 0 };
    });
    setSaveState('idle');
  };

  // Barcode scan: resolve the barcode against Open Food Facts, then let
  // the user log it with an amount. Real label data — no AI guessing.
  const handleBarcode = async (barcode: string) => {
    setScanOpen(false);
    setScanBusy(true);
    setScanError(null);
    setScanned(null);
    try {
      const res = await authedFetch(`/api/food-lookup?barcode=${encodeURIComponent(barcode)}`);
      const data = await res.json();
      const entry = (data?.results ?? [])[0] as
        | { name: string; per100g: { kcal: number; proteinG: number; carbsG: number; fatG: number }; serving?: { grams: number }; sourceUrl?: string }
        | undefined;
      if (!entry) {
        setScanError('No nutrition data found for that barcode in our food database. Photograph the wrapper front with the Camera button instead, type the digits again to check them, or log it manually below — no guessing from Zaiq.');
        return;
      }
      const servingG = entry.serving?.grams ?? null;
      setScanned({ name: entry.name, per100g: entry.per100g, servingG, sourceUrl: entry.sourceUrl });
      setScanGrams(servingG ? String(Math.round(servingG)) : '100');
    } catch {
      setScanError('Could not look up that barcode. Please try again.');
    } finally {
      setScanBusy(false);
    }
  };

  const logScannedFood = () => {
    if (!scanned) return;
    const portion = barcodePortion(scanned.per100g, parseFloat(scanGrams) || 0);
    const entry: ExtraMeal = {
      id: newEntryId('em'),
      name: scanned.name,
      text: `Barcode · ${portion.grams}g`,
      calories: portion.calories,
      proteinG: portion.proteinG,
      carbsG: portion.carbsG,
      fatG: portion.fatG,
      source: 'barcode',
      verified: true,
    };
    setDraftLog((d) => (d ? { ...d, extraMeals: [...(d.extraMeals || []), entry] } : d));
    setSaveState('idle');
    setScanned(null);
    setScanGrams('');
  };

  // Festival mode: adapt the plan to feasts and fasts.
  const activateFestival = async (mode: FestivalModeValue) => {
    if (!savedPlan) return;
    const updated = {
      ...savedPlan.plan,
      festivalMode: mode,
    };
    setSavedPlan({ ...savedPlan, plan: updated });
    try {
      await updatePlan(savedPlan.id, updated);
    } catch (e) {
      console.error('Failed to save festival mode:', e);
    }
  };

  const clearFestival = async () => {
    if (!savedPlan) return;
    const updated = { ...savedPlan.plan, festivalMode: undefined };
    setSavedPlan({ ...savedPlan, plan: updated });
    try {
      await updatePlan(savedPlan.id, updated);
    } catch (e) {
      console.error('Failed to clear festival mode:', e);
    }
  };

  const logFestivalFood = (food: FestivalFood) => {
    const entry: ExtraMeal = {
      id: newEntryId('em'),
      name: `${food.name} (${food.portion})`,
      text: 'Festival food',
      calories: food.calories,
      proteinG: food.proteinG,
      carbsG: 0,
      fatG: 0,
      source: 'text',
    };
    setDraftLog((d) => (d ? { ...d, extraMeals: [...(d.extraMeals || []), entry] } : d));
    setSaveState('idle');
  };

  // Taste learning: rebuild next week around what the user actually eats.
  const handleSmartWeek = async () => {
    if (!savedPlan || learnBusy) return;
    setLearnBusy(true);
    try {
      const taste = buildTasteConstraints({
        plan: savedPlan.plan,
        profile: savedPlan.profile,
        logs: recentLogs,
        dailyGoal,
        proteinTargetG: calcs.proteinG,
        waterTargetL: calcs.waterLiters,
      });
      const fresh = await generateDietPlan(
        savedPlan.profile,
        { ...baseCalcs, dailyCalorieGoal: dailyGoal },
        taste,
        undefined,
        savedPlan.userId,
      );
      const updated = {
        ...fresh,
        adaptiveTarget: savedPlan.plan.adaptiveTarget,
        festivalMode: savedPlan.plan.festivalMode,
        swapHistory: savedPlan.plan.swapHistory,
      };
      setSavedPlan({ ...savedPlan, plan: updated });
      await updatePlan(savedPlan.id, updated);
      setLearnings(taste.learnings.length ? taste.learnings : ['Not enough pattern yet — your current habits are already solid.']);
      setActiveTab('meals');
    } catch (e) {
      console.error('Smart week generation failed:', e);
    } finally {
      setLearnBusy(false);
    }
  };

  // Shuffle week: one tap for a fresh plan from the SAME saved inputs —
  // no re-entering onboarding. Each tap bumps the seed salt, so the plan
  // actually changes instead of rebuilding the deterministic one.
  const handleShuffleWeek = async () => {
    if (!savedPlan || shuffleBusy) return;
    setShuffleBusy(true);
    setShuffleError('');
    try {
      const salt = (savedPlan.plan.seedSalt || 0) + 1;
      const fresh = await generateDietPlan(
        savedPlan.profile,
        { ...baseCalcs, dailyCalorieGoal: dailyGoal },
        undefined,
        salt,
        savedPlan.userId,
      );
      const updated = {
        ...fresh,
        seedSalt: salt,
        adaptiveTarget: savedPlan.plan.adaptiveTarget,
        festivalMode: savedPlan.plan.festivalMode,
        swapHistory: savedPlan.plan.swapHistory,
      };
      setSavedPlan({ ...savedPlan, plan: updated });
      await updatePlan(savedPlan.id, updated);
      setActiveTab('meals');
    } catch (e) {
      console.error('Shuffle week failed:', e);
      // Never fail silently: a Shuffle that does nothing looks exactly like
      // a plan that never changes, and the user has no way to tell why.
      setShuffleError('Could not rebuild the week — check your connection and try again.');
    } finally {
      setShuffleBusy(false);
    }
  };

  const handleSignOut = async () => {
    try {
      const res = await authedFetch('/api/session-log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event: 'logout' }),
      });
      if (res.ok && savedPlan) {
        const { record } = (await res.json()) as { record: SessionRecord };
        await updatePlanProfile(savedPlan.id, {
          ...savedPlan.profile,
          sessionLog: appendSession(savedPlan.profile.sessionLog, record),
        });
      }
    } catch { /* never trap the user in a session */ }
    try { sessionStorage.removeItem('zaiq_session_logged'); } catch { /* ignore */ }
    await signOut();
    router.replace('/');
  };

  const handleExportData = async () => {
    if (!savedPlan) return;
    const from = exportRangeStart(todayStr);
    const logs = await getDailyLogsRange(savedPlan.userId, from, todayStr).catch(() => monthLogs);
    const bundle = buildDataExport({
      name: userName || profile.name,
      profile,
      plan,
      dailyLogs: logs,
    });
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zaiq-my-data-${todayStr}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setSettingsNote('Your data export downloaded as JSON. Zaiq has no email-sending service configured, so download is the honest route today — the file contains everything listed here.');
  };

  // Swap a meal for an alternative (from the "can't make this" picker).
  const handleSwapMeal = async (
    slotKey: 'breakfast' | 'morningSnack' | 'lunch' | 'afternoonSnack' | 'dinner',
    newMeal: Meal,
  ) => {
    if (!savedPlan) return;
    const oldMeal = savedPlan.plan.weeklyPlan[activeDay][slotKey];
    const dayPlan = { ...savedPlan.plan.weeklyPlan[activeDay], [slotKey]: newMeal };
    const meals = [dayPlan.breakfast, dayPlan.morningSnack, dayPlan.lunch, dayPlan.afternoonSnack, dayPlan.dinner];
    const updated = { ...dayPlan, totalCalories: meals.reduce((a, m) => a + m.calories, 0) };
    const weeklyPlan = [...savedPlan.plan.weeklyPlan];
    weeklyPlan[activeDay] = updated;
    // Taste learning: remember what was swapped out and what replaced it.
    const swapHistory = recordSwap(savedPlan.plan.swapHistory, oldMeal, newMeal, slotKey);
    const newPlan = { ...savedPlan.plan, weeklyPlan, swapHistory };
    setSavedPlan({ ...savedPlan, plan: newPlan });
    try {
      await updatePlan(savedPlan.id, newPlan);
    } catch (e) {
      console.error('Failed to persist meal swap:', e);
    }
  };

  // Change one meal from Home: usual option, inventory choice or the
  // user's own suggestion. Home cooking continues either way.
  const optionToMeal = (option: MealChangeOption): Meal => ({
    name: option.name, description: option.description,
    calories: option.calories, protein: option.protein,
    carbs: option.carbs, fat: option.fat,
    prepTime: 'Home', emoji: '', tags: [],
  });

  const handleChangeMeal = (index: number, option: MealChangeOption) => {
    void handleSwapMeal(MEAL_META[index].key, optionToMeal(option));
  };

  const handleOwnSuggestion = (index: number, text: string): string | null => {
    if (!savedPlan) return 'Not possible right now.';
    const result = ownSuggestionMeal(savedPlan.profile, SLOT_OF[MEAL_META[index].key], text);
    if (!result.possible) return result.reason;
    void handleSwapMeal(MEAL_META[index].key, optionToMeal(result.meal));
    return null;
  };

  const handleResetAll = async () => {
    await resetAllData();
    router.replace('/');
  };

  useEffect(() => {
    if (!showResetConfirm && !showNewPlanConfirm) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setShowResetConfirm(false); setShowNewPlanConfirm(false); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showResetConfirm, showNewPlanConfirm]);

  // Adaptive targets: once per plan, learn the real TDEE from logged intake + weight.
  useEffect(() => {
    if (!savedPlan || adaptCheckedFor.current === savedPlan.id) return;
    adaptCheckedFor.current = savedPlan.id;
    let cancelled = false;
    (async () => {
      try {
        const end = new Date();
        const start = new Date();
        start.setDate(start.getDate() - 21);
        const fmtD = (d: Date) =>
          `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const logs = await getDailyLogsRange(savedPlan.userId, fmtD(start), fmtD(end));
        // Wider window for milestones + monthly Wrapped (real logs only).
        const monthStart = new Date();
        monthStart.setDate(monthStart.getDate() - 62);
        getDailyLogsRange(savedPlan.userId, fmtD(monthStart), fmtD(end))
          .then((wide) => { if (!cancelled) setMonthLogs(wide); })
          .catch(() => {});
        const { profile, plan } = savedPlan;
        const base = computeAll(profile);
        const result = checkAdaptation({
          logs,
          plan,
          profile,
          currentTarget: plan.adaptiveTarget?.calories ?? base.dailyCalorieGoal,
          bmr: base.bmr,
        });
        if (cancelled) return;
        setAdaptation(result);
        setRecentLogs(logs);
        if (result.status === 'adapted' && result.newTarget && result.reason) {
          const updated = {
            ...plan,
            adaptiveTarget: {
              calories: result.newTarget,
              adjustedAt: new Date().toISOString(),
              reason: result.reason,
            },
          };
          setSavedPlan({ ...savedPlan, plan: updated });
          try {
            await updatePlan(savedPlan.id, updated);
          } catch (e) {
            console.error('Failed to persist adaptive target:', e);
          }
        }
      } catch (e) {
        console.error('Adaptive target check failed:', e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [savedPlan]);

  // Prefetch the selected day's recipes in the background (one at a
  // time, after a short idle delay) so tapping Recipe opens instantly.
  // Must stay above the loading early-return — hooks order (React #310).
  useEffect(() => {
    if (!savedPlan) return;
    const day = savedPlan.plan.weeklyPlan[activeDay];
    const meals = MEAL_META.map((m) => day?.[m.key]).filter(Boolean) as Meal[];
    if (!meals.length) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      for (const meal of meals) {
        if (cancelled) return;
        prefetchRecipe(
          meal,
          (savedPlan.plan.region || 'global').replace(/-/g, ' '),
          [...(savedPlan.profile.dietaryRestrictions ?? []), ...(savedPlan.profile.allergies ?? [])],
        );
        await new Promise((r) => window.setTimeout(r, 1200));
      }
    }, 1500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeDay, savedPlan]);

  if (loading || !savedPlan || !dailyLog || !draftLog) {
    // Fresh sign-in handoff: keep the exact same loading screen the
    // callback showed, so it feels like one continuous page.
    if (isSignInHandoff()) return <SignInHandoffLoader />;
    return <LoadingScreen title="Loading your plan…" subtitle="Getting your meals ready for today." />;
  }

  const { profile, plan } = savedPlan;
  const firstName = (userName || profile.name || '').split(' ')[0];
  const baseCalcs = computeAll(profile);
  // Adaptive target overrides the formula goal once the engine has learned from logs.
  const dailyGoal = plan.adaptiveTarget?.calories ?? baseCalcs.dailyCalorieGoal;
  const calcs = plan.adaptiveTarget
    ? { ...baseCalcs, dailyCalorieGoal: dailyGoal, ...calculateMacros(dailyGoal, profile.goal, profile.weightKg) }
    : baseCalcs;
  const weeklyReview = buildWeeklyReview({
    logs: recentLogs,
    plan,
    profile,
    dailyGoal,
    proteinTargetG: calcs.proteinG,
    waterTargetL: calcs.waterLiters,
  });
  // Lightweight taste for the alternatives UI: never re-suggest rejected meals.
  const altTaste: TasteProfile = (() => {
    const counts = new Map<string, number>();
    for (const s of plan.swapHistory || []) counts.set(s.from, (counts.get(s.from) || 0) + 1);
    const dislikes = [...counts.entries()].filter(([, n]) => n >= 2).map(([name]) => name);
    return { dislikes, likes: [], proteinBoostSlots: [], learnings: [], updatedAt: '' };
  })();
  const selectedDayPlan = plan.weeklyPlan[activeDay];

  const userTimezone = profile.coarseLocation?.timezone || deviceTimezone();
  const heroSlot: MealSlot = slotNow(userTimezone);
  const heroPlanned = heroSlot === 'snack'
    ? selectedDayPlan.afternoonSnack
    : selectedDayPlan[heroSlot];
  const heroSlotIndex = MEAL_META.findIndex((m) =>
    heroSlot === 'snack' ? m.key === 'afternoonSnack' : m.key === heroSlot);
  const heroLogged = heroSlotIndex >= 0 && !!dailyLog.mealsCompleted[heroSlotIndex];
  // Hero logging saves immediately, like mood/planned meals. It used
  // to only touch the unsaved draft with no feedback, so the button
  // looked hung and nothing was logged until a tracker Save.
  const logHeroMeal = async (name: string, calories: number, proteinG: number, text: string): Promise<boolean> => {
    if (!savedPlan || !draftLog || !name.trim()) return false;
    const entry: ExtraMeal = {
      id: newEntryId('em'), name, text, calories, proteinG,
      carbsG: 0, fatG: 0, source: 'text',
    };
    const updated: DailyLog = {
      ...draftLog,
      extraMeals: appendLoggedMeal(draftLog.extraMeals, entry),
    };
    setDraftLog(updated);
    setDailyLog(updated);
    try {
      await Promise.race([
        saveDailyLog(savedPlan.userId, updated),
        new Promise<never>((_, reject) =>
          window.setTimeout(() => reject(new Error('log save timed out')), 20000)),
      ]);
      setSaveState('saved');
      return true;
    } catch (e) {
      console.error('Failed to log hero meal:', e);
      // Roll the entry back out so the retry logs it exactly once.
      const rollback = (d: DailyLog | null) => (d
        ? { ...d, extraMeals: (d.extraMeals || []).filter((m) => m.id !== entry.id) }
        : d);
      setDraftLog(rollback);
      setDailyLog(rollback);
      setSaveState('error');
      return false;
    }
  };
  const captureButtons = (
    <div className="capture-row" aria-label="Quick food logging">
      <button type="button" className="capture-btn" onClick={() => setCaptureOpen(true)}>
        <CameraIcon /> Camera — photo of food
      </button>
      <button type="button" className="capture-btn" onClick={() => setScanOpen(true)}>
        <BarcodeIcon /> Barcode — scan a pack
      </button>
    </div>
  );

  const mealsList = MEAL_META.map((m) => selectedDayPlan[m.key]).filter(Boolean);
  const extraCals = (log: DailyLog) => (log.extraMeals || []).reduce((a, m) => a + m.calories, 0);
  const calsConsumed = mealsList.reduce((acc, meal, i) => acc + (dailyLog.mealsCompleted[i] && meal ? meal.calories : 0), 0) + extraCals(dailyLog);
  const draftCalsConsumed = mealsList.reduce((acc, meal, i) => acc + (draftLog.mealsCompleted[i] && meal ? meal.calories : 0), 0) + extraCals(draftLog);
  const draftBurned = (draftLog.exercises || []).reduce((a, e) => a + e.caloriesBurned, 0);
  const draftNet = draftCalsConsumed - draftBurned;
  const exerciseDoneToday = dailyLog.exerciseDone || (dailyLog.exercises || []).length > 0;
  const burnedToday = (dailyLog.exercises || []).reduce((a, e) => a + e.caloriesBurned, 0);
  const draftCaloriePct = Math.min(100, Math.round((draftCalsConsumed / calcs.dailyCalorieGoal) * 100));
  const mealsDoneCount = dailyLog.mealsCompleted.filter(Boolean).length;
  const proteinTodayG =
    mealsList.reduce((acc, meal, i) => acc + (dailyLog.mealsCompleted[i] && meal ? meal.protein : 0), 0)
    + (dailyLog.extraMeals || []).reduce((a, m) => a + m.proteinG, 0);
  const exerciseMinutes = (dailyLog.exercises || []).reduce((a, e) => a + (e.durationMin || 0), 0);
  const progressRings = [
    { id: 'calories', label: 'Calories', value: calsConsumed, target: calcs.dailyCalorieGoal, display: `${calsConsumed} / ${calcs.dailyCalorieGoal} kcal`, color: '#177245' },
    { id: 'protein', label: 'Protein', value: Math.round(proteinTodayG), target: calcs.proteinG, display: `${Math.round(proteinTodayG)} / ${calcs.proteinG}g`, color: '#d97706' },
    { id: 'water', label: 'Water', value: dailyLog.waterLiters, target: calcs.waterLiters, display: `${formatWater(dailyLog.waterLiters, waterUnit)} / ${formatWater(calcs.waterLiters, waterUnit)}`, color: '#2e7fa8' },
    // Activity ring only when real minutes were logged — never faked.
    ...(exerciseMinutes > 0
      ? [{ id: 'activity', label: 'Activity', value: exerciseMinutes, target: 30, display: `${exerciseMinutes} / 30 min`, color: '#c1666b' }]
      : []),
  ];
  // Coach presence: yesterday's real numbers, deterministic line.
  const coachLine = (() => {
    const logs = monthLogs.length ? monthLogs : recentLogs;
    const byDate = new Map(logs.map((l) => [l.date, l]));
    const dayStr = (offset: number) => {
      const d = new Date(`${todayStr}T00:00:00`);
      d.setDate(d.getDate() - offset);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    const loggedOn = (l?: DailyLog) =>
      !!l && (l.mealsCompleted.some(Boolean) || (l.extraMeals || []).length > 0);
    let streakDays = 0;
    for (let i = 1; i <= 60 && loggedOn(byDate.get(dayStr(i))); i++) streakDays++;
    const yLog = byDate.get(dayStr(1));
    if (!yLog) return coachMorningLine(firstName, null);
    const yDate = new Date(`${dayStr(1)}T00:00:00`);
    const yPlan = plan.weeklyPlan[(yDate.getDay() + 6) % 7];
    const yMeals = yPlan
      ? [yPlan.breakfast, yPlan.morningSnack, yPlan.lunch, yPlan.afternoonSnack, yPlan.dinner]
      : [];
    const yProtein =
      yMeals.reduce((a, m, i) => a + (yLog.mealsCompleted[i] && m ? m.protein : 0), 0)
      + (yLog.extraMeals || []).reduce((a, m) => a + m.proteinG, 0);
    return coachMorningLine(firstName, {
      hasLog: true,
      mealsLogged: yLog.mealsCompleted.filter(Boolean).length + (yLog.extraMeals || []).length,
      proteinG: yProtein,
      proteinTargetG: calcs.proteinG,
      waterLiters: yLog.waterLiters,
      waterTargetL: calcs.waterLiters,
      streakDays,
    });
  })();
  const loggedTodayCount = mealsDoneCount + (dailyLog.extraMeals || []).length;

  const hour = new Date().getHours();
  const dayGreeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const todayLabel = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  const activityLabel = (profile.activityLevel || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  // Weight journey (start → current → target)
  const currentW = dailyLog.weight || profile.weightKg;
  const targetW = profile.targetWeightKg;
  let journeyPct = 0;
  let journeyLabel = '';
  if (targetW && targetW !== profile.weightKg) {
    const total = Math.abs(profile.weightKg - targetW);
    const done = targetW < profile.weightKg ? profile.weightKg - currentW : currentW - profile.weightKg;
    journeyPct = Math.max(0, Math.min(100, Math.round((done / total) * 100)));
    const toGo = Math.abs(currentW - targetW);
    journeyLabel = toGo < 0.5 ? 'Target reached — now maintain it' : `${toGo.toFixed(1)} kg to go`;
  }

  const macroData: MacroDatum[] = [
    { name: 'Protein', value: calcs.proteinG, color: MACRO_COLORS.protein },
    { name: 'Carbs', value: calcs.carbsG, color: MACRO_COLORS.carbs },
    { name: 'Fat', value: calcs.fatG, color: MACRO_COLORS.fat },
  ];


  const tabLabel = TABS.find((t) => t.id === activeTab)?.label ?? 'Home';

  // Occasions: confirm-first. Nothing adapts until the user says yes;
  // declining is remembered for that occasion instance.
  const pendingOccasion = occasionToConfirm(profile.religion, todayStr, profile.occasionResponses);
  const upcoming = upcomingOccasions(profile.religion, todayStr, 90).slice(0, 6);
  const respondOccasion = async (occasion: Occasion, response: OccasionResponse) => {
    const updatedProfile = {
      ...profile,
      occasionResponses: { ...(profile.occasionResponses ?? {}), [occasion.instanceId]: response },
    };
    setSavedPlan({ ...savedPlan, profile: updatedProfile });
    try {
      await updatePlanProfile(savedPlan.id, updatedProfile);
    } catch (e) {
      console.error('Failed to save occasion response:', e);
    }
    if (response === 'yes') {
      await activateFestival({
        festivalId: occasion.festivalId,
        name: occasion.name,
        date: occasion.date,
        type: occasion.type,
      });
    }
  };
  const setCoarseLocation = async (loc: typeof profile.coarseLocation) => {
    const updatedProfile = { ...profile, coarseLocation: loc };
    setSavedPlan({ ...savedPlan, profile: updatedProfile });
    try {
      await updatePlanProfile(savedPlan.id, updatedProfile);
    } catch (e) {
      console.error('Failed to save location:', e);
    }
  };
  const testMicrophone = async () => {
    const streamPromise = navigator.mediaDevices?.getUserMedia
      ? navigator.mediaDevices.getUserMedia({ audio: true })
      : undefined;
    const outcome = await ensureMicPermission({ streamPromise });
    setSettingsNote(
      outcome === 'granted'
        ? 'Microphone works — dictation is ready on every mic button.'
        : outcome === 'denied' ? MIC_DENIED_GUIDANCE
        : 'No microphone could be opened on this device.',
    );
  };
  const setReligion = async (religion: string | undefined) => {
    const updatedProfile = { ...profile, religion };
    setSavedPlan({ ...savedPlan, profile: updatedProfile });
    try {
      await updatePlanProfile(savedPlan.id, updatedProfile);
    } catch (e) {
      console.error('Failed to save religion:', e);
    }
  };
  const setProfilePhoto = async (photoUrl: string | undefined) => {
    const updatedProfile = { ...profile, photoUrl };
    setSavedPlan({ ...savedPlan, profile: updatedProfile });
    try {
      await updatePlanProfile(savedPlan.id, updatedProfile);
    } catch (e) {
      console.error('Failed to save profile photo:', e);
    }
  };
  const setMedical = async (patch: MedicalValue) => {
    const updatedProfile = { ...profile, ...patch };
    setSavedPlan({ ...savedPlan, profile: updatedProfile });
    try {
      await updatePlanProfile(savedPlan.id, updatedProfile);
    } catch (e) {
      console.error('Failed to save medical details:', e);
    }
  };
  const completion = profileCompletion(profile);
  const handlePersonalizePlan = async () => {
    if (!savedPlan || personalizeBusy) return;
    if (!canPersonalize(profile)) {
      setPersonalizeNote(`Profile is ${completion.percent}% complete. Still missing: ${completion.missing.join(', ')}.`);
      return;
    }
    setPersonalizeBusy(true);
    setPersonalizeNote('');
    try {
      const stamped = withProfileCompletion(profile);
      stamped.profileCompletion = {
        ...stamped.profileCompletion!,
        personalizedAt: new Date().toISOString(),
      };
      const fresh = await generateDietPlan(
        stamped,
        { ...baseCalcs, dailyCalorieGoal: dailyGoal },
        undefined,
        undefined,
        savedPlan.userId,
      );
      const updated = {
        ...fresh,
        adaptiveTarget: savedPlan.plan.adaptiveTarget,
        festivalMode: savedPlan.plan.festivalMode,
        swapHistory: savedPlan.plan.swapHistory,
      };
      setSavedPlan({ ...savedPlan, profile: stamped, plan: updated });
      await updatePlanProfile(savedPlan.id, stamped);
      await updatePlan(savedPlan.id, updated);
      setPersonalizeNote('Plan personalized from your complete profile.');
      setActiveTab('meals');
    } catch (e) {
      console.error('Personalize failed:', e);
      setPersonalizeNote('Could not personalize just now. Check your connection and try again.');
    } finally {
      setPersonalizeBusy(false);
    }
  };
  const mealsLeft = Math.max(0, 5 - mealsDoneCount);

  return (
    <>
    <DashboardShell
      workspaceTitle="Zaiq"
      workspaceSubtitle="Nutrition Planner"
      nav={TABS.map((t) => ({
        id: t.id,
        label: t.label,
        group: t.group,
        icon: t.icon,
        dock: 'dock' in t ? t.dock : undefined,
        ...(t.id === 'meals' && mealsLeft > 0 ? { badge: mealsLeft } : {}),
      }))}
      activeId={activeTab}
      onNavigate={(id) => setActiveTab(id as typeof activeTab)}
      planActions={[
        { label: 'New plan', icon: RefreshIcon, onClick: () => setShowNewPlanConfirm(true) },
      ]}
      bottomActions={[]}
      breadcrumb={tabLabel}
    >
        {/* ── HOME ──────────────────────────────────────── */}
        {activeTab === 'home' && (
          <div className="fade-in-up" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div>
              <h2 style={{ fontSize: 'var(--fs-title)', marginBottom: 'var(--sp-1)' }}>
                {dayGreeting}{firstName ? `, ${firstName}` : ''}
              </h2>
              <p style={{ color: 'var(--color-muted)', fontSize: 'var(--fs-caption)' }}>{todayLabel}</p>
            </div>
            <CoachPresence
              line={coachLine}
              loggedCount={loggedTodayCount}
              onOpen={() => setCoachOpenSignal((n) => n + 1)}
            />
            {captureButtons}

            {pendingOccasion && (
              <section className="glass-card fade-in-up" style={{ padding: '1.25rem 1.4rem' }} aria-label="Occasion check">
                <div className="eyebrow">A quick check</div>
                <h3 style={{ fontSize: 'var(--fs-body)', margin: '0.35rem 0 0.5rem' }}>{confirmPrompt(pendingOccasion)}</h3>
                <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65, marginBottom: '0.9rem' }}>
                  {pendingOccasion.blurb} Zaiq only adapts your plan if you say yes.
                </p>
                <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
                  <button type="button" className="btn-primary" style={{ padding: '0.6rem 1.2rem' }}
                    onClick={() => void respondOccasion(pendingOccasion, 'yes')}>
                    Yes, plan around it
                  </button>
                  <button type="button" className="btn-secondary" style={{ padding: '0.6rem 1.2rem' }}
                    onClick={() => void respondOccasion(pendingOccasion, 'no')}>
                    Not this time
                  </button>
                  <button type="button" className="btn-ghost" style={{ padding: '0.6rem 1rem' }}
                    onClick={() => void respondOccasion(pendingOccasion, 'never')}>
                    Don&apos;t ask again for this
                  </button>
                </div>
                {plan.festivalMode?.festivalId === pendingOccasion.festivalId && (
                  <ul style={{ margin: '0.9rem 0 0', paddingLeft: '1.1rem', fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65 }}>
                    {occasionGuidance(pendingOccasion).map((tip) => <li key={tip}>{tip}</li>)}
                  </ul>
                )}
              </section>
            )}

            <DashboardShowcase
              logs={monthLogs.length ? monthLogs : recentLogs}
              today={todayStr}
              todayLog={dailyLog}
              calorieGoal={calcs.dailyCalorieGoal}
              proteinTargetG={calcs.proteinG}
              proteinTodayG={
                mealsList.reduce((acc, meal, i) => acc + (dailyLog.mealsCompleted[i] && meal ? meal.protein : 0), 0)
                + (dailyLog.extraMeals || []).reduce((a, m) => a + m.proteinG, 0)
              }
              waterTargetL={calcs.waterLiters}
              meals={MEAL_META.map((m, i) => ({
                label: m.label, time: m.time,
                name: selectedDayPlan[m.key]?.name ?? m.label,
                description: selectedDayPlan[m.key]?.description,
                calories: selectedDayPlan[m.key]?.calories ?? 0,
                protein: selectedDayPlan[m.key]?.protein ?? 0,
                done: !!dailyLog.mealsCompleted[i],
              }))}
              tomorrowMeals={MEAL_META.map((m) => {
                const tm = plan.weeklyPlan[(activeDay + 1) % plan.weeklyPlan.length]?.[m.key];
                return { label: m.label, time: m.time, name: tm?.name ?? m.label, calories: tm?.calories ?? 0, protein: tm?.protein ?? 0, done: false };
              })}
              onOpenTracker={() => setActiveTab('tracker')}
              onOpenMeals={() => setActiveTab('meals')}
              onLogMeal={(i) => void logPlannedMeal(i)}
              changeOptions={MEAL_META.map((m) => ({
                usual: usualPlanOptions(profile, SLOT_OF[m.key]),
                inventory: inventoryMealOptions(profile, SLOT_OF[m.key], plan.shoppingList ?? []),
              }))}
              onChangeMeal={handleChangeMeal}
              onOwnSuggestion={handleOwnSuggestion}
              scheduleProfile={profile}
              onShowRecipe={(i) => {
                const meal = selectedDayPlan[MEAL_META[i].key];
                if (meal) setRecipeMeal(meal);
              }}
              variant="home"
            />

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
              <HealthStatsCard
                bmr={calcs.bmr}
                tdee={calcs.tdee}
                target={calcs.dailyCalorieGoal}
                goalLabel={GOAL_LABELS[profile.goal] || 'Your goal'}
                onRecalculate={() => setShowNewPlanConfirm(true)}
                photoUrl={profile.photoUrl}
                userName={profile.name}
              />

              <div className="glass-card" style={{ padding: '1.4rem' }}>
                <h3 style={{ marginBottom: '0.9rem', fontSize: 'var(--fs-body)' }}>Today's progress</h3>
                <div style={{ marginBottom: '1.1rem' }}>
                  <ProgressRings rings={progressRings} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem', marginBottom: '1.2rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>Exercise</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                      {burnedToday > 0 && (
                        <span style={{ fontSize: 'var(--fs-caption)', fontWeight: 700, color: 'var(--color-accent)', fontVariantNumeric: 'tabular-nums' }}>
                          −{burnedToday} kcal
                        </span>
                      )}
                      <span className={`badge ${exerciseDoneToday ? 'badge-green' : 'badge-grey'}`}>{exerciseDoneToday ? 'Done' : 'Not yet'}</span>
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>Meals logged</span>
                    <span style={{ fontSize: 'var(--fs-caption)', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{mealsDoneCount} / 5</span>
                  </div>
                </div>
                <button className="btn-primary" onClick={() => setActiveTab('tracker')} style={{ width: '100%' }}>
                  Update today's progress
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── MEALS ─────────────────────────────────────── */}
        {activeTab === 'meals' && (
          <div className="fade-in-up">
            <MealHero
              slot={heroSlot}
              timezone={userTimezone}
              profile={profile}
              planned={heroPlanned ?? null}
              logged={heroLogged}
              inventory={plan.shoppingList ?? []}
              region={profile.location}
              occasionNote={plan.festivalMode ? `occasion: ${plan.festivalMode.name} (${plan.festivalMode.type})` : undefined}
              onLog={logHeroMeal}
              onShowRecipe={(o) => setRecipeMeal({
                name: o.title, description: o.detail,
                calories: o.calories, protein: o.proteinG,
                carbs: 0, fat: 0, prepTime: o.time, emoji: '', tags: [],
              })}
              onCamera={() => setCaptureOpen(true)}
              onBarcode={() => setScanOpen(true)}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>
                Cooking from: <strong style={{ color: 'var(--color-text)' }}>{({ kashmir: 'Kashmir', 'north-india': 'North India', 'south-india': 'South India', 'east-india': 'East India', 'west-india': 'West India', global: 'Global' } as Record<string, string>)[detectRegion(profile.location)] ?? 'Global'}</strong>
                {profile.location ? ` · ${profile.location}` : ' · no location set'}
              </span>
              <button type="button" className="btn-secondary" onClick={handleShuffleWeek} disabled={shuffleBusy} style={{ padding: '0.5rem 1rem', fontSize: 'var(--fs-caption)', display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-1)' }}>
                <RefreshIcon />
                {shuffleBusy ? 'Shuffling…' : 'Shuffle week'}
              </button>
            </div>
            {shuffleError && (
              <div style={{ fontSize: 'var(--fs-caption)', color: '#b3261e', background: '#fdecea', borderRadius: 8, padding: '0.6rem 0.8rem', marginBottom: '0.75rem' }}>
                {shuffleError}
              </div>
            )}
            <div className="day-tabs" style={{ display: 'flex', gap: '0.4rem', marginBottom: '1.25rem', overflowX: 'auto', paddingBottom: '0.25rem' }}>
              {plan.weeklyPlan.map((d, i) => (
                <button key={d.day}
                  className={`tab-btn ${activeDay === i ? 'tab-btn-active' : 'tab-btn-inactive'}`}
                  onClick={() => setActiveDay(i)}
                  style={{ minWidth: 64, border: activeDay === i ? 'none' : '1px solid var(--color-border)', background: activeDay === i ? undefined : 'var(--color-surface)' }}>
                  {d.day.slice(0, 3)}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: '1rem' }}>
              <h3 style={{ fontSize: 'var(--fs-body)' }}>{selectedDayPlan.day}</h3>
              <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>
                <strong style={{ color: 'var(--color-text)', fontVariantNumeric: 'tabular-nums' }}>{selectedDayPlan.totalCalories}</strong> kcal total
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {MEAL_META.map((meta) => {
                const meal = selectedDayPlan[meta.key];
                // Defensive: skip slots with no meal data rather than crashing
                // the whole dashboard (e.g. plans saved by older versions).
                if (!meal) return null;
                // New plans carry why-lines; older saved plans and swapped-in
                // meals get them computed on the fly from the same numbers.
                const why = meal.why ?? mealWhy(meal, meta.key, {
                  proteinTarget: calcs.proteinG,
                  calorieTarget: calcs.dailyCalorieGoal,
                  dayTotal: selectedDayPlan.totalCalories,
                  goal: profile.goal,
                  exercises: profile.activityLevel !== 'sedentary',
                });
                return (
                  <MealCard
                    key={meta.key}
                    meta={meta}
                    meal={meal}
                    slotType={meta.key === 'morningSnack' || meta.key === 'afternoonSnack' ? 'snack' : meta.key}
                    profile={profile}
                    why={why}
                    inventory={plan.shoppingList ?? []}
                    onShowRecipe={setRecipeMeal}
                    onSwap={handleSwapMeal}
                    onLogPortion={(adj) => logHeroMeal(
                      meal.name, adj.calories, adj.proteinG,
                      `Portion adjusted to ~${adj.grams}g`,
                    )}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* ── TRACKER ───────────────────────────────────── */}
        {activeTab === 'tracker' && (
          <div className="fade-in-up" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem', alignItems: 'start' }}>
            <div style={{ gridColumn: '1 / -1' }}>{captureButtons}</div>
            <div className="glass-card" style={{ padding: '1.4rem' }}>
              <h3 style={{ marginBottom: '0.25rem', fontSize: 'var(--fs-body)' }}>Today's calories</h3>
              <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', marginBottom: 'var(--sp-2)' }}>Based on meals you've logged</p>
              <div style={{ fontSize: 'var(--fs-display)', fontWeight: 800, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>
                {draftCalsConsumed}
                <span style={{ fontSize: 'var(--fs-body)', color: 'var(--color-muted)', fontWeight: 500 }}> / {calcs.dailyCalorieGoal} kcal</span>
              </div>
              <div className="progress-bar-track" style={{ marginTop: '1rem', height: 10 }}>
                <div className="progress-bar-fill" style={{ width: `${draftCaloriePct}%` }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.4rem', fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>
                <span>{draftCaloriePct}% of target</span>
                <span>{calcs.dailyCalorieGoal - draftCalsConsumed} kcal remaining</span>
              </div>
              <div style={{ marginTop: '1rem', paddingTop: '0.9rem', borderTop: '1px solid var(--color-border)', display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: 'var(--fs-caption)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--color-muted)' }}>Eaten</span>
                  <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{draftCalsConsumed} kcal</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--color-muted)' }}>Burned</span>
                  <strong style={{ fontVariantNumeric: 'tabular-nums' }}>−{draftBurned} kcal</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--color-muted)' }}>Net</span>
                  <strong style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--color-accent)' }}>{draftNet} kcal</strong>
                </div>
              </div>
            </div>

            <div className="glass-card" style={{ padding: '1.4rem' }}>
              <h3 style={{ marginBottom: '1rem', fontSize: 'var(--fs-body)' }}>Log meals</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                {MEAL_META.map((meta, i) => {
                  const meal = selectedDayPlan[meta.key];
                  // Defensive: skip slots with no meal data rather than crashing
                  // the whole dashboard (e.g. plans saved by older versions).
                  if (!meal) return null;
                  const done = draftLog.mealsCompleted[i];
                  return (
                    <button key={meta.key} onClick={() => toggleMealDraft(i)}
                      className={`option-card ${done ? 'selected' : ''}`}
                      style={{ padding: '0.7rem 0.9rem', alignItems: 'center' }}>
                      <span style={{
                        width: 22, height: 22, borderRadius: 7, flexShrink: 0,
                        border: `1.5px solid ${done ? 'var(--color-accent)' : 'var(--color-border-strong)'}`,
                        background: done ? 'var(--color-accent)' : 'transparent',
                        color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                      }}>
                        {done && <CheckIcon size={13} />}
                      </span>
                      <span style={{ flex: 1 }}>
                        <span style={{ display: 'block', fontWeight: 600, fontSize: 'var(--fs-caption)' }}>{meta.label}</span>
                        <span style={{ display: 'block', fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', fontVariantNumeric: 'tabular-nums' }}>
                          {meal.calories} kcal
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="glass-card" style={{ padding: '1.4rem' }}>
              <h3 style={{ marginBottom: '0.25rem', fontSize: 'var(--fs-body)' }}>Log what you ate</h3>
              <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', marginBottom: 'var(--sp-2)' }}>
                Anything off-plan — describe it and we'll estimate the nutrition
              </p>
              <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <input
                  type="text" className="input-field" style={{ marginBottom: 0, flex: 1 }}
                  value={extraText}
                  onChange={(e) => setExtraText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleEstimateMeal(); }}
                  placeholder="e.g. 2 rotis, dal, 1 glass lassi"
                  maxLength={500}
                  aria-label="Describe what you ate"
                />
                <MicButton value={extraText} onValue={setExtraText} label="Dictate what you ate" polish polishContext="meal-log" />
                <button
                  type="button" className="btn-primary" onClick={handleEstimateMeal}
                  disabled={!extraText.trim() || extraBusy}
                  style={{ flexShrink: 0, padding: '0 1rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
                >
                  {extraBusy ? <div className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} /> : <PlusIcon size={16} />}
                  Log
                </button>
              </div>
              {extraBusy && (
                <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', marginBottom: 'var(--sp-1)' }}>
                  {photoStatus ?? 'Analyzing your meal…'}
                </p>
              )}
              {extraError && (
                <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-danger)', marginBottom: 'var(--sp-1)' }}>
                  {extraError} — <button type="button" className="btn-ghost" style={{ padding: '0.15rem 0.5rem', fontSize: 'var(--fs-caption)' }} onClick={handleEstimateMeal}>Try again</button>
                </p>
              )}
              {photoVerdict && (() => {
                const styles = {
                  yes: { label: 'Go for it', color: 'var(--color-accent)', bg: 'var(--color-accent-soft)', border: 'var(--color-accent)' },
                  okay: { label: 'Fine in a small portion', color: 'var(--color-warning)', bg: 'rgba(180,83,9,0.08)', border: 'var(--color-warning)' },
                  skip: { label: 'Better skip this one', color: 'var(--color-danger)', bg: 'rgba(180,35,24,0.06)', border: 'var(--color-danger)' },
                }[photoVerdict.verdict];
                const m = photoVerdict.meal;
                return (
                  <div style={{ background: styles.bg, border: `1px solid ${styles.border}`, borderRadius: '0.8rem', padding: '0.9rem 1rem', marginBottom: '0.75rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
                      <span style={{ width: 10, height: 10, borderRadius: '50%', background: styles.color, flexShrink: 0 }} />
                      <span style={{ fontWeight: 750, fontSize: 'var(--fs-caption)', color: styles.color }}>{styles.label}</span>
                    </div>
                    <div style={{ fontSize: 'var(--fs-caption)', fontWeight: 650, marginBottom: 'var(--sp-1)' }}>{m.name}</div>
                    <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', fontVariantNumeric: 'tabular-nums', marginBottom: photoVerdict.verdictWhy ? '0.45rem' : '0.6rem' }}>
                      ~{m.calories} kcal · P {m.proteinG}g · C {m.carbsG}g · F {m.fatG}g · photo estimate
                    </div>
                    {photoVerdict.verdictWhy && (
                      <p style={{ fontSize: 'var(--fs-caption)', lineHeight: 1.6, color: 'var(--color-text)', margin: '0 0 0.7rem' }}>
                        {photoVerdict.verdictWhy}
                      </p>
                    )}
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button type="button" className="btn-primary" onClick={confirmPhotoMeal} style={{ padding: '0.5rem 1.1rem', fontSize: 'var(--fs-caption)' }}>
                        Log it
                      </button>
                      <button type="button" className="btn-ghost" onClick={() => setPhotoVerdict(null)} style={{ padding: '0.5rem 1rem', fontSize: 'var(--fs-caption)' }}>
                        Skip
                      </button>
                    </div>
                  </div>
                );
              })()}
              {(draftLog.extraMeals || []).length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {draftLog.extraMeals.map((m) => (
                    <div key={m.id} style={{
                      display: 'flex', alignItems: 'center', gap: '0.7rem',
                      background: 'var(--color-surface2)', borderRadius: '0.7rem', padding: '0.6rem 0.8rem',
                    }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', minWidth: 0 }}>
                          <span style={{ fontWeight: 650, fontSize: 'var(--fs-caption)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.name}</span>
                          {m.source === 'photo' && (
                            <span className="badge badge-grey" style={{ fontSize: 'var(--fs-caption)', padding: '0.12rem 0.45rem', flexShrink: 0 }} title="Estimated from a photo — approximate">
                              photo · estimate
                            </span>
                          )}
                          {m.source === 'barcode' && (
                            <span className="badge badge-grey" style={{ fontSize: 'var(--fs-caption)', padding: '0.12rem 0.45rem', flexShrink: 0 }} title="Scanned from the pack's barcode — real label data">
                              barcode
                            </span>
                          )}
                          {m.dbEstimate && (
                            <span className="badge badge-grey" style={{ fontSize: 'var(--fs-caption)', padding: '0.12rem 0.45rem', flexShrink: 0 }} title="Estimated from the published food-composition database — more accurate than an AI guess for Indian dishes">
                              food database
                            </span>
                          )}
                          {m.offline && (
                            <span className="badge badge-grey" style={{ fontSize: 'var(--fs-caption)', padding: '0.12rem 0.45rem', flexShrink: 0 }} title="Estimate from standard MET values, your weight and duration — actual burn varies">
                              offline estimate
                            </span>
                          )}
                          {m.verified && (
                            <span className="badge" style={{ fontSize: 'var(--fs-caption)', padding: '0.12rem 0.45rem', flexShrink: 0, background: 'var(--color-accent-soft)', color: 'var(--color-accent-ink)', border: '1px solid color-mix(in srgb, var(--color-accent) 35%, transparent)' }} title="Nutrition from a published food-composition database">
                              verified nutrition
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', fontVariantNumeric: 'tabular-nums' }}>
                          {m.calories} kcal · {m.proteinG}g protein
                        </div>
                      </div>
                      <button type="button" className="btn-ghost" onClick={() => removeExtraMeal(m.id)}
                        aria-label={`Remove ${m.name}`} title="Remove" style={{ padding: '0.4rem', flexShrink: 0 }}>
                        <TrashIcon size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-faint)' }}>Nothing extra logged today.</p>
              )}

              {/* ── Barcode scan ─────────────────────────────── */}
              <div style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid var(--color-border)' }}>
                <button
                  type="button" className="btn-ghost" onClick={() => { setScanError(null); setScanned(null); setScanOpen(true); }}
                  style={{ width: '100%', padding: '0.7rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', fontSize: 'var(--fs-caption)', fontWeight: 650 }}
                >
                  <BarcodeIcon size={16} />
                  Scan a barcode
                </button>
                <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-faint)', margin: '0.45rem 0 0', textAlign: 'center' }}>
                  Point at any pack — get real label nutrition, no typing.
                </p>
                {scanBusy && (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.6rem', marginTop: '0.8rem', fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>
                    <div className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
                    Looking it up…
                  </div>
                )}
                {scanError && (
                  <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-danger)', marginTop: 'var(--sp-1)', marginBottom: 0, textAlign: 'center' }}>
                    {scanError}
                  </p>
                )}
                {scanned && !scanBusy && (() => {
                  const grams = Math.max(0, parseFloat(scanGrams) || 0);
                  const f = grams / 100;
                  return (
                    <div style={{ marginTop: '0.8rem', background: 'var(--color-surface2)', borderRadius: '0.7rem', padding: '0.8rem 0.9rem' }}>
                      <div style={{ fontWeight: 700, fontSize: 'var(--fs-caption)', marginBottom: 'var(--sp-1)' }}>{scanned.name}</div>
                      <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', marginBottom: 'var(--sp-1)', fontVariantNumeric: 'tabular-nums' }}>
                        Per 100g: {scanned.per100g.kcal} kcal · {scanned.per100g.proteinG}g protein · {scanned.per100g.carbsG}g carbs · {scanned.per100g.fatG}g fat
                      </div>
                      <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'flex-end' }}>
                        <label style={{ flex: 1 }}>
                          <span className="input-label" style={{ fontSize: 'var(--fs-caption)' }}>Amount (g)</span>
                          <input
                            type="number" inputMode="decimal" min={1} max={2000}
                            value={scanGrams} onChange={(e) => setScanGrams(e.target.value)}
                            style={{ width: '100%', padding: '0.55rem 0.7rem', borderRadius: '0.6rem', border: '1px solid var(--color-border-strong)', fontSize: 'var(--fs-caption)', background: 'var(--color-surface)' }}
                          />
                        </label>
                        <button
                          type="button" className="btn-primary" onClick={logScannedFood} disabled={!grams}
                          style={{ padding: '0.55rem 1.1rem', fontSize: 'var(--fs-caption)', whiteSpace: 'nowrap' }}
                        >
                          Log {grams > 0 ? `${Math.round(scanned.per100g.kcal * f)} kcal` : ''}
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>

            <div className="glass-card" style={{ padding: '1.4rem' }}>
              <h3 style={{ marginBottom: '1.1rem', fontSize: 'var(--fs-body)' }}>Daily log</h3>

              <div style={{ marginBottom: '1.3rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '0.5rem' }}>
                  <label className="input-label" style={{ marginBottom: 0 }}>Water intake</label>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem' }}>
                    <WaterUnitToggle />
                    <span style={{ fontWeight: 750, color: 'var(--color-accent)', fontVariantNumeric: 'tabular-nums' }}>{formatWater(draftLog.waterLiters, waterUnit)}</span>
                  </span>
                </div>
                <input type="range" min={0} max={6} step={0.25} value={draftLog.waterLiters}
                  onChange={(e) => updateDraft({ waterLiters: +e.target.value })} />
                <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-faint)', marginTop: 'var(--sp-1)', textAlign: 'right' }}>Target: {formatWater(calcs.waterLiters, waterUnit)}</div>
              </div>

              <div style={{ marginBottom: '1.3rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '0.5rem' }}>
                  <label className="input-label" style={{ marginBottom: 0 }}>Exercise</label>
                  {(draftLog.exercises || []).length > 0 && (
                    <span style={{ fontWeight: 750, color: 'var(--color-accent)', fontVariantNumeric: 'tabular-nums', fontSize: 'var(--fs-caption)' }}>
                      −{draftBurned} kcal burned
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.6rem' }}>
                  <input
                    type="text" className="input-field" style={{ marginBottom: 0, flex: 1 }}
                    value={exerciseText}
                    onChange={(e) => setExerciseText(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleEstimateExercise(); }}
                    placeholder="e.g. 30 min cricket, morning walk"
                    maxLength={300}
                    aria-label="Describe your workout"
                  />
                  <MicButton value={exerciseText} onValue={setExerciseText} label="Dictate your workout" polish polishContext="exercise-log" />
                  <button
                    type="button" className="btn-primary" onClick={handleEstimateExercise}
                    disabled={!exerciseText.trim() || exerciseBusy}
                    style={{ flexShrink: 0, padding: '0 1rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
                  >
                    {exerciseBusy ? <div className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} /> : <PlusIcon size={16} />}
                    Log
                  </button>
                </div>
                {exerciseError && (
                  <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-danger)', marginBottom: 'var(--sp-1)' }}>
                    {exerciseError} — <button type="button" className="btn-ghost" style={{ padding: '0.15rem 0.5rem', fontSize: 'var(--fs-caption)' }} onClick={handleEstimateExercise}>Try again</button>
                  </p>
                )}
                {(draftLog.exercises || []).length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {draftLog.exercises.map((e) => (
                      <div key={e.id} style={{
                        display: 'flex', alignItems: 'center', gap: '0.7rem',
                        background: 'var(--color-surface2)', borderRadius: '0.7rem', padding: '0.6rem 0.8rem',
                      }}>
                        <span style={{
                          width: 32, height: 32, borderRadius: 9, flexShrink: 0,
                          background: 'var(--color-accent)', color: '#fff',
                          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                        }}>
                          <DumbbellIcon size={16} />
                        </span>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', minWidth: 0 }}>
                            <span style={{ fontWeight: 650, fontSize: 'var(--fs-caption)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.name}</span>
                            {e.offline && (
                              <span className="badge badge-grey" style={{ fontSize: 'var(--fs-caption)', padding: '0.12rem 0.45rem', flexShrink: 0 }} title="Estimate from standard MET values, your weight and duration — actual burn varies">
                                estimate
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', fontVariantNumeric: 'tabular-nums' }}>
                            {e.durationMin ? `${e.durationMin} min · ` : 'assumed 30 min · '}~−{e.caloriesBurned} kcal est.
                          </div>
                        </div>
                        <button type="button" className="btn-ghost" onClick={() => removeExercise(e.id)}
                          aria-label={`Remove ${e.name}`} title="Remove" style={{ padding: '0.4rem', flexShrink: 0 }}>
                          <TrashIcon size={15} />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-faint)' }}>No workouts logged yet today.</p>
                )}
                <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-faint)', marginTop: 'var(--sp-1)', lineHeight: 1.45 }}>
                  Burn is an estimate from standard MET values, your weight and duration — actual burn varies with intensity and fitness. Add minutes (e.g. “walking 20 min”) for a closer estimate.
                </p>
              </div>

              <div style={{ marginBottom: '1.3rem' }}>
                <label className="input-label" htmlFor="log-weight">Today's weight (kg)</label>
                <input id="log-weight" type="number" className="input-field"
                  value={draftLog.weight || ''} onChange={(e) => updateDraft({ weight: +e.target.value })}
                  placeholder={`${profile.weightKg}`} />
              </div>

              <div>
                <span className="input-label">How do you feel today?</span>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  {MOODS.map((m) => (
                    <button key={m.v} type="button" onClick={() => setDraftLog((d) => (d ? withMoodPart(d, 'day', ({ great: 5, good: 4, okay: 3, bad: 2 } as const)[m.v]) : d))}
                      className={`option-card ${draftLog.mood === m.v ? 'selected' : ''}`}
                      style={{ flex: 1, padding: '0.65rem 0', justifyContent: 'center', alignItems: 'center', flexDirection: 'column', gap: '0.25rem' }}
                      title={m.label}>
                      <m.icon size={20} />
                      <span style={{ fontSize: 'var(--fs-caption)', fontWeight: 600 }}>{m.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="glass-card" style={{ padding: '1.1rem 1.4rem', gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: '0.9rem', flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: 200 }}>
                {saveState === 'saved' ? (
                  <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-accent)', fontWeight: 650, display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                    <CheckIcon size={16} /> Day progress saved{savedAt ? ` · ${savedAt}` : ''}
                  </span>
                ) : saveState === 'error' ? (
                  <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-danger)', fontWeight: 650 }}>Couldn't save — check your connection and try again.</span>
                ) : hasUnsaved ? (
                  <span className="badge badge-amber">Unsaved changes</span>
                ) : (
                  <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>Today's progress is up to date.</span>
                )}
              </div>
              <button className="btn-primary" onClick={handleSaveProgress} disabled={!hasUnsaved || saveState === 'saving'}
                style={{ padding: '0.7rem 1.6rem' }}>
                {saveState === 'saving' ? 'Saving…' : 'Save day progress'}
              </button>
            </div>
          </div>
        )}


        {/* ── MOOD TRACKER (menu) ── */}
        {activeTab === 'mood' && (
          <div className="fade-in-up" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div><h2 style={{ fontSize: 'var(--fs-title)' }}>Mood tracker</h2></div>
            <DashboardShowcase
              logs={monthLogs.length ? monthLogs : recentLogs}
              today={todayStr}
              todayLog={dailyLog}
              calorieGoal={calcs.dailyCalorieGoal}
              proteinTargetG={calcs.proteinG}
              proteinTodayG={mealsList.reduce((acc, meal, i) => acc + (dailyLog.mealsCompleted[i] && meal ? meal.protein : 0), 0) + (dailyLog.extraMeals || []).reduce((a, m) => a + m.proteinG, 0)}
              waterTargetL={calcs.waterLiters}
              meals={MEAL_META.map((m, i) => ({ label: m.label, time: m.time, name: selectedDayPlan[m.key]?.name ?? m.label, calories: selectedDayPlan[m.key]?.calories ?? 0, protein: selectedDayPlan[m.key]?.protein ?? 0, done: !!dailyLog.mealsCompleted[i] }))}
              onOpenTracker={() => setActiveTab('tracker')}
              onOpenMeals={() => setActiveTab('meals')}
              onMoodCheckIn={(part, score) => void handleMoodCheckIn(part, score)}
              variant="mood"
            />
            <div className="glass-card" style={{ padding: '1.4rem' }}>
              <MoodCalendar userId={savedPlan.userId} />
            </div>
          </div>
        )}

        {/* ── MONTHLY WRAPPED (menu) ── */}
        {activeTab === 'wrapped' && (
          <div className="fade-in-up" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <DashboardShowcase
              logs={monthLogs.length ? monthLogs : recentLogs}
              today={todayStr}
              todayLog={dailyLog}
              calorieGoal={calcs.dailyCalorieGoal}
              proteinTargetG={calcs.proteinG}
              proteinTodayG={mealsList.reduce((acc, meal, i) => acc + (dailyLog.mealsCompleted[i] && meal ? meal.protein : 0), 0) + (dailyLog.extraMeals || []).reduce((a, m) => a + m.proteinG, 0)}
              waterTargetL={calcs.waterLiters}
              meals={MEAL_META.map((m, i) => ({ label: m.label, time: m.time, name: selectedDayPlan[m.key]?.name ?? m.label, calories: selectedDayPlan[m.key]?.calories ?? 0, protein: selectedDayPlan[m.key]?.protein ?? 0, done: !!dailyLog.mealsCompleted[i] }))}
              onOpenTracker={() => setActiveTab('tracker')}
              onOpenMeals={() => setActiveTab('meals')}
              variant="wrapped"
            />
          </div>
        )}

        {/* ── SCIENCE (menu): where calories go, macros, key stats, pro tips ── */}
        {activeTab === 'science' && (
          <div className="fade-in-up" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div>
              <h2 style={{ fontSize: 'var(--fs-title)', marginBottom: 'var(--sp-1)' }}>Science</h2>
              <p style={{ color: 'var(--color-muted)', fontSize: 'var(--fs-caption)' }}>Where your calories go, and the numbers behind your plan.</p>
            </div>
            {plan.adaptiveTarget && (
              <div className="glass-card fade-in-up" style={{ padding: '1.1rem 1.25rem', borderLeft: '3px solid var(--color-accent)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', marginBottom: '0.45rem' }}>
                  <span className="badge badge-green">Target adapted</span>
                  <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-faint)' }}>
                    {new Date(plan.adaptiveTarget.adjustedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                  </span>
                </div>
                <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65, margin: 0 }}>
                  {plan.adaptiveTarget.reason}
                </p>
              </div>
            )}

            {!plan.adaptiveTarget && adaptation?.status === 'not-enough-data' && (adaptation.daysLogged ?? 0) >= 2 && (
              <div className="glass-card fade-in-up" style={{ padding: '1rem 1.25rem', display: 'flex', gap: '0.8rem', alignItems: 'flex-start' }}>
                <span style={{ color: 'var(--color-muted)', marginTop: '0.1rem', flexShrink: 0 }}><BulbIcon size={18} /></span>
                <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.6, margin: 0 }}>
                  <strong style={{ color: 'var(--color-text)' }}>Adaptive targets unlock soon.</strong>{' '}
                  Keep logging your meals{(adaptation.weighIns ?? 0) < 2 ? ' and weigh yourself a couple of times' : ''} — with about a week of data, your calorie target starts learning from your real progress.
                </p>
              </div>
            )}

              <BodyEnergyFlow
                bmr={calcs.bmr}
                tdee={calcs.tdee}
                target={calcs.dailyCalorieGoal}
                goalLabel={GOAL_LABELS[profile.goal] || 'Your goal'}
              />

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
            <div className="glass-card" style={{ padding: '1.4rem' }}>
              <h3 style={{ marginBottom: '1rem', fontSize: 'var(--fs-body)' }}>Macro breakdown</h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem' }}>
                <MacroDonut data={macroData} />
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
                  {macroData.map((m) => (
                    <div key={m.name}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                        <span style={{ fontSize: 'var(--fs-caption)', display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-1)', color: 'var(--color-muted)' }}>
                          <span style={{ width: 9, height: 9, borderRadius: '50%', background: m.color, display: 'inline-block' }} />
                          {m.name}
                        </span>
                        <span style={{ fontSize: 'var(--fs-caption)', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{m.value}g</span>
                      </div>
                      <div className="progress-bar-track" style={{ height: 5 }}>
                        <div className="progress-bar-fill" style={{ width: `${Math.round((m.value / (calcs.proteinG + calcs.carbsG + calcs.fatG)) * 100)}%`, background: m.color }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="glass-card" style={{ padding: '1.4rem' }}>
              <h3 style={{ marginBottom: '1.1rem', fontSize: 'var(--fs-body)' }}>Key stats</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.7rem' }}>
                <div className="tile tile-sky">
                  <div style={{ fontSize: 'var(--fs-title)', fontWeight: 800, letterSpacing: '-0.03em' }}>
                    <CountUp value={calcs.bmi} decimals={1} />
                  </div>
                  <div className="metric-label" style={{ marginTop: '0.15rem' }}>BMI · {calcs.bmiCategory}</div>
                </div>
                <div className="tile tile-mint">
                  <div style={{ fontSize: 'var(--fs-title)', fontWeight: 800, letterSpacing: '-0.03em' }}>
                    <CountUp value={calcs.dailyCalorieGoal} />
                  </div>
                  <div className="metric-label" style={{ marginTop: '0.15rem' }}>Daily calories</div>
                </div>
                <div className="tile tile-lemon">
                  <div style={{ fontSize: 'var(--fs-title)', fontWeight: 800, letterSpacing: '-0.03em' }}>
                    <CountUp value={Math.abs(calcs.weeklyWeightChangeKg)} decimals={2} />
                  </div>
                  <div className="metric-label" style={{ marginTop: '0.15rem' }}>kg / week {profile.goal === 'lose_weight' ? 'loss' : 'gain'}</div>
                </div>
                <div className="tile tile-coral">
                  <div style={{ fontSize: 'var(--fs-title)', fontWeight: 800, letterSpacing: '-0.03em' }}>
                    {waterUnit === 'glasses'
                      ? <CountUp value={litersToGlasses(calcs.waterLiters)} decimals={1} suffix=" glasses" />
                      : <CountUp value={calcs.waterLiters} decimals={1} suffix="L" />}
                  </div>
                  <div className="metric-label" style={{ marginTop: '0.15rem' }}>Water target</div>
                </div>
              </div>
            </div>

            <div className="glass-card" style={{ padding: '1.4rem', gridColumn: '1 / -1' }}>
              <h3 style={{ marginBottom: '0.9rem', fontSize: 'var(--fs-body)', display: 'flex', alignItems: 'center', gap: 'var(--sp-1)' }}>
                <BulbIcon size={17} style={{ color: 'var(--color-accent)' }} /> Pro tips
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                {plan.tips.slice(0, 3).map((tip, i) => {
                  // Keep it to one punchy sentence.
                  const short = stripLeadingEmoji(tip).split(/\. (?=[A-Z])/)[0].trim();
                  const text = short.endsWith('.') ? short : short + '.';
                  return (
                    <div key={i} className="inset-pane" style={{ display: 'flex', gap: '0.7rem', alignItems: 'flex-start', padding: '0.8rem 0.9rem' }}>
                      <span style={{
                        width: 24, height: 24, borderRadius: '50%', flexShrink: 0,
                        background: 'var(--color-accent-soft)', color: 'var(--color-accent)',
                        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: 'var(--fs-caption)', fontWeight: 800,
                      }}>
                        {i + 1}
                      </span>
                      <span style={{ fontSize: 'var(--fs-caption)', lineHeight: 1.55 }}>{text}</span>
                    </div>
                  );
                })}
              </div>
            </div>
            </div>
          </div>
        )}

        {/* ── SHOPPING ──────────────────────────────────── */}
        {activeTab === 'insights' && (
          <div className="fade-in-up" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div>
              <h2 style={{ fontSize: 'var(--fs-title)', marginBottom: 'var(--sp-1)' }}>Tracking days</h2>
              <p style={{ color: 'var(--color-muted)', fontSize: 'var(--fs-caption)' }}>
                Your consistency and milestones, from real logs only.
              </p>
            </div>
                        <div className="glass-card fade-in-up delay-100" style={{ padding: '1.4rem' }}>
                <MiniCalendar userId={savedPlan.userId} />
              </div>
            {/* ── Weekly review ──────────────────────────────── */}
            <div className="glass-card fade-in-up delay-100" style={{ padding: '1.4rem', marginBottom: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: '0.3rem', flexWrap: 'wrap', gap: '0.4rem' }}>
                <h3 style={{ fontSize: 'var(--fs-body)' }}>Your week, decoded</h3>
                <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-faint)' }}>Last 7 days</span>
              </div>
              {!weeklyReview.enoughData ? (
                <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65, margin: '0.5rem 0 0' }}>
                  {weeklyReview.tweak}
                </p>
              ) : (
                <>
                  <p style={{ fontSize: 'var(--fs-body)', fontWeight: 700, margin: '0.4rem 0 1rem' }}>{weeklyReview.headline}</p>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '0.9rem', marginBottom: '1.1rem' }}>
                    <div>
                      <div style={{ fontSize: 'var(--fs-title)', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{weeklyReview.adherencePct}%</div>
                      <div className="metric-label" style={{ marginTop: '0.15rem' }}>On plan</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 'var(--fs-title)', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{weeklyReview.avgIntake.toLocaleString('en-IN')}</div>
                      <div className="metric-label" style={{ marginTop: '0.15rem' }}>Avg kcal / day</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 'var(--fs-title)', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{weeklyReview.avgProteinG}g</div>
                      <div className="metric-label" style={{ marginTop: '0.15rem' }}>Avg protein</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 'var(--fs-title)', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
                        {weeklyReview.weightChangeKg === null ? '—' : `${weeklyReview.weightChangeKg > 0 ? '+' : ''}${weeklyReview.weightChangeKg} kg`}
                      </div>
                      <div className="metric-label" style={{ marginTop: '0.15rem' }}>Weight change</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 'var(--fs-title)', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{weeklyReview.exerciseDays}</div>
                      <div className="metric-label" style={{ marginTop: '0.15rem' }}>Active days</div>
                    </div>
                    {weeklyReview.bestDay && (
                      <div>
                        <div style={{ fontSize: 'var(--fs-body)', fontWeight: 800 }}>{weeklyReview.bestDay.label}</div>
                        <div className="metric-label" style={{ marginTop: '0.15rem' }}>Best day</div>
                      </div>
                    )}
                  </div>
                  <div style={{ background: 'var(--color-accent-soft)', borderRadius: '0.8rem', padding: '0.9rem 1.1rem', display: 'flex', gap: '0.7rem', alignItems: 'flex-start' }}>
                    <span style={{ color: 'var(--color-accent)', marginTop: '0.1rem', flexShrink: 0 }}><BulbIcon size={17} /></span>
                    <p style={{ fontSize: 'var(--fs-caption)', lineHeight: 1.65, margin: 0 }}>
                      <strong>One tweak for next week: </strong>{weeklyReview.tweak}
                    </p>
                  </div>
                  {hasTasteSignal(plan, recentLogs) && (
                    <div style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid var(--color-border)' }}>
                      {learnings ? (
                        <>
                          <p style={{ fontSize: 'var(--fs-caption)', fontWeight: 700, margin: '0 0 0.6rem' }}>Here's what I learned about your taste:</p>
                          <ul style={{ margin: '0 0 0.8rem', paddingLeft: '1.1rem', fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.7 }}>
                            {learnings.map((l, i) => <li key={i}>{l}</li>)}
                          </ul>
                          <button type="button" className="btn-ghost" onClick={() => setLearnings(null)} style={{ padding: '0.4rem 0.9rem', fontSize: 'var(--fs-caption)' }}>
                            Got it
                          </button>
                        </>
                      ) : (
                        <>
                          <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65, margin: '0 0 0.7rem' }}>
                            I've been watching what you swap and skip. Ready for a week built around what you actually like?
                          </p>
                          <button
                            type="button" className="btn-primary" onClick={handleSmartWeek} disabled={learnBusy}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', padding: '0.6rem 1.2rem', fontSize: 'var(--fs-caption)' }}
                          >
                            {learnBusy && <div className="spinner" style={{ width: 15, height: 15, borderWidth: 2 }} />}
                            {learnBusy ? 'Learning your taste…' : 'Start next week smarter'}
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>


            <WeeklyReport
              userId={savedPlan.userId}
              targetKcal={dailyGoal}
              waterGoal={calcs.waterLiters}
              goal={profile.goal}
            />

            <DashboardShowcase
              logs={monthLogs.length ? monthLogs : recentLogs}
              today={todayStr}
              todayLog={dailyLog}
              calorieGoal={calcs.dailyCalorieGoal}
              proteinTargetG={calcs.proteinG}
              proteinTodayG={
                mealsList.reduce((acc, meal, i) => acc + (dailyLog.mealsCompleted[i] && meal ? meal.protein : 0), 0)
                + (dailyLog.extraMeals || []).reduce((a, m) => a + m.proteinG, 0)
              }
              waterTargetL={calcs.waterLiters}
              meals={rotateToSlot(MEAL_META.map((m, i) => ({
                label: m.label,
                name: selectedDayPlan[m.key]?.name ?? m.label,
                calories: selectedDayPlan[m.key]?.calories ?? 0,
                done: !!dailyLog.mealsCompleted[i],
              })), heroSlotIndex)}
              onOpenTracker={() => setActiveTab('tracker')}
              onOpenMeals={() => setActiveTab('meals')}
              onMoodCheckIn={(part, score) => void handleMoodCheckIn(part, score)}
              variant="insights"
            />
          </div>
        )}

        {activeTab === 'festival' && (
          <div className="fade-in-up" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <section className="glass-card" style={{ padding: '1.25rem 1.4rem' }} aria-label="Religion and upcoming occasions">
              <h3 style={{ fontSize: 'var(--fs-body)', marginBottom: 'var(--sp-1)' }}>Your occasions</h3>
              <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65, marginBottom: '0.8rem' }}>
                Religion is optional and only used to offer relevant occasions,
                confirm-first. Change or remove it any time.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginBottom: '1rem' }} role="group" aria-label="Religion">
                {RELIGIONS.map((r) => (
                  <button key={r} type="button" aria-pressed={profile.religion === r}
                    className={`chip ${profile.religion === r ? 'chip-selected' : ''}`}
                    onClick={() => void setReligion(profile.religion === r ? undefined : r)}>
                    {r}
                  </button>
                ))}
              </div>
              {upcoming.length ? (
                <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                  {upcoming.map((o) => (
                    <li key={o.instanceId} style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap', fontSize: 'var(--fs-caption)' }}>
                      <span><strong>{o.name}</strong>{o.expected ? ' (expected)' : ''}</span>
                      <span style={{ color: 'var(--color-muted)', fontVariantNumeric: 'tabular-nums' }}>
                        {o.date} · {o.daysUntil <= 0 ? 'today' : o.daysUntil === 1 ? 'tomorrow' : `in ${o.daysUntil} days`}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65 }}>
                  No upcoming occasions to show. Pick a religion above if you
                  would like Zaiq to watch the calendar for you — or use
                  festival mode below any time, whatever you celebrate.
                </p>
              )}
              <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-faint)', lineHeight: 1.6, marginTop: '0.8rem' }}>
                Dates marked expected can shift by a day with moon sighting or
                local calendar. Zaiq always asks before adapting your plan.
              </p>
              <div style={{ marginTop: '1.1rem', borderTop: '1px solid var(--color-border)', paddingTop: '1rem' }}>
                <h4 style={{ fontSize: 'var(--fs-body)', marginBottom: 'var(--sp-1)' }}>Local time &amp; permissions</h4>
                <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65, marginBottom: '0.7rem' }}>
                  {profile.coarseLocation
                    ? `Synced to your local time (${profile.coarseLocation.timezone}, coarse area ${profile.coarseLocation.lat}, ${profile.coarseLocation.lng}).`
                    : `Using your province and device timezone (${deviceTimezone()}) — timings are approximate. Share a coarse location for timings that match your area.`}
                </p>
                {profile.coarseLocation && (() => {
                  const solar = solarTimes(todayStr, profile.coarseLocation);
                  return solar ? (
                    <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65, marginBottom: '0.7rem' }}>
                      Today, approximately: sunrise {solar.sunrise}, sunset {solar.sunset}.
                      Fasting guide — sehri ends around {solar.sehriEndsApprox}, iftar around {solar.iftarApprox}.
                      These are estimates; your local timings are the authority, and you can adjust your day manually.
                    </p>
                  ) : null;
                })()}
                <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
                  <button type="button" className="btn-secondary" style={{ padding: '0.6rem 1.1rem' }}
                    onClick={async () => {
                      const outcome = await requestCoarseLocation();
                      if (outcome.status === 'granted') {
                        await setCoarseLocation(outcome.location);
                        setSettingsNote('Location synced — coarse area and timezone only.');
                      } else {
                        setSettingsNote(outcome.status === 'denied'
                          ? 'Location is blocked in this browser. Allow it from the tune / lock icon → Site settings → Location → Allow, then try again.'
                          : 'Location could not be read here — province timings stay approximate.');
                      }
                    }}>
                    {profile.coarseLocation ? 'Update my location' : 'Use my location'}
                  </button>
                  {profile.coarseLocation && (
                    <button type="button" className="btn-ghost" style={{ padding: '0.6rem 1rem' }}
                      onClick={() => void setCoarseLocation(undefined)}>
                      Remove location
                    </button>
                  )}
                  <button type="button" className="btn-secondary" style={{ padding: '0.6rem 1.1rem' }}
                    onClick={() => void testMicrophone()}>
                    Test microphone
                  </button>
                </div>
                {settingsNote && (
                  <p role="status" style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65, marginTop: '0.7rem' }}>
                    {settingsNote}
                  </p>
                )}
              </div>
            </section>
            <FestivalMode
              festivalMode={plan.festivalMode}
              onActivate={activateFestival}
              onClear={clearFestival}
              onLogFood={logFestivalFood}
            />
          </div>
        )}

        {activeTab === 'accounts' && (
          <div className="fade-in-up" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '0.4rem', paddingTop: '0.5rem' }}>
              <PhotoUpload variant="avatar" name={userName || profile.name}
                value={profile.photoUrl} onChange={(v) => void setProfilePhoto(v)} />
              <h2 style={{ fontSize: 'var(--fs-title)', margin: 0 }}>{userName || profile.name || 'Profile'}</h2>
            </div>

                          <div className="glass-card" style={{ padding: '1.4rem' }}>
                <h3 style={{ marginBottom: '1.1rem', fontSize: 'var(--fs-body)' }}>Your profile</h3>
                <div className="profile-facts" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.9rem' }}>
                  {[
                    { l: 'Age', v: effectiveAge(profile) ? `${effectiveAge(profile)} yrs` : '—' },
                    { l: 'Height', v: profile.heightCm ? `${profile.heightCm} cm` : '—' },
                    { l: 'Weight', v: `${currentW} kg` },
                    { l: 'BMI', v: `${calcs.bmi} · ${calcs.bmiCategory}` },
                    { l: 'Goal', v: [profile.goal, ...(profile.secondaryGoals ?? [])].map((g) => GOAL_LABELS[g] || g).join(' + ') || '—' },
                    { l: 'Activity', v: activityLabel || '—' },
                  ].map((f) => (
                    <div key={f.l}>
                      <div style={{ fontSize: 'var(--fs-body)', fontWeight: 750 }}>{f.v}</div>
                      <div className="metric-label" style={{ marginTop: '0.15rem' }}>{f.l}</div>
                    </div>
                  ))}
                </div>
                {targetW && targetW !== profile.weightKg && (
                  <div style={{ marginTop: '1.2rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '0.5rem' }}>
                      <span style={{ fontSize: 'var(--fs-caption)', fontWeight: 650 }}>Target: {targetW} kg</span>
                      <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>{journeyLabel}</span>
                    </div>
                    <div className="progress-bar-track" style={{ height: 8 }}>
                      <div className="progress-bar-fill" style={{ width: `${journeyPct}%` }} />
                    </div>
                  </div>
                )}
              </div>


            <section className="glass-card" style={{ padding: '1.25rem 1.4rem' }} aria-label="Profile completion">
              <h3 style={{ fontSize: 'var(--fs-body)', marginBottom: 'var(--sp-1)' }}>
                Profile {completion.percent}% complete
              </h3>
              <div className="progress-bar-track" style={{ height: 8, marginBottom: '0.8rem' }}>
                <div className="progress-bar-fill" style={{ width: `${completion.percent}%` }} />
              </div>
              {completion.percent < 100 ? (
                <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65, marginBottom: '1rem' }}>
                  Still missing: {completion.missing.join(', ')}.
                  Your plan personalizes once your profile reaches 100%.
                </p>
              ) : (
                <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65, marginBottom: '1rem' }}>
                  Everything is in. Personalize your plan from the full picture.
                </p>
              )}
              <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
                {completion.percent < 100 && (
                  <button type="button" className="btn-primary" style={{ padding: '0.65rem 1.3rem' }}
                    onClick={() => router.push('/onboarding')}>
                    Complete my profile
                  </button>
                )}
                <button type="button" className="btn-secondary" style={{ padding: '0.65rem 1.3rem' }}
                  disabled={personalizeBusy || completion.percent < 100}
                  aria-disabled={personalizeBusy || completion.percent < 100}
                  onClick={() => void handlePersonalizePlan()}>
                  {personalizeBusy ? 'Personalizing…' : 'Personalize my plan'}
                </button>
              </div>
              {personalizeNote && (
                <p role="status" style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65, marginTop: '0.8rem' }}>
                  {personalizeNote}
                </p>
              )}
            </section>

            <ProfileSection title="Health conditions & lab values">
              <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65, marginBottom: '1rem' }}>
                Optional and editable anytime. Shapes food guidance only —
                never a diagnosis. Included in your export, deleted with
                Delete Data. Regenerate your plan to apply changes to meals.
              </p>
              <MedicalHealth value={profile} onChange={(patch) => void setMedical(patch)} />
            </ProfileSection>

            <ProfileSection title="Subscription">
              <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65, marginBottom: '0.9rem' }}>
                Coming soon. The same published tiers for everyone — never
                priced by your device, location or anything else about you.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.6rem' }}>
                {[
                  { name: 'Monthly', detail: 'Flexible, month to month.' },
                  { name: 'Long-term', detail: 'Best value — less per month than monthly.' },
                  { name: 'Student', detail: 'A lower price for students.' },
                ].map((tier) => (
                  <div key={tier.name} className="glass-card" style={{ padding: '0.95rem 1.05rem' }}>
                    <div style={{ fontWeight: 800, fontSize: 'var(--fs-body)' }}>{tier.name}</div>
                    <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.55, marginTop: '0.2rem' }}>
                      {tier.detail}
                    </div>
                    <div style={{ fontSize: 'var(--fs-caption)', fontWeight: 700, marginTop: 'var(--sp-1)', color: 'var(--color-accent)' }}>
                      Price to be announced
                    </div>
                  </div>
                ))}
              </div>
              <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-faint)', lineHeight: 1.6, marginTop: '0.8rem' }}>
                Prices are decided by the owners and published the same for
                everyone. How student status is verified is a later decision.
              </p>
            </ProfileSection>

            <ProfileSection title="Your data">
              <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65, marginBottom: '0.9rem' }}>
                Request everything Zaiq stores about you — profile, plan,
                daily logs including mood and water, consents, and your
                session log — as one JSON file.
              </p>
              <button type="button" className="btn-primary" style={{ padding: '0.65rem 1.3rem' }}
                onClick={() => void handleExportData()}>
                Request my data (download JSON)
              </button>
              {settingsNote && (
                <p role="status" style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65, marginTop: '0.8rem' }}>
                  {settingsNote}
                </p>
              )}
            </ProfileSection>

            <ProfileSection title="Recent sessions">
              <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65, marginBottom: '0.8rem' }}>
                Login and logout records for your security, so an unfamiliar
                sign-in stands out. Kept to the last 50, deleted with Delete
                Data, and included in your export. Device and location data
                is used for security and aggregate product insights only —
                never to estimate earnings or set your price.
              </p>
              {(profile.sessionLog ?? []).length ? (
                <RecentSessionsList records={profile.sessionLog ?? []} />
              ) : (
                <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>
                  No sessions recorded yet — your next sign-in will appear here.
                </p>
              )}
            </ProfileSection>

            <ProfileSection title="Consents & permissions">
              <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65, marginBottom: '0.8rem' }}>
                Religion: <strong>{profile.religion ?? 'not shared'}</strong> ·
                Location: <strong>{profile.coarseLocation ? `coarse area, ${profile.coarseLocation.timezone}` : 'province + device timezone (approximate)'}</strong> ·
                Water reminders: <strong>{profile.waterReminder?.enabled ? 'on' : 'off'}</strong>.
                Change religion, location or test your microphone in the Festival tab.
              </p>
              <button type="button" className="btn-secondary" style={{ padding: '0.6rem 1.1rem' }}
                onClick={() => setActiveTab('festival')}>
                Manage in Festival &amp; occasions
              </button>
            </ProfileSection>

            <section className="glass-card" style={{ padding: '1.25rem 1.4rem' }} aria-label="Danger zone">
              <h3 style={{ fontSize: 'var(--fs-body)', marginBottom: 'var(--sp-1)' }}>Sign out &amp; delete</h3>
              <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65, marginBottom: '0.9rem' }}>
                Signing out keeps everything saved. Delete Data permanently
                removes your profile, plans, logs and session records.
              </p>
              <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
                <button type="button" className="btn-secondary" style={{ padding: '0.65rem 1.3rem' }}
                  onClick={() => setShowSignOutConfirm(true)}>
                  Sign out
                </button>
                <button type="button" className="btn-secondary" style={{ padding: '0.65rem 1.3rem', color: 'var(--color-danger)' }}
                  onClick={() => setShowResetConfirm(true)}>
                  Delete my data
                </button>
              </div>
            </section>
          </div>
        )}

        {activeTab === 'inventory' && (
          <InventoryTab items={plan.shoppingList} />
        )}
    </DashboardShell>

      <ChatErrorBoundary>
        <HealthAgentChat plan={savedPlan} userName={userName} openSignal={coachOpenSignal} />
      </ChatErrorBoundary>

      {recipeMeal && (
        <RecipeModal
          meal={recipeMeal}
          region={(savedPlan.plan.region || 'global').replace(/-/g, ' ')}
          restrictions={[...(savedPlan.profile.dietaryRestrictions ?? []), ...(savedPlan.profile.allergies ?? [])]}
          onClose={() => setRecipeMeal(null)}
        />
      )}

      {showNewPlanConfirm && (
        <div className="modal-overlay" onClick={() => setShowNewPlanConfirm(false)} role="dialog" aria-modal="true" aria-label="Confirm new plan">
          <div className="glass-card" onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 400, padding: '1.5rem' }}>
            <div style={{ display: 'flex', gap: '0.8rem', alignItems: 'flex-start', marginBottom: '1.25rem' }}>
              <span style={{
                width: 38, height: 38, borderRadius: 11, flexShrink: 0,
                background: 'var(--color-accent-soft)', color: 'var(--color-accent)',
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <RefreshIcon size={18} />
              </span>
              <div>
                <h3 style={{ fontSize: 'var(--fs-body)', marginBottom: 'var(--sp-1)' }}>Start a new plan?</h3>
                <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.6 }}>
                  This will replace your current diet plan with a freshly generated one. Are you sure?
                </p>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button className="btn-secondary" onClick={() => setShowNewPlanConfirm(false)} style={{ padding: '0.65rem 1.3rem' }}>
                Keep my plan
              </button>
              <button className="btn-primary" onClick={() => { setShowNewPlanConfirm(false); router.push('/onboarding'); }} style={{ padding: '0.65rem 1.3rem' }}>
                Yes, start new
              </button>
            </div>
          </div>
        </div>
      )}
      {showResetConfirm && (
        <div className="modal-overlay" onClick={() => setShowResetConfirm(false)} role="dialog" aria-modal="true" aria-label="Confirm data reset">
          <div className="glass-card" onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 400, padding: '1.5rem' }}>
            <div style={{ display: 'flex', gap: '0.8rem', alignItems: 'flex-start', marginBottom: '1.25rem' }}>
              <span style={{
                width: 38, height: 38, borderRadius: 11, flexShrink: 0,
                background: '#fdecea', color: 'var(--color-danger)',
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <TrashIcon size={18} />
              </span>
              <div>
                <h3 style={{ fontSize: 'var(--fs-body)', marginBottom: 'var(--sp-1)' }}>Reset all data?</h3>
                <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.6 }}>
                  This permanently deletes your profile, diet plans, and daily logs from the cloud. This cannot be undone.
                </p>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button className="btn-secondary" onClick={() => setShowResetConfirm(false)} style={{ padding: '0.65rem 1.3rem' }}>
                Cancel
              </button>
              <button className="btn-danger" onClick={handleResetAll} style={{ padding: '0.65rem 1.3rem' }}>
                Delete everything
              </button>
            </div>
          </div>
        </div>
      )}
      {showSignOutConfirm && (
        <div className="modal-overlay" onClick={() => setShowSignOutConfirm(false)} role="dialog" aria-modal="true" aria-label="Confirm sign out">
          <div className="glass-card" onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 400, padding: '1.5rem' }}>
            <div style={{ display: 'flex', gap: '0.8rem', alignItems: 'flex-start', marginBottom: '1.25rem' }}>
              <span style={{
                width: 38, height: 38, borderRadius: 11, flexShrink: 0,
                background: 'var(--color-surface)', color: 'var(--color-text)',
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <LogoutIcon size={18} />
              </span>
              <div>
                <h3 style={{ fontSize: 'var(--fs-body)', marginBottom: 'var(--sp-1)' }}>Sign out?</h3>
                <p style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.6 }}>
                  You'll need to sign in again to see your plan and logs. Your data stays saved in the cloud.
                </p>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button className="btn-secondary" onClick={() => setShowSignOutConfirm(false)} style={{ padding: '0.65rem 1.3rem' }}>
                Stay signed in
              </button>
              <button className="btn-danger" onClick={handleSignOut} style={{ padding: '0.65rem 1.3rem' }}>
                Sign out
              </button>
            </div>
          </div>
        </div>
      )}
      {scanOpen && (
        <BarcodeScanner onScan={handleBarcode} onClose={() => setScanOpen(false)} />
      )}
      {captureOpen && (
        <FoodCapture
          slot={heroSlot}
          goal={profile.goal}
          remainingKcal={Math.max(0, dailyGoal - draftCalsConsumed)}
          restrictions={profile.dietaryRestrictions}
          onLog={(name, calories, proteinG, carbsG, fatG) => {
            const entry: ExtraMeal = {
              id: newEntryId('em'), name, text: 'Photo estimate', calories,
              proteinG, carbsG, fatG, source: 'photo',
            };
            setDraftLog((d) => (d ? { ...d, extraMeals: [...(d.extraMeals || []), entry] } : d));
            setSaveState('idle');
          }}
          onClose={() => setCaptureOpen(false)}
        />
      )}
    </>
  );
}

/** Profile section, closed until the plus is tapped. */
function ProfileSection({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="glass-card profile-section" style={{ padding: '0.4rem 1.4rem' }} aria-label={title}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        style={{
          all: 'unset', cursor: 'pointer', width: '100%', boxSizing: 'border-box',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          gap: '1rem', padding: '0.85rem 0', minHeight: 52,
        }}
      >
        <span style={{ fontWeight: 700, fontSize: 'var(--fs-body)' }}>{title}</span>
        <span
          aria-hidden="true"
          style={{
            display: 'inline-flex', color: 'var(--color-accent)',
            transform: open ? 'rotate(45deg)' : 'none',
            transition: 'transform 180ms ease',
          }}
        >
          <PlusIcon size={20} />
        </span>
      </button>
      {open && <div className="fade-in-up" style={{ paddingBottom: '1.25rem' }}>{children}</div>}
    </section>
  );
}

/** Meta-style "where you're logged in" rows for the session log. */
function RecentSessionsList({ records }: { records: SessionRecord[] }) {
  // Current device is recognised after mount (navigator is client-only):
  // the newest login matching this browser/OS/device is "this device".
  const [currentKey, setCurrentKey] = useState<string | null>(null);
  useEffect(() => {
    const me = parseUserAgent(navigator.userAgent);
    const rows = [...records].reverse().slice(0, 10);
    const match = rows.find((rec) =>
      rec.event === 'login'
      && rec.browser === me.browser
      && rec.os === me.os
      && rec.deviceType === me.deviceType
      && (rec.deviceModel === 'unknown' || me.deviceModel === 'unknown' || rec.deviceModel === me.deviceModel));
    setCurrentKey(match ? `${match.at}-${rows.indexOf(match)}` : null);
  }, [records]);

  const rows = [...records].reverse().slice(0, 10)
    .map((rec, i) => ({ rec, key: `${rec.at}-${i}` }));
  const ordered = currentKey
    ? [...rows.filter((r) => r.key === currentKey), ...rows.filter((r) => r.key !== currentKey)]
    : rows;

  const deviceName = (rec: SessionRecord) => {
    if (rec.deviceModel !== 'unknown') return rec.deviceModel;
    if (rec.os !== 'unknown') {
      const kind = rec.deviceType === 'phone' ? 'phone'
        : rec.deviceType === 'tablet' ? 'tablet'
        : rec.deviceType === 'computer' ? 'computer' : '';
      return kind ? `${rec.os} ${kind}` : rec.os;
    }
    return rec.browser !== 'unknown' ? `${rec.browser} browser` : 'Unknown device';
  };

  const when = (rec: SessionRecord, isCurrent: boolean) => {
    if (isCurrent) return 'Active now';
    const mins = Math.max(0, Math.floor((Date.now() - new Date(rec.at).getTime()) / 60000));
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins} min ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return hours === 1 ? '1 hour ago' : `${hours} hours ago`;
    const days = Math.floor(hours / 24);
    if (days < 30) return days === 1 ? 'Yesterday' : `${days} days ago`;
    return new Date(rec.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const DeviceIcon = ({ type }: { type: SessionRecord['deviceType'] }) => (
    type === 'phone' ? <SmartphoneIcon size={21} />
      : type === 'tablet' ? <TabletIcon size={21} />
      : type === 'computer' ? <MonitorIcon size={21} />
      : <GlobeIcon size={21} />
  );

  return (
    <ul className="session-list">
      {ordered.map(({ rec, key }) => {
        const isCurrent = key === currentKey;
        const detail = [
          rec.event === 'logout' ? 'Signed out' : null,
          rec.browser !== 'unknown' ? rec.browser : null,
          rec.place ?? rec.coarsePlace ?? null,
          when(rec, isCurrent),
          rec.ipMasked ?? null,
        ].filter(Boolean).join(' · ');
        return (
          <li key={key} className="session-row">
            <span className="session-icon" aria-hidden="true">
              <DeviceIcon type={rec.deviceType} />
            </span>
            <span style={{ minWidth: 0, flex: 1 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 'var(--fs-body)', fontWeight: 700, overflowWrap: 'anywhere' }}>
                  {deviceName(rec)}
                </strong>
                {isCurrent && (
                  <span style={{
                    display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
                    fontSize: 'var(--fs-caption)', fontWeight: 700,
                    color: 'var(--color-accent-ink)', background: 'var(--color-accent-soft)',
                    borderRadius: 999, padding: '0.12rem 0.6rem',
                  }}>
                    <span aria-hidden="true" style={{
                      width: 7, height: 7, borderRadius: '50%', background: 'var(--color-accent)',
                    }} />
                    This device
                  </span>
                )}
              </span>
              <span style={{
                display: 'block', marginTop: '0.15rem',
                fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.55,
                overflowWrap: 'anywhere',
              }}>
                {detail}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function MealCard({
  meta, meal, slotType, profile, taste, why, inventory = [], onShowRecipe, onSwap, onLogPortion,
}: {
  meta: (typeof MEAL_META)[number];
  meal: Meal;
  slotType: MealType;
  profile: UserProfile;
  taste?: TasteProfile;
  why: string;
  inventory?: string[];
  onShowRecipe: (meal: Meal) => void;
  onSwap: (slotKey: 'breakfast' | 'morningSnack' | 'lunch' | 'afternoonSnack' | 'dinner', meal: Meal) => void;
  onLogPortion?: (adj: AdjustedPortion) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [showAlts, setShowAlts] = useState(false);
  const [ownText, setOwnText] = useState('');
  const [ownError, setOwnError] = useState('');
  const [portion, setPortion] = useState<AdjustedPortion | null>(null);
  const [portionLogState, setPortionLogState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const alternatives = useMemo(
    () => (showAlts ? getMealAlternatives(meal, slotType, profile, 10, taste, inventory) : []),
    [showAlts, meal, slotType, profile, taste, inventory],
  );
  return (
    <div className="meal-card">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        style={{
          all: 'unset', cursor: 'pointer', width: '100%',
          display: 'flex', alignItems: 'center', gap: '0.9rem', boxSizing: 'border-box',
        }}>
        <span style={{
          width: 46, height: 46, borderRadius: 12, flexShrink: 0,
          background: 'var(--color-accent-soft)', color: 'var(--color-accent)',
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <FoodIcon label={meal.name} size={32} />
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 'var(--fs-caption)', color: 'var(--color-faint)', fontWeight: 650, letterSpacing: '0.04em', textTransform: 'uppercase', marginBottom: '0.15rem' }}>
            {meta.label} · {meta.time}
          </span>
          <span style={{ display: 'block', fontWeight: 650, fontSize: 'var(--fs-body)', marginBottom: 'var(--sp-1)' }}>{meal.name}</span>
          <span style={{ display: 'flex', gap: '0.8rem', fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', fontVariantNumeric: 'tabular-nums' }}>
            <span style={{ color: 'var(--color-accent)', fontWeight: 700 }}>{meal.calories} kcal</span>
            <span>P {meal.protein}g</span>
            <span>C {meal.carbs}g</span>
            <span>F {meal.fat}g</span>
          </span>
        </span>
        <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.35rem', flexShrink: 0 }}>
          <span className="badge badge-grey"><FlameIcon size={12} /> {meal.prepTime}</span>
          <ChevronDownIcon size={16} style={{ color: 'var(--color-faint)', transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 180ms ease' }} />
        </span>
      </button>
      {/* Always visible — the recipe must never hide behind the expand. */}
      <div style={{ display: 'flex', marginTop: '0.75rem' }}>
        <button type="button" className="btn-secondary"
          style={{
            padding: '0.55rem 1.1rem', minHeight: 44, fontSize: 'var(--fs-caption)',
            display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-1)',
          }}
          onClick={() => onShowRecipe(meal)}>
          <UtensilsIcon size={14} /> Recipe
        </button>
      </div>
      {open && (
        <div className="fade-in-up" style={{ marginTop: '0.9rem', paddingTop: '0.9rem', borderTop: '1px solid var(--color-border)', fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.65 }}>
          {meal.description}
          <div style={{ fontSize: 'var(--fs-caption)', marginTop: 'var(--sp-1)', color: 'var(--color-text)', fontWeight: 600 }}>
            🍽️ {portionGuide(meal.name, meal.calories)}
          </div>
          <PortionVisualizer
            name={meal.name}
            calories={meal.calories}
            proteinG={meal.protein}
            onChange={(adj) => { setPortion(adj); setPortionLogState('idle'); }}
          />
          {onLogPortion && (
            <div style={{ marginTop: '0.7rem', display: 'flex', alignItems: 'center', gap: '0.7rem', flexWrap: 'wrap' }}>
              <button type="button" className="btn-primary"
                style={{ padding: '0.6rem 1.2rem', minHeight: 44, fontSize: 'var(--fs-caption)' }}
                disabled={portionLogState === 'saving'}
                onClick={async () => {
                  const adj = portion ?? {
                    grams: 0, factor: 1, calories: meal.calories,
                    proteinG: meal.protein, components: [],
                  };
                  setPortionLogState('saving');
                  const ok = await onLogPortion(adj).catch(() => false);
                  setPortionLogState(ok ? 'saved' : 'error');
                }}>
                {portionLogState === 'saving'
                  ? 'Logging…'
                  : `Log this portion today${portion ? ` · ~${portion.calories} kcal` : ''}`}
              </button>
              {portionLogState === 'saved' && (
                <span role="status" style={{ fontWeight: 700, color: 'var(--color-accent)' }}>✓ Logged in today&apos;s tracker</span>
              )}
              {portionLogState === 'error' && (
                <span role="alert" style={{ fontWeight: 700, color: 'var(--color-danger)' }}>Couldn&apos;t log — tap again to retry</span>
              )}
            </div>
          )}
          <div style={{
            fontSize: 'var(--fs-caption)', lineHeight: 1.55, marginTop: 'var(--sp-1)',
            borderLeft: '2px solid var(--color-accent)', paddingLeft: '0.6rem',
          }}>
            <span style={{ fontWeight: 700, color: 'var(--color-accent)' }}>Why: </span>{why}
          </div>
          {meal.tags && meal.tags.length > 0 && (
            <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.6rem', flexWrap: 'wrap' }}>
              {meal.tags.map((t) => <span key={t} className="badge badge-grey">{t}</span>)}
            </div>
          )}
          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.9rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn-secondary"
              style={{ padding: '0.55rem 1rem', fontSize: 'var(--fs-caption)', display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-1)' }}
              onClick={() => setShowAlts((s) => !s)}>
              <RefreshIcon size={14} /> {showAlts ? 'Hide change options' : 'Change this meal'}
            </button>
            {alternatives.length > 0 && (
              <button type="button" className="btn-secondary"
                style={{ padding: '0.55rem 1rem', fontSize: 'var(--fs-caption)' }}
                onClick={() => { onSwap(meta.key, alternatives[0]); setShowAlts(false); }}>
                Regenerate this meal
              </button>
            )}
          </div>
          {showAlts && (
            <div className="fade-in-up" style={{ marginTop: '0.8rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-faint)', fontWeight: 600 }}>
                Your usual food, or choose from your inventory:
              </div>
              {alternatives.length === 0 && (
                <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>No change options yet. Add your usual meals in your profile.</div>
              )}
              {alternatives.map((alt) => (
                <div key={alt.name} className="inset-pane" style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', padding: '0.6rem 0.8rem' }}>
                  <FoodIcon label={alt.name} size={28} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 650, fontSize: 'var(--fs-caption)', color: 'var(--color-text)' }}>{alt.name}</div>
                    <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', fontVariantNumeric: 'tabular-nums' }}>
                      {alt.calories} kcal · P {alt.protein}g · {alt.prepTime}
                    </div>
                  </div>
                  <button type="button" className="btn-secondary"
                    style={{ padding: '0.45rem 0.9rem', fontSize: 'var(--fs-caption)', flexShrink: 0 }}
                    onClick={() => { onSwap(meta.key, alt); setShowAlts(false); }}>
                    Use this
                  </button>
                </div>
              ))}
              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.3rem' }}>
                <input className="input" value={ownText} onChange={(e) => setOwnText(e.target.value)}
                  placeholder="Your own suggestion" aria-label={`Your own suggestion for ${meta.label}`}
                  style={{ flex: 1, minWidth: 0 }} />
                <button type="button" className="btn-secondary"
                  style={{ padding: '0.55rem 1rem', fontSize: 'var(--fs-caption)', flexShrink: 0 }}
                  onClick={() => {
                    const result = ownSuggestionMeal(profile, SLOT_OF[meta.key], ownText);
                    if (!result.possible) { setOwnError(result.reason); return; }
                    onSwap(meta.key, {
                      name: result.meal.name, description: result.meal.description,
                      calories: result.meal.calories, protein: result.meal.protein,
                      carbs: result.meal.carbs, fat: result.meal.fat,
                      prepTime: 'Home', emoji: '', tags: [],
                    });
                    setShowAlts(false); setOwnText(''); setOwnError('');
                  }}>
                  Use mine
                </button>
              </div>
              {ownError && (
                <p role="status" style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-danger)', margin: 0 }}>{ownError}</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
