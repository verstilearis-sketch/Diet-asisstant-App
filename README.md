# Zaiq — Personalised Diet Planning Web App

**Live app:** https://diet-asisstant-app.vercel.app

Zaiq calculates a user's daily calorie needs from their height, weight, age,
activity level and goal, then builds a weekly meal plan from the food of the
user's own region — Kashmiri food for a Kashmir user, South Indian food for a
Tamil Nadu user. Special attention is given to Jammu & Kashmir, along with
deep coverage of the rest of India.

Most diet apps give the same generic menu to everyone, show calorie numbers
without any explanation, and make logging food a chore. Zaiq is built on three
ideas: **local food, explained numbers, and easy logging.**

| 3,970 Indian dishes | 337 Kashmiri dishes | 7-day meal plan | 100% local food mode |
|---|---|---|---|

---

## Table of Contents

- [Why Zaiq Exists](#why-zaiq-exists)
- [How It Works](#how-it-works)
- [Features in Detail](#features-in-detail)
- [The Meal Engine](#the-meal-engine)
- [Food Databases](#food-databases)
- [AI Coach and Smart Logging](#ai-coach-and-smart-logging)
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

## How It Works

1. **Sign in with Google** — one tap, no passwords to create or remember.
2. **Five-step onboarding** — Profile (age, height, weight, target weight),
   Goals (lose, maintain or gain, and how fast), Lifestyle (activity level,
   work type, metabolism, sleep), Preferences (region, cuisine mode, dietary
   preference, allergies, foods to avoid), and finally the generated plan.
3. **Your numbers** — BMI, BMR, TDEE and a daily calorie target are calculated
   and split into protein, carbohydrate and fat targets, plus a daily water
   goal.
4. **Your weekly plan** — seven days of breakfast, lunch, snacks and dinner
   from your region's dishes, rotated so the week does not repeat itself.
5. **Daily logging** — log meals by typing in normal words, uploading a plate
   photo, or scanning a barcode. Log exercise the same easy way. The
   dashboard tracks calories, macros, water, weight trend and streaks.
6. **AI health coach** — ask questions any time; answers are based on your
   own plan and real database values, not generic advice.

## Features in Detail

### Personalised nutrition targets

- **BMI** with category and healthy weight range.
- **BMR** calculated with two established formulas — Mifflin-St Jeor and
  Katch-McArdle — combined for a more reliable estimate, including a
  body-fat-aware path when the user provides body type or a photo.
- **TDEE** from activity level, occupation/work type and self-reported
  metabolism, instead of a single generic multiplier.
- **Goal-based calorie target** for weight loss, maintenance or gain, with a
  safe weekly rate of change and a minimum-calorie safety floor.
- **Macro split** — protein, carbohydrates and fat targets in grams, adjusted
  for the goal and dietary preference.
- **Water goal** based on body weight and activity.
- Every formula is explained on the app's **"How we hit your numbers"** page,
  in plain language with worked examples.

### Regional meal planning

- Dedicated **Jammu & Kashmir** coverage — Wazwan and everyday Kashmiri
  dishes, with location detection for Srinagar, Jammu and Ladakh.
- **All-India coverage** — North, South, East, West and North-East regional
  cuisines, each with its own dish pool.
- **Cuisine modes** — *Local* mode serves 100% food from the user's own
  region with no outside dishes leaking in; *Mixed* blends regional and
  pan-Indian dishes; *International* adds global options.
- **Dietary preferences** — vegetarian, non-vegetarian, eggetarian, vegan,
  Jain, halal, pescatarian and free-text restrictions are honoured by the
  meal filter (for example, a Jain plan never serves onion or garlic).
- **Allergies and avoid-lists** — anything the user marks is excluded from
  every generated plan.
- **Deterministic plans** — the same user profile produces the same plan, so
  a plan never changes randomly between visits.

### Dashboard and tracking

- Daily calorie and macro rings against target, water tracker, weight log
  with trend chart.
- **Weekly report** summarising adherence, averages and progress.
- **Mood calendar** to spot patterns between mood, food and consistency.
- **Grocery inventory** — track what is at home and get meal ideas from it.
- **Festival mode** — special menus and guidance for Indian festivals.
- Streaks and gentle motivation, designed mobile-first since most users are
  on phones.

### Content and help

- **Blog** with practical nutrition articles.
- **FAQ** covering how targets, plans and logging work.
- **How it works** and **The numbers** pages explaining the science simply.
- About, Privacy Policy and Terms pages.

## The Meal Engine

The meal engine is the heart of Zaiq. For each user it:

1. Resolves the user's region and cuisine mode to a dish pool.
2. Filters the pool by dietary preference, allergies, avoid-list and meal
   slot (breakfast dishes are not served at dinner).
3. Scores dishes against the user's remaining calorie and macro budget for
   that meal, favouring dishes that land close to target.
4. Applies a **rotation system** so a 7-day plan contains 21 different main
   dishes instead of repeating the same few meals.
5. Adapts over time — dishes the user logs and enjoys are favoured, skipped
   dishes fade out (adaptive taste learning).
6. Falls back gracefully — if a region's pool is thin for a slot, the engine
   widens the search step by step rather than serving an empty or wrong meal.

Portions are expressed in household measures (bowls, pieces, glasses) with
gram weights, so the plan is usable in a real kitchen.

## Food Databases

Zaiq's nutrition values come from bundled, verified data first — AI is only
ever a clearly labelled estimate for foods not in the database.

- **Unified Indian Cuisines Database** — 3,970 dishes with per-serving
  calories, protein, carbs, fat, fibre and serving size, including **337
  Kashmiri dishes**. Built by `scripts/build-cuisines-db.py`.
- **Indian foods table** — 1,551 foods compiled from published Indian
  nutrition databases. Built by `scripts/build-indian-foods.py`.
- **Local name matching** — regional names and spellings resolve to the right
  dish, e.g. "dama oluv" finds Dum Aloo, "haak" finds Kashmiri collard
  greens.
- **User dishes** — dishes users add themselves can be imported and reused
  (`scripts/import-user-dishes.py`).

Because the databases are bundled with the app, food lookup is instant and
works even on slow mobile networks.

## AI Coach and Smart Logging

- **AI health coach** — a chat assistant that knows the user's plan, targets
  and today's log, and answers using real database values. It explains,
  suggests swaps, and motivates; it never makes medical promises.
- **Meal parsing** — type "2 rotis, dal and a bowl of rice" and it becomes a
  logged meal with nutrition values, matched against the database first.
- **Photo logging** — upload a plate photo and get an identified dish with an
  estimated portion and nutrition, clearly marked as an estimate.
- **Barcode scanning** — scan packaged food barcodes from the phone camera.
- **Exercise logging** — type the activity in normal words; calories burned
  are estimated from standard MET values.
- **Recipe generation** — get a recipe for a planned dish, scaled to the
  user's portion.
- **Body-type estimation** — optional photo-based estimate to refine BMR.

All AI features run behind a provider-routing layer with automatic fallback,
so if one provider is slow or unavailable the request is retried on another
instead of failing. AI endpoints require sign-in and are rate-guarded.

## How Zaiq Is Different

| Point | Other Apps | Zaiq |
|---|---|---|
| Food | Same generic menu for everyone | User's own regional food, deep Kashmiri coverage |
| Numbers | No explanation | Every formula explained in simple language |
| Values | AI guesses that keep changing | Verified database first, AI only as labelled estimate |
| Logging | Search item by item | Type, photo or barcode; local names work |
| Repetition | Same dishes every day | Rotation — 21 different mains in 7 days |
| Made for | Western users first | Indian and J&K users from the start |
| Price | Paywall before value | Free, no subscriptions right now |

## Tech Stack

- **Next.js 16** (App Router) with **React 19** and **TypeScript**
- **Tailwind CSS v4** for styling
- **Recharts** for charts, **Lucide** for icons, **Framer Motion** for
  animation
- **Google OAuth** for sign-in (direct flow, so the consent screen shows the
  app's own domain)
- Secure cloud database for profiles, plans and daily logs, with row-level
  security so users can only ever access their own data
- AI services behind a provider-routing layer with automatic fallback
- Fully responsive and installable on mobile (PWA manifest); a native
  Android version is in progress
- Deployed on Vercel with a daily keepalive job so the database never
  auto-pauses and interrupts sign-in

## Project Structure

```
src/
  app/            Pages and API routes (see below)
  components/     UI components — dashboard shell, AI chat, calendars,
                  inventory, barcode scanner, photo upload, festival mode,
                  weekly report, navigation and footer
  lib/            Core logic
    calculations.ts   BMI, BMR, TDEE, macros, water, safety floors
    regions.ts        Region detection and cuisine definitions
    food-db.ts        Food database lookup and local-name matching
    ai-engine.ts      Meal generation and plan logic
    ai-providers.ts   AI provider routing with fallback
    adaptive.ts       Taste learning from user behaviour
    storage.ts        Profiles, plans and daily logs persistence
    festivals.ts      Festival menus and dates
    weekly-review.ts  Weekly report generation
  data/           Bundled food and cuisine databases, articles, info pages
scripts/          Database build and import scripts (Python)
public/           Static assets
```

## Pages and API Routes

**Pages**

| Route | Purpose |
|---|---|
| `/` | Landing page |
| `/auth` | Google sign-in / sign-up |
| `/auth/callback` | Completes Google sign-in |
| `/onboarding` | Five-step profile and plan setup |
| `/dashboard` | Daily plan, logging, coach, reports |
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
| `/api/parse-meal-photo` | Identify a dish from a plate photo |
| `/api/parse-exercise` | Turn typed activity into calories burned |
| `/api/recipe` | Generate a recipe for a planned dish |
| `/api/food-lookup` | Database food search |
| `/api/estimate-body-type` | Photo-based body-type estimate |
| `/api/auth/google/callback` | Google OAuth callback |
| `/api/keepalive` | Daily database keepalive (scheduled job) |

## Running the Project

Requirements: Node.js 20+ and npm.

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
```

Environment variables are documented in `.env.example`. Never commit real
keys — `.env.local` is git-ignored.

## Privacy and Safety

- Google sign-in only — Zaiq never sees or stores passwords.
- Row-level security: a user can only read and write their own profile,
  plans and logs.
- Users can delete all of their data from inside the app at any time.
- AI endpoints require authentication and are rate-guarded against abuse.
- Nutrition values from AI are always labelled as estimates.
- Zaiq gives general nutrition guidance, not medical advice, and never
  promises specific health outcomes. Calorie targets include a safety floor.

## Status and Roadmap

Zaiq is live and actively being built and improved. There are no
subscriptions right now.

Planned next:

- Native Android release
- Custom domain
- Deeper international cuisine coverage
- Partnerships with local gyms, dietitians and Kashmiri food brands in
  Jammu & Kashmir
- Continued expansion of regional dish databases

## Contributors

Built by **Salik & Yameen** — Integrated Master's in Data Science & AI,
Kashmir University.

Contributions, issues and suggestions are welcome — open an issue or a pull
request.
