const KEY = 'countdowns.v1';
const DAMAGED_KEY = 'countdowns.v1.damaged';
const SEEN_KEY = 'countdowns.v1.damagedSeen';
const IMAGE_HOSTS = ['upload.wikimedia.org', 'thumb.wikimedia.org'];
const PAGE_HOSTS = ['commons.wikimedia.org'];

const isText = value => typeof value === 'string';

function isUrlOn(value, hosts) {
  if (!isText(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && hosts.includes(url.host);
  } catch {
    return false;
  }
}

export function isPicture(p) {
  return !!p && isUrlOn(p.url, IMAGE_HOSTS) && isUrlOn(p.page, PAGE_HOSTS)
    && isText(p.author) && isText(p.licence);
}

function isInstant(value) {
  const ms = isText(value) ? Date.parse(value) : NaN;
  return !Number.isNaN(ms) && new Date(ms).toISOString() === value;
}

export function isCountdown(c) {
  return !!c && isText(c.id) && c.id !== ''
    && isText(c.title) && c.title.trim() !== '' && c.title.length <= 80
    && isInstant(c.at) && isText(c.query)
    && (c.picture === null || isPicture(c.picture));
}

export function createStore(storage) {
  const copyKey = n => (n === 1 ? DAMAGED_KEY : `${DAMAGED_KEY}.${n}`);

  function countCopies() {
    let n = 0;
    while (storage.getItem(copyKey(n + 1)) !== null) n++;
    return n;
  }

  // Each different damaged original gets its own copy, so none replaces another.
  function keepCopy(raw) {
    const n = countCopies();
    if (n === 0 || storage.getItem(copyKey(n)) !== raw) storage.setItem(copyKey(n + 1), raw);
  }

  function hasUnseenCopies() {
    try {
      return countCopies() > Number(storage.getItem(SEEN_KEY) ?? 0);
    } catch {
      return false;
    }
  }

  // `damaged` here means damaged and not copied. `writable` is false when writing could destroy data we failed to read or copy.
  function read() {
    let raw;
    try {
      raw = storage.getItem(KEY);
    } catch {
      return { items: [], damaged: false, writable: false };
    }
    if (raw === null) return { items: [], damaged: false, writable: true };
    let list = null;
    try {
      list = JSON.parse(raw);
    } catch { /* handled below */ }
    const items = Array.isArray(list) ? list.filter(isCountdown) : [];
    if (Array.isArray(list) && items.length === list.length) {
      return { items, damaged: false, writable: true };
    }
    try {
      keepCopy(raw);
      return { items, damaged: false, writable: true };
    } catch {
      return { items, damaged: true, writable: false };
    }
  }

  function update(change) {
    const { items, writable } = read();
    if (!writable) return false;
    try {
      storage.setItem(KEY, JSON.stringify(change(items)));
      return true;
    } catch {
      return false;
    }
  }

  return {
    load() {
      const { items, damaged } = read();
      return { items, damaged: damaged || hasUnseenCopies() };
    },
    dismissDamaged() {
      try {
        storage.setItem(SEEN_KEY, String(countCopies()));
      } catch { /* the warning will show again next time */ }
    },
    save: countdown => update(items => (items.some(c => c.id === countdown.id)
      ? items.map(c => (c.id === countdown.id ? countdown : c))
      : [...items, countdown])),
    remove: id => update(items => items.filter(c => c.id !== id)),
  };
}
