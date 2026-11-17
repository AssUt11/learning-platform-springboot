import assert from 'node:assert/strict';
import test from 'node:test';
import { createLearningActivityClock } from '../../src/utils/learningActivityClock.js';

test('counts observed foreground wall time and drops pauses, hidden periods and suspended timers', () => {
  const clock = createLearningActivityClock();
  clock.sample(11, true, 0);
  clock.sample(11, true, 1000);
  clock.sample(11, false, 2000);
  clock.sample(11, true, 30000);
  clock.sample(11, true, 31000);
  clock.sample(11, true, 120000);
  assert.equal(clock.pendingSeconds(11), 2);
  assert.equal(clock.reserve(11).activeSeconds, 2);
});

test('reserving simultaneous saves cannot report the same seconds twice', () => {
  const clock = createLearningActivityClock();
  clock.sample(11, true, 0);
  for (let second = 1; second <= 16; second++) clock.sample(11, true, second * 1000);
  assert.equal(clock.reserve(11).activeSeconds, 16);
  assert.equal(clock.reserve(11).activeSeconds, 0);
});

test('a request with an unknown server outcome is retried with its original id and duration', () => {
  let count = 0;
  const clock = createLearningActivityClock(() => `event-${++count}`);
  clock.sample(11, true, 0);
  clock.sample(11, true, 1000);
  const event = clock.reserve(11);
  clock.settle(11, event, false);
  assert.deepEqual(clock.reserve(11), event);
  assert.equal(count, 1);
});

test('switching lessons cannot attribute the transition or the old lesson bank to the next one', () => {
  const clock = createLearningActivityClock();
  clock.sample(11, true, 0);
  clock.sample(11, true, 1000);
  clock.sample(12, true, 2000);
  clock.sample(12, true, 3000);
  assert.equal(clock.reserve(11).activeSeconds, 1);
  assert.equal(clock.reserve(12).activeSeconds, 1);
});

test('reading stops accruing after a minute without an observed reading interaction', () => {
  const clock = createLearningActivityClock();
  assert.equal(clock.isReadingActive(11, 1000), false);
  clock.touchReading(11, 1000);
  assert.equal(clock.isReadingActive(11, 59000), true);
  assert.equal(clock.isReadingActive(11, 61001), false);
});
