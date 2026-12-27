# Countdown app: short design

Status: design accepted 2026-12-27; public repo needs explicit confirmation before publishing

## Intent
A personal countdown web app, mostly for one person on their phone. Add a title,
date and time; it finds a background picture. Hosted on GitHub, mobile friendly.

## Decided by the user
- Mostly for personal use.
- No Supabase. Countdowns saved on the phone, no login.
- Use what the GitHub free plan offers. The user would have preferred private code, but
  Pages on the free plan needs a public repo. Build locally; do not create the repo or
  push until the user confirms public is OK. (Fallback: private repo + Cloudflare Pages.)

## Approaches considered
1. **Saved in the browser, no login (picked).** No accounts or setup; no automatic sync.
2. **GitHub gist sync with a pasted token.** Syncs, but tokens are awkward on a phone.
3. **Firebase with Google sign-in.** Real login, but the kind of setup the user ruled out.

## Design (builder's proposals)
- **Build:** plain HTML, CSS and JavaScript modules. No framework or build step.
- **Hosting:** public repo `nzbrit/countdown`, served by GitHub Pages at
  `https://nzbrit.github.io/countdown/`. No countdown data goes in the repo.
- **List screen:** all countdowns as picture cards, soonest first, past ones last. Add button.
- **Countdown screen:** full-screen picture, title, days/hours/min/sec, target date,
  photo credit, Edit and Copy link.
- **Add/edit form:** title, date, time, picture preview, Shuffle, optional picture
  search words. Delete asks for confirmation.
- **Time:** entered in the device's time zone and stored as a fixed moment, so
  travelling does not change the time remaining.
- **At zero:** shows "It's here!", then counts up as "3 days ago". Never auto-deleted.
- **Links:** countdown data sits after the `#` in the URL, so it is not sent to GitHub.
  Opening a link previews it with a Save button. The app also has "Add from link",
  because on iPhone links open in Safari rather than the home screen app.
  Link contents are untrusted: validate them, render as text, and accept only
  Wikimedia picture URLs.
- **Home screen:** manifest and icons so it opens like an app. On iPhone, prompt to add
  it to the home screen before creating countdowns, as Safari and the home screen app
  keep separate storage.

## Pictures
- Source: Wikimedia Commons. Needs no key and allows requests from web pages (checked).
- Openverse rejected: it reported a keyless limit of 10 searches per day.
- One search fetches a batch of candidates; Shuffle steps through that batch without
  searching again. Save the chosen picture's URL and credit with the countdown.
- Search only on request or when the title is settled, never on each keystroke.
  Rapid testing triggered HTTP 429, so handle that without automatic retry loops.
- "fiji holiday" gave only 10 poor matches while "fiji beach" gave 291. Map common
  occasion words to scenic ones (holiday -> beach), then fall back to fewer words.
- Prefer large photos. Whether filtering to Commons "Quality images" helps is untested.
- No match, no connection or rate limited: use a gradient and still save normally.
- Show author and licence, linked to the source page.

## Not included
Login, automatic sync, notifications, repeating events, own photo upload, full offline use.

## Would count as failure
Losing countdowns on an ordinary reload, a slow or fiddly phone form, or text that is
unreadable over a bright picture.

## Checks
Automated tests for time calculations, storage, links and picture-search fallback.
Browser check at phone and desktop widths, then again on the live site.
