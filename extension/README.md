# Pocketways Trip Planner: Firefox add-on

Version 1.3.1, [on Firefox Add-ons](https://addons.mozilla.org/firefox/addon/pocketways-trip-planner/). A toolbar popup with three tabs, all using the public Pocketways API (so the same limits as the website apply). The list below is everything the add-on does:

- **Find trips** — the same trip engine as the site. Type the trip in a few words in the quick search box, or pick a city, budget per person, days, month and (optionally) a mood. It lists the best matches with the cost, travel time and whether it is a good month. Choices are remembered. Clicking a result (or "See all") opens the website with the same settings already applied (the site's own `#from=…&budget=…&days=…&month=…&vibes=…&trip=…` links), so the full results, or that place's page, show the same prices. *Calls `GET /api/plan`.*
  - **Sort and filters:** sort by best match, cheapest or closest; limit the travel time (6, 12 or 24 hours); set the number of travellers (the budget stays per person). Up to 24 places are fetched, shown 8 at a time.
  - **Each result:** the place's own icon (the same one the website uses), cost per person (and the group total for more than one traveller), travel time and mode, whether it is a good month, and four actions: Save (star), Watch (bell), WhatsApp share and copy link. Every button has a tooltip. The first result under "Best match" is tagged "Top pick".
  - **Search summary:** "From Mumbai" with chips for budget, days, month, people and mood (several moods collapse into one chip such as "Beach +2", with a tooltip listing all). **Edit** goes back to the form.
- **Saved** — the places you starred, with the search each came from, so they open the same way on the site. Stored only in the add-on.
- **Ask Waymate** — the trip assistant, styled like the chat on the website: avatar, day dividers, times, copy and ask-again buttons, starter and follow-up questions, and a "N/15 left this hour" counter (15 questions an hour per person). Chat history is kept in the add-on. *Calls `GET`/`POST /api/chat`.*

## Beyond the popup
- **Long-weekend badge:** the toolbar icon shows the days until the next long weekend (or "now"). The popup offers "Plan a trip" for it, with the days and month already filled. Data from `GET /api/plan?weekend=1`, which uses the site's holiday calendar.
- **Watch a trip:** the bell on a result adds it to a watch list. Once a day the background script runs the same search and shows a notification when that place gets at least ₹100 (or 2%) cheaper, or when new places start to fit the budget. Clicking it opens the site with the filters applied.
- **Quick search box:** at the top of Find trips, type the trip in a few words ("25k 4 days beaches", "Delhi 10k mountains dec", "2 people 50k wildlife"). A live line shows how it was understood, and Enter fills the form and runs the search. Example chips show what to type. The same reader (`parseQuery` in `shared.js`) powers the address bar.
- **Address-bar search:** type `pw 25k 4 days beaches` (budget, days, month, city, mood, "2 people") and press Enter to open the results on the site. Anything not typed comes from the last search.
- **Surprise me:** the button beside "Find trips" picks a random place that fits the form, with a short reel (skipped under reduced motion). "Spin again" picks from the same results, so it costs no extra search.
- **Trip countdown:** "I'm going" (on a surprise) or "Going" (on a result or saved card) asks for a start date on the add-on's own calendar. A banner under the tabs (on the form, the results and Saved) then counts the days, replaces the long weekend banner, and opens a packing list suited to the place and month. The toolbar badge shows the days left, with a notification a week before, the day before and on the day. One trip at a time, stored only on the device (`pw.trip`).
- **Rate us:** a button in the footer of Find trips and Saved opens the listing page; using it also stops the prompt below.
- **Rating prompt:** after the third search that finds something, an animated card opens over the popup (a few seconds after the results, so they are seen first) with a link to the listing page, where the rating stars are, and "No thanks". It is shown once; the count (`pw.rate`) stays on the device. It offers nothing in return and sends every rating to the same place, as Mozilla's rules require.
- **Shortcut:** `Ctrl+Alt+P` opens the popup (Ctrl+Shift+P is Firefox's private window, and Alt+Shift is Windows' language switch). The user can change it at `about:addons`, gear menu, Manage Extension Shortcuts.

## Look and feel
- Dark and light, following the Firefox theme. 380×580 popup. Tabs have a sliding highlight, panels slide in, and sort and travel-time controls slide and fade the list. All motion is switched off for people who ask their system to reduce motion.
- No native `<select>`: the city picker is a custom dropdown.

## Files
| File | What it is |
|---|---|
| `manifest.json` | Name, ID, version, icons, the `storage`, `alarms` and `notifications` permissions and the minimum Firefox version (140 desktop, 142 Android, needed for `data_collection_permissions`). No site permissions are needed. |
| `popup.html`, `popup.css`, `popup.js` | The popup. No build step, no libraries. |
| `trip.js` | "Surprise me", the date picker, the countdown and the packing list. |
| `fonts/` | Anuphan, the website's font (SIL Open Font License, text in `OFL.txt`). Bundled, so nothing is fetched from a font service. |
| `shared.js` | Site address, link building and the typed-search reader, used by the popup and the background script. |
| `place-icons.js` | The icon drawn for each place, the same Lucide icons the website uses. Generated from the site's icon list (`src/lib/icons.tsx`); regenerate it when a place gets a new icon. |
| `background.js` | Badge, daily watch check and address-bar search. |
| `icons/icon-48.png`, `icon-96.png`, `icon-128.png` | The sizes the manifest declares (a mismatch makes the store validator warn). |
| `icons/icon-192.png` | The logo shown in the popup header. |
| `store/01…12-*.png` | Twelve 1280×800 screenshots for the store listing, numbered in upload order: results, surprise me, trip countdown, quick search, long weekend, filters, group and share, saved, watch alerts, address bar, Waymate, light theme. The badge, the notification card and the address bar in screenshots 3, 5, 9 and 10 are drawn illustrations. Not part of the zip. |

## Try it in Firefox (free, no account)
1. Open `about:debugging#/runtime/this-firefox`.
2. **Load Temporary Add-on…** and pick `extension/manifest.json`. (Remove an older copy first if you changed the ID.)
3. Click the add-on in the toolbar or the Extensions (puzzle) menu. It stays until Firefox restarts.

It talks to the live site, so the site must be deployed with the add-on's endpoints (see "Server side" below).

## Test it against your local app
Run the site with `npm run dev -- -p 3100`, serve this folder on another port (for example `python -m http.server 5001` inside `extension/`) and open `http://localhost:5001/popup.html`. On a page served from `localhost` the popup uses `http://localhost:3100` instead of the live site (any other address, such as `127.0.0.1`, uses the live site). The background features (badge, alarms, notifications, address bar) only run inside Firefox, so test those through `about:debugging`.

## Publish (free)
1. Zip the *contents* of this folder, with `manifest.json` at the top level:
   `python -c "import zipfile; z=zipfile.ZipFile('pocketways-firefox.zip','w',zipfile.ZIP_DEFLATED); [z.write('extension/'+f, f) for f in ['manifest.json','popup.html','popup.css','popup.js','trip.js','shared.js','place-icons.js','background.js','fonts/anuphan-latin.woff2','fonts/anuphan-latin-ext.woff2','fonts/OFL.txt','icons/icon-48.png','icons/icon-96.png','icons/icon-128.png','icons/icon-192.png']]"` (on Windows use this or right-click the files in `extension/` > Send to > Compressed folder; `tar` may write a tar file instead of a zip)
2. Sign in at https://addons.mozilla.org/developers/ and choose **Submit a New Add-on → On this site**.
3. Upload the zip, add a description, the screenshots in `store/` (in number order) and a privacy policy link, and submit. In the notes to the reviewer, explain the background script and the `alarms` and `notifications` permissions: it shows the long-weekend badge, checks the user's watched trips once a day and notifies, and handles address-bar search; saved and watched places stay on the device. Firefox checks it automatically; simple add-ons are usually live within a day or two.
4. For each update, raise `version` in `manifest.json` and upload a new zip under **Upload New Version**. Mozilla will not accept the same version twice.

Use a real zip: on Windows, `tar` can write a tar archive even when the name ends in `.zip`, and Mozilla then reports "Invalid or corrupt add-on file".

## Things to know
- **ID:** `browser_specific_settings.gecko.id` (`trips@pocketways.app`) identifies the add-on to Firefox for updates and saved data. It only has to be unique, it is never looked up. Do not change it after publishing.
- **Privacy:** the add-on sends what the person types (trip search settings including travellers, words typed after `pw` in the address bar, and chat questions) to the Pocketways server and nothing else. For a watched trip it repeats that search once a day, and it checks the next long weekend when it starts. Saved places, watched trips, the last search and the chat stay on the device. Notifications are made on the device from the daily result; nothing extra is sent to produce them. The manifest declares this as `searchTerms`. No accounts, cookies or tracking. The policy text is the "Browser add-on" section of `src/app/privacy/page.tsx` (live at `/privacy#addon`); keep it in step with this list, and deploy it before submitting a version that links to it.
- **Live site address:** set in `shared.js` (`SITE`). If the domain changes, update it and publish a new version, or installed copies keep calling the old address.
- **Server side:** `GET /api/plan` (`src/app/api/plan/route.ts`) and the existing `/api/chat` must be deployed. `/api/plan` answers: the search (`from`, `budget`, `days`, `month`, `vibes`, `travelers` 1-10, `limit` up to 24; each place has `pp` (cost per person) and `total` (for the whole group, `pp` times travellers), `hrs`, `travel`, `season`, `icon`), `?meta=1` (cities and moods) and `?weekend=1` (the next long weekend, counted in India's time). Only these two endpoints allow other origins (see `next.config.ts`). Without them the popup shows "The trip search isn't live on Pocketways yet" or a connection message.
- **Code rules the store checks:** no `innerHTML` assignments (icons are built with `svgNode()`, which parses a fixed SVG string and adds the SVG namespace), no remote code, no minified files. `place-icons.js` is plain readable data copied from the Lucide icon files in `node_modules/lucide-react` for the icons listed in `src/lib/icons.tsx`; everything else in the zip is hand-written source.
- **Limits:** chat is 15 questions an hour per person; trip search is 120 an hour (each watched trip uses 1 a day).
- **Permissions:** `storage` (saved places, watch list, planned trip, last search, chat), `alarms` (the daily check and the badge refresh) and `notifications` (watch alerts). No site permissions; the server allows the add-on's requests with CORS.
- **Shortcut and address bar:** the keyword `pw` and the shortcut `Ctrl+Alt+P` are set in `manifest.json` (`omnibox`, `commands`).
- **Cities and moods** in the form are built into `popup.js` as a fallback and refreshed from `GET /api/plan?meta=1`. If the site's list of cities or moods changes, update the fallback too.
