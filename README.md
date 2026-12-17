# LiftPlate

A phone-sized web app for eating and training well at UIUC. It reads the menus of four dining halls (Ikenberry, ISR, LAR, and PAR), suggests a plate for each meal from your own goals and dietary restrictions, tracks what you eat, and logs your workouts.

Try it at https://uiuc-meal-planner.vercel.app. It is a student project, not affiliated with the University of Illinois, and its nutrition advice is general guidance, not medical advice.

## Setup

You need [Node.js](https://nodejs.org) 24 or newer. Then install the libraries the project uses:

```bash
npm install
```

## Get the menu data

The app reads a data file that a script builds from the university's public dining nutrition site. Build it for today (this takes about a minute):

```bash
npm run gather
```

Or for a specific day, and optionally one hall (`ike`, `isr`, `lar`, or `par`):

```bash
npm run gather 2026-10-07
npm run gather 2026-10-07 isr
```

One file per hall and day is written to `public/data/menus/`, such as `public/data/menus/isr/2026-11-03.json`. The app shows only today's file, and says so when it is missing, so run this after a fresh clone and each day you run the app on this computer. The files are not stored in git.

## Run the app

```bash
npm run dev -- --host
```

Open the "Local" address it prints on this computer, or the "Network" address on a phone connected to the same Wi-Fi.

## Check the code

```bash
npm test
```

```bash
npx playwright install webkit   # once, to download the iPhone's browser engine
npm run test:phone              # walks through the app at iPhone size
```

To stress-test the week plan on real menus, save a week of a hall's menus from the Blob store (named like `isr-2026-12-14.json`) into a folder, then plan and grade the week from its first day. It plans for the test profile's targets, allows one Greek yogurt on a day short of protein, and prints each day and the week against every goal:

```bash
npx tsx scripts/weekStressTest.ts path/to/menus 2026-12-14
```

```bash
npm run lint
```

```bash
npm run build
```

`npm run format` rewrites the code in the project's standard style.

## Deploy

The app is hosted on Vercel at https://uiuc-meal-planner.vercel.app. Sign in once with `npx vercel login`, then publish:

```bash
npx vercel deploy --prod
```

The hosted app does not use the data file from `npm run gather`. A scheduled job, `api/refresh-menu.ts`, gathers one day of every hall's menu and saves it to the project's Vercel Blob store under the same names, such as `menus/isr/2026-11-03.json`. Vercel runs it eight times a day (set under `crons` in `vercel.json`): once for each day from today to six days ahead, since one day takes about a minute and a job may run for at most five, and once more at midday to catch changes to today's menu. The today run also deletes menus more than a week old. The hosted app reads the stored files directly; the store's address is in `src/MenuScreen.tsx`.

To run the job right away instead of waiting for the schedule:

```bash
npx vercel crons run '/api/refresh-menu?daysAhead=0'
```

The job needs two settings on the Vercel project: `BLOB_READ_WRITE_TOKEN`, added when the Blob store was connected, and `CRON_SECRET`, a random value that Vercel sends with its scheduled calls.

The brand search, `api/brand-foods.ts`, asks the USDA's database of US food labels. It needs a free key from https://fdc.nal.usda.gov/api-key-signup, saved as `USDA_API_KEY` on the Vercel project (and in `.env.local` to use it with `npm run dev`). Without the key, the app still searches its own food database and Open Food Facts.

## The food database

`src/foods/data/` holds about 13,000 USDA foods and 26,000 items from 95 restaurant chains, made by a script from free public data. It is stored in git, so you only need this to update it. Put these in one folder:

- `srLegacy.json` and `survey.json`: the "SR Legacy" and "FNDDS" JSON downloads from https://fdc.nal.usda.gov/download-datasets, unzipped and renamed.
- `menustat2018.json`: https://data.cityofnewyork.us/resource/qgc5-ecnb.json?year=2018&$limit=40000

```bash
npx tsx scripts/foods/buildFoodDatabase.ts path/to/that/folder
```

## Install on a phone

The app is a Progressive Web App, set up in `vite.config.ts`: open the hosted link and choose Add to Home Screen. Installing needs the `https` link, so it cannot be tried from the laptop's network address. The icons are in `public/icons/`.

## Accounts

Sign-in and each student's saved data use Supabase with Google sign-in. `supabase/schema.sql` creates the table and its privacy rules. The app reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from `.env.local` on this computer and from the Vercel project when hosted. Without them, the app runs with no accounts.

## How it is organized

- `scripts/gatherMenus.ts` gathers one day of every hall's menu and writes the data files for running the app on this computer.
- `api/refresh-menu.ts` is the scheduled job that does the same for the hosted app.
- `scripts/netNutrition/` talks to the university's NetNutrition site (`client.ts`), reads its pages (`parse.ts`), and assembles a day's menu (`gatherHallDay.ts`).
- `scripts/hallHours/` reads each hall's meal hours from the university's hours page (https://web.housing.illinois.edu/diningmenus); gathering a menu saves that day's hours in it.
- `src/menuTypes.ts` describes the data file, shared by the script and the app.
- `src/App.tsx` holds the Menu and Profile tabs. `src/MenuScreen.tsx` loads and shows the day's menu; `src/StationSection.tsx` shows one station.
- `src/profile/` is the Profile tab: the form (`ProfileScreen.tsx`, `profileForm.ts`), saving on the device (`profileStorage.ts`), backup codes (`profileBackup.ts`, `BackupSection.tsx`), dietary restrictions and the rules that check a dish (`restrictions.ts`), and the daily targets with their sources (`targets.ts`, `TargetsCard.tsx`).
- `src/account/` handles sign-in and keeps each student's data the same across devices.
- `src/install/` shows how to install the app and opens the browser's install window.
- `src/menuDisplay.ts` holds small display decisions, such as which meal to show first.
- `src/plan/` builds and shows the suggested plate for a meal (`plateBuilder.ts`, `SuggestedPlate.tsx`) and applies the red meat limit (`redMeat.ts`).
- `src/foods/` finds any food: the database inside the app (`foodDatabase.ts`), brand labels online (`brandFoods.ts`), Chipotle meals by ingredient (`chipotle.ts`), and the AI estimate (`askEstimate.ts`).
- `src/tracker/` is the Today tab: what was eaten (`foodLog.ts`), its nutrients (`nutrients.ts`, and vitamins and minerals in `moreNutrients.ts`), and the week.
- `src/likes/` logs meals, asks for ratings, and learns what the student likes (`learning.ts`, `likesStorage.ts`, `RatingPrompt.tsx`).

## License

[MIT](LICENSE): you may use, change, and share this code as long as you keep the copyright notice.
