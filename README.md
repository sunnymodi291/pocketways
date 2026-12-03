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
- All content lives in the database: destinations (costs, highlights, tips), home cities and trip vibes. Admins manage it in the dashboard at `/admin`, a standard product dashboard: an overview with counts, sign-ups and what needs attention; sortable, filterable tables; and a slide-in editor with tabs, live preview and unsaved-changes protection for destinations, home cities and vibes. Adding a destination or city starts with a place search (Open-Meteo, no key needed) that fills in the region, location, best months and avoid months from the last year's weather, climate type, a starting set of costs and the nearest airport, all marked "Filled for you" to review. Users, polls, share links and reminders can be searched, exported to CSV and deleted, so nobody has to open the database. For a new destination, the guide (description, sights for the day-by-day plan, dishes with veg and non-veg options, tips, what to skip) and the cost estimates are also written by AI (Groq) in the background while you review the form, filling only fields that are still empty. The dashboard has a Trending section and an overview card showing places Indian travellers are heading to that are not added yet, each one click away from a full draft. Every destination needs at least one vegetarian, one non-vegetarian and one sweet, snack or drink dish, so every meal can offer a veg and a non-veg choice and a treat; the editor shows a checklist for this and can suggest the missing ones with AI, and the overview can fix existing destinations in one go. Saves are checked before they are stored. Reads are one batched query kept in a shared cache for 5 minutes, so pages almost never wait on the database. There is no built-in copy: a fresh database starts empty, so add destinations in the admin dashboard first. If the database cannot be reached, the app keeps the list it loaded last.
- **Editors.** Admins can let other people help with content. Signed-in users can ask from their account menu ("Become an editor"), or an admin adds a Google email in the dashboard under Editors. Editors get a limited dashboard: destinations, trending, home cities, vibes and their own Changes list. They cannot delete anything and cannot see users, polls, shared links or reminders. Everything an editor saves is stored as a request and goes live only after an admin approves it on the Changes page, which shows what would change. Admins are emailed when someone asks for access or sends a change; editors and applicants are emailed when they are approved, declined or rejected (with the admin's note). If a request or change is still waiting after a day, the admins get one reminder email for it (sent by the daily reminder job, never repeated). Emails use the same Brevo setup as reminders.
- **Editor activity.** Admins have an Editor activity page: per editor, how many changes they sent, how many were approved or rejected and their approval rate, how long review typically takes, and the latest changes with who decided.
- **Poll results by email.** When a poll closes (the creator presses End poll, or its deadline passes), the creator and everyone who voted while signed in get one email with the winning trip and the final votes. A tie is reported as a tie. Changing a poll's deadline re-arms the email.
- **Packing list.** The Plan tab of every trip has a packing checklist made from the place's climate, the month's weather, home or abroad, the number of days and whether kids are going. Ticks and your own extras are saved on the device, and the list can be copied or shared on WhatsApp.
- **Surprise me with filters.** "Surprise me" asks for a budget per person, the number of days and a mood, then offers three trips that fit, with a button to shuffle. Choosing one fills the planner with those answers.
- **Split costs.** Signed-in users can make a shared expense sheet for a trip (`/split`) and send the link to friends, who add expenses too. Amounts are kept in paise so shares always add back to the exact total. Each expense has a category, one or several payers and a split by equal share, exact amounts, percentages or shares. The sheet shows each person's paid, owed and net balance, the fewest payments to settle up (with a way to record that a payment was made), spending by category and your own share, and the settle-up can be copied or sent on WhatsApp. Edits from several people at once are applied one after another, never overwritten. Friends join from the invite link with one tap and appear in the sheet (marked Joined). A person who will not join, like a child or a friend who pays in cash, can be added by name. When you start a sheet you can pick people from your earlier sheets, one by one or everyone; they get it as an invitation in their list. When adding an expense you choose Everyone or Selected people. The category is picked from what you type (English and common Hindi words) until you choose one yourself. Amount boxes accept only numbers. Opening an invite link while signed out asks for sign-in and then lands on the sheet; people added by name join automatically, others pick who they are. The creator is tagged Owner, and deleting a sheet or an expense shows at once.
- **Comments and reactions on shared trips.** On a shared trip page (`/t/...`) signed-in visitors can react with an emoji, comment, or suggest a change to a day. The owner can mark suggestions done, delete any comment and is emailed (at most once an hour per trip) when a friend writes.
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
| `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME` | Email reminders | From [Brevo](https://www.brevo.com): an API key and a verified sender address. Without them, reminders are saved but no email is sent, and the editor emails are skipped. |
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
    api/               fare, photo, weather, calendar, poll, holidays, trips/share, me/data, me/reminders, cron, unsubscribe
  components/          UI (kit.tsx has the shared controls; ui/ has primitives)
  db/                  Drizzle schema and Neon connection
  lib/
    engine.ts          pure trip engine: costs, travel modes, scoring, itinerary
    multicity.ts       multi-city legs, costs and combined plan
    catalog-store.ts   live destinations, home cities, vibes and airport codes
    catalog-server.ts  loads them from the database (one batched query, cached)
    destination-schema.ts  checks for destinations, cities and vibes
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

One radius scale (containers 20px, cards 14px, controls 10px, pills full), semantic colour tokens only, shared components before new ones, skeletons instead of spinners, real brand logos for WhatsApp and Google, and every screen working in light and dark.

## Roadmap

- Photos and hand-written content for every destination
- Price alerts on WhatsApp
- Live hotel and bus prices
- Hindi and other regional languages

## Notes

Share links from the earlier version of the app (`#from=…&trip=…`, `#saved=…`, `#poll=…`) still work, and the app shortens the address after opening them. To send someone an exact plan, use **Copy link** under "Share this plan", because the short address does not carry your settings.

## License

Released under the [MIT License](LICENSE).
