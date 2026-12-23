# Zaiq — Personalised Diet Planning Web App

**Live:** https://diet-asisstant-app.vercel.app

Zaiq calculates a user's daily calorie needs from their height, weight, age, activity level and goal, then creates a weekly meal plan from the food of the user's own region — Kashmiri food for a Kashmir user, South Indian food for a Tamil Nadu user. Special attention is given to Jammu & Kashmir, along with the rest of India.

Most diet apps give the same generic menu to everyone, show calorie numbers without explanation, and make logging boring. Zaiq is built on three ideas: **local food, explained numbers, and easy logging.**

| 3,970 Indian dishes | 337 Kashmiri dishes | 7-day meal plan | 100% local food mode |
|---|---|---|---|

## Features

- **Personalised targets** — BMI, BMR (Mifflin-St Jeor + Katch-McArdle together), TDEE from activity, work type and metabolism, then a goal-based calorie target split into protein, carbs and fat. Every formula is explained on the app's "How we hit your numbers" page.
- **Regional meal engine** — local mode serves only the user's own region's dishes, with strict dietary preference, allergy and avoid-list filtering, and a rotation system so a 7-day plan has 21 different main dishes.
- **Food database** — 3,970 Indian dishes with nutrition values (337 Kashmiri), plus 1,551 Indian foods from published nutrition databases. Local names work, e.g. "dama oluv" = Dum Aloo.
- **AI health coach** — answers according to the user's own plan, using real database values.
- **Easy logging** — type what you ate in normal words, upload a plate photo, or scan a barcode. The database is checked first; AI is used only as a clearly labelled estimate.
- **More** — exercise logging, grocery inventory, mood calendar, weekly report, festival mode, blog and FAQ.
- **Privacy** — Google sign-in (no passwords stored), users see only their own data, data can be deleted anytime, and no medical promises are made.

## How Zaiq Is Different

| Point | Other Apps | Zaiq |
|---|---|---|
| Food | Same generic menu | Own regional food, deep Kashmiri coverage |
| Numbers | No explanation | Every formula explained simply |
| Values | AI guesses, keep changing | Verified database first, AI as estimate |
| Logging | Search item by item | Type, photo, barcode; local names work |
| Repetition | Same dishes daily | Rotation, 21 different mains in 7 days |
| Made for | Western users first | Indian & J&K users from the start |

## Tech Stack

- **Next.js 16, React 19, TypeScript**
- **Tailwind CSS v4** for styling, **Recharts** for charts, **Lucide** icons, **Framer Motion** animation
- **Google OAuth** sign-in
- Secure cloud database for profiles, plans and daily logs
- AI services behind a provider-routing layer with automatic fallback
- Fully responsive, installable on mobile; a native Android version is in progress

## Getting Started

```bash
npm install
cp .env.example .env.local   # fill in your own values
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Project Structure

```
src/
  app/          Pages (landing, onboarding, dashboard, blog, FAQ, privacy, terms)
                and API routes (AI coach, meal parsing, food lookup, auth)
  components/   UI components (dashboard shell, chat, calendars, inventory, ...)
  lib/          Nutrition calculations, meal engine, regions, food lookup
  data/         Bundled food and cuisine databases
scripts/        Database build scripts
```

## Status

Actively being built and improved. No subscriptions right now. Future work: native Android release, custom domain, deeper international coverage, and partnerships with local gyms, dietitians and Kashmiri food brands in Jammu & Kashmir.

---

Built by **Salik & Yameen** — Integrated Master's in Data Science & AI, Kashmir University.
