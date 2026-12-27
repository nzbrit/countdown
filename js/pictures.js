import { isPicture } from './store.js';

const API = 'https://commons.wikimedia.org/w/api.php';
const MIN_SIZE = 1000;
const TRAVEL = /\b(holidays?|vacation|trip)\b/g;
const OCCASIONS = [
  [/\bbirthday\b/g, 'birthday cake'],
  [/\b(wedding|anniversary)\b/g, 'wedding flowers'],
  [/\b(christmas|xmas)\b/g, 'christmas tree'],
  [/\bnew years?( eve| day)?\b/g, 'fireworks'],
];
const FILLER = new Set(['a', 'an', 'and', 'at', 'for', 'in', 'my', 'of', 'on', 'our', 'the', 'to', 'until', 'with']);

export function searchTerms(text) {
  const clean = text.toLowerCase()
    .replace(/[\p{L}\p{N}]+['’]s?(?=\s|$)/gu, m => (m.startsWith('year') ? 'year' : ' ')) // drops "mum's", keeps "year's"
    .replace(/\b\d+(st|nd|rd|th)\b/g, ' ');
  const words = s => (s.match(/[\p{L}\p{N}]+/gu) ?? []).filter(w => !FILLER.has(w)).join(' ');

  const terms = [];
  const occasion = OCCASIONS.find(([pattern]) => clean.search(pattern) >= 0);
  if (occasion) {
    const rest = words(clean.replace(occasion[0], ' '));
    terms.push(`${rest} ${occasion[1]}`, occasion[1], rest);
  } else if (clean.search(TRAVEL) >= 0) {
    const rest = words(clean.replace(TRAVEL, ' '));
    terms.push(`${rest} beach`, rest, 'beach');
  } else {
    const all = words(clean);
    const list = all.split(' ');
    const longest = list.reduce((a, b) => (b.length > a.length ? b : a), '');
    terms.push(all, list.slice(0, 2).join(' '), longest);
  }
  return [...new Set(terms.map(t => t.trim()).filter(Boolean))].slice(0, 3);
}

function plainText(html) {
  const entities = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#039': "'", nbsp: ' ' };
  return html.replace(/<[^>]*>/g, '')
    .replace(/&(amp|lt|gt|quot|#0?39|nbsp);/g, (_, name) => entities[name])
    .replace(/\s+/g, ' ').trim().slice(0, 100);
}

function toPicture(page) {
  const info = page.imageinfo?.[0];
  if (!info?.thumburl || Math.max(info.width, info.height) < MIN_SIZE) return null;
  const url = new URL(info.thumburl);
  for (const key of [...url.searchParams.keys()]) {
    if (key.startsWith('utm_')) url.searchParams.delete(key);
  }
  const picture = {
    url: url.href,
    author: plainText(info.extmetadata?.Artist?.value ?? '') || 'Unknown author',
    licence: plainText(info.extmetadata?.LicenseShortName?.value ?? '') || 'See source',
    page: info.descriptionurl,
  };
  return isPicture(picture) ? picture : null;
}

export async function findPictures(text, fetchFn = fetch) {
  for (const term of searchTerms(text)) {
    const params = new URLSearchParams({
      action: 'query', format: 'json', origin: '*',
      generator: 'search', gsrnamespace: '6', gsrlimit: '20', gsrsearch: `${term} filetype:bitmap`,
      prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: '1280',
      iiextmetadatafilter: 'Artist|LicenseShortName',
    });
    let pages;
    try {
      const response = await fetchFn(`${API}?${params}`, { signal: AbortSignal.timeout(10000) });
      if (response.status === 429) return { status: 'limited', pictures: [] };
      if (!response.ok) return { status: 'offline', pictures: [] };
      const body = await response.json();
      // Wikimedia reports a busy search service with status 200 and an error body.
      if (body.error) return { status: 'limited', pictures: [] };
      pages = Object.values(body.query?.pages ?? {});
    } catch {
      return { status: 'offline', pictures: [] };
    }
    const pictures = pages.sort((a, b) => a.index - b.index).map(toPicture).filter(Boolean);
    if (pictures.length) return { status: 'ok', pictures };
  }
  return { status: 'none', pictures: [] };
}

export function gradientFor(text) {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.codePointAt(0)) >>> 0;
  const hue = hash % 360;
  return `linear-gradient(160deg, hsl(${hue} 55% 38%), hsl(${(hue + 50) % 360} 60% 18%))`;
}
