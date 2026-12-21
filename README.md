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
- Budget-first search from 22 Indian cities to 43 destinations in India and abroad, ranked by match, price, distance or rating.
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
- **Price-drop tips.** Opt-in (Account, Email reminders): pick the city you fly from and Pocketways emails you when a place in your saved trips is clearly cheaper than usual, with no price to set. The daily job (the same one as reminders) checks the next two months for up to 5 saved places, compares today's cheapest live fare with the middle of the last 30 days of recorded prices (`fare_history`), and sends one email when it is at least 12% and ₹1,500 lower (rules in `src/lib/fare-tips.ts`). Needs 4 days of history first, never repeats a route and month within 14 days, and can be switched off by the admin (Settings, Price-drop tips). Without `TRAVELPAYOUTS_TOKEN` no tips are sent.
- **Web push notifications.** Made with Node's crypto, no extra package. The browser's own permission box appears as soon as someone opens the site or the installed app. Allow: the device is saved quietly and Account shows nothing. Block: nothing is shown either (a browser never lets a site ask again). Closed without choosing: Account shows a "Turn on notifications" card. The installed app asks on every open until answered; a browser tab waits 7 days after a closed box. Each device is saved with its browser and system (for example Chrome on Windows), and linked to the account when signed in. Price drops, fare alerts and trip reminders arrive as notifications, and when someone installs the app they get a welcome and the admins get a "New app install" notification (also counted as the Installed the app funnel step). Set `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` (make a pair with `node scripts/vapid-keys.mjs`); without them the feature stays hidden. Right after a signed-in person saves a trip or sets a fare alert, and notifications are off but not blocked, a toast offers "Turn on" (at most once every 14 days). Needs HTTPS or localhost, and on iPhone the app must be on the home screen. The service worker is registered in production.
- **Notifications admin** (Admin, Notifications): three tiles (devices, people, sent this week) and four tabs. **Send**: pick who (just me, one person found by name or email, admins, everyone, or a group: people with a fare alert, people with a saved trip, people with none, people who joined this week), write a title, message and optional page, see a preview, then send now or **schedule for later** (up to 25 waiting, from a minute to 60 days ahead, listed with a Cancel button); group sends are confirmed and limited to 5 a day, and everything is audit-logged. Scheduled messages go out through `/api/cron/scheduled`: Vercel Cron calls it daily, and for exact times point an outside timer (for example cron-job.org) at it every few minutes with `Authorization: Bearer <CRON_SECRET>`; an admin opening the Send tab also sends anything that is due. **History**: every notification the app sent, automatic or by hand, with who got it, how many devices were reached and how many times it was opened (counted when someone taps it). **Devices**: each device with its person, browser and system, and a type icon (phone, tablet, computer), searchable, with a Message button. **Settings**: a master switch and one for each kind (fare alerts, price tips, trip reminders, app installs). Lists load when their tab opens, and a sent message shows in History at once.
- **Group trips** (`/hub`). One shared page per trip with friends, laid out as a main column (your details, where, when, and what it costs each of you) and a side column (who is in, packing list, cost sheet). Each friend can add the city they start from and a budget (no account needed); every place then lists what it costs each person with their spare or over-budget amount, worked out in the browser so a change shows at once, plus suggestions for places that suit the whole group which the organiser can add as options. Dates show their length ("4 days, 3 nights"), options are sorted by votes and slide into place, counts update on the tap, and the organiser has one "Lock" button for the most voted place and for the dates (disabled until someone votes). The organiser (signed in) picks up to 8 places and up to 6 date options; friends open the link and vote with one tap and no account (WhatsApp invite button included, and "Plan this with friends" on each Leave planner window starts one with those dates). Votes show live with who picked what and a "Leading" tag; the organiser locks the winning place and dates, and can then start a shared packing list (made for the locked place and dates) and a cost-splitting sheet from the same page. Friends sign in with Google only to open the packing list or cost sheet. Deleting an account deletes the trips it started.
- **Leave planner** (`/long-weekends`): say how many working days off you can take (0 to 5) and it finds the best runs of days off in the next 12 months, stretching your leave around public holidays (live holiday calendar, built-in rules as fallback). Each window names the days to take off, shows the trips that fit your city and budget, and says how busy it is likely to be (festival and year-end breaks flagged as very busy). Crowd levels are a rule of thumb from the holidays in the window, not live demand. Sort by most days off or soonest.
- Email reminders: a note the day before your trip, a weather heads-up, and fare-drop alerts where you choose the price (sent by a daily Vercel Cron job).
- Manage it later: the account page lists your reminders, fare alerts and shared links, with delete and "delete all". Sharing the same trip and plan again reuses the existing link.
- Copy buttons confirm on the button itself ("Copied"), with no toast.
- Clean address bar: it shows only the trip (`/#goa`). Your settings are remembered on the device, so refresh and Back still work.
- Works offline: the app caches itself, and saved trips open from an offline page when there is no signal.
- All content lives in the database: destinations (costs, highlights, tips), home cities and trip vibes. Admins manage it in the dashboard at `/admin`, a standard product dashboard: an overview with counts, sign-ups and what needs attention; sortable, filterable tables; and a slide-in editor with tabs, live preview and unsaved-changes protection for destinations, home cities and vibes. Adding a destination or city starts with a place search (Open-Meteo, no key needed) that fills in the region, location, best months and avoid months from the last year's weather, climate type, a starting set of costs and the nearest airport, all marked "Filled for you" to review. Users, polls, split sheets, share links and reminders are shown one page at a time (10, 25, 50 or 100 rows), with the search done by the database, so the lists stay quick however much data there is. They can be exported to a formatted Excel file (every row that matches, up to 5,000) and deleted, so nobody has to open the database. For a new destination, the guide (description, sights for the day-by-day plan, dishes with veg and non-veg options, tips, what to skip) and the cost estimates are also written by AI (Groq) in the background while you review the form, filling only fields that are still empty. The dashboard has a Trending section and an overview card showing places Indian travellers are heading to that are not added yet, each one click away from a full draft. Every destination needs at least one vegetarian, one non-vegetarian and one sweet, snack or drink dish, so every meal can offer a veg and a non-veg choice and a treat; the editor shows a checklist for this and can suggest the missing ones with AI, and the overview can fix existing destinations in one go. Saves are checked before they are stored. Reads are one batched query kept in a shared cache for 5 minutes, so pages almost never wait on the database. There is no built-in copy: a fresh database starts empty, so add destinations in the admin dashboard first. If the database cannot be reached, the app keeps the list it loaded last.
- **Editors.** Admins can let other people help with content. Signed-in users can ask from their account menu ("Become an editor"), or an admin adds a Google email in the dashboard under Editors. Editors get a limited dashboard: destinations, trending, home cities, vibes and their own Changes list. They cannot delete anything and cannot see users, polls, shared links or reminders. Everything an editor saves is stored as a request and goes live only after an admin approves it on the Changes page, which shows what would change. Admins are emailed when someone asks for access or sends a change; people are emailed when they are made an editor or admin, approved, declined, rejected (with the admin's note) or have their access removed. If a request or change is still waiting after a day, the admins get one reminder email for it (sent by the daily reminder job, never repeated). Emails use the same Brevo setup as reminders.
- **Roles.** Three levels. **Owners** are the emails in `ADMIN_EMAILS` (server only): always admins, cannot be removed or deleted from the dashboard, and the only ones who can make or remove admins. **Admins** (made by an owner, stored in the `staff` table) can use every admin tool and manage editors. **Editors** have the limited dashboard. In Admin, Users, open a person to see their role and change it: Make editor, Make admin (owners only), Make editor instead, or Remove access, each with a confirmation. The server enforces every rule, and changes are audit-logged.
- **Editor activity.** Admins have an Editor activity page: per editor, how many changes they sent, how many were approved or rejected and their approval rate, how long review typically takes, and the latest changes with who decided.
- **Admin: Splits.** The Splits page lists every split sheet as a card with its owner, people, expenses, payments, total and whether anyone still owes money. Opening a sheet shows everything in it: summary tiles, each person with their account email (or "Invited" / "Name only"), paid, share and balance with a balance bar, who pays whom to settle up, spending by category, every expense (payers, each person's share and the percent or share count that was typed, who added it and when), every payment between people, and the sheet's ID, owner, dates and number of changes. Sheets can be searched (also by ID), exported to CSV and deleted. It works on phones too.
- **Admin: Settings.** Admins only (`/admin/settings`). Everything is saved the moment it is changed and applies within seconds; a setting nobody has touched keeps its default, so a fresh install behaves as before.
- **Refresh on admin data pages.** Overview, Analytics, User journeys, Retention, Heatmaps, Funnels, Activity, Users, Polls, Shared links, Reminders, Splits, Group trips, Errors, Waymate & AI, MCP for AI apps, Notifications, Audit log and Team have a Refresh button at the top right that loads the page's numbers again (filters on that page reset). The pages you edit (Destinations, Cities, Vibes, Changes, Settings) do not have it, so a reload cannot throw away unsaved edits.
- **Admin: Analytics.** Admins only (`/admin/analytics`). Pick the last 7, 30 or 90 days and every number says whether it is up or down against the period before. Charts (Recharts) cover sign-ups, what people made (shared links, split sheets, polls, reminders, bookings), a sign-up-to-use funnel, the busiest days of the week, the most popular places and home cities, and emails sent against the daily cap. A Revenue card (Indian rupees first) sits at the top. Answers are cached for a short time so the page loads fast.
- **Ask bar** (in the top header on every page; a sparkle button opens it on small screens). Type the trip in plain words, like `4 days, ₹25k, October, beaches` or `weekend from Mumbai under 12 hours by train`, and the planner fills itself in and shows results. It reads budget, days, month, who is going, moods, transport, travel time and starting city on the device, free and instantly (`lib/assist.ts`). Only a sentence it could not read is sent to `/api/assist`, which asks Groq (free tier, needs `GROQ_API_KEY`); that is limited to 20 a person per hour and 400 a day in total, every answer is checked before use, and without a key or past the limit the app simply uses its own reading.
- **Trip assistant (chat).** A floating **Ask Waymate** button (bottom-right, top-right on phones) opens a chat window (`/api/chat`). It answers questions like "Is Goa good in July?" or "Where can I go for 3 days under ₹10k?" from Pocketways' own data only: every place with its best months, plus full facts and an estimated cost from the person's city for the places being discussed. Answers can include place buttons and a **Show these trips** button that fills the planner. Uses Groq (free tier, `GROQ_API_KEY`); only the last 8 messages and the trip settings are sent, limited to 15 questions per person per hour and 300 a day in total, and it can be switched off in Admin, Settings (Trip chat).
- **MCP server for AI apps** (`/api/mcp`, set-up page at `/mcp`). The trip engine as a Model Context Protocol server, so Claude, ChatGPT, Cursor, VS Code, Windsurf, Gemini CLI, Cline and any other MCP app can use it with one web address (stateless Streamable HTTP, open CORS, no account, read-only, three protocol versions). Eleven tools: `search_trips`, `get_destination`, `estimate_trip_cost`, `compare_destinations`, `build_itinerary`, `plan_multi_city`, `find_long_weekends`, `best_time_to_visit`, `plan_group_meetup`, `packing_list` and `list_catalog`, each with input and output schemas and structured results, plus resources (catalogue, upcoming long weekends, a guide per place, how costs work), five prompts and argument completion. Names forgive spelling, and a wrong city or month returns the closest matches so the assistant can correct itself. Apps that can only run a local program use the `pocketways-mcp` package on npm (`npx -y pocketways-mcp`; source in `mcp/`, one file, no dependencies) or `mcp-remote`. A machine-readable description is served at `/.well-known/mcp.json`; limit 600 requests an hour per address. The set-up page has a Test the connection button that calls the server from the browser, one-click Add to Cursor and Add to VS Code buttons, copy buttons on every snippet, sample prompts, a troubleshooting section (including a no-npm setup for blocked networks) and a note that ChatGPT custom connectors need a paid plan. Daily counts of calls per tool, failed calls and the kind of app that connected are kept in `rate_limits` (no address, question or trip details) and shown to admins in **Admin: MCP for AI apps** (`/admin/mcp`: calls, success rate, apps connected, most used tool, a daily chart, 7/14/30 day period). See `mcp/README.md`.
- **Firefox add-on** (`extension/`, version 1.1.0). A toolbar popup with three tabs. **Find trips** runs the same trip engine through `GET /api/plan`: type the trip in a few words ("25k 4 days beaches") or fill in city, budget per person, travellers, days, month and mood, then sort by best match, cheapest or closest and limit the travel time; each result shows its own place icon, cost, travel time and season, and can be saved, watched, shared on WhatsApp or copied as a link, and opens the site with the same filters applied. **Saved** keeps the places you starred. **Ask Waymate** is the trip assistant styled like the website chat, with the same 15-questions-an-hour limit and a "left this hour" counter. In the background it shows the days until the next long weekend on the toolbar icon (with a one-tap plan for it), checks your watched trips once a day and sends a notification when one gets cheaper or new places fit your budget, and adds address-bar search (`pw 25k 4 days beaches`) and the `Ctrl+Alt+P` shortcut. It needs only the `storage`, `alarms` and `notifications` permissions, and keeps saved places, watched trips and chat on the device (the privacy policy's "Browser add-on" section covers what it sends, the daily watch check and the notifications). Only `/api/chat` and `/api/plan` allow other origins. Free to build and publish on addons.mozilla.org; see `extension/README.md`.
- **Waymate & AI (admin).** Every Groq call (Waymate chat, the Ask bar, and the admin AI tools: finding trending places and filling in a destination's details) is logged as counts and labels only: when, from where, model, tokens sent and written, time taken, and whether it worked. The admin **Waymate & AI** page shows tokens per day, success rate, speed, usage by model and feature, what Groq says is left of the free allowance, and the latest calls. What people ask and what Waymate answers is never saved there. Rows older than 90 days are dropped.
- **Weekly emails** (sent Mondays, India time, by the daily job; each is safe to run twice). A **weekly digest** goes to people with a fare alert or trip reminder, only when there is something to show (fare now, trend, lowest, trips coming up); it has the usual one-click unsubscribe and its own switch in Settings. Owners get a **weekly summary** (new people, alerts set, devices, shares, open errors).
- **Team page.** Owners can invite someone as an **Admin** or an **Editor** by email; they are emailed and get access when they sign in with that Google account.
- **Fare alerts** show a **Price history** chart on the account page, with the alert price marked. **Export my data** downloads everything stored about you (`/api/me/export`).
- **Admin: Audit log.** Admins only (`/admin/audit-log`). Every change to a setting (old value to new value) and every editor or admin added, removed or declined, with who did it and when. A **Team changes** view shows only who was made or removed as admin or editor and which requests were declined, with who did it, filterable by change, person and who made it. Owners get an email whenever someone is made or removed as an admin. "Delete all" clears the log and leaves one entry listing exactly what was deleted.
- **Admin: Errors.** Admins only (`/admin/errors`), a small error tracker of our own, no outside service. Errors from API routes, server pages, the daily job, Travelpayouts and visitors' browsers are grouped into one line per kind with a count, first and last time, the trace, and a day-by-day history (a chart for all errors and one for each). An error that does not happen again for 3 days is marked fixed by itself and reopens if it returns (you can still mark or delete them by hand). Only a live site is tracked; set `ERROR_LOG_DEV=1` to log errors on your own machine too. The sidebar shows how many are open.
- **Alerts to admins.** With the *Alerts to admins* email switch on, admins get one email (at most once a day for each problem) when a new kind of error appears, when the daily job fails, when Travelpayouts stops answering, and when 80% of the daily email limit is used.
- **Admin: User journeys** (`/admin/journeys`). Nothing to set up: every page a visitor opens and every button or link they press is recorded automatically (the page with ids removed, the name of the control, and the time; never what is typed, never `/admin`, nothing when the browser says Do Not Track). The page turns it into plain findings (where most visits start, which page people leave from most, how many leave at once, what is clicked most, things clicked again and again, clicks on things that do nothing), the most common moves between pages, a table of pages, the most clicked controls, and a readable timeline of single visits. Filter by period and by mobile, tablet or desktop. Add `data-track="Name"` to an element to choose its name, or `data-no-track` to a section to skip it. Personal details are not shown upfront: the page's data holds only summaries and masked names (s•••@g•••.com); a person's real name and email and a visit's full timeline load one at a time when you press Reveal or open it, each signed-in reveal is written to the audit log, and both are limited per admin so the list cannot be pulled out in bulk. A **People** tab lists the signed-in users seen in the period (name, email, visits, pages, clicks, last seen); pick one to read exactly what they did, step by step. A visit is linked to an account only while the person is signed in (the server reads the account from the session), so visitors who are not signed in stay anonymous; the privacy page says so. Recorded journeys clean themselves up: anything older than 30 days (`visitRetentionDays` in `src/lib/legal-config.ts`) is removed automatically, and **Clear journeys** (on the page) deletes everything, or only what is older than 30 or 90 days, optionally with the Custom funnel step data too; it asks first and writes the deletion to the audit log. **Anonymous for everyone, more with consent:** pages and clicks are counted for every visitor, signed in or not, using only a temporary per-tab word (session storage, gone when the tab closes; nothing is linked to a person or device), and the notice says so. Pressing **Allow** on the small notice adds a random device id (so the page can show **unique and returning visitors**) and, when signed in, links the visit to the account. "Keep anonymous" or ignoring the notice stays anonymous; the choice can be changed in the privacy policy, and going back to anonymous forgets the device id. Do Not Track is always respected. Crawlers, link previews, scripts and automated browsers are filtered out. **Erase** (bin icon on a person) deletes everything recorded about one account, and it also happens automatically when an account is deleted (by the user or by an admin). To see who someone is, or open a signed-in visit, an admin must type a reason; it is written to the audit log, and if one admin reveals 15 or more in an hour the admins get an email. The daily job also emails the admins when the share of visits that click Book falls by more than half against the week before, or when people click the same thing again and again. **Retention** (`/admin/retention`) groups devices into cohorts by the week they were first seen and shows the share that came back in each later week, new against returning devices per week, and whether people who clicked 3 or more things on their first visit come back more. It follows only devices that pressed Allow (the random device id). **Heatmaps** (`/admin/heatmaps`) draw where people click on each page over the real page, for desktop, tablet or mobile, with the most-clicked controls and clicks on things that do nothing; each click is stored as a position (across the window width, and pixels down the page), and nothing else about it. Pages shown inside the admin frame are never counted as visits. Every one of these pages has a **Clear data** button (they all read the same recorded clicks), with the choice of everything or only older than 7 or 14 days, and, on Heatmaps, only the page you are looking at; it is written to the audit log, and data older than 30 days is removed automatically anyway. Custom funnels (below) are optional.
- **Admin: Retention** (`/admin/retention`). Do people come back? It follows only devices that pressed Allow on the notice (they get a random device id). Tiles for devices followed, share back the next week and active this week; a donut of how many different days each device visited (one, two, three or more); a weekly cohort grid showing the share of each week's new devices that returned; new against returning devices per week; and whether clicking around on the first visit brings people back. Worked out in `src/lib/retention.ts` from the same recorded clicks as heatmaps and journeys, so Clear data empties it too.
- **Admin: Funnels** (`/admin/funnels`). Build your own funnel from 2 to 6 steps and put them in any order: visited, opened a trip, saw a live fare, clicked Book, shared a trip link, set a fare alert, set a trip reminder, shared a packing list. Ready-made funnels are one click away and you can save your own. Counts are per visit and respect the order of the steps (a visit that saw a fare before opening a trip does not count at the trip step). Choose how long people have to finish (any time, 1, 5 or 30 minutes), the period, a source, and mobile / tablet / desktop. You get conversion against the previous period, the step-by-step drop-off with the usual time between steps, and a list of the visits that stopped at each step with what they did instead (click "see who"). Tabs show visits that finished, a time-to-finish histogram, conversion day by day, and a breakdown by source or screen. Each visit is followed with a random word kept only in its browser tab (no cookie, no account id, nothing that ties a visit to a person); nothing is sent when the browser says Do Not Track or on /admin pages. Visits counted before this was added cannot be followed step by step and are not included.
- **Where clicks come from, and Excel.** Booking clicks record the page they came from (path only), shown in Analytics as "Where clicks came from". The Analytics page has a Download CSV button for a monthly report.
- **Charts.** All charts are Recharts, drawn by `src/components/charts.tsx`. They glide to new numbers when a filter changes (skipped when the device asks for reduced motion) and show a "No data found" state when there is nothing to draw. Admin pages that ask the server for each filter (Analytics, Funnels, Heatmaps, Journeys) load the other filter choices quietly in the background, and the list pages keep fetched pages and load the next one ahead, so switching is instant.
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
| `ADMIN_EMAILS` | Admin dashboard | Comma-separated Google emails of the **owners**: always admins, read on the server only and never sent to the browser. Set it in Vercel, never in the repo. Owners can make other people admins or editors from Admin, Users (stored in the `staff` table); the same Brevo settings send the access emails. People with no access get a normal "page not found". |
| `CRON_SECRET` | Daily reminder job | Any long random string. Vercel Cron sends it, so only Vercel can run the job. |
| `UNSPLASH_ACCESS_KEY` | Destination photos | Server-side only. Responses are cached for a week. |
| `TRAVELPAYOUTS_TOKEN`, `TRAVELPAYOUTS_MARKER` | Live flight fares | Without a token, fares are estimates. |
| `FARE_MOCK=1` | Trying the live-fare UI | Returns fake fares, tagged "DEMO". Never set it in production. |
| `NEXT_PUBLIC_SITE_URL` | Sitemap, canonical links, share previews, email links, push sender | Your production URL. Left unset locally, emails link to localhost and load the logo from the live site. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Web push notifications | A key pair from `node scripts/vapid-keys.mjs`. Server only; keep the private key secret. Without them notifications stay hidden. |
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
    api/               fare, photo, weather, calendar, poll, split, holidays, trips/share, plan (add-on trip search), chat, mcp (MCP server for AI apps), me/data, me/reminders, admin (data, settings), cron, unsubscribe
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
extension/             Firefox add-on (popup, manifest, README); zip it to publish
mcp/                   stdio bridge and README for the MCP server (the server itself is src/lib/mcp and src/app/api/mcp)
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
