import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeLink, decodeLink } from '../js/link.js';

const BASE = 'https://nzbrit.github.io/countdown/';
const newId = () => 'new';
const party = {
  id: 'old', title: 'Māori New Year 🎉', at: '2027-06-25T18:00:00.000Z', query: 'matariki',
  picture: {
    url: 'https://upload.wikimedia.org/x.jpg', author: 'Zoë', licence: 'CC BY 4.0',
    page: 'https://commons.wikimedia.org/wiki/File:X.jpg',
  },
};
// Builds links the way a hostile sender could, without the app's own checks.
const forge = data => `${BASE}#/add/${Buffer.from(JSON.stringify(data)).toString('base64url')}`;

test('a countdown survives the trip with a new id', () => {
  assert.deepEqual(decodeLink(encodeLink(party, BASE), newId), { ...party, id: 'new' });
});
test('accepts just the hash, and surrounding spaces from pasting', () => {
  const link = encodeLink(party, BASE);
  assert.equal(decodeLink(link.slice(link.indexOf('#')), newId).title, party.title);
  assert.equal(decodeLink(`  ${link}\n`, newId).title, party.title);
});
test('all countdown data is after the #', () => {
  const link = encodeLink(party, BASE);
  assert.equal(link.split('#')[0], BASE);
  assert.match(link.split('#')[1], /^\/add\/[\w-]+$/);
});
test('rejects damaged links', () => {
  const link = encodeLink(party, BASE);
  for (const bad of ['', 'hello', BASE, `${BASE}#/add/`, `${BASE}#/add/%%%`, link.slice(0, -20)]) {
    assert.equal(decodeLink(bad, newId), null, bad);
  }
});
test('rejects bad contents', () => {
  assert.ok(decodeLink(forge(party), newId));
  for (const bad of [{ title: 'x'.repeat(81) }, { at: 'never' },
    { picture: { ...party.picture, url: 'https://evil.com/track.gif' } }]) {
    assert.equal(decodeLink(forge({ ...party, ...bad }), newId), null);
  }
  assert.equal(decodeLink(forge(null), newId), null);
  assert.equal(decodeLink(forge({ ...party, query: 'x'.repeat(10001) }), newId), null);
});
test('drops unexpected fields', () => {
  assert.equal('extra' in decodeLink(forge({ ...party, extra: 1 }), newId), false);
});
