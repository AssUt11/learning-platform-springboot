const newEventId = () => globalThis.crypto?.randomUUID?.() ||
  "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, letter => {
    const value = Math.floor(Math.random() * 16);
    return (letter === "x" ? value : (value & 3) | 8).toString(16);
  });

/** Batches observed foreground wall time; media position never enters this ledger. */
export function createLearningActivityClock(eventId = newEventId) {
  const lessons = new Map();
  let previous = null;
  const lesson = id => {
    if (!lessons.has(id)) lessons.set(id, { milliseconds: 0, pending: [], readingUntil: 0 });
    return lessons.get(id);
  };
  return {
    sample(lessonId, eligible, now) {
      if (previous?.lessonId === lessonId && previous.eligible && eligible) {
        const elapsed = now - previous.now;
        // A suspended/throttled tab cannot backfill the time it was not observed.
        if (elapsed > 0 && elapsed <= 2500) lesson(lessonId).milliseconds += elapsed;
      }
      previous = { lessonId, eligible, now };
    },
    resetSample() { previous = null; },
    touchReading(lessonId, now) { lesson(lessonId).readingUntil = now + 60000; },
    isReadingActive(lessonId, now) { return lesson(lessonId).readingUntil > now; },
    pendingSeconds(lessonId) { return Math.floor(lesson(lessonId).milliseconds / 1000); },
    hasUnsent(lessonId) {
      const state = lesson(lessonId);
      return state.milliseconds >= 1000 || state.pending.length > 0;
    },
    reserve(lessonId) {
      const state = lesson(lessonId);
      if (state.pending.length) return state.pending.shift();
      const activeSeconds = Math.min(60, Math.floor(state.milliseconds / 1000));
      state.milliseconds -= activeSeconds * 1000;
      return { activeSeconds, activityEventId: eventId() };
    },
    settle(lessonId, event, saved) {
      // Preserve the same id if the request may have reached the server before a network error.
      if (!saved && !lesson(lessonId).pending.some(item => item.activityEventId === event.activityEventId)) {
        lesson(lessonId).pending.unshift(event);
      }
    }
  };
}
