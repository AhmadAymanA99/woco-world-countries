# WoCo roadmap

Last updated: 16 December 2026.

This file tracks what has changed since the December 2026 review and what is still planned. The live site is https://woco-world-countries.vercel.app.

## Pick up here

Work stopped on 16 December 2026, with everything committed and pushed to `main` and deployed (last code change `d31bebb`; CI and Vercel green). Nothing is half-finished. On 15 December 2026:

- Phase 3 was finished: trips, story editing and the attractions admin page.
- The SEO follow-ups shipped: link previews, real 404s and Arabic addresses.
- Phase 4 was finished: the world map's shapes ship with the app, sign-in moved from `localStorage` to httpOnly cookies, the API's packages are listed apart from the app's, and every long list loads a page at a time (see [Done](#pagination-15-december-2026)).
- Phase 5 was finished: CI, no lint warnings, shared error handling, the two largest files split, and a tidy repo root (see [Done](#tidy-repo-root-15-december-2026)).
- The main JavaScript file shrank from 761 kB to 93 kB (see [Done](#main-bundle-size-15-december-2026)).

On 16 December 2026 every attraction got a photo and coordinates, My World got a globe (see [Done](#globe-on-my-world-16-december-2026)), every country page got a small one (see [Done](#globe-on-the-country-pages-16-december-2026)), every trip page got one showing the route (see [Done](#trip-route-globe-16-december-2026)), and the home page got one to explore (see [Done](#home-page-globe-16-december-2026)). Browser tests now run in CI on every push (see [Done](#browser-tests-in-ci-16-december-2026)), there is a country quiz (see [Done](#country-quiz-16-december-2026)), My World shows the wishlist (see [Done](#wishlist-on-my-world-16-december-2026)), and a speed and accessibility audit fixed what Lighthouse and axe found (see [Done](#speed-and-accessibility-audit-16-december-2026)); after it the countries list renders in chunks so slow phones stay responsive (see [Done](#countries-list-in-chunks-16-december-2026)).

**Next task:** none planned. Every phase of this roadmap is done and the ideas list is empty. Ask the owner what comes next. For speed work, Lighthouse and a long-task script (phone-sized window, CPU slowed 4×) were the measuring tools; the audit's numbers are the baseline.

**Waiting on the owner:**

- Submit `https://woco-world-countries.vercel.app/sitemap.xml` in Google Search Console.
- Register on the live site, then run `npm run make-admin -- <email>` to become admin. The new attractions page (`/admin/attractions`) needs it.
- Delete the old Atlas project `woco` once Atlas allows it (see [Open operations tasks](#open-operations-tasks)).
- Check that the live database has the unique indexes on `users` (`username_1`, `email_1`) and the expiry index on `sessions` (Atlas → Collections → Indexes).

## Current state

- **Live site:** working. Countries, sign-up, sign-in, profiles, social, collections and trips all run against a MongoDB Atlas database.
- **Stack:** Vite 8, React 19, React Router 7, TanStack Query 5, Tailwind 4, Express 5, Mongoose 9. Node 22 is pinned in `engines`.
- **Tests:** 176 Vitest tests covering the API, helpers, page rendering, the Vercel entry point, slugs, the sitemap, the deploy-reload fallback, translations, seed data and the globe. Run them with `npm test`. Also 16 Playwright browser test runs (`e2e/`, 11 tests, 5 of them also on a phone-sized screen) on the production build, run in CI; run them with `npm run build && npm run test:e2e`.
- **Lint:** no errors and no warnings; `npm run lint` fails on any warning (`--max-warnings 0`), so CI keeps it that way.
- **Design:** travel-editorial redesign is live on every page. Home, Countries, the country page, My Trips and the trip page were designed by hand. The other pages use the new tokens and components, but their layouts weren't reworked, so they're candidates for polish.

## Done

### Phase 1: security (PR #1)

- **Stories:** HTML is cleaned on the server with `sanitize-html` and again in the browser with DOMPurify.
- **Allowed fields:** every write route only accepts a fixed list of fields. Users can no longer reassign owners or inflate likes and views.
- **Admin role:** users have a `role` field. Attraction writes are admin-only. Promote an account with `npm run make-admin -- <email>`, and remove the role with `--revoke`.
- **Privacy:** private stories and profiles are hidden from other users, and private users are left off leaderboards.
- **Search:** input is escaped and its length capped. A `(` in the search box no longer causes a 500 error.
- **Hardening:**
  - helmet is enabled.
  - CORS only accepts listed origins.
  - Rate limits are 300 requests per 15 minutes on the API, and 20 per 15 minutes on login and registration.
  - The server refuses to start without `JWT_SECRET`.

### Phase 2: bugs (PR #1)

- **Stories:**
  - A missing story returns 404 instead of 500.
  - Views are counted with an atomic `$inc`.
  - Likes are updated atomically.
- **Analytics:** reads plain objects, so photo and rating stats are correct.
- **Countries:** the API respects `limit`.
- **Search:**
  - Typing is debounced, and responses are cached for 60 seconds.
  - Arabic search works.
- **Uploads:** Cloudinary uploads are wrapped in a proper promise.
- **Follows:** follow data lives only in the `Follow` model; the duplicate arrays on `User` are gone.

### Package upgrades and build (PR #1)

- **Build:** moved from Create React App to Vite. Routes are loaded on demand, and the first download is about 720 kB instead of 1.8 MB.
- **Packages:** all upgraded to their latest major versions. Tailwind 4 now keeps its theme in `src/index.css`.
- **Tests:** added Vitest, supertest and an in-memory MongoDB.

### Phase 3: features (partly done)

- **Social (PR #3):**
  - Public profiles at `/u/:username`.
  - Follow and unfollow.
  - Follower and following lists.
  - A Community page with leaderboards and suggested people.
  - Bio, location, website and profile visibility in the profile settings.
- **Collections (PR #2):**
  - A collection detail page.
  - Explore and Mine tabs.
  - Adding and removing countries, including from the country page.
  - Public and private collections.

### Vercel and database fixes (PRs #4, #5; 14 December 2026)

- **Startup crash (PR #4):** the API crashed on Vercel at startup.
  - It now waits for the database, retries after a failed connection, and returns 503 while the database is down.
- **ES-module error (PR #5):** after PR #4, every API route returned `ERR_REQUIRE_ESM`.
  - **Cause:** `sanitize-html` 2.18 needs an ES-module-only parser, and Vercel's runtime can't load ES modules with `require()`.
  - **Fix:** `sanitize-html` is pinned to exactly 2.17.5.
  - **Guard:** `tests/vercel.test.js` loads the API the way Vercel does, so this kind of break fails in tests first.
- **Database:**
  - **Why it moved:** the old Atlas clusters were unusable. One no longer existed. The other (Cluster0, in Bahrain) was paused, and Atlas has blocked changes in that region.
  - **New cluster:** a free cluster called `woco` in the Atlas project `woco-us`, in AWS us-east-1, the same region as the Vercel API.
  - **Access:** the app connects as `woco-app`, which can only read and write the `woco` database.
  - **Data:** the 196 countries were loaded automatically. Accounts, stories, trips and collections from before the move were not carried over.

### Redesign, logo and SEO (14 December 2026)

- **Redesign:** new travel-editorial look on every page.
  - Ink-blue accent, warm neutrals and serif headings.
  - New navigation bar, Home, Countries and country pages.
- **Logo:** new logo and a working favicon at every size.
- **Deploy fix:** a tab left open across a deploy no longer turns white; it reloads once to get the new version, and any other crash shows an error screen.
- **SEO:**
  - Country addresses are now slugs (`/countries/japan`); old ID links redirect.
  - Every country page and public page is served as real HTML, with its own title, description, canonical URL, link-preview image and structured data.
  - `/sitemap.xml` lists all countries plus public stories and collections.

### Trip detail page (15 December 2026)

- **Page:** `/trips/:id`, private to the trip's owner, in the country-page style: a hero with status, dates and length, and a row of key facts (duration, countries, budget, and how soon it starts or which day it is).
- **Editing:** title, description, dates and status.
- **Itinerary:** countries are added by search and listed in date order, numbered on a timeline. Each stop can have its own dates and notes, and can be removed.
- **Budget:** a total and currency, split into categories (flights, accommodation, food and so on), with what is left or how far over budget it is.
- **My Trips:** cards now link to the trip page and show the status, length and flags. A new trip opens its page straight away.
- **API:**
  - New routes to edit and remove a stop: `PUT` and `DELETE /api/trips/:id/countries/:stopId`.
  - A country can only be added to a trip once (409).
  - Countries in trip responses carry their slug and Arabic name.
  - Budget amounts are validated, and the dates are also checked when an edit changes only one of them.
- **Not built:** trip photos, sharing trips with others (the `visibility` field exists but nothing reads it) and a per-stop budget (the API accepts one, the page doesn't show it).

### Story editing and comment deletion (15 December 2026)

- **Editing:** authors get an Edit button on their story, which opens `/stories/:id/edit`. They can change the title, text, country, summary, tags and visibility. The page that writes new stories and the one that edits them are now one component (`StoryEditor.jsx`). Anyone else who opens the edit address is told they can't edit the story.
- **Summaries:** a summary the author leaves blank is made from the text, and it now follows the text when the story is edited. One the author wrote is kept. The API marks which kind a story has with `excerptIsAuto`. The summary is no longer repeated under the story; it's still used in story lists and as the page's search description.
- **Comments:** people can delete their own comments, and authors can delete any comment on their story, after a confirmation.
- **Fixes:**
  - The heart on a story the reader has liked now shows as filled.
  - Text typed while a comment is sending is no longer wiped.
  - A country picked by search on the story editor is now shown as selected.
- **API:** `PUT /api/stories/:id` accepts `countryId` and returns the story with its author, country and comments.
- **Still open:** stories marked "Friends" are described as visible to followers, but only their author can see them.

### Attractions admin page (15 December 2026)

- **Page:** `/admin/attractions`, for admins only. Others get an "Admins only" message, and the API refuses them too. Admins reach it from the user menu, or from the "Manage attractions" button on any country page, which opens that country.
- **Editing:** pick a country, then add, edit or delete its attractions: name, category, rating, location, description, map coordinates, opening hours, admission fee and website. Clearing a field removes it; the coordinates are set or cleared as a pair.
- **Pictures:** up to 20 per attraction, uploaded to Cloudinary or added by an https link, each with an optional caption. The first one is the cover. Photos are shrunk in the browser to at most 2000 px before upload, because Vercel refuses request bodies over 4.5 MB. Removing a picture doesn't delete the file from Cloudinary.
- **API:**
  - Attractions are now addressed by their ID, not their position in the list: `PUT` and `DELETE /api/attractions/country/:countryId/attractions/:attractionId`.
  - Pictures: `POST .../attractions/:attractionId/images` (a file or `{ url }`) and `DELETE .../images/:imageId`.
  - `GET /api/attractions/admin/country/:countryId` returns the stored, untranslated attractions, plus the categories and whether uploads are set up.
- **Things to know:**
  - Attractions are stored in English only; the Arabic site shows the same text. The admin page shows the stored text even when the site is in Arabic.
  - The country page shows changes straight away, but the server-rendered HTML that search engines read lists the top attractions as they were at the last deploy.
  - The API tests read the real Cloudinary keys from `config.env`. The upload test removes them first so it can't reach Cloudinary; any new upload test must do the same.

### SEO follow-ups (15 December 2026)

- **Link previews:** `/stories/:id`, `/u/:username` and `/collections/:id` are filled in on the server with their own title, description, image and structured data, so shared links show a real preview. Private or missing ones return 404; a private profile returns a plain, unindexed page.
- **Real 404s:** unknown addresses and missing countries now return status 404 with a "Page not found" page. Old country-ID links return 301 to the slug. Signed-in pages (`/my-world`, `/trips`, `/admin/attractions`, and so on) return 200 but are marked noindex.
  - How it works: Vercel serves prerendered files first; every other address now goes to the API (`routes/pages.js`) instead of straight to `index.html`. It fills the app's `index.html` with the page's tags.
- **Arabic addresses:** every page has an Arabic version under `/ar` (`/ar/countries/japan`, `/ar/stories/...`).
  - The address now decides the language, not a saved setting. The language button opens the same page in the other language and remembers the choice; a visitor who chose Arabic, or whose browser is Arabic on a first visit, is sent from an English address to its `/ar` version.
  - Each page lists its English and Arabic versions (hreflang), and the sitemap lists both.
  - The build prerenders 408 pages: 196 countries and 8 public pages in each language. `/ar` itself is `build/ar/index.html`.
  - Shared code: `src/utils/langPath.js` (app) and `utils/langPath.js` (server); `utils/pageHtml.js` fills the HTML for both the build and the server.
- **Small gap:** the app sets `og:locale` to `ar_SA` for Arabic, while the server-rendered HTML says `ar_AR`. Harmless, but worth unifying.

### World map shapes (15 December 2026)

- **Before:** the map on My World and Analytics downloaded country outlines from three GitHub addresses, and its pin images from a CDN. The outlines had names but no codes, so 41 of the app's 196 countries never turned green after a visit (Tanzania, DR Congo, Singapore, the Bahamas and others).
- **Now:** the outlines ship with the app as `src/assets/world-countries.geo.json`: 265 kB, or 87 kB compressed, against about 100 kB compressed before. It covers every country in the app, and visited countries are matched by their two-letter code.
  - Source: Natural Earth's 1:50m countries (public domain), cut down with mapshaper. The exact command is at the top of `src/utils/worldShapes.js`.
  - The file gets a hashed name at build time, so browsers keep it cached until it changes, and it's downloaded once per visit however often the map is opened.
- **Caching:** Vercel was sending every file under `/assets` with `max-age=0`, so browsers checked each one again on every visit. These files have hashed names, so `vercel.json` now marks them cacheable for a year (`immutable`). Missing old files still return 404, which the deploy-reload fallback relies on.
  - A test checks that every country in `seed.js` has an outline; add the country to the file if it ever fails.
- **Also:** popups on outlines no longer build HTML from country names, and the outline layer redraws when visits change.
- **Note:** France's overseas regions (French Guiana, Martinique, Réunion and so on) are part of France's outline, so they turn green with it.

### Sign-in cookies (15 December 2026)

- **Before:** sign-in was a 7-day token kept in `localStorage` and sent as an `Authorization` header, so any injected script could read it and use it elsewhere.
- **Now:** sign-in lives in three cookies, set by the server (`utils/session.js`):
  - `woco_access`: a 15-minute token. httpOnly, sent to `/api` only, `SameSite=Lax`.
  - `woco_refresh`: a random token, stored hashed in the new `Session` collection. httpOnly, sent only to `/api/auth`, `SameSite=Strict`. A session lasts 30 days from the last refresh.
  - `woco_csrf`: the only one the app can read. It copies it into the `X-CSRF-Token` header on every change request, and its presence tells the app someone is signed in.
  - Cookies are marked `Secure` on HTTPS (the live site), not on local `http://`.
- **New endpoints:** `POST /api/auth/refresh` and `POST /api/auth/logout`. Sign-up and sign-in set the cookies and no longer return a token; no response contains one. `Authorization: Bearer` is no longer accepted.
- **Refresh:** when the access cookie runs out, a request gets 401; the app refreshes once (shared by requests that fail together) and repeats them (`src/utils/session.js`). Each refresh replaces the refresh token. A replaced token used again within a minute still works (two tabs refreshing together); after that it counts as stolen and ends that sign-in on every tab.
- **CSRF:** every change request to `/api` that carries the sign-in cookies must send the matching `X-CSRF-Token`. Change requests from another site's page (by their `Origin` header) are refused, which also blocks signing someone in to an account of the attacker's choosing.
- **Sign-out:** ends the session on the server and clears the cookies. Other open tabs notice on their next request and show "Your session has ended". Deleting the account ends every session.
- **Things to know:**
  - The API must stay on the app's own site (same origin, as now). A separate API domain (`VITE_API_URL`) would need the CSRF token passed another way.
  - An access token stays valid for up to 15 minutes after sign-out. It can't be read by scripts, so this only matters if a device is compromised.
  - Old `localStorage` tokens are deleted when the app loads; nobody was signed in on the live site yet.
  - API tests sign in with the cookies: `register()` returns `session`, and `as(session)` sends the cookies plus the CSRF header.

### Separate package lists (15 December 2026)

- **Before:** `client/package.json` listed the API's packages and the React app's libraries together under `dependencies`, so running the API meant installing the whole app.
- **Now:** `dependencies` holds only the 15 packages the API loads. The app's libraries moved to `devDependencies`, next to the build and test tools, because Vite bundles them into `build/` and the server never loads them.
  - `npm ci --omit=dev` installs only the API: 32 MB and 137 packages, against 334 MB for everything. Checked by running the API from that install alone: sign-up, sign-in, stories, uploads and server-rendered pages all worked.
  - `tests/dependencies.test.js` fails if a package the API loads is missing from `dependencies`, or if `dependencies` holds anything the API doesn't load. `mongodb-memory-server` is the one exception: the API loads it only on a developer's machine, when no database is set.
- **Why not two packages:** that would mean moving most files and re-checking the Vercel setup, for little extra gain. Vercel installs everything to build either way, and its function bundler already ships only the files the API loads.
- **Nothing changes on Vercel:** it still runs `npm install` (which includes `devDependencies`) and `npm run build`.

### Pagination (15 December 2026)

- **Before:** several lists stopped short or had no limit. The Stories page showed only the newest 12, with no way to see more. Profile tabs stopped at 24 stories and 50 collections, and followers and following at 100. My Trips and My Collections loaded everything at once.
- **Now:** each of these loads a page at a time, with a "Load more" button and "Showing 12 of 30" under the list:
  - Stories page and profile stories (12 and 20 per page).
  - Collections: Explore, My Collections and the profile tab (12 or 20).
  - My Trips (12).
  - Followers and following on profiles (30).
- **API:** `GET /api/trips`, `/api/collections/my-collections` and `/api/social/followers|following/:userId` now take `?page=&limit=` and return `{ trips | collections | users, total, page, limit, totalPages }`, like stories and collections already did; those two gained `limit` and `totalPages`. Helpers `pageParams` and `pageInfo` live in `utils/helpers.js`. Each sort ends with `_id`, so items with the same date never repeat or go missing between pages.
- **The "add to collection" menu** on country pages uses a new `GET /api/collections/my-collections/summary`: every collection, but only its name and country ids, so "In 3 collections" stays right however many there are.
- **App:** `src/hooks/usePagedList.js` (wraps TanStack Query's infinite query and drops repeats) and `src/components/LoadMore.jsx`.
- **Left unpaged on purpose:**
  - The countries list: 196 countries, 44 kB (8 kB compressed), and flags load lazily; paging would make browsing and sorting worse.
  - Visited countries, the wishlist and analytics: at most 196 entries each.
  - The leaderboard and recommendations already show a fixed top few.
  - Story comments come with the story; worth paging if stories start getting hundreds.

### CI (15 December 2026)

- **What:** `.github/workflows/ci.yml` runs on every push to `main`, on pull requests, and by hand (Actions tab, "Run workflow"). Two jobs, on Ubuntu 24.04 with the Node version from `client/package.json`:
  - **Lint, test and build:** `npm ci`, `npm run lint`, `npm test`, `npm run build`. The in-memory MongoDB download is cached between runs. Lint fails on any warning or error.
  - **API runs from a production install:** `npm ci --omit=dev`, then `scripts/smoke-api.js` starts the API on the seed data and checks `/api/health`, two country endpoints and the sitemap.
- **Status:** shown by the badge at the top of the README and next to each commit on GitHub.
- **Limit:** Vercel still deploys `main` straight away, so CI reports problems rather than stopping them. To make production wait for CI, the owner can turn on Vercel's Deployment Checks (project settings, choosing the two CI jobs); until then, a red run means fix forward or roll back in Vercel.

### Lint warnings (15 December 2026)

- **Before:** 12 warnings, with two React hooks rules turned down to warnings so they wouldn't fail the build.
- **Fixed:**
  - Countries page: the continent filter is read straight from the address (`?continent=`) instead of copied into state by an effect. Changing it keeps the other parts of the address. The sort buttons, country cards and list rows moved out of the page component, so they're no longer recreated on every render, which also stopped every card being rebuilt on each keystroke in search.
  - Country page: map or list view is worked out from the data (map when an attraction has coordinates) unless the visitor picks one; the pick applies to that country only.
  - Network banner: the "dismissed" flag resets during render when the server is back, instead of in an effect.
  - Unused variables in CompareCountries, TravelTimeline, Register and `utils/localizeCountry.js`.
- **Now:** the two React hooks rules are back at their recommended level, and `npm run lint` runs with `--max-warnings 0`, so CI fails on any new warning.
- **Test:** the Countries render test checks that the continent comes from the address and that the filter changes it.

### Shared error handling (15 December 2026)

- **Before:** 43 route handlers each wrapped their body in `try/catch`, logged the error and sent their own "server error" message; validation was checked at the top of 17 handlers in five slightly different ways.
- **Errors:** the routes now let errors through to the one error handler in `server.js`; Express 5 forwards rejected promises from async handlers on its own, so no `asyncHandler` wrapper is needed. The handler:
  - logs which request failed (`GET /api/trips failed: ...`) and answers 500 with a generic message;
  - answers a malformed id (`CastError`) with 400 instead of 500;
  - answers values the database schema refuses (`ValidationError`) with 400 and the fields;
  - answers a unique-index clash (code 11000, e.g. two sign-ups racing for one username) with 409.
  - Three `try/catch` blocks stay because they do something specific: the two Cloudinary uploads (502 with an upload message) and decoding page addresses.
- **Validation:** `middleware/validate.js` has `rejectInvalid`, placed after a route's rules (`router.post('/', auth, rules, rejectInvalid, handler)`), and `say(key)` for a rule's message in the request's language. The two visit rule lists in `routes/users.js` became one `visitValidators(isUpdate)`.
- **Messages fixed on the way:** a full collection said "server error"; it now says it holds at most 300 countries. Trip date and country-limit errors were English only; they now follow the request's language. Unused per-route "server error" messages were removed.
- **Index failures:** Mongoose builds indexes (unique usernames and emails, session expiry) in the background and hides failures. The server now logs `Index build failed for <Model>`. This surfaced locally: MongoDB refuses to build indexes with under 500 MB of free disk.
- **To check (owner):** that the live database has the unique indexes on `users` (`username_1`, `email_1`) and the expiry index on `sessions`, in Atlas → Collections → Indexes.

### Split large files (15 December 2026)

- **`utils/localizeCountry.js`** (1,124 → 150 lines): the eleven English → Arabic lookup tables (continents, climates, governments, religions, tradition and attraction categories, languages, currencies, time zones, border codes, capitals) moved to `data/ar/terms.json`, next to `data/ar/countries.json`. To translate a new value, add it there. Checked by snapshotting `localizeCountry` for all 196 countries in both languages, plus Arabic searches, before and after: the output is identical.
- **`src/pages/CountryDetail.jsx`** (1,088 → 147 lines): the page keeps loading the country, the wishlist and visited state, and the layout. The sections moved to `src/components/country/`:
  - `CountryHero.jsx`: flag, name, chips, the signed-in buttons and the key-facts strip.
  - `CountryFacts.jsx`: anthem, geography and population, economy, religions, traditions and additional information, sharing small `FactRow` and `ShareBar` pieces instead of repeating the markup.
  - `AttractionsSection.jsx` (filter, map or list, cards), `AttractionModal.jsx` (details, photos, small map) and `AddVisitModal.jsx` (the "mark as visited" form with its own save call).
  - `ImageWithErrorHandling.jsx`.
- **Small behaviour changes:** when an attraction card's first photo fails, the next one now shows (before, the card could go blank). The visit form starts empty each time it opens.
- Checked in a browser on the in-memory database, English and Arabic: every section, map and list, the category filter, the details modal (with a broken photo left out), the wishlist button and saving a visit. No seed attraction has photos or coordinates, so the check added two to the API response.

### Tidy repo root (15 December 2026)

- **Removed from the repo root:** the translation scripts (`checkCountriesKeys.js`, `checkMissingKeys.js`, `compareTranslations.js`, `extractAllKeys.js`, `updateTranslations.js`, `testLocalization.js`), `fix_countries.js`, `reseed.js`, `export-seed.js` and `start-servers.ps1`. They were not moved into `scripts/` because none still worked: they read and wrote fixed Windows paths (`D:\new\woco\...`) and a layout where `locales/` and `utils/` sat at the root; `start-servers.ps1` started the app with `react-scripts`. `reseed.js` refilled the countries from restcountries.com by deleting and re-inserting them, which gives every country a new id and would break saved visits, wishlists and collections. All of them stay in git history.
- **Replaced by a test:** `tests/translations.test.js` checks that English and Arabic have the same keys (ignoring plural forms, since Arabic has six) and that every key the code asks for by name exists, for both the app and the API. It found ten Arabic keys missing: the attraction details labels, "view photos", "+N more" and the visit form's "Rating" showed in English on Arabic pages. They are translated now.
- **`export-seed` rewritten:** `npm run export-seed` (in `client/`) writes the database's countries to `seed.js`, keeping their ids. The old version wrote a different file layout and dropped the ids. Checked by seeding an in-memory database from `seed.js` and exporting it again: same 196 countries, ids and data.
- The repo root now holds only `client/`, `docs/`, `.github/`, `README.md`, `package.json` and the ignored `config.env`.

### Main bundle size (15 December 2026)

Every page was already loaded on demand, so the 761 kB (247 kB gzipped) `index-*.js` was libraries and translations. Measured with source maps, then:

- **Translations:** both languages were in the main file (about 90 kB). A page load only shows one language (switching loads the other address), so English stays in the main file and Arabic is its own file (`translation-*.js`, 48 kB, 12 kB gzipped), loaded by `loadLanguage()` in `src/i18n/config.js` before the first render (`src/index.jsx`). English pages never fetch it. Arabic pages preload it alongside the app: a small Vite plugin (`arabicMessagesHint` in `vite.config.mjs`) writes the file's hashed name into `index.html`, and `renderPage` turns that into `<link rel="modulepreload">` on Arabic pages only. An inline script couldn't do it, because helmet's content security policy blocks inline scripts on server-rendered pages.
- **`framer-motion` removed** (about 145 kB): it only faded each page in. A CSS animation (`.page-enter` in `src/index.css`) does that now, and is skipped for people who ask for reduced motion. The 0.2 s fade-out of the old page is gone, so the new page appears sooner.
- **Vendor file:** the libraries every page needs (React, React Router, TanStack Query, i18next, axios, lucide icons, react-hot-toast) go in `vendor-*.js` (464 kB, 152 kB gzipped). It changes only when one of them is upgraded, so after a deploy returning visitors re-download only the app's own code. Libraries used by one page (charts, maps, the editor) stay in that page's file. The list is `codeSplitting.groups` in `vite.config.mjs`.
- **Regression, fixed the same day:** loading Arabic after i18next started left it resolved to English, so `i18n.dir()` said `ltr` and `App.jsx` laid Arabic pages out left to right (text was Arabic; `<html dir>` was right). `loadLanguage()` now re-resolves the language once the Arabic messages are in, and `src/i18n/config.test.js` starts on an `/ar` address to check the direction. Checks of Arabic pages should look at the app container's direction, not only `<html>`.
- **Result:** the first load of an English page is 557 kB (180 kB gzipped) instead of 761 kB (247 kB gzipped), and after a deploy usually just the 93 kB (28 kB gzipped) `index-*.js`.
- **`NODE_ENV` on Vercel removed:** the project had `NODE_ENV` set for every environment since late 2025, almost certainly to `development`, so live builds had always shipped React's development build (slower, and the vendor file was 678 kB instead of 464 kB), and 500 responses included internal error messages. The variable was deleted on 15 December 2026 with the owner's go-ahead and production redeployed; Vercel now sets `production` itself, and the live `vendor-*.js` is byte-for-byte the local build. Keep `NODE_ENV` out of the Vercel settings; `config.env` keeps `development` for local work.
- **Vite's size warning** now comes only from `es6-*.js` (518 kB), the charts library (`recharts`), which only the Analytics and Compare pages load.
- Tests: `src/i18n/config.test.js` (Arabic loads on demand, once) and the preload in `tests/helpers.test.js`. Checked in a browser on the production build (`vite preview`): English and Arabic pages, in-app navigation, and which files each page downloads.

### Attraction filter per country (15 December 2026)

- The roadmap listed "the chosen category carries over to another country's page" as an idea. A browser check showed it doesn't: `App.jsx` keys each page by its address, so moving to another country, or going back, already starts the filter, the map/list choice and the details pop-up fresh. The idea came from reading `AttractionsSection` alone.
- `CountryDetail` now keys `AttractionsSection` by the country's id as well, so the reset belongs to the country page and doesn't depend on the wrapper in `App.jsx`. That let the per-country bookkeeping for the map/list choice go (`useState(null)`, map by default when some attraction has coordinates).
- Checked in a browser (in-memory database, two categories added to two countries): filter and map/list choice reset when moving between countries and when going back.

### Attraction photos and coordinates (15 December 2026)

- **Source:** Wikidata and Wikimedia Commons. An attraction matched a Wikidata item when the item's English name or alias was the attraction's name, Wikidata placed it in the same country, and it had coordinates; names that didn't match exactly were looked up by search, then by their common names (for example "Tiger's Nest Monastery" as Paro Taktsang), with the same checks. Every match was reviewed by its Wikidata description; three wrong ones were corrected (Copán had matched the department, Ohrid the lake, the Acropolis the Athens neighbourhood).
- **Result in `seed.js`:** coordinates for 185 of 192 attractions and a photo for 180. No match, so left empty: Laas Geel, Tacugama Chimpanzee Sanctuary, Obo Natural Park, Historic Bridgetown, Pink Sand Beach, Old City of Sana'a and the Amsterdam canal ring. Kraków and the Phoenix Islands have coordinates but no photo, because their Wikidata images are maps.
- **Photo credits:** all Commons files are freely licensed, most need attribution. Each image has `credit` ("Author, License", cleaned up by hand where Commons had notes or links) and `sourceUrl` (the Commons page). The details pop-up shows "Photo: …" under the photo, linked to that page, and the card's photo has it as a tooltip (`countryDetail.photoCredit`). Photos are the 1280 px Commons thumbnails, or the original when smaller.
- **Search engines:** each country page's JSON-LD lists its attractions as `TouristAttraction` with photo and coordinates.
- **Live database:** seeded before this, so it has none of it yet. `scripts/sync-attraction-media.js` copies coordinates and photos by attraction id, only into empty fields; checked on an in-memory copy of the old data (184 coordinates and 180 photos filled, admin-set coordinates kept, a second run changes nothing). Run on the live database on 15 December 2026 with the owner's go-ahead: the dry run listed 185 coordinates and 180 photos, all applied, and a second dry run found nothing left.
- **The remaining photos (same day):** 11 of the 12 attractions still without a photo got one from the lead image of their English Wikipedia article (when that file is on Commons) or a Commons search, each looked at before use: Laas Geel (rock art), Old City of Sana'a, the Amsterdam canal ring (aerial), Banská Štiavnica (Trinity Square), Phoenix Islands (reef), Tonga (satellite view of Tongatapu), Tacugama (a chimpanzee there), Obô (Pico Cão Grande, inside the park), Kraków (Cloth Hall on the Main Market Square), Pink Sand Beach (Harbour Island) and Historic Bridgetown (aerial). The articles also gave coordinates for Laas Geel, Sana'a, Amsterdam, Harbour Island and Bridgetown. Synced to the live database with the owner's go-ahead (11 photos, 5 coordinates; a second dry run found nothing left). Now 191 of 192 have a photo and 190 have coordinates (not Tacugama and Obô, which have no article with a location; Pico Cão Grande's location is not the park's).
- **Boma National Park (16 December 2026):** Commons, Wikidata and iNaturalist have no freely licensed photo taken in the park (iNaturalist's photos from there are non-commercial or unlicensed). With the owner's choice, it shows a herd of white-eared kob, the antelope of Boma's migration, photographed just over the border near Gambella, Ethiopia (Kristof Zyskowski, CC BY 4.0). Its `caption`, shown in the details pop-up, says where it was taken. All 192 attractions now have a photo. Synced to the live database the same day with the owner's go-ahead (1 photo; a second dry run found nothing left).
- **Tacugama and Obô coordinates (16 December 2026):** both from Wikidata (CC0). Tacugama's comes from the item for its German Wikipedia article, which is about the sanctuary (8.41806, -13.2075; about 240 m from the sanctuary's point on OpenStreetMap). Obô's comes from the São Tomé park's item, "Obo National Park" (0.15, 6.56667), and lies inside the park's OpenStreetMap boundary. All 192 attractions now have coordinates and a photo. Synced to the live database the same day with the owner's go-ahead (2 coordinates; a second dry run found nothing left).
- `tests/seed.test.js` checks the coordinates are in range and every photo has an https address, a credit and its Commons page. Checked in a browser in English and Arabic: the map opens by default, the photo and credit show in the details, and a country without a photo still gets its map.

### Globe on My World (16 December 2026)

- **What:** My World shows the user's travels on a globe, with a Globe / Flat map switch that the browser remembers (`woco-my-world-view` in `localStorage`). The globe is the default.
- **How:** `src/components/WorldGlobe.jsx` draws an SVG globe with `d3-geo` (orthographic projection) from the same Natural Earth outlines as the flat map. No new data; the My World code is 43 kB including `d3-geo`. Leaflet, and so the flat map, now loads only when someone switches to it.
- **Behaviour:** visited countries are green links to their pages, with a dot on the largest piece of land so small countries can still be seen and clicked. It starts facing the middle of the user's visits and turns slowly until dragged. It never turns by itself for people who prefer reduced motion, and pauses while off screen. Drag to turn it (a drag never opens a country), or focus it and use the arrow keys. Touch drags only turn it sideways, so the page still scrolls.
- **Outline direction:** GeoJSON traces outer rings counter-clockwise, which d3 reads as "the whole world except this country". The globe flips such rings when it loads (`rewind`), without changing the data the flat map shares.
- **Flat map fix:** the My World API now includes each country's `geographicLocation`, so the flat map shows its markers and centres on the visits. Before, it had neither.
- **Checked:** `src/components/WorldGlobe.test.jsx` covers links, opening a country, arrow keys and the far side, drag versus click, turning on its own, reduced motion, `rewind` and `meanCenter`. Also checked in a browser with ten visits, in light and dark, English and Arabic (right to left), and on a phone-sized screen; no console errors.

### Globe on the country pages (16 December 2026)

- **What:** the "Geographic location" card on every country page has a small globe with the country highlighted. When it scrolls into view it turns to face the country. It can be dragged or turned with the arrow keys, and a "Back to …" button turns it back. Countries too small to see (Monaco, Tuvalu) get a ring. A country with no outline falls back to its stored coordinates; with neither, no globe is shown.
- **Layout:** beside the facts when the card is wide, above them when it's narrow (a container query, so it works in both the one- and two-column layouts).
- **Download:** nothing until the card is within 300 px of the screen. Then the globe (3 kB), d3-geo (shared with My World, 27 kB) and a coarser copy of the outlines (`world-countries-coarse.geo.json`, 25 kB gzipped against 87 kB for the full file). How the coarse file was made is in `src/utils/worldShapes.js`; it keeps a shape for every country, including the tiny ones (a test checks this).
- **Shared code:** both globes now use `src/utils/globe.js` (outline direction, centres, rotation) and `src/components/globe/` (drag and arrow keys, sea, grid and shading).
- **Coordinates fix:** they always said °N and °E, so southern and western countries read wrongly ("-14.2°N"). They now say N/S and E/W, with شمالاً/جنوباً/شرقاً/غرباً and an Arabic comma on Arabic pages.
- **Checked:** `src/components/country/LocatorGlobe.test.jsx` and `src/utils/globe.test.js`. Also checked in a browser on Japan, Monaco, Chile, New Zealand, France and Egypt, at desktop, tablet and phone widths, and on the Arabic Brazil page in dark mode with reduced motion. My World's globe was rechecked after the refactor; no console errors.

### Trip route globe (16 December 2026)

- **What:** a trip page with at least one country has a "Route" card above the budget, with a globe that highlights the trip's countries, numbers the stops in itinerary order and joins them with great-circle arcs. When it comes into view it turns to the trip and draws the route one leg at a time; dragging or an arrow key shows the whole route at once, and "Show the whole trip" turns it back. Reduced motion shows it all straight away.
- **Zoom:** trips within one region are shown closer up (up to 2.5×) inside the same round frame, so a Mediterranean trip fills the globe instead of a corner of it. Trips spread over more than a quarter of the world are not zoomed; their far stops are on the back until the globe is turned.
- **How:** `src/components/TripGlobe.jsx`, reusing the shared globe code and the coarse outlines. Each stop sits on the middle of its country's largest piece of land. The globe loads separately (2.4 kB, plus d3-geo shared with the other globes) and only for trips with countries. No API changes.
- **Checked:** `src/components/TripGlobe.test.jsx` (route drawing, zoom, numbering, keys and the button, the opening animation, load failure). Also checked in a browser with a six-country Mediterranean trip, a round-the-world trip, a one-country trip and an empty one, in English and in Arabic (right to left) on a phone in dark mode with reduced motion; no console errors.

### Home page globe (16 December 2026)

- **What:** a "Spin the globe" section under the home page's hero. The globe shows every country and turns slowly until touched (never for reduced motion; paused off screen). Clicking a country turns the globe to it and shows its flag, continent, capital, population and a link to its page beside the globe. Continent buttons turn the globe there and shade that continent's countries; "Surprise me" picks a random country. With the arrow keys, the country in the middle is shown (or "Open sea"), with a crosshair marking the middle.
- **How:** `src/components/HomeGlobe.jsx`, reusing the shared globe code and the coarse outlines, and the country list the home page already loads (no API changes). It loads when the section is within 300 px of the screen, through `src/components/globe/WhenNearScreen.jsx`, now shared with the country-page globe. The home page's own code is unchanged in size apart from that wrapper; the globe is 3.2 kB plus d3-geo (shared, 11 kB) and the outlines (25 kB).
- **Arabic fix along the way:** the API sends continent names in Arabic on Arabic pages, so continents are compared with `isContinent` (`src/utils/format.js`), which accepts either language.
- **Checked:** `src/components/HomeGlobe.test.jsx` (picking by click, continents in both languages, surprises, the middle country with arrow keys, open sea, load failure). Also checked in a browser: spinning, clicking Egypt, a drag that doesn't pick, a surprise ringing the Solomon Islands, arrow keys landing on Mexico and its link, and the Arabic page on a phone in dark mode with reduced motion; no console errors.

### Browser tests in CI (16 December 2026)

- **What:** Playwright tests (`client/e2e/`) that use the built app the way a visitor does: the home page and its globe leading to a country, search, a country page (facts, coordinates, globe, attractions map and photos), S/W coordinates, an Arabic page laid out right to left, the not-found page, signing up and planning a trip with its route globe, and marking a visit that then shows on the My World globe and flat map (and the view choice being remembered). Tests tagged `@phone` also run on a Pixel 7-sized screen: 11 tests, about 20 seconds. Any page error or console error fails a test.
- **How:** `playwright.config.mjs` serves the production build with `vite preview` and starts the API through `e2e/api-server.js`, which clears `MONGODB_URI` before the server reads `config.env`, so the tests always use a throwaway in-memory database, never a real one. `NODE_ENV=test` there turns off the rate limits. Neither server is ever reused, so a running dev server makes the tests stop instead of testing the wrong thing.
- **CI:** a new "Browser tests" job builds the app and runs them, caching Chromium per Playwright version; on failure it uploads the `playwright-report` artifact (screenshots, traces) for 7 days.
- **Fix along the way:** the "Add visit" form's labels weren't tied to their inputs and the dialog had no name, so screen readers couldn't tell the fields apart. Fixed, which also lets the tests find the fields by label.
- **Not covered:** checks of the live site itself (they would need a test account in the live database).

### Country quiz (16 December 2026)

- **What:** a public page at `/quiz` (and `/ar/quiz`), linked from the navbar and the home page's globe. Ten questions, each with four options: "Where is it?" highlights a country on the globe; "Whose flag?" shows a flag, and only after the answer does the globe appear and turn to the country (so it can't give the answer away). The right country turns green and a wrong pick red, with rings for countries too small to see. Rounds can cover the whole world or one continent (a continent with fewer than ten countries gives a shorter round). The wrong options come from the same continent as the answer. Score, streak, and a results screen that lists every answer with a link to the country. The best score per question type and region is kept in the browser (`woco-quiz-best` in `localStorage`); nothing is sent to the API.
- **Keyboard:** keys 1 to 4 answer, and the "Next question" button takes the focus so Enter moves on. The globe can be dragged or arrow-keyed, with a button to turn back to the highlighted country.
- **How:** `src/pages/Quiz.jsx`, `src/components/QuizGlobe.jsx` and the rules in `src/utils/quiz.js`. It uses the same country request as the home page and the coarse outlines; only countries with an outline are asked. The page is prerendered and in the sitemap.
- **Checked:** `src/utils/quiz.test.js`, `src/pages/Quiz.test.jsx` (a whole round, best scores, number keys, one continent) and `e2e/quiz.spec.mjs` (a keyboard round from the home page link, on desktop and phone, and the Arabic flag quiz). Also looked at in a browser: desktop, 1024 px (the navbar still fits), and Arabic dark mode on a phone, where the globe is smaller so the question and options fit on one screen.
- **Not done:** screen-reader users can't see the globe or the flag, so the questions themselves are visual; the options, feedback and results are all readable.

### Wishlist on My World (16 December 2026)

- **What:** the My World globe and flat map show wishlist countries in amber beside the visited ones in green, each linking to its country page, with a legend entry. Visited countries are marked with a white dot and wishlist countries with a white diamond, so the two differ by shape as well as colour (green and amber aren't safe apart for everyone). A country both visited and wishlisted counts as visited. A fourth stat card counts the wishlist, and the map section now shows for a user with only a wishlist; the globe and map then centre on the wishlist.
- **How:** My World reads the same `['wishlist']` query as the country page's wishlist button, so a change there shows straight away. `WorldGlobe` and `WorldMap` take a `wishlist` prop (Analytics passes none and is unchanged). The wishlist API now includes `geographicLocation`, for the flat map's markers.
- **Checked:** `src/components/WorldGlobe.test.jsx` (wishlist links and legend, visited winning, facing the wishlist with no visits) and the My World browser test, which now adds Tanzania to the wishlist and checks it on the globe and as a diamond on the flat map. Also looked at in a browser with four visits and six wishlist countries (one also visited), in light and dark; no console errors.

### Speed and accessibility audit (16 December 2026)

- **How it was checked:** Lighthouse on the live site (mobile and desktop) for the home page in both languages, the countries list, a country page, the quiz, login, stories and compare; then axe (WCAG 2.1 AA) on 20 pages, 13 public and 7 signed in, in light and dark mode, against the local build.
- **Fixed:**
  - Grey text (`gray-500`) was 4.35:1 on light backgrounds; it is now `#726b61`, 4.6:1 or more on white, `gray-50` and `gray-100`. Two dark-mode spots (a My World photo date, Community's inactive tabs) were also too faint.
  - Selects without a name: the attractions category filter, the countries continent filter, and Profile's travel style and accommodation (their labels weren't tied to them).
  - The show-password buttons on login and sign-up had no name and were too small to tap; they now have a name, `aria-pressed` and a bigger target.
  - The language button's name didn't contain its visible text ("EN" / "ع"), so voice control couldn't find it.
  - Trip stop flags were links with no name (now hidden from assistive tech; the stop name beside them is the link), map markers had no title, and the story editor's style and colour pickers had no names.
  - The home page jumped while loading (layout shift 0.88 on mobile): it now keeps placeholder cards and the globe's space until the countries arrive.
  - The quiz was busy for over a second on mobile because React redrew about 250 country paths each frame while the globe turned; the globes now draw all plain countries as one path, and the quiz's first question doesn't spin.
- **Before and after** (Lighthouse on the live site, mobile unless noted; mobile speed scores move by 10 points or so from run to run with the testing machine's load):

  | Page | Accessibility | Layout shift | Speed |
  |---|---|---|---|
  | Home | 95 → 100 | 0.877 → 0 | 71 → 77 |
  | Home, desktop | 96 → 100 | 0.466 → 0.001 | 77 → 97 |
  | Arabic home | 96 → 100 | → 0 | → 82 |
  | Countries list | 89 → 100 | 0.014 → 0.014 | 80 → 62–75 |
  | Japan | 95 → 100 | 0.002 → 0.002 | 82 → 74 |
  | Quiz | 100 → 100 | 0.022 → 0.022 | 72 → 86 (busy time 1,140 → 390 ms) |
  | Login | 89 → 100 | 0 → 0 | 94 → 94 |

  Best practices and SEO were already 100 everywhere. axe now reports nothing on all 20 pages in both modes.
- **Not done:** the countries list still has long tasks on a slow phone (up to 0.7 s in the shared libraries when the list first renders).

### Countries list in chunks (16 December 2026)

- **Why:** the audit found the countries list kept a slow phone busy for 0.7 s or more while it rendered all 196 cards in one go: one long React task of 430–635 ms, then 280–430 ms of layout.
- **What:**
  - `src/utils/useProgressiveList.js` shows the first 12 countries at once and adds 12 more each time the browser is idle. A new filter, sort or search starts over.
  - The cards are memoized, so a new chunk renders only its own cards; before this, each chunk re-rendered every card already shown, and the total cost was no lower than rendering them all at once.
  - Cards and rows use `content-visibility: auto`, so the browser skips laying out and painting the ones off screen. Their placeholder heights match the real ones (11rem cards on phones, 13.25rem wider; 6.5rem and 4.5rem rows).
  - The number formatters are made once rather than for every number.
  - A list already shown in full (the same array, from React Query's cache) is shown whole at once, so Back from a country puts you where you were.
- **Result** (phone-sized window, CPU slowed 4×, local build, three runs each): blocking time 760–1,120 ms → 240–400 ms, with no task over about 220 ms; the whole list is in place after about 2 s. Live, Lighthouse on mobile: speed 62–80 → 88–96 (Arabic 91), blocking time 390–690 ms → 99–153 ms, accessibility still 100.
- **Checked:** `src/utils/useProgressiveList.test.jsx` and `e2e/countries.spec.mjs` (the list fills in to 196, Back from Norway returns to the same scroll position, a continent filter starts over), on desktop and phone.

## Open operations tasks

| Task | Who | Notes |
|---|---|---|
| Register on the live site and make that account admin | Owner, then `npm run make-admin -- <email>` | The new database has no users yet. |
| Delete the old Atlas project `woco` | Owner or Claude | Its Cluster0 is queued for deletion but blocked until Atlas reopens the Bahrain region. Atlas won't delete the project while that cluster is in it. |

## Still to do

Each phase is listed in priority order, with a rough size.

### Phase 3: finish the features (about 1 week)

Done on 15 December 2026: trips, story editing and the attractions admin page (see [Done](#trip-detail-page-15-december-2026)).

### SEO follow-ups

Done on 15 December 2026, apart from one owner task:

1. **Search Console:** submit `https://woco-world-countries.vercel.app/sitemap.xml`. This needs the owner's Google account.

### Phase 4: platform and performance (about 1 week)

1. **Bundle the world map:** done on 15 December 2026 (see [Done](#world-map-shapes-15-december-2026)).
2. **Login token storage:** done on 15 December 2026 (see [Done](#sign-in-cookies-15-december-2026)).
3. **Split server and client dependencies:** done on 15 December 2026 (see [Done](#separate-package-lists-15-december-2026)).
4. **Pagination:** done on 15 December 2026 (see [Done](#pagination-15-december-2026)).

### Phase 5: quality and maintainability (ongoing)

1. **CI:** done on 15 December 2026 (see [Done](#ci-15-december-2026)).
2. **Lint warnings:** done on 15 December 2026 (see [Done](#lint-warnings-15-december-2026)).
3. **Shared error handling:** done on 15 December 2026 (see [Done](#shared-error-handling-15-december-2026)).
4. **Split large files:** done on 15 December 2026 (see [Done](#split-large-files-15-december-2026)).
5. **Tidy the repo root:** done on 15 December 2026 (see [Done](#tidy-repo-root-15-december-2026)).

### Ideas, not yet planned

Noticed along the way; none is urgent.

- Nothing at the moment.

## Working notes

- **Local setup:**
  - Secrets go in `config.env` at the repo root, which git ignores.
  - In sandboxed Linux environments, run the dev server and tests with `MONGOMS_DISTRO=ubuntu-22.04`.
- **Vercel variables:**
  - `MONGODB_URI`, `JWT_SECRET` and the three `CLOUDINARY_*` keys are set.
  - Variables for the browser need the `VITE_` prefix; `REACT_APP_` no longer works.
- **Git workflow:** commit and push straight to `main`; this repo has no feature branches or pull requests. Every push deploys to production, so run the tests, lint and build first.
- **Build:** `npm run build` runs `vite build` and then `scripts/prerender.js`.
  - The script writes real HTML for the 196 country pages (`build/countries/<slug>/index.html`), the public pages, and `build/home.html`.
  - `vercel.json` routes `/` to `home.html`, sends `/sitemap.xml` and `/api/*` to the API, and returns 404 for missing `/assets/*` files.
  - When adding a public page, add it to the `pages` list in `scripts/prerender.js` and to `STATIC` in `utils/sitemap.js`.
- **Country URLs:** use slugs, never database IDs.
  - In React, link with `countryPath(country)` from `src/utils/countryPath.js`.
  - The API adds `slug` to countries through `localizeCountry`. The server-side slug function is `utils/slug.js`; keep the two in sync.
- **Design system:** the tokens and shared classes are in `src/index.css`.
  - Accent colour: ink-blue `primary-*`. Neutrals: warm `gray-*`. Headings: Fraunces serif via `h1`/`h2` (Cairo in Arabic).
  - Buttons: `btn-primary`, `btn-secondary` (soft), `btn-dark`, `btn-outline`, `btn-danger`.
  - Other components: `card`, `card-hover`, `input-field`, `eyebrow`, `chip`, `flag-frame`.
  - Page headers are left-aligned: `h1` with `text-4xl sm:text-5xl`, then an `text-lg` subtitle.
- **Logo:** the source is `public/logo.svg`. All the PNG and ICO sizes are generated from it: favicon, apple-touch-icon, 192, 512 and og-image.
- **Translations:** text lives in `src/locales/{en,ar}/translation.json` as flat dotted keys. Add every new string in both languages.
- **Checking the UI:** for screenshots, install Playwright with headless Chromium in a scratch folder, outside the repo. Run the dev server on the in-memory database (`MONGODB_URI= MONGOMS_DISTRO=ubuntu-22.04 npm run dev`), so test data never touches the live database. Check light, dark, Arabic and phone width (390 px).
- **Before upgrading a server package:** run `npm test`. The Vercel test fails if the package can't be loaded on Vercel's runtime.
