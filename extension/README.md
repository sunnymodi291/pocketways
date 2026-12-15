# Pocketways Trip Planner: Firefox add-on

A toolbar popup with two tabs, both using the public Pocketways API (so the same limits as the website apply):

- **Find trips** — the same trip engine as the site. Pick a city, budget per person, days, month and (optionally) a mood. It lists the best matches with the cost, travel time and whether it is a good month. Choices are remembered. Clicking a result (or "See all") opens the website with the same settings already applied (the site's own `#from=…&budget=…&days=…&month=…&vibes=…&trip=…` links), so the full results, or that place's page, show the same prices. *Calls `GET /api/plan`.*
- **Ask Waymate** — the trip assistant, styled like the chat on the website: avatar, day dividers, times, copy and ask-again buttons, starter and follow-up questions, and a "N/15 left this hour" counter (15 questions an hour per person). Chat history is kept in the add-on. *Calls `GET`/`POST /api/chat`.*

## Files
| File | What it is |
|---|---|
| `manifest.json` | Name, ID, icon, the `storage` permission. No site permissions are needed. |
| `popup.html`, `popup.css`, `popup.js` | The popup. No build step, no libraries. |
| `icons/icon-192.png` | Toolbar and store icon. |

## Try it in Firefox (free, no account)
1. Open `about:debugging#/runtime/this-firefox`.
2. **Load Temporary Add-on…** and pick `extension/manifest.json`. (Remove an older copy first if you changed the ID.)
3. Click the add-on in the toolbar or the Extensions (puzzle) menu. It stays until Firefox restarts.

It talks to the live site, so the site must be deployed with the add-on's endpoints (see "Server side" below).

## Test it against your local app
Serve the folder over http and open `popup.html`: when the page is opened over `http://` (not as an extension) it uses `http://localhost:3100` instead of the live site. For example, copy `extension/` into `public/_ext-preview/` while `npm run dev` is running and open `http://localhost:3100/_ext-preview/popup.html`. Delete the copy afterwards.

## Publish (free)
1. Zip the *contents* of this folder, with `manifest.json` at the top level:
   `tar -a -c -f pocketways-firefox.zip -C extension manifest.json popup.html popup.css popup.js icons`
2. Sign in at https://addons.mozilla.org/developers/ and choose **Submit a New Add-on → On this site**.
3. Upload the zip, add a description, screenshots and a privacy policy link, and submit. Firefox checks it automatically; simple add-ons are usually live within a day or two.
4. For each update, raise `version` in `manifest.json` and upload a new zip.

## Things to know
- **ID:** `browser_specific_settings.gecko.id` (`trips@pocketways.app`) identifies the add-on to Firefox for updates and saved data. It only has to be unique, it is never looked up. Do not change it after publishing.
- **Privacy:** the add-on sends what the person types (trip search settings and chat questions) to the Pocketways server and nothing else. The manifest declares this as `searchTerms`. No accounts, cookies or tracking.
- **Live site address:** set in `popup.js` (`SITE`). If the domain changes, update it and publish a new version, or installed copies keep calling the old address.
- **Server side:** `GET /api/plan` (`src/app/api/plan/route.ts`) and the existing `/api/chat` must be deployed. Only these two endpoints allow other origins (see `next.config.ts`). Without them the popup shows "The trip search isn't live on Pocketways yet" or a connection message.
- **Limits:** chat is 15 questions an hour per person; trip search is 120 an hour.
- **Cities and moods** in the form are built into `popup.js` as a fallback and refreshed from `GET /api/plan?meta=1`. If the site's list of cities or moods changes, update the fallback too.
