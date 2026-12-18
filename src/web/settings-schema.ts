// The JSON schema of the settings file, built from the parser's own definitions (settings.ts), so the two
// cannot drift: `bun run schema` writes schema/settings.schema.json and test/last-push.test.ts checks it.
import { ARGV_JOBS, CAN, defaultProviders, KEY_PATTERN, KEYED_TYPES, KIND_JOBS, KINDS, MAX_RETRY_AFTER_DEFAULT, NAME_PATTERN, SETTINGS_VERSION, PROVIDER_TYPES, RATE_TYPES, RESERVED, SINGLE_TYPES, type ProviderType } from "./settings.ts";

/** An order for one job: provider names, each once; no built-in step and no built-in provider that cannot do the job. */
function order(job: "search" | "fetch"): Record<string, unknown> {
  const cannot = Object.entries(defaultProviders()).filter(([, e]) => !CAN[e.type][job]).map(([n]) => n);
  return {
    type: "array", uniqueItems: true,
    items: { type: "string", pattern: NAME_PATTERN, not: { anyOf: [{ enum: [...RESERVED, ...cannot] }, { pattern: "-stealth$" }] } },
    description: `Provider names in the order they are tried; each name once. Built-in providers that cannot ${job}: ${cannot.join(", ")}.`,
  };
}
const argv = (placeholder: string) => ({ type: "array", prefixItems: [{ type: "string", minLength: 1, pattern: "^[^{}]+$" }], items: { type: "string", minLength: 1 }, minItems: 1, contains: { type: "string", pattern: `\\{${placeholder}\\}` } });

function providerFields(type: ProviderType): Record<string, unknown> {
  const f: Record<string, unknown> = { enabled: { type: "boolean", description: "false turns the provider off (not run; counted in skipped=)." } };
  if (RATE_TYPES.includes(type)) f.retryAfterDefault = { type: "number", minimum: 0, maximum: MAX_RETRY_AFTER_DEFAULT, description: "Seconds to wait after a 429 that has no Retry-After header. Default: none, the next service at once (arXiv: 3 s, its documented limit)." };
  if (KEYED_TYPES.includes(type)) f.keys = { oneOf: [{ type: "string", pattern: KEY_PATTERN }, { type: "array", items: { type: "string", pattern: KEY_PATTERN } }], description: `Only for ${KEYED_TYPES.join(", ")}. "$ENV_VAR" references (a variable may hold several keys split by commas) or a literal key of at least 8 characters, used as written (discouraged). Several keys take turns per call; 401 and 402 move to the next key.` };
  const jobs = ARGV_JOBS[type] ?? [];
  if (jobs.includes("search")) f.search = { ...argv("query"), description: "Command line with {query} (required), {n}, {out}; prints or writes JSON hits. The program (first item) is a fixed name or path." };
  if (jobs.includes("fetch")) f.fetch = { ...argv("url"), description: "Command line with {url} (required), {out}; the page from {out}, else stdout. The program (first item) is a fixed name or path." };
  return f;
}

/** The schema object; schema/settings.schema.json is this, written by `bun run schema`. */
export function settingsSchema(): Record<string, unknown> {
  const builtins = defaultProviders();
  const builtinProps = Object.fromEntries(Object.entries(builtins).map(([name, e]) => [name, {
    type: "object", additionalProperties: false,
    properties: { type: { const: e.type, description: "A built-in provider keeps its type." }, ...providerFields(e.type) },
  }]));
  // A new name: type required; per type only the fields that type uses.
  const newProvider = {
    type: "object", required: ["type"],
    properties: { type: { enum: PROVIDER_TYPES.filter((t) => !SINGLE_TYPES.includes(t)) } },
    allOf: PROVIDER_TYPES.filter((t) => !SINGLE_TYPES.includes(t)).map((t) => ({
      if: { properties: { type: { const: t } } },
      then: { additionalProperties: false, properties: { type: { const: t }, ...providerFields(t) }, ...(t === "command" ? { anyOf: [{ required: ["search"] }, { required: ["fetch"] }] } : {}) },
    })),
  };
  const kinds = Object.fromEntries(KINDS.map((k) => [k, { type: "object", additionalProperties: false, properties: Object.fromEntries(KIND_JOBS[k].map((j) => [j, order(j)])) }]));
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    title: "research-skill web settings",
    description: "Provider order and keys for the web command. Location: $RESEARCH_SKILL_SETTINGS, else %APPDATA%\\research-skill\\settings.json on Windows, else $XDG_CONFIG_HOME/research-skill/settings.json, else ~/.config/research-skill/settings.json. Generated from src/web/settings.ts by bun run schema; do not edit by hand. Checked by the web command only, not by this schema: each name in an order is a provider built in or defined under providers, a command provider in a search or fetch order has that command line, and profile names a defined profile.",
    type: "object", additionalProperties: false,
    properties: {
      $schema: { type: "string" },
      version: { const: SETTINGS_VERSION, description: `The settings format version. Optional: a file without it is read as version ${SETTINGS_VERSION}; any other version is refused.` },
      profile: { type: "string", pattern: NAME_PATTERN, description: "Profile used when neither --profile nor RESEARCH_SKILL_PROFILE is given. Default: research." },
      profiles: {
        type: "object", description: "Job profiles by name. 'research' exists by default; a profile you define starts from it.",
        propertyNames: { pattern: NAME_PATTERN },
        additionalProperties: { type: "object", additionalProperties: false, properties: { search: order("search"), fetch: order("fetch"), kinds: { type: "object", additionalProperties: false, properties: kinds } } },
      },
      providers: {
        type: "object", description: "Providers by name. A built-in name changes that provider; a new name needs a type.",
        propertyNames: { pattern: NAME_PATTERN, not: { anyOf: [{ enum: RESERVED }, { pattern: "-stealth$" }] } },
        properties: builtinProps,
        additionalProperties: newProvider,
      },
    },
  };
}

if (import.meta.main) {
  const { writeFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  writeFileSync(join(import.meta.dir, "..", "..", "schema", "settings.schema.json"), `${JSON.stringify(settingsSchema(), null, 2)}\n`);
}
