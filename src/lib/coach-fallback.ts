// Coach resilience helpers: history normalisation + topic-aware offline
// replies. Pure functions, unit-tested in tests/coach-fallback.test.mjs.

export interface CoachMessage {
  role: string;
  content: string;
}

/** Normalise chat history for strict providers.
 *  The client seeds the conversation with a coach greeting, so raw history
 *  starts with an assistant/model turn — strict chat APIs reject that
 *  (prefilled model turn), which silently killed the primary provider on
 *  every early conversation. Drop leading assistant turns, merge
 *  consecutive same-role turns, and guarantee the history starts and ends
 *  with a user turn. */
export function normalizeChatHistory(messages: CoachMessage[]): { role: 'user' | 'assistant'; content: string }[] {
  const out: { role: 'user' | 'assistant'; content: string }[] = [];
  for (const m of messages) {
    const content = String(m.content ?? '').trim();
    if (!content) continue;
    const role = m.role === 'user' ? 'user' : 'assistant';
    if (out.length === 0 && role === 'assistant') continue; // greeting / prefill
    const last = out[out.length - 1];
    if (last && last.role === role) last.content += `\n${content}`;
    else out.push({ role, content });
  }
  while (out.length && out[out.length - 1].role === 'assistant') out.pop();
  return out;
}

export interface OfflineContext {
  goal?: string;
  kcal?: number;
  kg?: number;
  hydrationPlan?: string;
  today?: {
    breakfast?: string;
    lunch?: string;
    dinner?: string;
    totalCalories?: number;
    totalProtein?: number;
  } | null;
}

const DISCLAIMER =
  'This is general information, not medical advice — if you have a medical condition or take medication, check with your doctor first.';

/** Keyword-based offline reply that actually answers the question asked.
 *  Word boundaries everywhere: the old substring match routed
 *  "I want to take creatine" to the meal-plan summary because
 *  cr-EAT-ine contains "eat". */
export function offlineCoachReply(rawQuestion: string, ctx: OfflineContext = {}): string {
  const q = ` ${rawQuestion.toLowerCase()} `;
  const goal = ctx.goal || 'health';
  const kcal = ctx.kcal ?? 2000;
  const kg = ctx.kg ?? 70;
  const today = ctx.today ?? undefined;
  const proteinTarget = Math.round(kg * 2);
  const has = (re: RegExp) => re.test(q);

  // ── Supplements first — specific beats generic ──
  if (has(/\bcreatine\b/)) {
    return `Creatine monohydrate is one of the most researched supplements out there, and for most healthy adults it's considered safe and effective for strength and muscle. The standard approach is 3–5g once a day, every day (no loading phase needed), mixed in water or a shake — timing doesn't matter much, consistency does. Drink enough water through the day, and expect the scale to tick up ~0.5–1kg in the first weeks from water held in the muscle, which is normal and not fat. It works best alongside resistance training and hitting your protein target (~${proteinTarget}g/day for you). ${DISCLAIMER}`;
  }
  if (has(/\bwhey\b|\bprotein powder\b|\bprotein shake\b/)) {
    return `Whey protein is just a convenient way to hit your protein target — around ${proteinTarget}g/day at ${kg}kg. One scoop is typically 20–25g protein; use it when food alone falls short, not as a meal replacement by default. If dairy bothers you, look at whey isolate or a plant-based blend. Food first where you can: eggs, chicken, Greek yogurt, paneer, lentils and tofu all count the same toward the target. ${DISCLAIMER}`;
  }
  if (has(/\bsupplement|vitamin|omega|magnesium|multivitamin|fish oil|ashwagandha|pre.?workout|bcaa|collagen\b/)) {
    return `Most supplements are optional if your diet covers the basics — protein (~${proteinTarget}g/day for you), enough total calories (${kcal} kcal/day), varied vegetables, and sleep. The ones with the strongest evidence for most people are creatine monohydrate for training, vitamin D if you're deficient or rarely in the sun, and omega-3 if you never eat oily fish. Be wary of fat burners and detox products — they rarely do what the label promises. ${DISCLAIMER}`;
  }
  if (has(/\bcaffeine|coffee|preworkout\b/)) {
    return `Caffeine can help training performance — roughly 100–200mg (about one strong coffee) 30–60 minutes before a workout is a common range. Keep total intake moderate, and cut it off by early afternoon so it doesn't wreck your sleep, which matters more for your ${goal} goal than any stimulant. ${DISCLAIMER}`;
  }

  // ── Core topics ──
  if (has(/\bwater\b|\bhydrat\w*|\bthirst\w*/)) {
    return `Aim for ${ctx.hydrationPlan ?? '2–3 liters'} of water daily — a glass first thing in the morning and one before each meal is a solid baseline. Pale-yellow urine is a simple sign you're drinking enough.`;
  }
  if (has(/\bprotein\b/)) {
    return today?.totalProtein
      ? `Your meals today add up to about ${Math.round(today.totalProtein)}g protein, against a ${proteinTarget}g target at ${kg}kg — top it up with Greek yogurt, eggs, paneer or a whey shake if you're short.`
      : `Target around ${proteinTarget}g of protein per day at ${kg}kg bodyweight. Reliable sources: chicken, eggs, Greek yogurt, paneer, lentils, tofu. Spread it across meals — roughly a palm-sized portion of protein food at each one.`;
  }
  if (has(/\bmuscle\b|\bbulk\w*|\bgain\b.*\bweight\b|\bweight\b.*\bgain\b/)) {
    return `For muscle gain, eat slightly above maintenance — your plan's ${kcal} kcal/day is the anchor — hit ~${proteinTarget}g protein daily, and train with progressive resistance 3–5 times a week. Aim for slow scale movement (about 0.25–0.5% of bodyweight per week); faster than that is mostly fat. Sleep 7–9 hours — that's when the growth actually happens.`;
  }
  if (has(/\bcalori\w*|\blose\b|\bweight\b|\bfat\b|\bslim\b|\bbelly\b/)) {
    return `Your target is ${kcal} kcal/day for ${goal}. A practical split: ~25% breakfast, 35% lunch, 30% dinner, 10% snacks — and consistency 5–6 days a week matters more than one perfect day. Keep protein near ${proteinTarget}g so the weight you lose is fat, not muscle, and walk daily — steps are the most underrated fat-loss tool.`;
  }
  if (has(/\btired\b|\bsleep\b|\benergy\b|\bfatigue\b|\bexhaust\w*/)) {
    return `Aim for 7–9 hours of sleep — short sleep raises hunger hormones, tanks training recovery, and makes sticking to ${kcal} kcal much harder. Fixed wake time, screens dimmed an hour before bed, and caffeine cut off by early afternoon help most people within a week.`;
  }
  if (has(/\bexercise\b|\bworkout\b|\bgym\b|\btraining\b|\bcardio\b|\brun\w*|\bwalk\w*/)) {
    return `Pair your nutrition with 3 strength sessions per week plus ~150 minutes of moderate cardio (brisk walking counts). Eat protein within a couple of hours after training, and don't fear carbs around workouts — they fuel performance and recovery.`;
  }
  if (has(/\bfast\w*|\bramadan\b|\bsehri\b|\biftar\w*/)) {
    return `For fasting days, anchor sehri with slow-digesting protein and fibre (eggs, yogurt, oats, lentils) plus plenty of water, and break the fast gently — dates and water, then a protein-rich meal rather than one huge fried spread. Keep total intake near your ${kcal} kcal target across the eating window and train light, ideally after iftari. ${DISCLAIMER}`;
  }
  if (has(/\bdiabetes\b|\bblood sugar\b|\bcholesterol\b|\bblood pressure\b|\bthyroid\b|\bpcos\b/)) {
    return `With conditions like that, the basics carry extra weight: consistent meal timing, high-fibre whole foods, protein at every meal (~${proteinTarget}g/day for you), limited added sugar and refined carbs, and daily walking — especially a 10-minute walk after meals. Your plan already builds around ${kcal} kcal/day. ${DISCLAIMER} Please keep your doctor in the loop on any diet change.`;
  }
  if (has(/\bbloat\w*|\bdigestion\b|\bconstipat\w*|\bacidity\b|\bgas\b|\bstomach\b/)) {
    return `For digestion: eat slowly, build fibre up gradually (vegetables, lentils, whole grains) with enough water, and walk 10 minutes after meals. Very large, fatty, late-night meals are the usual trigger for acidity and bloating. If symptoms persist or worsen, get checked in person. ${DISCLAIMER}`;
  }
  if (has(/\bhair\b|\bskin\b|\bacne\b/)) {
    return `Hair and skin mostly reflect the basics: enough protein (~${proteinTarget}g/day for you), enough total calories — crash dieting shows up in hair within weeks — varied vegetables, sleep, and not over-restricting fats. Persistent hair fall or acne deserves a blood test (iron, vitamin D, thyroid are common culprits) rather than a supplement guess. ${DISCLAIMER}`;
  }
  if (has(/\beat\b|\beating\b|\bmeal\w*|\bhungry\b|\bbreakfast\b|\blunch\b|\bdinner\b|\bsnack\w*|\bfood\b|\bdiet\b/)) {
    return today?.lunch
      ? `Today's plan has ${today.breakfast ?? 'a light breakfast'} for breakfast, ${today.lunch} for lunch and ${today.dinner ?? 'a balanced dinner'} for dinner — about ${today.totalCalories ?? kcal} kcal in all.`
      : `Your plan is built around ${kcal} kcal/day — check today's meals on your dashboard for exactly what's next.`;
  }
  if (has(/^\s*(hi|hey|hello|help)\b/)) {
    return `Hi — I'm your health coach. Ask me about nutrition, meals, hydration, supplements, or training.`;
  }

  const tips = [
    `For your ${goal} goal at ${kcal} kcal/day, prioritize whole foods — lean protein, complex carbs, and vegetables at every meal.`,
    `At ${kcal} kcal/day, the biggest lever is consistency: hitting your target 5–6 days a week beats a perfect 3 days followed by a blowout weekend.`,
    `Drink 500ml of water 20–30 minutes before lunch and dinner — it makes staying inside ${kcal} kcal much easier.`,
  ];
  let h = 0;
  for (let i = 0; i < q.length; i++) h = (h * 31 + q.charCodeAt(i)) >>> 0;
  return tips[h % tips.length];
}
