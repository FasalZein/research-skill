// The settings file (docs/web-command.md "Settings file"): where it is, what it holds, its defaults,
// validation with the field named, and the resolved view the rest of the command reads.
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** Built-in provider types. A provider entry may also be "command" (a program with {url} {out} {query}). */
export const PROVIDER_TYPES = [
  "exa", "tinyfish", "firecrawl", "monid", "monid-tinyfish", "scrapling", "browser", "bird", "browse-x",
  "semanticscholar", "openalex", "arxiv", "alphaxiv", "crossref", "command",
] as const;

/** Types that take API keys from the settings. Monid uses the key stored in its CLI only (CLI 0.1.7 reads no key variable). */
export const KEYED_TYPES: readonly ProviderType[] = ["exa", "tinyfish", "firecrawl", "semanticscholar"];

/** Shortest key accepted: every key in use is then long enough to be redacted from output safely. */
export const MIN_KEY_CHARS = 8;
export type ProviderType = (typeof PROVIDER_TYPES)[number];

/** Which jobs each built-in type can do. */
export const CAN: Record<ProviderType, { search: boolean; fetch: boolean }> = {
  exa: { search: true, fetch: true },
  tinyfish: { search: true, fetch: true },
  firecrawl: { search: true, fetch: true },
  monid: { search: true, fetch: true },
  "monid-tinyfish": { search: false, fetch: true },
  scrapling: { search: false, fetch: true },
  browser: { search: false, fetch: true },
  bird: { search: true, fetch: true },
  "browse-x": { search: true, fetch: true },
  semanticscholar: { search: true, fetch: false },
  openalex: { search: true, fetch: false },
  arxiv: { search: true, fetch: false },
  alphaxiv: { search: false, fetch: true },
  crossref: { search: false, fetch: false },
  command: { search: true, fetch: true },
};

export interface ProviderEntry {
  type: ProviderType;
  /** Key references: "$ENV_VAR" (recommended) or a literal key (discouraged). */
  keys: string[];
  /** command providers: argv with {url} {out} {query} {n} placeholders. */
  search: string[] | null;
  fetch: string[] | null;
  enabled: boolean;
  /** Seconds to wait after a 429 when the service sends no Retry-After. */
  retryAfterDefault: number | null;
}

export const KINDS = ["papers", "x", "pdf"] as const;
export type Kind = (typeof KINDS)[number];

/** Which order lists each kind has: a PDF is only fetched (there is no PDF search). */
export const KIND_JOBS: Record<Kind, ReadonlyArray<"search" | "fetch">> = { papers: ["search", "fetch"], x: ["search", "fetch"], pdf: ["fetch"] };

/** Types that take a command line: command (search and fetch), scrapling (fetch). */
export const ARGV_JOBS: Partial<Record<ProviderType, ReadonlyArray<"search" | "fetch">>> = { command: ["search", "fetch"], scrapling: ["fetch"] };

/** A provider or profile name. */
export const NAME_PATTERN = "^[A-Za-z0-9][A-Za-z0-9._-]*$";

export const MAX_RETRY_AFTER_DEFAULT = 30;

/** The settings format version this command reads. A file without "version" is read as this version. */
export const SETTINGS_VERSION = 1;

/** Types that exist once, under their own name (the commands use that name). */
export const SINGLE_TYPES: readonly ProviderType[] = ["crossref"];

/** Types whose answers can say 429 (so a retryAfterDefault can apply). */
export const RATE_TYPES: readonly ProviderType[] = ["exa", "tinyfish", "firecrawl", "monid", "monid-tinyfish", "bird", "browse-x", "semanticscholar", "openalex", "arxiv", "crossref"];

/** A literal key or a $VAR reference, as the schema states it (the parser also checks well-formed UTF-16). Lengths count code points, as JSON Schema does. */
export const KEY_PATTERN = "^(\\$[A-Za-z_][A-Za-z0-9_]*|[^$\\u0000-\\u001f\\u007f][^\\u0000-\\u001f\\u007f]{7,})$";

export interface Profile {
  search: string[];
  fetch: string[];
  kinds: Partial<Record<Kind, { search?: string[]; fetch?: string[] }>>;
}

export interface Settings {
  providers: Record<string, ProviderEntry>;
  profiles: Record<string, Profile>;
  defaultProfile: string;
}

/** The order the owner set from the provider replay of 2026-12-18. */
export const DEFAULT_PROFILE: Profile = {
  search: ["exa", "monid", "tinyfish"],
  fetch: ["tinyfish", "scrapling", "firecrawl", "exa", "monid", "browser"],
  kinds: {
    papers: { search: ["openalex", "arxiv", "semanticscholar", "exa"], fetch: ["alphaxiv", "tinyfish", "scrapling", "firecrawl", "exa", "monid", "browser"] },
    x: { search: ["bird", "browse-x"], fetch: ["bird", "browse-x", "tinyfish", "scrapling", "monid"] },
    pdf: { fetch: ["tinyfish", "exa", "firecrawl", "monid"] },
  },
};

function entry(type: ProviderType, keys: string[] = []): ProviderEntry {
  return { type, keys, search: null, fetch: null, enabled: true, retryAfterDefault: null };
}

export function defaultProviders(): Record<string, ProviderEntry> {
  return {
    exa: entry("exa", ["$EXA_API_KEY"]),
    tinyfish: entry("tinyfish", ["$TINYFISH_API_KEY"]),
    firecrawl: entry("firecrawl", ["$FIRECRAWL_API_KEY"]),
    monid: entry("monid"),
    "monid-tinyfish": entry("monid-tinyfish"),
    scrapling: entry("scrapling"),
    browser: entry("browser"),
    bird: entry("bird"),
    "browse-x": entry("browse-x"),
    semanticscholar: entry("semanticscholar", ["$SEMANTIC_SCHOLAR_API_KEY"]),
    openalex: entry("openalex"),
    arxiv: entry("arxiv"),
    alphaxiv: entry("alphaxiv"),
    crossref: entry("crossref"),
  };
}

export function defaultSettings(): Settings {
  return { providers: defaultProviders(), profiles: { research: structuredClone(DEFAULT_PROFILE) }, defaultProfile: "research" };
}

export class SettingsError extends Error {}

/** Names of built-in route steps: no provider may take them. */
export const RESERVED = ["plain", "plain-html", "firecrawl-stealth", "cache"];

type Env = Record<string, string | undefined>;

/**
 * Where the settings file is: RESEARCH_SKILL_SETTINGS, else the OS config folder (Windows %APPDATA%,
 * else XDG_CONFIG_HOME, else ~/.config). Null when no folder can be named.
 */
export function settingsPath(env: Env, platform: string = process.platform): string | null {
  if (env.RESEARCH_SKILL_SETTINGS) return env.RESEARCH_SKILL_SETTINGS;
  if (platform === "win32" && env.APPDATA) return join(env.APPDATA, "research-skill", "settings.json");
  if (env.XDG_CONFIG_HOME) return join(env.XDG_CONFIG_HOME, "research-skill", "settings.json");
  if (env.HOME) return join(env.HOME, ".config", "research-skill", "settings.json");
  return null;
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function strList(v: unknown, field: string): string[] {
  if (!Array.isArray(v) || v.some((x) => typeof x !== "string" || x.length === 0)) {
    throw new SettingsError(`settings: ${field} must be a list of non-empty strings`);
  }
  return v as string[];
}

function onlyKeys(o: Record<string, unknown>, allowed: string[], field: string): void {
  for (const k of Object.keys(o)) {
    if (!allowed.includes(k)) throw new SettingsError(`settings: ${field}.${shown(k)} is not a known field (known: ${allowed.join(", ")})`);
  }
}

/** Parses and checks a settings document; every error names its field. Missing parts take the defaults. */
export function parseSettings(raw: unknown): Settings {
  if (!isObj(raw)) throw new SettingsError("settings: the file must hold one JSON object");
  onlyKeys(raw, ["$schema", "version", "profile", "profiles", "providers"], "settings");
  if (raw.version !== undefined && raw.version !== SETTINGS_VERSION) {
    const got = typeof raw.version === "number" ? String(raw.version) : typeof raw.version === "string" ? `"${shown(raw.version)}"` : `a ${raw.version === null ? "null" : typeof raw.version}`;
    throw new SettingsError(`settings: version ${got} is not supported; this web command reads version ${SETTINGS_VERSION} (or a file without version)`);
  }
  if (raw.$schema !== undefined && typeof raw.$schema !== "string") throw new SettingsError("settings: $schema must be a string");
  const providers = defaultProviders();
  if (raw.providers !== undefined) {
    if (!isObj(raw.providers)) throw new SettingsError("settings: providers must be an object of name -> provider");
    for (const [name, v] of Object.entries(raw.providers)) {
      if (RESERVED.includes(name)) throw new SettingsError(`settings: providers.${shown(name)}: a built-in step name, not a provider name`);
      const f = `providers.${shown(name)}`;
      if (!new RegExp(NAME_PATTERN).test(name)) throw new SettingsError(`settings: ${f}: a provider name is letters, digits, . _ -`);
      if (name.endsWith("-stealth")) throw new SettingsError(`settings: ${f}: a name ending in -stealth is kept for the stealth step`);
      if (!isObj(v)) throw new SettingsError(`settings: ${f} must be an object`);
      onlyKeys(v, ["type", "keys", "search", "fetch", "enabled", "retryAfterDefault"], f);
      const base = Object.hasOwn(providers, name) ? providers[name] : undefined;
      if (base && v.type !== undefined && v.type !== base.type) throw new SettingsError(`settings: providers.${shown(name)}.type: a built-in provider keeps its type (${base.type}); give the new provider another name`);
      // Only a built-in name brings its type; any other name ("command" included) must give one.
      const typeRaw = v.type !== undefined ? v.type : base?.type;
      if (typeof typeRaw !== "string" || !PROVIDER_TYPES.includes(typeRaw as ProviderType)) {
        throw new SettingsError(`settings: ${f}.type must be one of ${PROVIDER_TYPES.join(", ")}${typeRaw === undefined ? " (a new name needs a type)" : `, got ${typeof typeRaw === "string" ? `"${shown(typeRaw)}"` : `a ${typeRaw === null ? "null" : typeof typeRaw}`}`}`);
      }
      const type = typeRaw as ProviderType;
      if (!base && SINGLE_TYPES.includes(type)) throw new SettingsError(`settings: ${f}.type: ${type} is built in once (use the name "${type}")`);
      const e: ProviderEntry = base && base.type === type ? { ...base } : entry(type);
      if (v.keys !== undefined) {
        if (!KEYED_TYPES.includes(type)) throw new SettingsError(`settings: ${f}.keys: type ${type} takes no keys${type.startsWith("monid") ? " (Monid uses the key stored in the monid CLI)" : ""}`);
        e.keys = typeof v.keys === "string" ? [v.keys] : strList(v.keys, `${f}.keys`);
        e.keys.forEach((k, i) => {
          if (k.startsWith("$") && !/^\$[A-Za-z_][A-Za-z0-9_]*$/.test(k)) throw new SettingsError(`settings: ${f}.keys[${i}]: a reference is $ and a variable name`);
          if (!k.startsWith("$") && codePoints(k) < MIN_KEY_CHARS) throw new SettingsError(`settings: ${f}.keys[${i}]: a literal key is at least ${MIN_KEY_CHARS} characters`);
          if (!k.startsWith("$") && !usableKey(k)) throw new SettingsError(`settings: ${f}.keys[${i}]: a literal key may hold no control character or unpaired surrogate`);
        });
      }
      for (const job of ["search", "fetch"] as const) {
        if (v[job] === undefined) continue;
        if (!(ARGV_JOBS[type] ?? []).includes(job)) throw new SettingsError(`settings: ${f}.${job}: type ${type} takes no ${job} command line`);
        e[job] = strList(v[job], `${f}.${job}`);
        if (/[{}]/.test(e[job]![0]!)) throw new SettingsError(`settings: ${f}.${job}[0]: the program is a fixed name or path, not a placeholder`);
      }
      if (v.enabled !== undefined) {
        if (typeof v.enabled !== "boolean") throw new SettingsError(`settings: ${f}.enabled must be true or false`);
        e.enabled = v.enabled;
      }
      if (v.retryAfterDefault !== undefined && !RATE_TYPES.includes(type)) throw new SettingsError(`settings: ${f}.retryAfterDefault: type ${type} reports no rate limit, so a wait would never apply`);
      if (v.retryAfterDefault !== undefined) {
        if (typeof v.retryAfterDefault !== "number" || v.retryAfterDefault < 0 || v.retryAfterDefault > MAX_RETRY_AFTER_DEFAULT) throw new SettingsError(`settings: ${f}.retryAfterDefault must be seconds from 0 to 30`);
        e.retryAfterDefault = v.retryAfterDefault;
      }
      if (type === "command") {
        if (e.search === null && e.fetch === null) throw new SettingsError(`settings: ${f}: a command provider needs search or fetch (an argv list)`);
        if (e.fetch !== null && !e.fetch.some((a) => a.includes("{url}"))) throw new SettingsError(`settings: ${f}.fetch must contain {url}`);
        if (e.search !== null && !e.search.some((a) => a.includes("{query}"))) throw new SettingsError(`settings: ${f}.search must contain {query}`);
      } else if (type === "scrapling" && e.fetch !== null && !e.fetch.some((a) => a.includes("{url}"))) {
        throw new SettingsError(`settings: ${f}.fetch must contain {url}`);
      }
      providers[name] = e;
    }
  }
  const profiles: Record<string, Profile> = { research: structuredClone(DEFAULT_PROFILE) };
  if (raw.profiles !== undefined) {
    if (!isObj(raw.profiles)) throw new SettingsError("settings: profiles must be an object of name -> profile");
    for (const [name, v] of Object.entries(raw.profiles)) {
      const f = `profiles.${shown(name)}`;
      if (!new RegExp(NAME_PATTERN).test(name)) throw new SettingsError(`settings: ${f}: a profile name is letters, digits, . _ -`);
      if (!isObj(v)) throw new SettingsError(`settings: ${f} must be an object`);
      onlyKeys(v, ["search", "fetch", "kinds"], f);
      const base = Object.hasOwn(profiles, name) ? profiles[name]! : DEFAULT_PROFILE;
      const prof: Profile = { search: base.search, fetch: base.fetch, kinds: { ...base.kinds } };
      if (v.search !== undefined) prof.search = strList(v.search, `${f}.search`);
      if (v.fetch !== undefined) prof.fetch = strList(v.fetch, `${f}.fetch`);
      if (v.kinds !== undefined) {
        if (!isObj(v.kinds)) throw new SettingsError(`settings: ${f}.kinds must be an object`);
        onlyKeys(v.kinds, [...KINDS], `${f}.kinds`);
        for (const [k, kv] of Object.entries(v.kinds)) {
          const kf = `${f}.kinds.${k}`;
          if (!isObj(kv)) throw new SettingsError(`settings: ${kf} must be an object`);
          onlyKeys(kv, [...KIND_JOBS[k as Kind]], kf);
          const o: { search?: string[]; fetch?: string[] } = { ...(prof.kinds[k as Kind] ?? {}) };
          if (kv.search !== undefined) o.search = strList(kv.search, `${kf}.search`);
          if (kv.fetch !== undefined) o.fetch = strList(kv.fetch, `${kf}.fetch`);
          prof.kinds[k as Kind] = o;
        }
      }
      profiles[name] = prof;
    }
  }
  // Every name in an order must be a provider that can do that job.
  for (const [pname, prof] of Object.entries(profiles)) {
    const lists: Array<[string, string[], "search" | "fetch"]> = [
      [`profiles.${pname}.search`, prof.search, "search"],
      [`profiles.${pname}.fetch`, prof.fetch, "fetch"],
      ...Object.entries(prof.kinds).flatMap(([k, o]) => [
        ...(o?.search ? [[`profiles.${pname}.kinds.${k}.search`, o.search, "search"] as [string, string[], "search"]] : []),
        ...(o?.fetch ? [[`profiles.${pname}.kinds.${k}.fetch`, o.fetch, "fetch"] as [string, string[], "fetch"]] : []),
      ]),
    ];
    for (const [f, list, job] of lists) {
      list.forEach((n, i) => {
        const e = Object.hasOwn(providers, n) ? providers[n] : undefined;
        if (list.indexOf(n) !== i) throw new SettingsError(`settings: ${f}[${i}]: "${n}" is listed twice`);
        if (!e) throw new SettingsError(`settings: ${f}[${i}] names "${shown(n)}", which is not a provider (built in or under providers)`);
        const can = e.type === "command" ? (job === "search" ? e.search !== null : e.fetch !== null) : CAN[e.type][job];
        if (!can) throw new SettingsError(`settings: ${f}[${i}]: "${n}" (type ${e.type}) cannot ${job}`);
      });
    }
  }
  let defaultProfile = "research";
  if (raw.profile !== undefined) {
    if (typeof raw.profile !== "string" || !Object.hasOwn(profiles, raw.profile)) throw new SettingsError(`settings: profile must name one of the profiles (${Object.keys(profiles).join(", ")})`);
    defaultProfile = raw.profile;
  }
  return { providers, profiles, defaultProfile };
}

export interface Loaded {
  settings: Settings;
  /** The path looked at, and whether a file was there. */
  path: string | null;
  found: boolean;
  /** The profile in use: --profile, else RESEARCH_SKILL_PROFILE, else the file's "profile", else research. */
  profile: string;
}

export function loadSettings(env: Env, profileFlag: string | null = null, read: (p: string) => string | null = readOrNull): Loaded {
  const path = settingsPath(env);
  const text = path === null ? null : read(path);
  let settings = defaultSettings();
  if (text !== null) {
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      // The parser's message can quote the file's text (a literal key); name the file only.
      throw new SettingsError(`settings: ${path} is not valid JSON`);
    }
    settings = parseSettings(raw);
  }
  const profile = profileFlag ?? env.RESEARCH_SKILL_PROFILE ?? settings.defaultProfile;
  if (!Object.hasOwn(settings.profiles, profile)) {
    throw new SettingsError(`settings: the profile asked for (--profile, else RESEARCH_SKILL_PROFILE, else the file's profile) is not defined (defined: ${Object.keys(settings.profiles).map(shown).join(", ")})`);
  }
  return { settings, path, found: text !== null, profile };
}

/** The file's text; null only when it does not exist. Any other read error (a folder, no permission) stops the command. */
function readOrNull(p: string): string | null {
  try {
    return readFileSync(p, "utf8");
  } catch (e) {
    if ((e as { code?: string }).code === "ENOENT") return null;
    throw new SettingsError(`settings: ${p} cannot be read (${(e as { code?: string }).code ?? "error"})`);
  }
}

/**
 * The key values of one provider: each "$VAR" reference is read from the environment (a variable may
 * hold several keys split by commas, as before), a literal is used as written. Missing variables give nothing.
 */
export function resolveKeys(keys: string[], env: Env): string[] {
  return keys.flatMap((k) => {
    // A literal is one key as written; a variable may hold several, split by commas. Only the variable's own
    // string value counts (no inherited object property), and only keys that can be masked safely in output.
    if (!k.startsWith("$")) return usableKey(k) ? [k] : [];
    const name = k.slice(1);
    const raw = Object.hasOwn(env, name) ? env[name] : undefined;
    if (typeof raw !== "string") return [];
    return raw.split(",").map((x) => x.trim()).filter(usableKey);
  });
}

/**
 * A key the command can use: at least MIN_KEY_CHARS code points, no control character, well-formed UTF-16.
 * A shorter value would be masked badly (or not at all) in output, so it is not used.
 */
export function usableKey(k: string): boolean {
  return codePoints(k) >= MIN_KEY_CHARS && !/[\u0000-\u001f\u007f]/.test(k) && wellFormed(k);
}

/** Length in code points (a pair of surrogates is one), the unit JSON Schema's minLength and patterns count. */
export function codePoints(s: string): number {
  return [...s].length;
}

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

/** True when the string has no unpaired surrogate (it can be percent-encoded and printed). */
export function wellFormed(s: string): boolean {
  return !new RegExp(LONE_SURROGATE.source).test(s);
}

/** A user-supplied name or path for a diagnostic: one line, escaped, at most 80 characters. */
export function shown(v: unknown): string {
  const s = typeof v === "string" ? v : typeof v;
  const j = JSON.stringify(s.replace(LONE_SURROGATE, "\uFFFD")).slice(1, -1);
  return j.length > 80 ? j.slice(0, 79) + "…" : j;
}

/** The names of the env variables the keys refer to (for the child-process environment and the providers list). */
export function keyVars(s: Settings): string[] {
  return [...new Set(Object.values(s.providers).flatMap((e) => e.keys.filter((k) => k.startsWith("$")).map((k) => k.slice(1))))];
}

/** The order for a job: the kind's override when it has one, else the profile's. */
export function orderFor(l: Loaded, job: "search" | "fetch", kind: Kind | null): string[] {
  const prof = l.settings.profiles[l.profile]!;
  const k = kind === null ? undefined : prof.kinds[kind]?.[job];
  return k ?? prof[job];
}
