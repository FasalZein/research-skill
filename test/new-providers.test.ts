// Repair round additions: Windows spawn plan, child environment, bird check gate, X dates, arXiv, alphaxiv.
import { expect, test } from "bun:test";
import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import { main } from "../src/web/cli.ts";
import { arxivId, resetBirdLogin, xDate } from "../src/web/providers.ts";
import { childEnv, spawnPlan } from "../src/web/spawn.ts";
import type { ExecResult } from "../src/web/types.ts";
import { fakeDeps, io } from "./helpers.ts";

const ok = (stdout: string, code = 0): ExecResult => ({ code, stdout, stderr: "", timedOut: false });

test("property: on Windows the spawn plan keeps every argument as given and never uses a shell", () =>
  hegel.test((tc) => {
    const args = tc.draw(gs.arrays(gs.sampledFrom(["a b", "&", "|", "^", "%PATH%", '{"q":"x y"}', "https://a.example/?a=1&b=2", '"quoted"', ""]), { maxSize: 6 }), "args");
    const plan = spawnPlan("bird", args, { PATH: "C:\\bin" }, "win32", (p) => p.toLowerCase().endsWith("bird.exe"));
    if ("refuse" in plan) throw new Error("refused an .exe");
    if (plan.shell !== false || JSON.stringify(plan.args) !== JSON.stringify(args)) throw new Error("args changed or shell used");
  }));

test("on Windows a .cmd shim is refused, not run through cmd.exe", () => {
  const plan = spawnPlan("monid", ["run"], { PATH: "C:\\npm" }, "win32", (p) => p.toLowerCase().endsWith("monid.cmd"));
  expect("refuse" in plan).toBe(true);
});

test("child environment: key variables are dropped, on Windows whatever their case", () => {
  expect(childEnv({ Exa_Api_Key: "x", PATH: "p" }, ["EXA_API_KEY"], "win32")).toEqual({ PATH: "p" });
  expect(childEnv({ Exa_Api_Key: "x", PATH: "p" }, ["EXA_API_KEY"], "linux")).toEqual({ Exa_Api_Key: "x", PATH: "p" });
});

test("bird search runs only when bird check finds the login; else no-login and browse-x is tried", async () => {
  resetBirdLogin();
  const f = fakeDeps({ settings: "file", env: { HOME: "/nonexistent", BROWSE_X_SCRIPT: __filename }, programs: ["bird", "bun"], exec: (p, a) => (p === "bird" && a[0] === "check" ? ok("", 1) : p === "bun" ? ok(JSON.stringify({ posts: [{ id: "1", text: "t", author: { username: "u" } }] })) : ok("[]")) });
  const o = io();
  await main(f.deps, ["search", "q", "--kind", "x"], o.io);
  expect(o.out.join("\n")).toContain("provider=browse-x results=1/5 tried=bird:no-login");
  expect(f.execs.some((e) => e.program === "bird" && e.args[0] === "search")).toBe(false);
  resetBirdLogin();
  const g = fakeDeps({ settings: "file", programs: ["bird"], exec: (p, a) => (a[0] === "check" ? ok("") : ok(JSON.stringify([{ id: "9", text: "hi", author: { username: "u" }, createdAt: "Wed Oct 10 20:19:24 +0000 2018" }]))) });
  const o2 = io();
  await main(g.deps, ["search", "q", "--kind", "x", "-n", "3"], o2.io);
  expect(o2.out.join("\n")).toContain("2018-10-10");
  const call = g.execs.find((e) => e.args[0] === "search")!;
  expect(call.args).toEqual(["search", "--all", "--max-pages", "1", "--json", "--", "q"]);
  resetBirdLogin();
});

test("xDate reads ISO and X's created_at, in UTC", () => {
  expect(xDate("2026-12-01T00:00:00Z")).toBe("2026-12-01");
  expect(xDate("Sun Dec 31 23:30:00 -0100 2017")).toBe("2018-01-01");
  expect(xDate("nonsense")).toBeNull();
});

test("alphaxiv: an alphaxiv.org overview link is read through the script with the arXiv id", async () => {
  expect(arxivId("https://arxiv.org/abs/2210.03629v3")).toBe("2210.03629");
  const f = fakeDeps({ settings: "file", env: { ALPHAXIV_SCRIPT: __filename }, programs: ["bash"], exec: (p, a) => (p === "bash" && a[1] === "overview" ? ok(`# ReAct overview\n${"The paper interleaves reasoning traces and actions. ".repeat(20)}`) : ok("", 1)) });
  const o = io();
  await main(f.deps, ["fetch", "https://alphaxiv.org/overview/2210.03629"], o.io);
  expect(o.out[0]).toContain("via=alphaxiv");
  expect(f.execs[0]!.args.slice(1)).toEqual(["overview", "2210.03629"]);
});
