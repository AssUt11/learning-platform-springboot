const values = new Map();
const pending = new Map();
let session;
let generation = 0;

export function clearReferenceCache() {
  generation += 1;
  values.clear();
  pending.clear();
  session = undefined;
}

// Cache only reference data, never a learner's progress, grades or lesson media.
// One caller cancelling must not cancel another caller's shared request.
export function cachedReference(key, fetcher, { signal, ttl = 600_000 } = {}) {
  if (signal?.aborted) return Promise.reject(new DOMException("Aborted", "AbortError"));
  const currentSession = localStorage.getItem("learning_token") || "";
  if (session !== currentSession) {
    clearReferenceCache();
    session = currentSession;
  }
  const epoch = generation;
  const hit = values.get(key);
  let promise;
  if (hit && hit.expires > Date.now()) promise = Promise.resolve(hit.value);
  else {
    promise = pending.get(key);
    if (!promise) {
      promise = Promise.resolve()
        .then(fetcher)
        .then((value) => {
          if (
            epoch === generation &&
            currentSession === (localStorage.getItem("learning_token") || "")
          ) {
            if (values.size >= 60) values.delete(values.keys().next().value);
            values.set(key, { value, expires: Date.now() + ttl });
          }
          return value;
        })
        .finally(() => {
          if (pending.get(key) === promise) pending.delete(key);
        });
      pending.set(key, promise);
    }
  }
  return new Promise((resolve, reject) => {
    const abort = () => reject(new DOMException("Aborted", "AbortError"));
    signal?.addEventListener("abort", abort, { once: true });
    promise
      .then((value) => {
        if (signal?.aborted) return;
        if (
          epoch !== generation ||
          currentSession !== (localStorage.getItem("learning_token") || "")
        ) {
          reject(new DOMException("Session changed", "AbortError"));
        } else resolve(structuredClone(value));
      }, reject)
      .finally(() => signal?.removeEventListener("abort", abort));
  });
}
