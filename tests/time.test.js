import test from 'node:test';
import assert from 'node:assert/strict';
import { remaining, pastLabel, toInstant, toInputs, sortCountdowns } from '../js/time.js';

const AT = '2027-02-07T06:30:00.000Z';
const at = Date.parse(AT);
const H = 3600e3, D = 24 * H;

test('splits the time left into days, hours, minutes and seconds', () => {
  assert.deepEqual(remaining(AT, at - (D + 2 * H + 3 * 60e3 + 4e3)),
    { past: false, days: 1, hours: 2, minutes: 3, seconds: 4 });
});
test('is past at exactly zero', () => assert.equal(remaining(AT, at).past, true));
test('does not show all zeros before the moment arrives', () => {
  assert.equal(remaining(AT, at - 400).seconds, 1);
});
test('follows the clock after a two hour sleep', () => {
  assert.equal(remaining(AT, at - 5 * H).hours, 5);
  assert.equal(remaining(AT, at - 3 * H).hours, 3);
});
test('labels past countdowns', () => {
  assert.equal(pastLabel(AT, at + D - 1), "It's here!");
  assert.equal(pastLabel(AT, at + D), '1 day ago');
  assert.equal(pastLabel(AT, at + 3 * D), '3 days ago');
});
test('form values survive a round trip', () => {
  assert.deepEqual(toInputs(toInstant('2027-02-07', '06:30')), { date: '2027-02-07', time: '06:30' });
});
test('rejects missing and impossible dates', () => {
  assert.equal(toInstant('', '06:30'), null);
  assert.equal(toInstant('2027-02-07', ''), null);
  assert.equal(toInstant('2027-02-31', '06:30'), null);
});
test('sorts upcoming soonest first, then most recently past', () => {
  const c = (id, ms) => ({ id, at: new Date(at + ms).toISOString() });
  const list = [c('old', -9 * D), c('late', 9 * D), c('recent', -D), c('soon', D)];
  assert.deepEqual(sortCountdowns(list, at).map(x => x.id), ['soon', 'late', 'recent', 'old']);
  assert.equal(list[0].id, 'old');
});
