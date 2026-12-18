import { expect, test } from "bun:test";
import { DEFAULT_PROFILE, defaultSettings } from "../src/web/settings";

test("defaultSettings returns its own copy of the default profile", () => {
  const before = JSON.stringify(DEFAULT_PROFILE);
  const s = defaultSettings();
  const research = s.profiles.research as unknown as Record<string, unknown>;
  for (const k of Object.keys(research)) (research as Record<string, unknown>)[k] = [];
  expect(JSON.stringify(DEFAULT_PROFILE)).toBe(before);
  expect(JSON.stringify(defaultSettings().profiles.research)).toBe(before);
});
