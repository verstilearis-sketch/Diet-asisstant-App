# Zaiq — Personalised Diet Planning Web App

**Live app:** https://diet-asisstant-app.vercel.app

Zaiq calculates a user's daily calorie needs from their height, weight, age,
activity level and goal, then builds a weekly meal plan from the food of the
user's own region — Kashmiri food for a Kashmir user, South Indian food for a
Tamil Nadu user. Special attention is given to Jammu & Kashmir, along with
deep coverage of the rest of India and a growing international pool.

Most diet apps give the same generic menu to everyone, show calorie numbers
without any explanation, and make logging food a chore. Zaiq is built on three
ideas: **local food, explained numbers, and easy logging.** It is live and
actively being built — features below describe what is shipped today.

| 3,970 Indian dishes | 337 Kashmiri dishes | 1,806 instant recipes | 100% local food mode |
|---|---|---|---|

---

## Table of Contents

- [Why Zaiq Exists](#why-zaiq-exists)
- [How It Works](#how-it-works)
- [Features in Detail](#features-in-detail)
- [The Meal Engine](#the-meal-engine)
- [Instant Recipes](#instant-recipes)
- [Food Databases](#food-databases)
- [AI Coach and Smart Logging](#ai-coach-and-smart-logging)
- [Health, Medical and Occasions](#health-medical-and-occasions)
- [Design](#design)
- [How Zaiq Is Different](#how-zaiq-is-different)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Pages and API Routes](#pages-and-api-routes)
- [Running the Project](#running-the-project)
- [Privacy and Safety](#privacy-and-safety)
- [Status and Roadmap](#status-and-roadmap)
- [Contributors](#contributors)

---

## Why Zaiq Exists

A diet plan only works if the person can actually follow it. Plans built
around quinoa bowls and grilled salmon fail in Kashmir, where the kitchen runs
on rice, haak, rajma, wazwan dishes and noon chai. The same is true across
India — every region has its own food, its own names for dishes, and its own
way of eating.

Zaiq starts from the user's own plate. It detects or asks for the user's
region, then plans meals only from that region's real dishes, with verified
nutrition values, while still hitting a scientifically calculated calorie and
macro target. The numbers behind the plan are explained in simple language, so
the user understands *why* their target is what it is instead of blindly
trusting an app.

One rule governs everything: **the diet is built exactly on the user's
inputs.** Every input the app collects — allergies, foods to avoid, medical
conditions, budget, sleep, stress, favourite foods and cuisines, usual meals,
body photo, lab markers — must actually shape the plan, shopping list,
supplements, tips and coach answers. Nothing collected is silently ignored
or overridden.

## How It Works

1. **Sign in** — Google one-tap, or email sign-in/sign-up. Both paths have
   timeouts and automatic retry, so a slow phone network shows a clear
   message instead of an endless spinner.
2. **Onboarding** — profile (age in years, height in cm or feet/inches,
   weight, target weight), goals (lose, maintain or gain, and how fast),
   lifestyle (activity level, work type, metabolism, sleep, stress),
   preferences (region, cuisine mode, dietary preference, allergies, foods
   to avoid, favourite foods and multiple favourite cuisines, budget), and
   an optional health step (medical conditions; lab values are added later,
   never demanded during sign-up). Much of it is quick and visual: swipe
   cards for foods you love, drinks and healthy additions, usual-meals
   cards you keep or discard, religion-aware occasion tabs, and body-type
   figures with plain labels. A completion meter tracks progress, the
   final step is **Create profile**, and the plan personalises fully once
   the profile is 100% complete. Adults only — under-18s are blocked at
   onboarding. Selected options stay clearly visible in both light and
   dark mode.
3. **Your numbers** — BMI, BMR, TDEE and a daily calorie target are calculated
   and split into protein, carbohydrate and fat targets, plus a daily water
   goal.
4. **Your weekly plan** — seven days of breakfast, lunch, snacks and dinner
   from your region's dishes, rotated so the week does not repeat itself.
   Every meal card says how much to eat, in grams and home units.
5. **Daily logging** — log meals by typing in normal words, speaking
   (voice dictation), uploading a plate or wrapper photo, or scanning a
   barcode. Log exercise the same easy way. The dashboard tracks calories,
   macros, water, mood, weight trend and streaks.
6. **AI health coach** — ask questions any time; answers are based on your
   own plan, every input you gave, and real database values, not generic
   advice.

## Features in Detail

### Personalised nutrition targets

- **BMI** with category and healthy weight range.
- **BMR** calculated with two established formulas — Mifflin-St Jeor and
  Katch-McArdle — combined for a more reliable estimate, including a
  body-fat-aware path when the user provides body type or a photo.
- **TDEE** from activity level, occupation/work type and self-reported
  metabolism, instead of a single generic multiplier.
- **Goal-based calorie target** for weight loss, maintenance or gain, with a
  safe weekly rate of change and a hard minimum-calorie safety floor —
  **1,200 kcal/day for women, 1,500 kcal/day for men** — so an aggressive
  goal can never produce a dangerously low target.
- **Macro split** — protein, carbohydrates and fat targets in grams, adjusted
  for the goal and dietary preference.
- **Water goal** based on body weight and activity, with reminders and a
  build-up note from the user's current intake; users with kidney or
  blood-pressure conditions get a caution to follow their doctor's fluid
  target.
- Every formula is explained on the app's **"How we hit your numbers"** page,
  in plain language with worked examples.

### Regional meal planning

- Dedicated **Jammu & Kashmir** coverage — Wazwan and everyday Kashmiri
  dishes, Jammu and Ladakh dishes, Kashmiri bakery breakfasts (girda, tsot,
  noon chai, kehwa), with location detection for Srinagar, Jammu and Ladakh.
  Drinks follow the region too — noon chai stays Kashmiri.
- **All-India coverage** — North, South, East, West and North-East regional
  cuisines, each with its own dish pool, plus everyday Indian dishes.
- **International pool** — 107 world dishes (Italian, Mexican, Japanese,
  Korean, Thai and more) for users who want global variety.
- **Cuisine modes** — *Local* mode serves 100% food from the user's own
  region with no outside dishes leaking in; *Mixed* blends regional and
  pan-Indian dishes; *International* adds global options.
- **Multiple favourite cuisines** — users can pick as many as they like
  (Kashmiri, North Indian, South Indian, Punjabi, Mughlai, Chinese,
  Continental, Middle Eastern, or free text); the engine boosts dishes
  matching any of them, while local mode stays 100% the user's region.
- **Dietary preferences** — vegetarian, non-vegetarian, eggetarian, vegan,
  Jain, halal, pescatarian and free-text restrictions are honoured by the
  meal filter (for example, a Jain plan never serves onion or garlic).
- **Allergies and avoid-lists** — anything the user marks is excluded from
  every generated plan, shopping list, supplement suggestion, tip and coach
  answer. Free-text entries like "he avoids eggs" are parsed properly, and
  lactose and gluten intolerance are hard filters, not soft nudges.
- **Portion guide** — every meal card shows how much to eat: grams plus
  home units (katori, roti, girda/tsot piece, cup, palm-sized portion,
  matchbox piece of paneer, nut counts), always marked as an estimate.
  Example: "Eat ~2 katori rajma (~280g) + 2 katori rice (~260g)".
- **Deterministic, per-user plans** — the same user always reproduces the
  same plan, while two users with identical details still get different
  plans. Different inputs genuinely produce different calories, protein,
  region, veg/non-veg and goal plans.

### Dashboard and tracking

- Showcase dashboard with daily calorie and macro rings against target,
  meal cards, water tracker with reminders, weight log with trend chart.
  A new plan starts tomorrow, so today is never rewritten under the user.
- **Daily meal schedule** — the day written the way a diet plan is handed
  over: early morning, movement, breakfast, brunch, lunch with options,
  evening snack, dinner, before bed. It is built only from the user's
  usual and loved foods and chosen healthy additions, adapts to the goal,
  and allergies/avoid-lists remove lines from it.
- A visible **Recipe** button on every meal card, meal option and home
  meal row opens the recipe sheet (with Watch on YouTube) without needing
  to expand anything first.
- **Mood map/calendar** to spot patterns between mood, food and consistency.
- **Weekly report** and a **Wrapped** summary of progress.
- **Grocery inventory and shopping list** — track what is at home, get meal
  ideas from it, and a shopping list filtered by avoids, allergies, diet
  and budget (no eggs in the inventory of a user who avoids eggs).
- **Festival and religious-occasion guidance** (see below).
- **Accounts** — profile (with profile photo), data export, session
  management and full data deletion from inside the app. Recent sessions
  are shown as clean device rows — device icon, browser, place, last
  active, with the current device badged on top. Resetting data also
  clears stored consent.
- Streaks and gentle motivation, designed mobile-first since most users are
  on phones.

### Content and help

- **Blog** with practical nutrition articles.
- **FAQ** covering how targets, plans and logging work.
- **How it works** and **The numbers** pages explaining the science simply.
- About, Privacy Policy and Terms pages, with proper search-engine setup
  (robots and sitemap).

## The Meal Engine

The meal engine is the heart of Zaiq. For each user it:

1. Resolves the user's region and cuisine mode to a dish pool.
2. Filters the pool by dietary preference, allergies, avoid-list and meal
   slot (breakfast dishes are not served at dinner). Medical conditions
   soft-boost suitable dishes and demote unsuitable ones.
3. Scores dishes against the user's remaining calorie and macro budget for
   that meal, favouring dishes that land close to target, and boosts
   favourite foods, favourite cuisines and usual meals.
4. Applies a **rotation system** so a 7-day plan contains 21 different main
   dishes instead of repeating the same few meals.
5. Adapts over time — dishes the user logs and enjoys are favoured, skipped
   dishes fade out (adaptive taste learning).
6. Falls back gracefully — if a region's pool is thin for a slot, the engine
   widens the search step by step rather than serving an empty or wrong meal,
   and never breaks diet or allergy rules to fill a slot.

Portions are expressed in household measures with gram weights, so the plan
is usable in a real kitchen.

## Instant Recipes

Recipes no longer wait on AI. A recipe request resolves in this order:

1. **Bundled dataset** — 267 Kashmiri recipes (and more) ship with the app,
   matched fuzzily by dish name, ingredient-checked against the user's
   restrictions, quantities scaled to servings. Instant, no network.
2. **Shared recipe cache** — a recipe generated once for any user is stored
   in a shared cache table, so the next user who asks gets it instantly.
3. **Template engine** — recognises the cooking pattern from the dish name
   (noodle, wrap, rice, egg, wok and more, Indian and world patterns) and
   builds ingredients and steps in code, scaled to servings, with
   vegetarian/vegan/gluten-free swaps. About 1,806 dishes resolve instantly
   with zero AI.
4. **AI last fallback** — only a genuinely new dish reaches AI, and its
   result joins the shared cache for everyone after.

Every recipe sheet also has a **Watch on YouTube** button that opens a video
search for the dish in a new tab.

## Food Databases

Zaiq's nutrition values come from bundled, verified data first — AI is only
ever a clearly labelled estimate for foods not in the database.

- **Unified Indian Cuisines Database** — 3,970 dishes with per-serving
  calories, protein, carbs, fat, fibre and serving size, including **337
  Kashmiri dishes**. Built by `scripts/build-cuisines-db.py`.
- **Indian foods table** — 1,551 foods compiled from published Indian
  nutrition databases. Built by `scripts/build-indian-foods.py`.
- **Meal pools** — regional dish pools including 103 recently added J&K and
  everyday Indian dishes and 81 world dishes (107-dish international pool).
- **Instant logging table** — 200+ packaged and everyday foods and drinks
  (biscuits, namkeen, chips, instant noodles, oats, cornflakes, soft drinks)
  resolve locally before any AI call, so logging "Lays chips" is instant.
- **Local name matching** — regional names and spellings resolve to the right
  dish, e.g. "dama oluv" finds Dum Aloo, "haak" finds Kashmiri collard
  greens.
- **User dishes** — dishes users add themselves can be imported and reused
  (`scripts/import-user-dishes.py`).

Because the databases are bundled with the app, food lookup is instant and
works even on slow mobile networks.

## AI Coach and Smart Logging

- **AI health coach** — a chat assistant that sees every input the user
  gave (goal, weight, age, activity, restrictions, allergies, foods to
  avoid, favourites, location, budget, sleep, stress, usual meals, medical
  conditions, body analysis) plus today's log, and answers using real
  database values. A hard never-recommend rule stops it suggesting any food
  matching the user's allergies, avoid-list or restrictions. It explains,
  suggests swaps, and motivates; it never makes medical promises.
- **Meal parsing** — type "2 rotis, dal and a bowl of rice" and it becomes a
  logged meal with nutrition values, matched against the local tables and
  database first; AI only estimates genuinely unknown foods.
- **Voice dictation** — speak instead of typing, with AI cleanup of the
  transcript. Microphone and location permissions are correctly allowed
  for the site itself.
- **Photo logging** — upload a plate photo and get an identified dish with an
  estimated portion and nutrition, clearly marked as an estimate. Wrapper
  photos ask for grams so packaged food is logged accurately.
- **Barcode scanning** — scan packaged food barcodes from the phone camera,
  with detection fixes for Chrome, Safari and in-app browsers.
- **Exercise logging** — type the activity in normal words (including gym
  days and rep-based moves); calories burned are estimated instantly from
  standard MET values and body weight, shown as a conservative **~kcal**
  estimate with its assumptions, never as an exact figure. AI is only a
  fallback for unrecognised activities.
- **Body-photo analysis** — an optional, separate body-photo upload (distinct
  from the profile photo) estimates body type, fat distribution, muscle
  level, frame and waist definition, suggests plan focus areas, and feeds
  the calorie maths and coach. The photo itself is discarded after
  analysis; the result is a rough estimate, not a measurement.

All AI features run behind a provider-routing layer with **sequential**
fallback: our AI processing providers are tried one at a time, a backup is
only called after a failure, and a keyless last resort runs only when
everything else has failed — user data is never sprayed to every provider
at once. The coach chain is hardened for reliability: conversation history
is normalised before sending, replies are buffered so a provider failing
mid-reply fails over cleanly instead of truncating, models rotate within a
provider when one hits its quota, and a bounded retry pass covers
transient failures. If every provider is genuinely unreachable, a
topic-aware offline reply still answers the actual question (creatine,
protein, fasting, sleep and more, with the usual medical disclaimers)
instead of a generic fallback. AI endpoints require sign-in and are
rate-guarded.

## Health, Medical and Occasions

- **Medical conditions checklist** in onboarding — hypertension, diabetes,
  cholesterol, thyroid, PCOS, lactose/gluten intolerance and more. The plan
  and coach encourage suitable foods and avoid unsuitable ones, with plain
  reasons, always filtered against the user's allergies and avoid-list.
- **Lab markers** — optional cholesterol/LDL/HDL, blood sugar/HbA1c, blood
  pressure, uric acid, vitamins and thyroid values. A lab-report photo can
  be uploaded to read values from; **the report itself is never stored**,
  and the user confirms every value before it is used.
- **No diagnosis, no medication advice** — Zaiq adjusts food guidance only
  and tells users to follow their doctor for anything medical.
- **Supplements** respect inputs too: lichen-based vitamin D3 for vegans,
  no creatine with kidney conditions, algae omega-3 instead of fish oil
  for fish-avoiders and vegetarians.
- **Religious occasions for all religions** — Hindu (29 occasions),
  Christian (12), Muslim (11), Sikh (10), Jain (10) and Buddhist (7),
  including Ramadan, Navratri, Lent, Paryushana and more. Dates roll
  forward yearly so occasions never vanish next year, lunar dates are
  labelled "expected", and the app always asks before adapting a plan —
  religion is only ever what the user told us, never inferred.

## Design

- Warm white background, pure white cards, brand green. **Light theme is
  the default everywhere** — phone and laptop open looking the same; dark
  mode or follow-system applies only when the user explicitly picks it in
  the theme toggle, which sits in the sidebar list like every other
  option.
- **Liquid-glass** surfaces and an **Orbit hero** on the front page: a 3D
  ring of curved glass food cards orbiting a central ZAIQ wordmark that
  gently swings left-right, smaller on phones, clear of the copy,
  respecting reduced-motion settings.
- Real **3D food renders** — including a dedicated render for every drink
  card (kahwa, noon chai, chaas, coconut water, infused water and more),
  so each card shows its own food — drawn food icons, and a consistent
  type system (Fraunces display + Instrument body) with tinted glass
  cards in both themes.
- **Swipe decks with proper physics** — foods-you-love, drinks and health
  cards stick to the finger, tilt as they drag, fling off left or right
  past the threshold, and snap back if released early, with the next card
  rising underneath. Buttons trigger the same animation.
- Phone-first polish throughout: a phone type scale (headings and numbers
  sized for small screens, desktop unchanged), organised sign-up and
  dashboard layouts at phone widths, dock fits small phones, safe-area
  insets, 16px inputs so mobile browsers do not zoom, labelled
  navigation.

## How Zaiq Is Different

| Point | Other Apps | Zaiq |
|---|---|---|
| Food | Same generic menu for everyone | User's own regional food, deep Kashmiri coverage |
| Numbers | No explanation | Every formula explained in simple language |
| Values | AI guesses that keep changing | Verified database first, AI only as labelled estimate |
| Speed | Spinner while AI thinks | Instant recipes and logging from bundled data |
| Portions | "Eat rajma" — how much? | Grams + katori/palm/cup on every meal card |
| Inputs | Collected, then ignored | Every input shapes plan, shopping, tips, coach |
| Logging | Search item by item | Type, speak, photo or barcode; local names work |
| Repetition | Same dishes every day | Rotation — 21 different mains in 7 days |
| Made for | Western users first | Indian and J&K users from the start |
| Price | Paywall before value | Free, no subscriptions right now |

## Tech Stack

- **Next.js 16** (App Router) with **React 19** and **TypeScript**
- **Tailwind CSS v4** for styling, liquid-glass design system, dark mode
- **Recharts** for charts, **Lucide** for icons, **Framer Motion** for
  animation
- **Google OAuth** for sign-in (direct flow, so the consent screen shows the
  app's own domain), plus email sign-in/sign-up
- Secure cloud database for profiles, plans, daily logs and the shared
  recipe cache, with row-level security so users can only ever access
  their own data
- AI services behind a sequential provider-routing layer with automatic
  fallback
- Fully responsive and installable on mobile (PWA manifest)
- **Android app** — a native shell that signs in natively, then loads the
  live website, so the app always looks and behaves exactly like the web
  version and web updates reach it automatically. Session handoff uses a
  short-lived, single-use one-time code (60 seconds) exchanged server-side;
  raw session tokens never travel in a URL.
- Automated tests (`npm test`) covering calculations, medical logic,
  barcode, body photo, height input, dictation, milestones, onboarding
  flow, usual meals, daily schedule, food images, theme defaults and
  coach fallback behaviour
- Deployed on Vercel with a daily keepalive job so the database never
  auto-pauses and interrupts sign-in

## Project Structure

```
src/
  app/            Pages and API routes (see below), robots.ts, sitemap.ts
  components/     UI components — dashboard shell and showcase, orbit hero,
                  AI chat, calendars, inventory, barcode scanner, photo
                  capture, festival mode, mood calendar, medical health,
                  weekly report, theme toggle, voice input, navigation
  lib/            Core logic
    calculations.ts   BMI, BMR, TDEE, macros, water, calorie safety floors
    regions.ts        Region detection and cuisine definitions
    food-db.ts        Food database lookup and local-name matching
    ai-engine.ts      Meal generation, plan, shopping, supplements, tips
    ai-providers.ts   Sequential AI provider routing with fallback
    coach-fallback.ts Coach history normalisation, topic-aware offline replies
    daily-schedule.ts Daily meal schedule built from usual/loved foods
    usual-meals.ts    Usual-meals cards: keep/discard, plan seeding
    profile-completion.ts  Onboarding completion meter and gating
    recipe-lookup.ts  Instant recipe resolution order
    recipe-cache.ts   Shared recipe cache
    recipe-template.ts  No-AI template recipe engine
    portions.ts       Portion guide: grams + home units
    medical.ts        Medical conditions and lab-marker guidance
    occasions.ts      Religious occasions, all religions, yearly roll-forward
    festivals.ts      Festival menus and dates
    body-photo.ts     Body-photo analysis
    packaged.ts       Instant packaged-food logging table
    offline-estimate.ts  Instant food/exercise estimates (MET-based)
    adaptive.ts       Taste learning from user behaviour
    storage.ts        Profiles, plans and daily logs persistence
    account-data.ts   Export, sessions and account data handling
    weekly-review.ts  Weekly report generation
  data/           Bundled food and cuisine databases, articles, info pages
scripts/          Database build and import scripts (Python)
schema/           Database schema (schema.sql)
tests/            Automated tests (node --test)
public/           Static assets, hero and body-type images
```

## Pages and API Routes

**Pages**

| Route | Purpose |
|---|---|
| `/` | Landing page with orbit hero |
| `/auth` | Google / email sign-in and sign-up |
| `/auth/callback` | Completes Google sign-in |
| `/auth/app` | Native-app session handoff (one-time code) |
| `/onboarding` | Profile, goals, lifestyle, preferences, health setup |
| `/dashboard` | Daily plan, logging, coach, reports, accounts |
| `/how-it-works` | How Zaiq works, explained simply |
| `/numbers` | The science behind your targets |
| `/faq` | Frequently asked questions |
| `/blog` | Nutrition articles |
| `/about` | About Zaiq |
| `/privacy`, `/terms` | Privacy Policy and Terms |

**API routes** (sign-in required unless noted)

| Route | Purpose |
|---|---|
| `/api/chat` | AI health coach |
| `/api/parse-meal` | Turn typed text into a logged meal |
| `/api/parse-meal-photo` | Identify a dish from a plate/wrapper photo |
| `/api/parse-exercise` | Turn typed activity into calories burned |
| `/api/parse-lab-report` | Read lab values from a report photo (never stored) |
| `/api/polish-dictation` | Clean up voice-dictation transcripts |
| `/api/recipe` | Recipe lookup: dataset, cache, template, AI last |
| `/api/food-lookup` | Database food search |
| `/api/estimate-body-type` | Photo-based body analysis |
| `/api/auth/google/callback` | Google OAuth callback |
| `/api/auth/handoff` | Mint/exchange one-time native-app handoff codes |
| `/api/session-log` | Session records for the accounts page |
| `/api/provider-diagnostics` | Signed-in service health check (no provider names) |
| `/api/keepalive` | Daily database keepalive (scheduled job) |

## Running the Project

Requirements: Node.js 22.6+ and npm.

```bash
npm install
cp .env.example .env.local   # fill in your own values
npm run dev
```

Then open the development URL printed in your terminal.

Other commands:

```bash
npm run build   # production build
npm run start   # serve the production build
npm run lint    # ESLint
npm test        # automated tests
```

Environment variables are documented in `.env.example`. Never commit real
keys — `.env.local` is git-ignored. The database schema lives in
the schema file in the repo.

## Privacy and Safety

- Google/email sign-in — Zaiq never sees or stores passwords.
- Row-level security: a user can only read and write their own profile,
  plans and logs.
- Users can export their data, review sessions, and delete all of their
  data from inside the app at any time; resetting also clears consent.
- Body photos are analysed once and discarded; lab-report uploads are read
  for values the user confirms and never stored.
- AI providers are tried sequentially, never all at once with user data,
  and are never named in the app. AI endpoints require authentication and
  are rate-guarded against abuse.
- Nutrition and exercise values from AI or estimation are always labelled
  as estimates, with conservative figures.
- Zaiq gives general nutrition guidance, not medical advice: no diagnosis,
  no medication advice, no promised health outcomes. Calorie targets
  include the 1,200/1,500 safety floor, and under-18s are blocked.

## Status and Roadmap

Zaiq is live and actively being built and improved. There are no
subscriptions right now.

Recently shipped: redesigned onboarding (swipe decks with proper physics,
usual-meals cards, completion meter, Create profile), daily meal schedule
that adapts to the goal, plans starting tomorrow, a visible Recipe button
on every meal, coach reliability overhaul with topic-aware offline
replies, light theme by default with a proper phone type scale, organised
phone layouts, Meta-style recent sessions, dedicated drink renders, and
the same-as-web Android shell. Earlier: instant recipes and logging,
portion guides, medical/lab health step, liquid-glass orbit design, voice
dictation, camera/barcode logging, body-photo analysis, and religious
occasions for all religions.

Planned next:

- Android release polish (all-phone compatibility)
- Custom domain
- Deeper international and regional cuisine coverage
- Partnerships with local gyms, dietitians and Kashmiri food brands in
  Jammu & Kashmir
- Continued expansion of regional dish databases

## Contributors

Built by **Salik & Yameen** — Integrated Master's in Data Science & AI,
Kashmir University.

Contributions, issues and suggestions are welcome — open an issue or a pull
request.
