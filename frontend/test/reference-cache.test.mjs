import test from "node:test";
import assert from "node:assert/strict";
import { cachedReference, clearReferenceCache } from "../src/utils/referenceCache.js";

let token = "student-a";
globalThis.localStorage = { getItem: () => token };

test("shared reference requests return isolated copies and expire", async () => {
  clearReferenceCache();
  let calls = 0;
  const fetcher = async () => {
    calls += 1;
    return { children: ["Java"] };
  };
  const [one, two] = await Promise.all([
    cachedReference("tree", fetcher),
    cachedReference("tree", fetcher)
  ]);
  one.children.push("changed");
  assert.deepEqual(two.children, ["Java"]);
  assert.deepEqual((await cachedReference("tree", fetcher)).children, ["Java"]);
  assert.equal(calls, 1);
  await cachedReference("short", fetcher, { ttl: -1 });
  await cachedReference("short", fetcher);
  assert.equal(calls, 3);
});

test("one cancelled subscriber does not cancel another", async () => {
  clearReferenceCache();
  const controller = new AbortController();
  let finish;
  const response = new Promise((resolve) => {
    finish = resolve;
  });
  const first = cachedReference("tree", () => response, { signal: controller.signal });
  const second = cachedReference("tree", () => response);
  controller.abort();
  finish({ name: "Java" });
  await assert.rejects(first, { name: "AbortError" });
  assert.equal((await second).name, "Java");
});

test("an old session response cannot return or populate the new session", async () => {
  clearReferenceCache();
  token = "student-a";
  let finish;
  const old = cachedReference(
    "tree",
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  await Promise.resolve();
  token = "student-b";
  assert.deepEqual(await cachedReference("tree", async () => ["new"]), ["new"]);
  finish(["old"]);
  await assert.rejects(old, { name: "AbortError" });
  assert.deepEqual(await cachedReference("tree", async () => ["wrong"]), ["new"]);
});

test("failed requests are retried and invalidation discards pending results", async () => {
  clearReferenceCache();
  await assert.rejects(
    cachedReference("tree", async () => {
      throw new Error("offline");
    })
  );
  assert.deepEqual(await cachedReference("tree", async () => ["ready"]), ["ready"]);
  let finish;
  const pending = cachedReference(
    "pending",
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  await Promise.resolve();
  clearReferenceCache();
  finish(["stale"]);
  await assert.rejects(pending, { name: "AbortError" });
});
