import { isCountdown } from './store.js';

const MARK = '#/add/';
const MAX_LENGTH = 10000;

export function encodeLink({ title, at, query, picture }, baseUrl) {
  const bytes = new TextEncoder().encode(JSON.stringify({ title, at, query, picture }));
  const base64 = btoa(Array.from(bytes, b => String.fromCharCode(b)).join(''));
  const data = base64.replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
  return `${baseUrl}${MARK}${data}`;
}

// Links can come from anyone, so nothing in them is trusted.
export function decodeLink(text, newId) {
  const start = text.indexOf(MARK);
  if (start < 0 || text.length > MAX_LENGTH) return null;
  const data = text.slice(start + MARK.length).trim();
  try {
    const binary = atob(data.replaceAll('-', '+').replaceAll('_', '/'));
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
    const { title, at, query, picture: p } = JSON.parse(new TextDecoder().decode(bytes));
    const picture = p && { url: p.url, author: p.author, licence: p.licence, page: p.page };
    const countdown = { id: newId(), title, at, query, picture };
    return isCountdown(countdown) ? countdown : null;
  } catch {
    return null;
  }
}
