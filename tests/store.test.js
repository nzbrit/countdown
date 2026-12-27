import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore, isCountdown, isPicture } from '../js/store.js';

const KEY = 'countdowns.v1', COPY = 'countdowns.v1.damaged';
const picture = {
  url: 'https://upload.wikimedia.org/x.jpg', author: 'A', licence: 'CC0',
  page: 'https://commons.wikimedia.org/wiki/File:X.jpg',
};
const item = (id, title = 'Fiji') => ({ id, title, at: '2027-02-07T06:30:00.000Z', query: '', picture });
function fakeStorage(initial = {}) {
  const data = { ...initial };
  return { data, getItem: k => data[k] ?? null, setItem: (k, v) => { data[k] = String(v); } };
}

test('starts empty', () => {
  assert.deepEqual(createStore(fakeStorage()).load(), { items: [], damaged: false });
});
test('saved countdowns survive a reload', () => {
  const s = fakeStorage();
  assert.equal(createStore(s).save(item('a')), true);
  assert.deepEqual(createStore(s).load(), { items: [item('a')], damaged: false });
});
test('saving the same id replaces it', () => {
  const store = createStore(fakeStorage());
  store.save(item('a')); store.save(item('b')); store.save(item('a', 'Bali'));
  assert.deepEqual(store.load().items.map(c => c.title), ['Bali', 'Fiji']);
});
test('remove deletes only that countdown', () => {
  const store = createStore(fakeStorage());
  store.save(item('a')); store.save(item('b'));
  assert.equal(store.remove('a'), true);
  assert.deepEqual(store.load().items.map(c => c.id), ['b']);
});
test('unreadable data is reported and copied', () => {
  const s = fakeStorage({ [KEY]: '{oops' });
  assert.deepEqual(createStore(s).load(), { items: [], damaged: true });
  assert.equal(s.data[COPY], '{oops');
});
test('one bad item does not lose the good ones', () => {
  const raw = JSON.stringify([item('a'), { id: 'b' }]);
  const s = fakeStorage({ [KEY]: raw });
  const { items, damaged } = createStore(s).load();
  assert.deepEqual(items.map(c => c.id), ['a']);
  assert.equal(damaged, true);
  assert.equal(s.data[COPY], raw);
});
test('a full device reports failure and keeps existing data', () => {
  const s = fakeStorage();
  createStore(s).save(item('a'));
  const before = s.data[KEY];
  s.setItem = () => { throw new Error('QuotaExceededError'); };
  assert.equal(createStore(s).save(item('b')), false);
  assert.equal(createStore(s).remove('a'), false);
  assert.equal(s.data[KEY], before);
});
test('damaged data is not overwritten if it could not be copied', () => {
  const s = fakeStorage({ [KEY]: '{oops' });
  const set = s.setItem;
  s.setItem = (k, v) => { if (k === COPY) throw new Error('full'); set(k, v); };
  assert.equal(createStore(s).save(item('a')), false);
  assert.equal(s.data[KEY], '{oops');
});
test('blocked storage does not crash', () => {
  const s = fakeStorage();
  s.getItem = () => { throw new Error('blocked'); };
  assert.deepEqual(createStore(s).load().items, []);
  assert.equal(createStore(s).save(item('a')), false);
});
test('only Wikimedia pictures are accepted', () => {
  assert.equal(isPicture(picture), true);
  assert.equal(isPicture({ ...picture, url: 'https://thumb.wikimedia.org/x.jpg' }), true);
  for (const url of ['javascript:alert(1)', 'http://upload.wikimedia.org/x.jpg',
    'https://upload.wikimedia.org.evil.com/x.jpg', '', 5]) {
    assert.equal(isPicture({ ...picture, url }), false, String(url));
  }
  assert.equal(isPicture({ ...picture, page: 'https://evil.com/' }), false);
});
test('checks countdown fields', () => {
  assert.equal(isCountdown({ ...item('a'), picture: null }), true);
  for (const bad of [{ title: ' ' }, { title: 'x'.repeat(81) }, { at: 'soon' }, { id: '' },
    { query: null }, { picture: undefined }]) {
    assert.equal(isCountdown({ ...item('a'), ...bad }), false, JSON.stringify(bad));
  }
  assert.equal(isCountdown(null), false);
});
test('a later problem keeps the earlier copy too', () => {
  const s = fakeStorage({ [KEY]: '{first' });
  const store = createStore(s);
  store.load(); store.load();
  store.save(item('a'));
  s.data[KEY] = '{second';
  store.load();
  assert.equal(s.data[COPY], '{first');
  assert.equal(s.data[`${COPY}.2`], '{second');
  assert.equal(`${COPY}.3` in s.data, false);
});
test('the damaged warning stays after a save until dismissed', () => {
  const s = fakeStorage({ [KEY]: '{first' });
  const store = createStore(s);
  store.save(item('a'));
  assert.deepEqual(store.load(), { items: [item('a')], damaged: true });
  store.dismissDamaged();
  assert.equal(createStore(s).load().damaged, false);
  s.data[KEY] = '{second';
  assert.equal(store.load().damaged, true);
});
