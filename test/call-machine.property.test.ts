// The call machine (one place for per-call key, budget and 429 decisions) against the pure model withKeys
// (differential) and against retryWaitMs for the 429 wait.
import { test } from "bun:test";
import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import { createActor } from "xstate";
import { callMachine, currentKey } from "../src/web/call-machine.ts";
import { retryWaitMs, withKeys } from "../src/web/keys.ts";

function fail(msg: string): never {
  throw new Error(msg);
}

test("property: the call machine tries the same keys in the same order as the model, and a 429 ends with the Retry-After wait", async () => {
  await hegel.testAsync(async (tc) => {
    const n = tc.draw(gs.integers({ minValue: 1, maxValue: 8 }), "keys");
    const statuses = tc.draw(gs.arrays(gs.sampledFrom([200, 401, 402, 429, 500, 0]), { minSize: n, maxSize: n }), "status per key");
    const start = tc.draw(gs.integers({ minValue: 0, maxValue: 50 }), "turn");
    const ra = tc.draw(gs.sampledFrom([null, "0", "2", "31", "abc"]), "retry-after");
    const def = tc.draw(gs.integers({ minValue: 0, maxValue: 5 }), "default");
    const model = await withKeys(Array.from({ length: n }, (_, i) => String(i)), start, async (k) => ({ result: k, status: statuses[Number(k)] || null }));
    const actor = createActor(callMachine, { input: { keyCount: n, start, retryDefaultS: def } });
    actor.start();
    const tried: number[] = [];
    while (actor.getSnapshot().status !== "done") {
      const k = currentKey(actor.getSnapshot().context);
      tried.push(k);
      actor.send({ type: "RESULT", status: statuses[k] || null, retryAfter: ra, now: 0 });
    }
    const out = actor.getSnapshot().output!;
    if (tried.join() !== model.tried.join() || out.tried.join() !== tried.join()) fail(`machine ${tried} model ${model.tried}`);
    const last = statuses[tried.at(-1)!];
    if ((last === 429) !== (out.kind === "rateLimited")) fail(`kind ${out.kind} after ${last}`);
    if (out.kind === "rateLimited" && out.waitMs !== retryWaitMs(ra, def, 0)) fail(`wait ${out.waitMs}`);
  });
});

test("property: out of time ends the call at once, marked timedOut, whatever keys are left", () =>
  hegel.test((tc) => {
    const n = tc.draw(gs.integers({ minValue: 1, maxValue: 8 }), "keys");
    const refusals = tc.draw(gs.integers({ minValue: 0, maxValue: n - 1 }), "401s before the budget runs out");
    const actor = createActor(callMachine, { input: { keyCount: n, start: 0, retryDefaultS: 0 } });
    actor.start();
    for (let i = 0; i < refusals; i++) actor.send({ type: "RESULT", status: 401, retryAfter: null, now: 0 });
    actor.send({ type: "OUT_OF_TIME" });
    const s = actor.getSnapshot();
    if (s.status !== "done" || !s.output!.timedOut || s.output!.tried.length !== refusals) fail(`state ${String(s.value)} tried ${s.output?.tried.length}`);
  }));
