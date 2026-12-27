import test from 'node:test';
import assert from 'node:assert/strict';
import { searchTerms, findPictures, gradientFor } from '../js/pictures.js';
import { isPicture } from '../js/store.js';

const page = (index, extra = {}, meta = {}) => ({
  index,
  imageinfo: [{
    width: 3000, height: 2000,
    thumburl: `https://thumb.wikimedia.org/${index}.jpg?utm_source=commons&utm_campaign=x`,
    descriptionurl: `https://commons.wikimedia.org/wiki/File:${index}.jpg`,
    extmetadata: { Artist: { value: 'Ann' }, LicenseShortName: { value: 'CC BY 4.0' }, ...meta },
    ...extra,
  }],
});
// Answers each request in turn, repeating the last answer, and records the search text.
function fakeFetch(...answers) {
  const searches = [];
  const fetch = async url => {
    searches.push(new URL(url).searchParams.get('gsrsearch'));
    const answer = answers[Math.min(searches.length, answers.length) - 1];
    if (answer instanceof Error) throw answer;
    if (typeof answer === 'number') return new Response('no', { status: answer });
    const pages = Object.fromEntries(answer.map((p, i) => [i, p]));
    return Response.json(answer.length ? { query: { pages } } : { batchcomplete: '' });
  };
  return { fetch, searches };
}

test('swaps occasion words for scenic ones and keeps the place', () => {
  const terms = searchTerms('Fiji holiday');
  assert.equal(terms[0], 'fiji beach');
  assert.ok(terms.includes('fiji'));
});
test('ignores whose birthday it is and the number', () => {
  assert.equal(searchTerms("Mum's 60th birthday")[0], 'birthday cake');
  assert.equal(searchTerms('Mum’s 60th birthday')[0], 'birthday cake');
});
test('falls back to the occasion when the other words match nothing', () => {
  assert.deepEqual(searchTerms('Dave birthday').slice(0, 2), ['dave birthday cake', 'birthday cake']);
  assert.equal(searchTerms('New Year')[0], 'fireworks');
});
test('gives at most three terms, none for empty text', () => {
  assert.deepEqual(searchTerms('  '), []);
  assert.ok(searchTerms('one two three four five six').length <= 3);
  assert.deepEqual(searchTerms('Kelburn'), ['kelburn']);
});
test('search operators in a title are treated as plain words', () => {
  assert.equal(searchTerms('paris -"incategory:x"')[0], 'paris incategory x');
});
test('returns valid pictures in search order without tracking parameters', async () => {
  const { fetch } = fakeFetch([page(2), page(1)]);
  const { status, pictures } = await findPictures('Kelburn', fetch);
  assert.equal(status, 'ok');
  assert.deepEqual(pictures.map(p => p.url),
    ['https://thumb.wikimedia.org/1.jpg', 'https://thumb.wikimedia.org/2.jpg']);
  assert.ok(pictures.every(isPicture));
});
test('tries fewer words when nothing matches', async () => {
  const { fetch, searches } = fakeFetch([], [page(1)]);
  assert.equal((await findPictures('Fiji holiday', fetch)).status, 'ok');
  assert.equal(searches.length, 2);
});
test('gives up after three searches', async () => {
  const { fetch, searches } = fakeFetch([]);
  assert.deepEqual(await findPictures('one two three four', fetch), { status: 'none', pictures: [] });
  assert.ok(searches.length <= 3);
});
test('stops immediately when rate limited', async () => {
  const { fetch, searches } = fakeFetch(429);
  assert.equal((await findPictures('Fiji holiday', fetch)).status, 'limited');
  assert.equal(searches.length, 1);
});
test('reports connection and server failures', async () => {
  assert.equal((await findPictures('Fiji', fakeFetch(new TypeError('x')).fetch)).status, 'offline');
  assert.equal((await findPictures('Fiji', fakeFetch(500).fetch)).status, 'offline');
});
test('drops small pictures', async () => {
  const { fetch } = fakeFetch([page(1, { width: 999, height: 700 }), page(2)]);
  assert.equal((await findPictures('Fiji', fetch)).pictures.length, 1);
});
test('cleans up author names', async () => {
  const { fetch } = fakeFetch([
    page(1, {}, { Artist: { value: '<a href="x">Tom &amp; Jo</a>\n' } }),
    page(2, {}, { Artist: undefined }),
  ]);
  const { pictures } = await findPictures('Fiji', fetch);
  assert.deepEqual(pictures.map(p => p.author), ['Tom & Jo', 'Unknown author']);
});
test('gradients are stable and vary', () => {
  assert.equal(gradientFor('Fiji'), gradientFor('Fiji'));
  assert.notEqual(gradientFor('Fiji'), gradientFor('Bali'));
  assert.match(gradientFor(''), /^linear-gradient\(/);
});
test('a "too busy" error sent with status 200 is not mistaken for no matches', async () => {
  let calls = 0;
  const busy = async () => {
    calls++;
    return Response.json({ error: { code: 'cirrussearch-too-busy-error' } });
  };
  assert.equal((await findPictures('Fiji holiday', busy)).status, 'limited');
  assert.equal(calls, 1);
});
