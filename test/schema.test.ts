// The schema file and the starter settings file agree with the parser.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CAN, PROVIDER_TYPES, parseSettings } from "../src/web/settings.ts";

const root = join(import.meta.dir, "..");
const read = (p: string) => JSON.parse(readFileSync(join(root, p), "utf8"));

test("the starter settings file parses", () => {
  const s = parseSettings(read("schema/settings.example.json"));
  expect(s.profiles.free!.fetch).toEqual(["tinyfish", "scrapling", "browser"]);
  expect(s.providers["my-scraper"]!.type).toBe("command");
});

test("the schema lists every provider type and the same top-level fields as the parser", () => {
  const schema = read("schema/settings.schema.json");
  expect(schema.properties.providers.additionalProperties.properties.type.enum).toEqual(PROVIDER_TYPES.filter((t) => t !== "crossref"));
  expect(Object.keys(schema.properties).sort()).toEqual(["$schema", "profile", "profiles", "providers", "version"]);
  expect(Object.keys(CAN).sort()).toEqual([...PROVIDER_TYPES].sort());
});

test("the Windows launcher sits next to the POSIX one and runs web.mjs from its own folder", () => {
  const cmd = readFileSync(join(root, "skills/web/scripts/web.cmd"), "utf8");
  expect(cmd).toContain('"%~dp0web.mjs"');
  expect(cmd).toContain("\r\n");
});
