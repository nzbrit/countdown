import { remaining, pastLabel, toInstant, toInputs, sortCountdowns } from './time.js';
import { createStore } from './store.js';
import { encodeLink, decodeLink } from './link.js';
import { findPictures, gradientFor } from './pictures.js';

const app = document.querySelector('#app');
// Reading `localStorage` itself can throw when it is blocked, so look it up inside each call.
const store = createStore({
  getItem: key => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
});
const newId = () => crypto.randomUUID();
const SAVE_FAILED = "Couldn't save on this device. Its storage may be full or blocked.";
const SEARCH_MESSAGES = {
  none: 'No picture found. Try different search words.',
  limited: 'Picture search is busy. Try again in a minute, or save without a picture.',
  offline: "Couldn't reach the picture search. You can still save.",
};

let tick = () => {};

/* ---------- Helpers ---------- */

// Text children become text nodes, so titles and photo credits can never inject HTML.
function h(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children.filter(child => child !== null));
  return el;
}

function setScene(el, picture, title) {
  el.classList.add('scene');
  el.style.backgroundImage = gradientFor(title);
  el.querySelector(':scope > img')?.remove();
  if (!picture) return el;
  const img = h('img', { alt: '', src: picture.url });
  img.addEventListener('error', () => img.remove());
  el.prepend(img);
  return el;
}

function show(title, view, onTick = () => {}) {
  document.title = title;
  app.replaceChildren(view);
  tick = onTick;
  tick();
}

const formatDate = at => new Date(at).toLocaleString(undefined, {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
});

function shortLeft(at) {
  const now = Date.now();
  const r = remaining(at, now);
  if (r.past) return pastLabel(at, now);
  if (r.days) return `${r.days} ${r.days === 1 ? 'day' : 'days'}`;
  return [r.hours, r.minutes, r.seconds].map(n => String(n).padStart(2, '0')).join(':');
}

const TIP_KEY = 'countdowns.tipHidden';

// True in a browser on iPhone or iPad, but not in the installed home screen app.
function inIosBrowser() {
  const { userAgent, maxTouchPoints, standalone } = navigator;
  // iPads describe themselves as Macs, but no Mac has a touch screen.
  const ios = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  return ios && !standalone;
}

// The home screen app has its own storage, so it should be installed first.
function installTip() {
  if (!inIosBrowser()) return null;
  try {
    if (localStorage.getItem(TIP_KEY)) return null;
  } catch { return null; }
  const hide = h('button', { type: 'button' }, 'Got it');
  const tip = h('div', { className: 'note row' },
    h('p', {}, 'On iPhone and iPad, first tap Share, then Add to Home Screen, and open the app from there. '
      + "Safari may delete countdowns if you don't visit for a week, and they don't carry over to the app."), hide);
  hide.addEventListener('click', () => {
    try { localStorage.setItem(TIP_KEY, '1'); } catch { /* it will show again next time */ }
    tip.remove();
  });
  return tip;
}

function damagedWarning() {
  const hide = h('button', { type: 'button' }, 'Dismiss');
  const note = h('div', { className: 'note row', role: 'alert' },
    h('p', {}, "Some saved countdowns couldn't be read. A copy of the original data was kept if there was room."), hide);
  hide.addEventListener('click', () => {
    store.dismissDamaged();
    note.remove();
  });
  return note;
}

function copyLinkBox(c) {
  const status = h('p', { className: 'status', role: 'status' });
  const copy = h('button', { type: 'button' }, 'Copy link');
  copy.addEventListener('click', async () => {
    const link = encodeLink(c, location.origin + location.pathname);
    try {
      await navigator.clipboard.writeText(link);
      status.textContent = 'Link copied.';
    } catch {
      const input = h('input', { type: 'text', readOnly: true, value: link, ariaLabel: 'Countdown link' });
      copy.replaceWith(input);
      input.select();
      status.textContent = 'Copy this link.';
    }
  });
  return h('div', { className: 'foot' }, copy, status);
}

/* ---------- Screens ---------- */

function listScreen() {
  const { items, damaged } = store.load();
  const cards = items.map(c => {
    const left = h('span', { className: 'left' });
    const card = h('a', { className: 'card', href: `#/c/${c.id}` },
      h('span', { className: 'name' }, c.title), left, h('span', {}, formatDate(c.at)));
    return { at: c.at, el: setScene(card, c.picture, c.title), update: () => { left.textContent = shortLeft(c.at); } };
  });

  const grid = h('div', { className: 'cards' });
  // Moves cards only when the order changes, for example when a countdown passes zero.
  function arrange() {
    const order = sortCountdowns(cards, Date.now()).map(c => c.el);
    if (order.some((el, i) => grid.children[i] !== el)) grid.replaceChildren(...order);
  }

  const linkInput = h('input', { type: 'text', autocomplete: 'off' });
  const linkError = h('p', { className: 'error', role: 'alert' });
  const linkForm = h('form', {}, h('label', {}, 'Paste a countdown link', linkInput), linkError,
    h('button', { type: 'submit' }, 'Open link'));
  linkForm.addEventListener('submit', event => {
    event.preventDefault();
    const text = linkInput.value.trim();
    if (decodeLink(text, newId)) location.hash = text.slice(text.indexOf('#/add/'));
    else linkError.textContent = "This link isn't valid.";
  });

  show('Countdowns', h('div', { className: 'page' },
    h('div', { className: 'bar' }, h('h1', {}, 'Countdowns'),
      h('a', { className: 'button primary', href: '#/new' }, 'Add')),
    installTip(),
    damaged ? damagedWarning() : null,
    cards.length ? grid
      : h('div', { className: 'empty' }, h('p', {}, 'Nothing to count down to yet.'),
        h('a', { className: 'button', href: '#/new' }, 'Add your first countdown')),
    h('details', {}, h('summary', {}, 'Add from link'), linkForm),
  ), () => {
    arrange();
    cards.forEach(c => c.update());
  });
}

function countdownScreen(c, topBar, footer) {
  const numbers = ['days', 'hours', 'minutes', 'seconds'].map(unit => ({ unit, el: h('b') }));
  const units = h('div', { className: 'units', role: 'timer' },
    ...numbers.map(({ unit, el }) => h('div', {}, el, h('span', {}, unit))));
  const arrived = h('p', { className: 'arrived' });
  const credit = c.picture && h('a', {
    className: 'credit', href: c.picture.page, target: '_blank', rel: 'noopener noreferrer',
  }, `Photo: ${c.picture.author}, ${c.picture.licence}, Wikimedia Commons`);

  const view = h('div', { className: 'full' }, h('div', { className: 'bar' }, ...topBar),
    h('div', { className: 'centre' }, h('h1', {}, c.title), units, arrived, h('p', {}, formatDate(c.at))),
    h('div', { className: 'foot' }, ...footer, credit));

  show(c.title, setScene(view, c.picture, c.title), () => {
    const now = Date.now();
    const r = remaining(c.at, now);
    units.hidden = r.past;
    units.style.display = r.past ? 'none' : '';
    arrived.hidden = !r.past;
    if (r.past) arrived.textContent = pastLabel(c.at, now);
    else numbers.forEach(({ unit, el }) => { el.textContent = r[unit]; });
  });
}

function savedScreen(c) {
  countdownScreen(c, [
    h('a', { className: 'button', href: '#/' }, '‹ All'),
    h('a', { className: 'button', href: `#/edit/${c.id}` }, 'Edit'),
  ], [copyLinkBox(c)]);
}

function linkScreen(hash) {
  const c = decodeLink(hash, newId);
  if (!c) return messageScreen("This link isn't valid", 'It may have been cut off when it was copied.');
  const error = h('p', { className: 'error', role: 'alert' });
  const save = h('button', { type: 'button', className: 'primary' }, 'Save to my countdowns');
  save.addEventListener('click', () => {
    if (store.save(c)) location.replace(`#/c/${c.id}`);
    else error.textContent = SAVE_FAILED;
  });
  countdownScreen(c, [h('a', { className: 'button', href: '#/' }, '‹ All')], [error, save,
    ...(inIosBrowser() ? [h('p', {}, 'Saving here keeps it in this browser. To put it in the home screen app, '
      + 'copy the link, then use "Add from link" in the app.'), copyLinkBox(c)] : [])]);
}

function messageScreen(title, text) {
  show(title, h('div', { className: 'page' }, h('div', { className: 'empty' },
    h('h1', {}, title), h('p', {}, text), h('a', { className: 'button', href: '#/' }, 'See all countdowns'))));
}

function formScreen(existing) {
  const id = existing?.id ?? newId();
  const start = existing ? toInputs(existing.at) : { date: '', time: '09:00' };
  const title = h('input', { type: 'text', value: existing?.title ?? '', maxLength: 80, required: true, autocomplete: 'off' });
  const date = h('input', { type: 'date', value: start.date, required: true });
  const time = h('input', { type: 'time', value: start.time, required: true });
  const query = h('input', { type: 'text', value: existing?.query ?? '', maxLength: 80, autocomplete: 'off' });
  const preview = h('div', { className: 'preview' });
  const status = h('p', { className: 'status', role: 'status' });
  const error = h('p', { className: 'error', role: 'alert' });
  const shuffle = h('button', { type: 'button' }, 'Shuffle picture');

  let picture = existing?.picture ?? null;
  let keepPicture = picture !== null; // chosen earlier or by hand: a title edit must not replace it
  let batch = [];
  let position = 0;
  let searched = null; // text of the latest search
  let latest = 0; // number of the latest search, so slower older ones are ignored
  let saved = false;

  const searchText = () => query.value.trim() || title.value.trim();
  const paint = () => setScene(preview, picture, title.value.trim());

  async function search(byHand = false) {
    const text = searchText();
    if (!text) { status.textContent = 'Add a title first.'; return; }
    const mine = ++latest;
    searched = text;
    batch = [];
    status.textContent = 'Finding a picture…';
    const result = await findPictures(text);
    if (mine !== latest) return;
    if (result.status !== 'ok') {
      searched = null; // lets the same words be tried again
      status.textContent = SEARCH_MESSAGES[result.status];
      if (result.status === 'none' && !keepPicture) {
        picture = null; // the old picture belonged to different words
        paint();
        if (saved) addPictureAfterSave();
      }
      return;
    }
    status.textContent = '';
    batch = result.pictures;
    position = batch.length > 1 && batch[0].url === picture?.url ? 1 : 0;
    picture = batch[position];
    if (byHand) keepPicture = true;
    paint();
    if (saved) addPictureAfterSave();
  }

  // Saving does not wait for a search, so a late picture is added to the saved countdown.
  function addPictureAfterSave() {
    const current = store.load().items.find(c => c.id === id);
    if (!current || current.picture?.url !== savedPictureUrl) return;
    if (store.save({ ...current, picture }) && [`#/c/${id}`, '#/', ''].includes(location.hash)) route();
  }
  let savedPictureUrl;

  function searchIfNeeded() {
    if (!keepPicture && searchText() && searchText() !== searched) search();
  }

  title.addEventListener('change', () => { if (!query.value.trim()) searchIfNeeded(); });
  title.addEventListener('input', () => { if (!picture) paint(); });
  query.addEventListener('change', () => {
    keepPicture = false;
    searchIfNeeded();
  });
  shuffle.addEventListener('click', () => {
    if (searchText() !== searched) search(true);
    else if (batch.length) {
      keepPicture = true;
      position = (position + 1) % batch.length;
      picture = batch[position];
      paint();
    }
  });

  const form = h('form', { noValidate: true },
    h('label', {}, 'Title', title),
    h('div', { className: 'two' }, h('label', {}, 'Date', date), h('label', {}, 'Time', time)),
    preview, status, h('div', { className: 'actions' }, shuffle),
    h('label', {}, 'Picture search words ', h('small', {}, '(optional)'), query),
    error,
    h('div', { className: 'actions' }, h('button', { type: 'submit', className: 'primary' }, 'Save')));

  form.addEventListener('submit', event => {
    event.preventDefault();
    const at = toInstant(date.value, time.value);
    if (!title.value.trim()) { error.textContent = 'Add a title.'; title.focus(); return; }
    if (!at) { error.textContent = 'Choose a date and time.'; date.focus(); return; }
    searchIfNeeded(); // pressing Enter submits before the title's change event
    if (!store.save({ id, title: title.value.trim(), at, query: query.value.trim(), picture })) {
      error.textContent = SAVE_FAILED;
      return;
    }
    saved = true;
    savedPictureUrl = picture?.url;
    location.replace(`#/c/${id}`);
  });

  let remove = null;
  if (existing) {
    remove = h('button', { type: 'button', className: 'danger' }, 'Delete countdown');
    remove.addEventListener('click', () => {
      if (!confirm(`Delete "${existing.title}"?`)) return;
      if (store.remove(id)) location.replace('#/');
      else error.textContent = SAVE_FAILED;
    });
  }

  paint();
  show(existing ? 'Edit countdown' : 'New countdown', h('div', { className: 'page narrow' },
    h('div', { className: 'bar' }, h('h1', {}, existing ? 'Edit countdown' : 'New countdown'),
      h('a', { className: 'button', href: existing ? `#/c/${id}` : '#/' }, 'Cancel')),
    form, remove));
}

/* ---------- Routing ---------- */

function route() {
  const [, name, arg] = location.hash.match(/^#\/([a-z]*)(?:\/(.*))?$/) ?? [];
  if (name === 'new') return formScreen(null);
  if (name === 'add') return linkScreen(location.hash);
  if (name === 'c' || name === 'edit') {
    const found = store.load().items.find(c => c.id === arg);
    if (!found) return messageScreen('Countdown not found', "It isn't saved on this device.");
    return name === 'c' ? savedScreen(found) : formScreen(found);
  }
  return listScreen();
}

addEventListener('hashchange', () => {
  route();
  scrollTo(0, 0);
  // Tells screen readers that the screen changed.
  const heading = app.querySelector('h1');
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
setInterval(() => tick(), 250); // several times a second, so the display never lags the clock
route();
