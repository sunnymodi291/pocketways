<div align="center">

# Pocketways

**Plan trips that fit your pocket.**
Pick a city, a budget and the days you have. Get destinations you can actually afford, with real cost breakdowns, travel options, weather and a day-by-day plan you can edit.

![Next.js](https://img.shields.io/badge/Next.js-16-000?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind-v4-38bdf8?logo=tailwindcss&logoColor=white)
![Postgres](https://img.shields.io/badge/Neon-Postgres-00e599?logo=postgresql&logoColor=white)
![Auth](https://img.shields.io/badge/Auth-Auth.js-8b5cf6)

</div>

---

## Features

**Plan**
- A tabbed trip page (Overview, Plan, Travel, Stay, Share) that updates itself when you change the left panel.
- Budget-first search from 22 Indian cities to 41 destinations in India and abroad, ranked by match, price, distance or rating.
- Honest cost breakdown per person and per group: travel, stay, food, local transport, activities, buffer and visa.
- Travel options by flight, train, bus or car, with live flight fares when a [Travelpayouts](https://www.travelpayouts.com) token is set.
- Live 16-day weather forecast (Open-Meteo) and typical weather by month for every destination.
- Cover photos from Unsplash with proper attribution.

**Itinerary**
- Day-by-day plan with breakfast, lunch and dinner, each with a veg and a non-veg option.
- Follows your trip settings: change the month, days, travelers or stay style (hostel, budget, mid, luxury) and the plan, daily spend, check-in, meal venues and getting-around advice update at once. Each stay style keeps its own edited plan.
- Fully editable: change, delete, reorder (across days) or add your own stops. Edits are kept and used everywhere the plan is exported.
- **Multi-city trips**: chain up to six stops, set days per stop, get priced legs, warnings and one combined itinerary.
- Export to Google Calendar (one click when signed in, or per-day links), Apple/Outlook (`.ics`), print or save as PDF, or share on WhatsApp.

**Together**
- Save trips, compare up to four, and make a share card.
- "Plan with friends" polls: vote on the trips your group likes.
- Sign in with Google (Auth.js) to sync saved trips and edited itineraries across devices.
- Public trip pages: share a read-only link (with a preview image) that anyone can open and copy into their own trips.
- Long-weekend planner: upcoming holiday breaks, including one-day-off bridges, with trips that fit your city and budget.
- Email reminders: a note the day before your trip, a weather heads-up, and fare-drop alerts where you choose the price (sent by a daily Vercel Cron job).
- Manage it later: the account page lists your reminders, fare alerts and shared links, with delete and "delete all". Sharing the same trip and plan again reuses the existing link.
- Copy buttons confirm on the button itself ("Copied"), with no toast.
- Clean address bar: it shows only the trip (`/#goa`). Your settings are remembered on the device, so refresh and Back still work.
- Works offline: the app caches itself, and saved trips open from an offline page when there is no signal.
- All content lives in the database: destinations (costs, highlights, tips), home cities and trip vibes. Admins manage it in the dashboard at `/admin`, a standard product dashboard: an overview with counts, sign-ups and what needs attention; sortable, filterable tables; and a slide-in editor with tabs, live preview and unsaved-changes protection for destinations, home cities and vibes. Adding a destination or city starts with a place search (Open-Meteo, no key needed) that fills in the region, location, best months and avoid months from the last year's weather, climate type, a starting set of costs and the nearest airport, all marked "Filled for you" to review. Users, polls, split sheets, share links and reminders are shown one page at a time (10, 25, 50 or 100 rows), with the search done by the database, so the lists stay quick however much data there is. They can be exported to CSV (every row that matches, up to 5,000) and deleted, so nobody has to open the database. For a new destination, the guide (description, sights for the day-by-day plan, dishes with veg and non-veg options, tips, what to skip) and the cost estimates are also written by AI (Groq) in the background while you review the form, filling only fields that are still empty. The dashboard has a Trending section and an overview card showing places Indian travellers are heading to that are not added yet, each one click away from a full draft. Every destination needs at least one vegetarian, one non-vegetarian and one sweet, snack or drink dish, so every meal can offer a veg and a non-veg choice and a treat; the editor shows a checklist for this and can suggest the missing ones with AI, and the overview can fix existing destinations in one go. Saves are checked before they are stored. Reads are one batched query kept in a shared cache for 5 minutes, so pages almost never wait on the database. There is no built-in copy: a fresh database starts empty, so add destinations in the admin dashboard first. If the database cannot be reached, the app keeps the list it loaded last.
- **Editors.** Admins can let other people help with content. Signed-in users can ask from their account menu ("Become an editor"), or an admin adds a Google email in the dashboard under Editors. Editors get a limited dashboard: destinations, trending, home cities, vibes and their own Changes list. They cannot delete anything and cannot see users, polls, shared links or reminders. Everything an editor saves is stored as a request and goes live only after an admin approves it on the Changes page, which shows what would change. Admins are emailed when someone asks for access or sends a change; editors and applicants are emailed when they are approved, declined or rejected (with the admin's note). If a request or change is still waiting after a day, the admins get one reminder email for it (sent by the daily reminder job, never repeated). Emails use the same Brevo setup as reminders.
- **Editor activity.** Admins have an Editor activity page: per editor, how many changes they sent, how many were approved or rejected and their approval rate, how long review typically takes, and the latest changes with who decided.
- **Admin: Splits.** The Splits page lists every split sheet as a card with its owner, people, expenses, payments, total and whether anyone still owes money. Opening a sheet shows everything in it: summary tiles, each person with their account email (or "Invited" / "Name only"), paid, share and balance with a balance bar, who pays whom to settle up, spending by category, every expense (payers, each person's share and the percent or share count that was typed, who added it and when), every payment between people, and the sheet's ID, owner, dates and number of changes. Sheets can be searched (also by ID), exported to CSV and deleted. It works on phones too.
- **Admin: Settings.** Admins only (`/admin/settings`). Everything is saved the moment it is changed and applies within seconds; a setting nobody has touched keeps its default, so a fresh install behaves as before.
- **Admin: Analytics.** Admins only (`/admin/analytics`). Pick the last 7, 30 or 90 days and every number says whether it is up or down against the period before. Charts (Recharts) cover sign-ups, what people made (shared links, split sheets, polls, reminders, bookings), a sign-up-to-use funnel, the busiest days of the week, the most popular places and home cities, and emails sent against the daily cap. A Revenue card (Indian rupees first) sits at the top. Answers are cached for a short time so the page loads fast.
- **Admin: Audit log.** Admins only (`/admin/audit-log`). Every change to a setting (old value to new value) and every editor added, removed or declined, with who did it and when. "Delete all" clears the log and leaves one entry listing exactly what was deleted.
- **Admin: Errors.** Admins only (`/admin/errors`), a small error tracker of our own, no outside service. Errors from API routes, server pages, the daily job, Travelpayouts and visitors' browsers are grouped into one line per kind with a count, first and last time, the trace, and a day-by-day history (a chart for all errors and one for each). An error that does not happen again for 3 days is marked fixed by itself and reopens if it returns (you can still mark or delete them by hand). Only a live site is tracked; set `ERROR_LOG_DEV=1` to log errors on your own machine too. The sidebar shows how many are open.
- **Alerts to admins.** With the *Alerts to admins* email switch on, admins get one email (at most once a day for each problem) when a new kind of error appears, when the daily job fails, when Travelpayouts stops answering, and when 80% of the daily email limit is used.
- **Source funnel (Analytics → "Where visitors come from").** Each visit is counted once at four steps (visited, opened a trip, saw a live fare, clicked Book) together with one short source word: a known site (Google, Instagram, WhatsApp...), the referring site's host, `direct`, or your own `?utm_source=name` / `?ref=name` tag on a link you share. Analytics shows it the way product-analytics tools do (text and numbers, not bars): an overall conversion figure, numbered steps with how many dropped off and continued between each, and a per-source table with step-to-step conversion and the best-converting source. No cookies, no address and no id are stored, steps cannot be tied to a person, and nothing is sent when the browser says Do Not Track or on `/admin` pages. Counting starts from the day it is deployed.
- **Where clicks come from, and CSV.** Booking clicks record the page they came from (path only), shown in Analytics as "Where clicks came from". The Analytics page has a Download CSV button for a monthly report.
- **Trending charts and the sidebar.** The Trending section has charts for the most visited places, seasonality and India against abroad, and the visitors-by-month chart marks the busiest month and the best months to go. The admin sidebar groups Overview and Analytics at the top, then Content, People and Site, and scrolls on short screens.
- **Booking link clicks and revenue.** Every press of the "Book this fare" affiliate link is logged (route, month, fare and the time, with nothing about the person) and shown in Analytics as a count, a trend, the most clicked places and a click log. A Revenue card reads your Travelpayouts balance with the same `TRAVELPAYOUTS_TOKEN` as the fares; it says so if the token is missing or the answer cannot be read, and never guesses a figure. Clicks are not sales: Travelpayouts pays after a booking is confirmed.
- **Notice banner and rate limits.** The Site settings have a *Notice banner*: a short message every visitor sees until they close it. Busy or costly endpoints (flight fares, photos, reminders, bookings, editor requests) also have a per-address or per-person limit and answer "too many requests" instead of failing.
  - **Site:** *Maintenance mode* shows visitors a "back soon" page (HTTP 503; the API answers with JSON), with an optional message. The admin area, sign-in and the daily job stay open, and the page offers an "Open the admin dashboard" link only to a signed-in admin or editor. *Allow new sign-ups* can be switched off: people with an account still sign in, nobody new can join, and admins and editors can always sign in.
  - **Emails:** a master "Send emails" switch plus one switch per kind (trip reminders, weather heads-ups, fare alerts, poll results, comments on shared trips, alerts to admins, notices to editors). Turning a kind off leaves what is waiting unmarked, so it is sent once the switch is back on. A **daily email limit** (default 300, the Brevo free plan) stops sending once it is reached and lets emails wait for tomorrow instead of failing. A usage meter shows how many were sent today against the limit, what they were, failures and the last 14 days (the day changes at midnight Paris time; Brevo's own dashboard is the final word). **Send test email** sends to the admin's own address and ignores the switches.
  - **Features:** switch off group polls, split costs, share links, comments and reactions, reminders and fare alerts, or editor requests. Switching a feature off only stops new things being created; what already exists keeps working and is never deleted.
  - **Limits:** polls per hour, voters per poll, split sheets per hour and per person, share links per hour and per person, reminders per person, comments per hour. Lowering a limit never removes what already exists.
- **Poll results by email.** When a poll closes (the creator presses End poll, or its deadline passes), the creator and everyone who voted while signed in get one email with the winning trip and the final votes. A tie is reported as a tie. Changing a poll's deadline re-arms the email.
- **Packing list.** The Plan tab of every trip has a packing checklist made from the place's climate, the month's weather, home or abroad, the number of days and whether kids are going. Ticks and your own extras are saved on the device, and the list can be copied or shared on WhatsApp.
- **Surprise me with filters.** "Surprise me" asks for a budget per person, the number of days and a mood, then offers three trips that fit, with a button to shuffle. Choosing one fills the planner with those answers.
- **Split costs.** Signed-in users can make a shared expense sheet for a trip (`/split`) and send the link to friends, who add expenses too. Amounts are kept in paise so shares always add back to the exact total. Each expense has a category, one or several payers and a split by equal share, exact amounts, percentages or shares. The sheet shows each person's paid, owed and net balance, the fewest payments to settle up (with a way to record that a payment was made), spending by category and your own share, and the settle-up can be copied or sent on WhatsApp. Edits from several people at once are applied one after another, never overwritten. Friends join from the invite link with one tap and appear in the sheet (marked Joined). A person who will not join, like a child or a friend who pays in cash, can be added by name. When you start a sheet you can pick people from your earlier sheets, one by one or everyone; they get it as an invitation in their list. When adding an expense you choose Everyone or Selected people. The category is picked from what you type (English and common Hindi words) until you choose one yourself. Amount boxes accept only numbers. Opening an invite link while signed out asks for sign-in and then lands on the sheet; people added by name join automatically, others pick who they are. The creator is tagged Owner, and deleting a sheet or an expense shows at once.
- **Trip budget on a split sheet.** Anyone on a sheet can set a budget for the whole trip. A bar shows what is spent against it, turns amber when 85% is used and red when over, and says how much is left.
- **Bookings.** Under the itinerary of every destination, signed-in users keep tickets, stays and confirmation codes for that trip (kind, title, code, date, link, note). Only the owner can see them. They are removed with the account.
- **Fare price history.** Every live fare the app looks up (when a visitor opens a route, and when the daily alert job checks one) is remembered once a day, keeping the cheapest. Under "Book this fare", a small chart shows how that route and month has moved over the last 90 days, the lowest and highest seen, and whether today's fare is below, near or above the usual. It starts empty and fills in as days pass; demo fares are never recorded.
- **Shared packing list.** "Share with the group" under the packing list makes a link (`/pack/…`). Everyone signed in who opens it ticks the same list and can add items, and changes show up for the others within a few seconds. Each change is applied to the newest list on the server, so two people ticking at once both keep their tick. Only the person who shared it can delete it; the link is not listed in search or the sitemap.
- **Visa and money notes.** For places outside India the trip page has a "Visa and money" card: the visa note you wrote for the destination (with an EASY badge), a reminder about passport validity, the local currency and today's rate (₹1,000 and ₹10,000 in local money, from a free rates feed cached for 12 hours), and a tip on exchanging money. Visa rules are never guessed: if a destination has no visa note, the card sends people to the official site. Currency comes from the destination's Country field; an unknown country just skips the currency line.
- **Speed.** Public answers that are the same for everyone (live fares, fare history, exchange rates, weather, holidays, photos, the notice banner) are cached by the browser and the CDN, so repeat views are instant. Independent database checks inside a request run together instead of one after another (reminders, comments, fare history), and admin numbers are remembered for a few seconds. In the browser, adding or removing a booking or a comment, ticking a suggestion done, voting, reacting and splitting costs update on screen at once and are confirmed by the server afterwards (they roll back with a message if the server says no).
- **Comments and reactions on shared trips.** On a shared trip page (`/t/...`) signed-in visitors can react (like, love, smile, fire or pack-your-bags), comment, or suggest a change to a day. The owner can mark suggestions done, delete any comment and is emailed (at most once an hour per trip) when a friend writes.
- Statically generated travel guides and "trips under ₹X from your city" pages for SEO.

## Tech stack

| Area | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router), React 19, TypeScript (strict) |
| UI | Tailwind CSS v4, Radix UI primitives, shadcn-style components, lucide icons |
| State and data | Zustand, TanStack Query, Zod |
| Map | MapLibre GL via react-map-gl |
| Database | Neon (serverless Postgres) with Drizzle ORM |
| Auth | Auth.js (Google sign-in, sessions in Neon, Google Calendar scope) |
| Services | Open-Meteo (weather), Unsplash (photos), Travelpayouts (fares) |
| Tests | Vitest |
| Hosting | Vercel |

## Getting started

Requirements: Node.js 20 or newer and npm.

```bash
git clone <your-repo-url>
cd pocketways
npm install
cp .env.example .env        # Windows PowerShell: copy .env.example .env
npm run dev                 # http://localhost:3100
```

The app runs with just the defaults. Each service below is optional and switches on its feature when its key is set.

### Environment variables

| Variable | Needed for | Notes |
| --- | --- | --- |
| `DATABASE_URL` | Polls, synced trips | Neon connection string. Tables are created on first use. |
| `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Sign-in, calendar, account sync | `AUTH_SECRET` is a random string (`npx auth secret`). The Google values come from Google Cloud. |
| `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME` | Email reminders | From [Brevo](https://www.brevo.com): an API key and a verified sender address. Without them, reminders are saved but no email is sent, and the editor emails are skipped (the admin Settings page says "Email not set up"). Each kind of email, and a daily limit, can then be managed in admin Settings. |
| `GROQ_API_KEY` | AI guides and trending places | Free key from [console.groq.com](https://console.groq.com). Server only. Without it the dashboard still works, you just write the guide yourself. `GROQ_MODEL` is optional (default `llama-3.3-70b-versatile`). |
| `ADMIN_EMAILS` | Admin dashboard | Comma-separated Google emails allowed to open `/admin`. Read on the server only and never sent to the browser. Set it in Vercel, never in the repo. Admins get an "Admin dashboard" item in their account menu; people with no access get a normal "page not found". Editors are not listed here: an admin adds them in the dashboard (stored in the `staff` table), and the same Brevo settings send the admin and editor emails. |
| `CRON_SECRET` | Daily reminder job | Any long random string. Vercel Cron sends it, so only Vercel can run the job. |
| `UNSPLASH_ACCESS_KEY` | Destination photos | Server-side only. Responses are cached for a week. |
| `TRAVELPAYOUTS_TOKEN`, `TRAVELPAYOUTS_MARKER` | Live flight fares | Without a token, fares are estimates. |
| `FARE_MOCK=1` | Trying the live-fare UI | Returns fake fares, tagged "DEMO". Never set it in production. |
| `NEXT_PUBLIC_SITE_URL` | Sitemap, canonical links, share previews | Your production URL. |
| `NEXT_PUBLIC_CONTACT_EMAIL` | Privacy page | Shown as the contact address. |

Never commit `.env`. It is git-ignored, and only `.env.example` (with empty values) is tracked.

### Setting up Google sign-in and Calendar

Sign-in uses Auth.js, so it works on any domain, including `*.vercel.app`, with no custom domain needed.

1. In [Google Cloud Console](https://console.cloud.google.com), create a project, then **APIs & Services, OAuth consent screen** (External) and add your own account as a test user.
2. Under **Credentials**, create an **OAuth client ID** of type *Web application* with these redirect URIs:
   - `http://localhost:3100/api/auth/callback/google`
   - `https://<your-app>.vercel.app/api/auth/callback/google`
3. Put the client ID and secret in `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`, and generate `AUTH_SECRET`.
4. For one-click Calendar: enable the **Google Calendar API** and add the scope `https://www.googleapis.com/auth/calendar.app.created` to the consent screen. Sign-in only asks for name, email and photo; Calendar access is requested later, when the user chooses it. This scope lets the app create its own "Pocketways trips" calendar and add events to it, and nothing else. Google does not treat it as sensitive, so it needs no verification review and shows no "unverified app" warning.
5. While the Google app is in testing mode only listed test users can sign in. Publish it before opening the site to everyone. Because only basic profile and the non-sensitive calendar scope are used, no verification is needed, and you can leave the logo and home page fields on the consent screen empty.
## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server on port 3100 |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | TypeScript check |
| `npm test` | Unit tests (Vitest, in `tests/`) |

## Project structure

```
src/
  app/                 routes: planner, guides, multi-city, account, polls, legal, API
    api/               fare, photo, weather, calendar, poll, split, holidays, trips/share, me/data, me/reminders, admin (data, settings), cron, unsubscribe
  components/          UI (kit.tsx has the shared controls; ui/ has primitives)
  db/                  Drizzle schema and Neon connection
  proxy.ts             front door: maintenance page, and the sign-in redirect for poll and split links
  lib/
    engine.ts          pure trip engine: costs, travel modes, scoring, itinerary
    multicity.ts       multi-city legs, costs and combined plan
    catalog-store.ts   live destinations, home cities, vibes and airport codes
    catalog-server.ts  loads them from the database (one batched query, cached)
    destination-schema.ts  checks for destinations, cities and vibes
    settings-defs.ts   every admin setting, its default and its limits (shared by server and admin page)
    settings.ts        reads and saves admin settings (cached for a few seconds); emailOn, featureOff, limit
    email.ts, email-stats.ts  sending through Brevo, per-kind switches, daily limit and the usage counters
    split.ts, split-server.ts split sheets: money maths, balances, settle-up and the database side
    store.ts, edits.ts client state (trips, saved list, itinerary edits)
    export.ts, print.ts calendar, .ics and PDF output
tests/                 unit tests (engine, itinerary, multi-city, exports)
public/                icons, manifest, borders
```

## How the numbers work

Costs are estimates built from typical prices and distances, not quotes. Flights use live fares when available, and everything else comes from per-destination daily costs, a stay-tier multiplier and a season factor. The engine in `src/lib/engine.ts` is pure and unit-tested. Destination content (highlights, dishes, tips, costs) is stored in the `destinations` table and edited in the dashboard at `/admin`. Home cities and vibes are in the `catalog_items` table, with the same dashboard. Review the content regularly.

## Testing

```bash
npm test
```

Tests live in `tests/`, away from the source, and use a small fixed catalog (4 destinations, 4 cities, 3 vibes) from `tests/fixtures/destinations.ts` instead of the database. They cover the cost engine, itinerary generation for every destination and trip length, veg and non-veg meal rules, multi-city planning, share text and calendar files. If `vitest` complains about a missing `vite` package, install it with `npm install -D vite`.

## Deploying to Vercel

1. Push this repository to GitHub and import it in Vercel.
2. Add the environment variables above in **Project Settings, Environment Variables**. Use a Neon production database and add your Vercel URL to the Google OAuth redirect URIs.
3. Set `NEXT_PUBLIC_SITE_URL` to your site URL.
4. Deploy. Guide pages are generated at build time.

## Design principles

One radius scale (containers 20px, cards 14px, controls 10px, pills full), semantic colour tokens only, shared components before new ones, skeletons instead of spinners, icons (lucide) instead of emoji everywhere in the app, real brand logos for WhatsApp and Google, and every screen working in light and dark.

## Roadmap

- Photos and hand-written content for every destination
- Price alerts on WhatsApp
- Live hotel and bus prices
- Hindi and other regional languages

## Notes

Share links from the earlier version of the app (`#from=…&trip=…`, `#saved=…`, `#poll=…`) still work, and the app shortens the address after opening them. To send someone an exact plan, use **Copy link** under "Share this plan", because the short address does not carry your settings.

## License

Released under the [MIT License](LICENSE).
