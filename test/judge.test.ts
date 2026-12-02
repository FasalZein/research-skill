// One test per row of the spec's outcome table ("How a route's answer is judged").
// Example-based: the table is a fixed set of rows the spec asks to pin one by one.
import { describe, expect, test } from "bun:test";
import { judge } from "../src/web/judge.ts";

const page = (status: number, text: string) => ({ kind: "page" as const, status, text, title: "" });
const long = "x".repeat(500);

describe("outcome table", () => {
  test("ok: 2xx with at least 500 characters", () => {
    expect(judge(page(200, long), 500).outcome).toBe("ok");
    expect(judge(page(200, "x".repeat(499)), 500).outcome).toBe("blocked");
  });
  test("ok: at least 1 character for a text-like URL from step 3", () => {
    expect(judge(page(200, "a"), 1).outcome).toBe("ok");
    expect(judge(page(200, ""), 1).outcome).toBe("blocked");
  });
  test("blocked: 401, 403, 429", () => {
    for (const s of [401, 403, 429]) expect(judge(page(s, long), 500)).toEqual({ outcome: "blocked", detail: String(s), timedOut: false });
  });
  test("blocked: challenge page under 3000 characters, each marker", () => {
    for (const m of ["Just a moment", "cf-chl", "Enable JavaScript and cookies", "Access denied", "captcha"]) {
      const t = `${m} ${"y".repeat(600)}`;
      expect(judge(page(200, t), 500)).toEqual({ outcome: "blocked", detail: "challenge", timedOut: false });
    }
    // a long page that mentions a marker is a page, not a challenge
    expect(judge(page(200, `captcha ${"y".repeat(3000)}`), 500).outcome).toBe("ok");
  });
  test("blocked: 2xx with under 500 characters", () => {
    expect(judge(page(204, "short"), 500)).toEqual({ outcome: "blocked", detail: "short", timedOut: false });
  });
  test("missing: 404 and 410", () => {
    expect(judge(page(404, ""), 500).outcome).toBe("missing");
    expect(judge(page(410, ""), 500).outcome).toBe("missing");
  });
  test("failed: 5xx, 402, timeout, network error, provider error", () => {
    expect(judge(page(500, ""), 500).outcome).toBe("failed");
    expect(judge(page(503, ""), 500).outcome).toBe("failed");
    expect(judge(page(402, ""), 500).outcome).toBe("failed");
    expect(judge({ kind: "timeout" }, 500)).toEqual({ outcome: "failed", detail: "timeout", timedOut: true });
    expect(judge({ kind: "error", detail: "network" }, 500).outcome).toBe("failed");
    expect(judge({ kind: "error", detail: "provider-error" }, 500).outcome).toBe("failed");
  });
});
