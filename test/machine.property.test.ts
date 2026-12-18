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
    // Scenarios weight the rare cases so every run meets them: an empty route list, a blocked
    // route then a paid timeout before stealth (paid route not first), all missing, all paid routes timing out.
    const scenario = tc.draw(gs.sampledFrom(["any", "empty", "blockedThenPaidTimeout", "allMissing", "allPaidTimeout"] as const), "scenario");
    let mask = tc.draw(gs.arrays(gs.booleans(), { minSize: ORDER.length, maxSize: ORDER.length }), "configured");
    let answers = tc.draw(
      gs.arrays(gs.tuples(gs.sampledFrom(OUTCOMES), gs.booleans()), { minSize: ORDER.length, maxSize: ORDER.length }),
      "answers",
    );
    const at = (r: RouteName) => ORDER.indexOf(r);
    if (scenario === "empty") mask = mask.map(() => false);
    if (scenario === "allMissing") answers = answers.map(() => ["missing", false] as [Outcome, boolean]);
    if (scenario === "allPaidTimeout") {
      answers = answers.map((a, i) => (["exa", "firecrawl", "firecrawl-stealth"].includes(ORDER[i]!) ? ["failed", true] : a) as [Outcome, boolean]);
    }
    if (scenario === "blockedThenPaidTimeout") {
      const early = tc.draw(gs.sampledFrom(["bird", "plain", "tinyfish", "exa"] as RouteName[]), "blockedRoute");
      mask = mask.map((m, i) => m || i === at(early) || i === at("firecrawl") || i === at("firecrawl-stealth"));
      answers = answers.map((a, i) => (i < at(early) ? ["failed", false] : a) as [Outcome, boolean]);
      answers[at(early)] = ["blocked", false];
      for (let i = at(early) + 1; i < at("firecrawl"); i++) if (answers[i]![0] === "ok" || answers[i]![0] === "missing") answers[i] = ["failed", false];
      answers[at("firecrawl")] = ["failed", true];
    }
    const routes = ORDER.filter((_, i) => mask[i]);
    // The URL's time limit may cut the run at one step (or never).
    const deadlineStep = tc.draw(gs.integers({ minValue: 0, maxValue: ORDER.length + 3 }), "deadlineStep");
    const answerFor = (r: RouteName) => {
      const [outcome, timeout] = answers[ORDER.indexOf(r)]!;
      return { outcome, timedOut: outcome === "failed" && timeout };
    };

    const actor = createActor(fetchMachine, { input: { routes } });
    actor.start();
    const tried: Array<{ route: RouteName; outcome: Outcome; timedOut: boolean }> = [];
    let steps = 0;
    let cutBy: RouteName | null = null;
    while (actor.getSnapshot().status !== "done") {
      if (actor.getSnapshot().status === "error") fail(`machine error: ${String(actor.getSnapshot().error)}`);
      if (++steps > routes.length + 1) fail(`machine did not end within ${routes.length + 1} steps`);
      const route = actor.getSnapshot().context.current;
      if (route === null) fail("machine waits without a current route");
      if (steps - 1 === deadlineStep) {
        cutBy = route;
        tried.push({ route, outcome: "failed", timedOut: true });
        actor.send({ type: "DEADLINE" });
        continue;
      }
      const a = answerFor(route);
      tried.push({ route, ...a });
      actor.send({ type: "OUTCOME", outcome: a.outcome, detail: a.outcome, timedOut: a.timedOut });
    }
    if (cutBy !== null) {
      // The deadline ends the URL at once: the cut route is the last, recorded as timeout.
      const last = actor.getSnapshot().output!.tried.at(-1)!;
      if (last.route !== cutBy || last.detail !== "timeout") fail("the cut route is not recorded as timeout");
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
    if (!anyStop && cutBy === null) {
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
    if (scenario === "empty" && (out.status !== "failed" || names.length > 0)) fail("an empty route list must end failed with nothing tried");
    // Stealth runs only after a blocked outcome, and "all missing" has none: the first route that can run is the
    // first one that is not stealth. A list that holds stealth alone tries nothing. (This check used routes[0] and
    // failed about 1 run in 30, on the list [firecrawl-stealth].)
    const runnable = routes.filter((r) => r !== "firecrawl-stealth");
    if (scenario === "allMissing" && runnable.length > 0 && cutBy !== runnable[0] && (out.status !== "missing" || names.length !== 1)) fail("all missing must stop at the first route that can run");
    if (scenario === "allMissing" && runnable.length === 0 && (out.status !== "failed" || names.length !== 0)) fail("a list of stealth alone must end failed with nothing tried");
  }));

import { anyRunnable, planRoutes } from "../src/web/fetch.ts";
import { depsFor } from "./helpers.ts";

/** The default fetch order (settings DEFAULT_PROFILE) with the built-in steps. */
const LEGACY_PLAN: RouteName[] = ["plain", "bird", "browse-x", "tinyfish", "scrapling", "firecrawl", "firecrawl-stealth", "exa", "monid", "browser", "plain-html"];

test("planRoutes lists each configured route at most once, in route order", () =>
  hegel.test((tc) => {
    const cfg = { exa: tc.draw(gs.booleans()), tinyfish: tc.draw(gs.booleans()), firecrawl: tc.draw(gs.booleans()), browser: tc.draw(gs.booleans()), bird: tc.draw(gs.booleans()) };
    const path = tc.draw(gs.sampledFrom(["/a", "/a.md", "/a.pdf", "/u/status/1", "/x.json"]));
    const hostName = tc.draw(gs.sampledFrom(["example.com", "x.com", "twitter.com", "t.co", "raw.githubusercontent.com"]));
    const wait = tc.draw(gs.optional(gs.integers({ minValue: 1, maxValue: 30000 })), "wait");
    const deps = depsFor(cfg);
    const all = planRoutes(deps, new URL(`https://${hostName}${path}`), wait ?? null);
    const r = all.filter((x) => anyRunnable(deps, [x]));
    // With --wait only routes that can wait may answer, for any provider set.
    if (wait != null && r.some((x) => !["firecrawl", "firecrawl-stealth", "browser"].includes(x))) fail(`--wait gave route list ${r.join(",")}`);
    if (new Set(r).size !== r.length) fail(`route repeated: ${r.join(",")}`);
    const idx = r.map((x) => LEGACY_PLAN.indexOf(x));
    if (idx.includes(-1)) fail(`unknown route in ${r.join(",")}`);
    if (!path.endsWith(".pdf") && idx.some((v, i) => i > 0 && v < idx[i - 1]!)) fail(`order broken: ${r.join(",")}`);
    if (hostName === "t.co" && r.includes("bird")) fail("t.co went to bird");
  }));
