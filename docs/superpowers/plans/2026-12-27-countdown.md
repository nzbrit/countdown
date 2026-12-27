# Countdown App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A mobile-friendly countdown web app with automatic background pictures, saved on the device.

**Architecture:** Static page with small ES modules. Pure logic (time, storage, links, pictures) is separate from the screens in `app.js`, so it can be tested in Node. Screens are chosen by the URL hash.

**Tech Stack:** HTML, CSS, JavaScript modules, Node 24 built-in test runner. No dependencies.

**Spec:** `docs/superpowers/specs/2026-12-27-countdown-design.md`

## Global Constraints

- No framework, build step, runtime dependency, login or analytics.
- All asset paths relative: the site lives under `/countdown/`.
- User, link and Wikimedia text is rendered with `textContent`, never `innerHTML`.
- Picture URLs must be `https:` on `upload.wikimedia.org` or `thumb.wikimedia.org`; source pages must be `https:` on `commons.wikimedia.org`.
- Never search on keystrokes; never retry automatically after HTTP 429.
- Automated tests use a fake `fetch`; never call Wikimedia from them.
- Do not create a GitHub repo or push until the user confirms public is OK.
- Commits use a GitHub noreply address set in this repo only, never the user's personal email.

## Shared types

- `Picture`: `{ url, author, licence, page }`, all strings.
- `Countdown`: `{ id, title, at, query, picture }`. `at` is a UTC ISO string; `query` may be `""`; `picture` is `Picture | null`. Title is trimmed, 1 to 80 characters.

## Review Focus

1. Saved data is unreadable: keep a copy, show an empty list and a message, never silently overwrite it (Task 2).
2. Browser storage is full or blocked: report failure and keep the form contents (Tasks 2, 5).
3. A damaged or hostile link: show "This link isn't valid", save nothing (Tasks 3, 5).
4. A slow picture search finishes after a newer one: ignore the older result (Task 5).
5. The phone sleeps or the tab is backgrounded: recalculate from the clock, not by counting ticks (Tasks 1, 5).

### Task 1: Time

**Files:** Create `package.json` (`"type": "module"`, `"private": true`, script `test`: `node --test`), `.gitignore`, `js/time.js`, `tests/time.test.js`

**Produces:**
- `remaining(at: string, now: number) -> { past: boolean, days, hours, minutes, seconds }`
- `pastLabel(at: string, now: number) -> string`
- `toInstant(date: string, time: string) -> string | null` (device-local input to UTC ISO)
- `toInputs(at: string) -> { date, time }`
- `sortCountdowns(list: Countdown[], now: number) -> Countdown[]` (new array)

- [ ] **Step 1:** Run `git init -b main` and set the repo-local noreply email from the GitHub user id.
- [ ] **Step 2:** Write failing tests:
  - 1d 2h 3m 4s ahead gives those values, `past: false`; exactly zero gives `past: true`.
  - A two-hour jump in `now` lowers `hours` by 2 (sleeping phone).
  - `pastLabel`: under 24h `"It's here!"`; 24h `"1 day ago"`; 72h `"3 days ago"`.
  - `toInputs(toInstant("2027-02-07", "06:30"))` round-trips; empty date and `2027-02-31` return `null`.
  - Sorting puts upcoming soonest first, then past most recent first; input is unchanged.
- [ ] **Step 3:** Run `npm test`; expect failure because the module is missing.
- [ ] **Step 4:** Implement, then run `npm test`; expect pass.
- [ ] **Step 5:** Commit `feat: add countdown time logic` (include the docs).

### Task 2: Storage

**Files:** Create `js/store.js`, `tests/store.test.js`

**Produces:**
- `isCountdown(value) -> boolean`, `isPicture(value) -> boolean` (enforce Shared types and URL rules)
- `createStore(storage) -> { load(), save(countdown), remove(id) }`
  - `load() -> { items: Countdown[], damaged: boolean }`
  - `save` inserts or replaces by id; `save` and `remove` return `boolean` success.
- Keys: `countdowns.v1`; damaged original copied to `countdowns.v1.damaged`.

- [ ] **Step 1:** Write failing tests with a fake storage:
  - Save then load through a new store returns the item; same id replaces; remove deletes only that id.
  - Value `"{oops"` gives `{ items: [], damaged: true }` and is copied to the damaged key.
  - One bad item among good ones keeps the good ones, reports damaged and copies the original.
  - If `setItem` throws, `save` returns `false` and existing data is unchanged. If `getItem` throws, `load` does not throw.
  - `isPicture` rejects `javascript:`, `http:` and `https://upload.wikimedia.org.evil.com/x.jpg`.
- [ ] **Step 2:** Run `npm test`; expect the store tests to fail.
- [ ] **Step 3:** Implement, then run `npm test`; expect pass.
- [ ] **Step 4:** Commit `feat: add on-device storage`.

### Task 3: Links

**Files:** Create `js/link.js`, `tests/link.test.js`

**Consumes:** `isCountdown` from Task 2.
**Produces:**
- `encodeLink(countdown, baseUrl: string) -> string`: `<baseUrl>#/add/<base64url of UTF-8 JSON>`, without `id`
- `decodeLink(text: string, newId: () => string) -> Countdown | null`: accepts a full URL or just the hash

- [ ] **Step 1:** Write failing tests:
  - `"Māori New Year 🎉"` round-trips with its picture and gets the new id.
  - All data comes after `#`.
  - Garbage, truncated data, an 81-character title, a bad date, and input over 10,000 characters return `null`.
  - A disallowed picture URL returns `null`.
- [ ] **Step 2:** Run `npm test`; expect the link tests to fail.
- [ ] **Step 3:** Implement, then run `npm test`; expect pass.
- [ ] **Step 4:** Commit `feat: add shareable links`.

### Task 4: Picture lookup

**Files:** Create `js/pictures.js`, `tests/pictures.test.js`

**Consumes:** `isPicture` from Task 2.
**Produces:**
- `searchTerms(text: string) -> string[]`: at most 3, best first
- `findPictures(text: string, fetchFn = fetch) -> Promise<{ status: "ok" | "none" | "limited" | "offline", pictures: Picture[] }>`
- `gradientFor(text: string) -> string`: same text always gives the same CSS gradient

Request: `https://commons.wikimedia.org/w/api.php` with `origin=*`, `generator=search`, namespace 6, limit 20, `filetype:bitmap`, image info `url|size|extmetadata`, `iiurlwidth=1280`.

- [ ] **Step 1:** Write failing tests:
  - `searchTerms("Fiji holiday")[0] === "fiji beach"` and includes `"fiji"`; `"Mum's 60th birthday"` starts with `"birthday cake"`; `""` gives `[]`.
  - An empty first result tries the next term; no more than 3 requests in total.
  - 429 gives `limited` after exactly one request; a thrown fetch gives `offline`.
  - Images under 1000px on the long side are dropped; search order is kept.
  - HTML is stripped from author names; missing author becomes `"Unknown author"`; `utm_` parameters are removed.
- [ ] **Step 2:** Run `npm test`; expect the picture tests to fail.
- [ ] **Step 3:** Implement. Occasion words: holiday/vacation/trip to beach, birthday to birthday cake, wedding/anniversary to wedding flowers, christmas/xmas to christmas tree, new year to fireworks. An occasion alone or with a possessive/ordinal uses just its scenic words; with a place name, keep the place.
- [ ] **Step 4:** Run `npm test`; expect pass.
- [ ] **Step 5:** Commit `feat: find background pictures`.

### Task 5: Screens

**Files:** Create `index.html`, `css/style.css`, `js/app.js`

**Consumes:** everything produced by Tasks 1 to 4.
**Produces:** routes `#/` (list), `#/new`, `#/c/<id>`, `#/edit/<id>`, `#/add/<data>` (link preview).

- [ ] **Step 1:** Build the list and countdown screens as the spec describes. Update every second from `Date.now()` and again on `visibilitychange`. Put a dark overlay between picture and white text. A picture that fails to load falls back to `gradientFor`.
- [ ] **Step 2:** Build the form with native date and time inputs at 16px or larger, so iPhone does not zoom. Search when the title field loses focus, only if its text changed and no custom search words are set. Shuffle steps through the current batch. A request counter discards stale results. Saving never waits for a picture. Failed saves keep the form and show "Couldn't save on this device".
- [ ] **Step 3:** Add delete confirmation, Copy link (selectable text if the clipboard is blocked), Add from link, link preview with Save, and "This link isn't valid".
- [ ] **Step 4:** Serve with `python3 -m http.server 8123 --bind 127.0.0.1` and check with Playwright at 390x844 and 1280x800, with Wikimedia requests stubbed: add, reload, shuffle, edit, delete, copy and reopen a link, open a bad link, blocked storage, out-of-order searches, failed picture. Expect no console errors from the app, no sideways scrolling, tap targets at least 44px, and readable text over a white picture.
- [ ] **Step 5:** Do one real picture search by hand to confirm the live request works.
- [ ] **Step 6:** Run `npm test`; commit `feat: add countdown screens`.

### Task 6: Home screen and publishing

**Files:** Create `manifest.webmanifest`, `icons/icon-180.png`, `icons/icon-192.png`, `icons/icon-512.png`, `README.md`; modify `index.html`, `js/app.js`

- [ ] **Step 1:** Add the manifest (`display: standalone`, relative `start_url` and `scope`), icons and Apple touch icon. On iPhone Safari, when not opened from the home screen, show a dismissible tip to add it there before creating countdowns.
- [ ] **Step 2:** Check that the manifest and icons load, the tip appears with an iPhone user agent, and dismissal survives a reload. Run `npm test` and commit `feat: support home screen install`.
- [ ] **Step 3:** STOP. Get the user's explicit yes to a public repo.
- [ ] **Step 4:** Check commit author emails and tracked files for private details. Create public `nzbrit/countdown`, push `main`, and enable Pages from `main` at `/`.
- [ ] **Step 5:** When `https://nzbrit.github.io/countdown/` responds, repeat add, reload and copy link there at phone width.
