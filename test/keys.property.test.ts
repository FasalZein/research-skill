// Properties of key turns and fallbacks (docs/web-command.md "Keys"): the order of keys for one call,
// 401/402 going on to the next key until all are tried, anything else ending the call, and the 429 wait.
import { test } from "bun:test";
import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import { keyOrder, MAX_RETRY_WAIT_MS, retryWaitMs, withKeys } from "../src/web/keys.ts";

function fail(msg: string): never {
  throw new Error(msg);
}

test("keyOrder is every key once, starting at the turn's key, then in turn order", () =>
  hegel.test((tc) => {
    const n = tc.draw(gs.integers({ minValue: 1, maxValue: 12 }), "n");
    const start = tc.draw(gs.integers({ minValue: -1000, maxValue: 100000 }), "start");
    const o = keyOrder(start, n);
    if (o.length !== n || new Set(o).size !== n || o.some((i) => i < 0 || i >= n)) fail(`not a permutation: ${o}`);
    if (o[0] !== ((start % n) + n) % n) fail(`first key ${o[0]} for turn ${start} of ${n}`);
    o.forEach((v, i) => { if (i > 0 && v !== (o[i - 1]! + 1) % n) fail(`not in turn order: ${o}`); });
  }));

test("successive turns spread calls evenly: n turns in a row start on n different keys", () =>
  hegel.test((tc) => {
    const n = tc.draw(gs.integers({ minValue: 1, maxValue: 12 }), "n");
    const t0 = tc.draw(gs.integers({ minValue: 0, maxValue: 100000 }), "t0");
    const firsts = Array.from({ length: n }, (_, k) => keyOrder(t0 + k, n)[0]);
    if (new Set(firsts).size !== n) fail(`turns ${t0}..${t0 + n - 1} started on ${firsts}`);
  }));

test("withKeys: 401/402 go on to the next key; the first other answer ends the call; all keys at most once", async () => {
  await hegel.testAsync(async (tc) => {
    const n = tc.draw(gs.integers({ minValue: 1, maxValue: 8 }), "n");
    const statuses = tc.draw(gs.arrays(gs.sampledFrom([200, 401, 402, 429, 500, 0]), { minSize: n, maxSize: n }), "status per key");
    const start = tc.draw(gs.integers({ minValue: 0, maxValue: 50 }), "turn");
    const keys = Array.from({ length: n }, (_, i) => `k${i}`);
    const calls: string[] = [];
    const r = await withKeys(keys, start, async (k) => {
      calls.push(k);
      const s = statuses[Number(k.slice(1))]!;
      return { result: s, status: s === 0 ? null : s };
    });
    const order = keyOrder(start, n).map((i) => `k${i}`);
    // Oracle: the calls are the turn order up to and including the first key whose answer is not 401/402.
    const stop = order.findIndex((k) => ![401, 402].includes(statuses[Number(k.slice(1))]!));
    const expected = stop === -1 ? order : order.slice(0, stop + 1);
    if (calls.join() !== expected.join()) fail(`calls ${calls} expected ${expected}`);
    if (r.result !== statuses[Number(calls.at(-1)!.slice(1))]) fail("result is not the last answer");
  });
});

test("withKeys: a 429 never moves to another key (the wait-then-next-service rule)", async () => {
  await hegel.testAsync(async (tc) => {
    const n = tc.draw(gs.integers({ minValue: 2, maxValue: 8 }), "n");
    const start = tc.draw(gs.integers({ minValue: 0, maxValue: 50 }), "turn");
    let calls = 0;
    await withKeys(Array.from({ length: n }, (_, i) => `k${i}`), start, async () => {
      calls++;
      return { result: null, status: 429 };
    });
    if (calls !== 1) fail(`429 was tried on ${calls} keys`);
  });
});

test("retryWaitMs: Retry-After seconds are waited as asked up to the cap; a longer ask is not waited; no header uses the default", () =>
  hegel.test((tc) => {
    const secs = tc.draw(gs.integers({ minValue: 0, maxValue: 600 }), "retry-after seconds");
    const def = tc.draw(gs.integers({ minValue: 0, maxValue: 20 }), "default");
    const now = 1_800_000_000_000;
    const asked = retryWaitMs(String(secs), def, now);
    const want = secs * 1000 > MAX_RETRY_WAIT_MS ? 0 : secs * 1000;
    if (asked !== want) fail(`Retry-After ${secs} gave ${asked}, want ${want}`);
    const date = retryWaitMs(new Date(now + secs * 1000).toUTCString(), def, now);
    if (Math.abs(date - want) > 1000 && !(want === 0 && date === 0)) fail(`HTTP-date form gave ${date}, want about ${want}`);
    const none = retryWaitMs(null, def, now);
    if (none !== Math.min(def * 1000, def * 1000 > MAX_RETRY_WAIT_MS ? 0 : def * 1000)) fail(`no header gave ${none}`);
    if (asked < 0 || asked > MAX_RETRY_WAIT_MS) fail("out of range");
  }));
