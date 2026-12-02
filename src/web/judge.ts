// Judging one route's answer (spec "How a route's answer is judged").
import type { Judged, RouteAnswer } from "./types.ts";

const CHALLENGE_MARKERS = ["just a moment", "cf-chl", "enable javascript and cookies", "access denied", "captcha"];

export const MIN_PAGE_CHARS = 500;
export const CHALLENGE_MAX_CHARS = 3000;

export function isChallenge(text: string): boolean {
  if (text.length >= CHALLENGE_MAX_CHARS) return false;
  const lower = text.toLowerCase();
  return CHALLENGE_MARKERS.some((m) => lower.includes(m));
}

/** minChars: 500 normally, 1 for the text-like plain route (step 3). */
export function judge(answer: RouteAnswer, minChars: number): Judged {
  if (answer.kind === "timeout") return { outcome: "failed", detail: "timeout", timedOut: true };
  if (answer.kind === "error") return { outcome: "failed", detail: answer.detail, timedOut: false };
  const { status, text } = answer;
  const code = String(status);
  if (status === 404 || status === 410) return { outcome: "missing", detail: code, timedOut: false };
  if (status === 401 || status === 403 || status === 429) return { outcome: "blocked", detail: code, timedOut: false };
  if (status === 402 || status >= 500) return { outcome: "failed", detail: code, timedOut: false };
  if (status >= 200 && status < 300) {
    if (isChallenge(text)) return { outcome: "blocked", detail: "challenge", timedOut: false };
    if (text.trim().length < minChars) return { outcome: "blocked", detail: "short", timedOut: false };
    return { outcome: "ok", detail: "ok", timedOut: false };
  }
  return { outcome: "failed", detail: code, timedOut: false };
}
