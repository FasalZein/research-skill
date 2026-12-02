// Property test over the fetch route machine (spec "Proof": for any configured
// routes and any outcome per route the machine ends, tries no route twice, stops
// at the first ok or missing, never runs stealth before a blocked outcome, and
// ends blocked exactly when no route was ok or missing and one was blocked).
import { test } from "bun:test";
import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import { createActor } from "xstate";
import { fetchMachine } from "../src/web/fetch-machine.ts";
import type { Outcome, RouteName } from "../src/web/types.ts";

const ORDER: RouteName[] = ["bird", "plain", "tinyfish", "exa", "firecrawl", "firecrawl-stealth", "browser", "plain-html"];
const OUTCOMES: Outcome[] = ["ok", "blocked", "missing", "failed"];

function fail(msg: string): never {
  throw new Error(msg);
}

test("fetch machine: ends, no repeats, stops at ok/missing, stealth only after blocked, blocked iff no ok/missing and any blocked", () =>
  hegel.test((tc) => {
    const mask = tc.draw(gs.arrays(gs.booleans(), { minSize: ORDER.length, maxSize: ORDER.length }), "configured");
    const routes = ORDER.filter((_, i) => mask[i]);
    const answers = tc.draw(
      gs.arrays(gs.tuples(gs.sampledFrom(OUTCOMES), gs.booleans()), { minSize: ORDER.length, maxSize: ORDER.length }),
      "answers",
    );
    const answerFor = (r: RouteName) => {
      const [outcome, timeout] = answers[ORDER.indexOf(r)]!;
      return { outcome, timedOut: outcome === "failed" && timeout };
    };

    const actor = createActor(fetchMachine, { input: { routes } });
    actor.start();
    const tried: Array<{ route: RouteName; outcome: Outcome; timedOut: boolean }> = [];
    let steps = 0;
    while (actor.getSnapshot().status !== "done") {
      if (actor.getSnapshot().status === "error") fail(`machine error: ${String(actor.getSnapshot().error)}`);
      if (++steps > routes.length + 1) fail(`machine did not end within ${routes.length + 1} steps`);
      const route = actor.getSnapshot().context.current;
      if (route === null) fail("machine waits without a current route");
      const a = answerFor(route);
      tried.push({ route, ...a });
      actor.send({ type: "OUTCOME", outcome: a.outcome, detail: a.outcome, timedOut: a.timedOut });
    }
    const out = actor.getSnapshot().output!;

    const names = tried.map((t) => t.route);
    if (new Set(names).size !== names.length) fail(`route tried twice: ${names.join(",")}`);
    for (const n of names) if (!routes.includes(n)) fail(`unconfigured route ${n} ran`);
    // route order kept
    const idx = names.map((n) => ORDER.indexOf(n));
    if (idx.some((v, i) => i > 0 && v < idx[i - 1]!)) fail(`route order broken: ${names.join(",")}`);

    const stop = tried.findIndex((t) => t.outcome === "ok" || t.outcome === "missing");
    if (stop !== -1) {
      if (stop !== tried.length - 1) fail(`ran routes after ${tried[stop]!.outcome}: ${names.join(",")}`);
      if (out.status !== tried[stop]!.outcome) fail(`status ${out.status} after ${tried[stop]!.outcome}`);
      if (out.status === "ok" && out.via !== tried[stop]!.route) fail("via is not the ok route");
    }
    const s = names.indexOf("firecrawl-stealth");
    if (s !== -1 && !tried.slice(0, s).some((t) => t.outcome === "blocked")) fail("stealth ran before any blocked outcome");
    if (s !== -1 && tried.slice(0, s).some((t) => t.route === "firecrawl" && t.timedOut)) fail("firecrawl tried again after a timeout");

    const anyStop = stop !== -1;
    const anyBlocked = tried.some((t) => t.outcome === "blocked");
    if ((out.status === "blocked") !== (!anyStop && anyBlocked)) fail(`status ${out.status} but stop=${anyStop} blocked=${anyBlocked}`);
    if ((out.status === "failed") !== (!anyStop && !anyBlocked)) fail(`status ${out.status} but nothing ok, missing or blocked`);

    // used up: every configured route ran unless its skip rule applied
    if (!anyStop) {
      for (const r of routes) {
        if (names.includes(r)) continue;
        const before = tried.filter((t) => ORDER.indexOf(t.route) < ORDER.indexOf("firecrawl-stealth"));
        const stealthSkip =
          r === "firecrawl-stealth" &&
          (!before.some((t) => t.outcome === "blocked") || before.some((t) => t.route === "firecrawl" && t.timedOut));
        if (!stealthSkip) fail(`route ${r} was never tried although the list was used up`);
      }
    }
    if (JSON.stringify(out.tried.map((t) => t.route)) !== JSON.stringify(names)) fail("output tried list differs from the run");
  }));
