const DAY = 86400;

export function remaining(at, now) {
  const ms = Date.parse(at) - now;
  // Round up so the display only reaches zero when the moment arrives.
  const s = Math.max(0, Math.ceil(ms / 1000));
  return {
    past: ms <= 0,
    days: Math.floor(s / DAY),
    hours: Math.floor(s / 3600) % 24,
    minutes: Math.floor(s / 60) % 60,
    seconds: s % 60,
  };
}

export function pastLabel(at, now) {
  const days = Math.floor((now - Date.parse(at)) / (DAY * 1000));
  if (days < 1) return "It's here!";
  return days === 1 ? '1 day ago' : `${days} days ago`;
}

// Date and time inputs are in the device's time zone.
export function toInstant(date, time) {
  const d = /^\d{4}-\d{2}-\d{2}$/.exec(date);
  const t = /^(\d{2}:\d{2})(:\d{2})?$/.exec(time);
  if (!d || !t) return null;
  const when = new Date(`${date}T${t[1]}:00`);
  if (Number.isNaN(when.getTime())) return null;
  const iso = when.toISOString();
  return toInputs(iso).date === date ? iso : null;
}

export function toInputs(at) {
  const d = new Date(at);
  const p = (n, width = 2) => String(n).padStart(width, '0');
  return {
    date: `${p(d.getFullYear(), 4)}-${p(d.getMonth() + 1)}-${p(d.getDate())}`,
    time: `${p(d.getHours())}:${p(d.getMinutes())}`,
  };
}

export function sortCountdowns(list, now) {
  const time = c => Date.parse(c.at);
  const upcoming = list.filter(c => time(c) > now).sort((a, b) => time(a) - time(b));
  const past = list.filter(c => time(c) <= now).sort((a, b) => time(b) - time(a));
  return [...upcoming, ...past];
}
