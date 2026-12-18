// The fetch route lifecycle for one URL (spec "fetch"): the only place that
// decides which route runs next and how the attempt ends.
//
// States: choosing (transient) -> trying -> choosing ... -> ok | missing | blocked | failed (final);
// trying -DEADLINE-> outOfTime (transient) -> blocked | failed; trying -EXPIRED (before the route was sent)-> outOfTime.
import { assign, setup } from "xstate";
import type { FinalStatus, Outcome, RouteName, TriedEntry } from "./types.ts";

export interface FetchMachineInput {
  /** Configured routes in route order (unconfigured routes already left out). */
  routes: RouteName[];
  /** Paid service of each route (exa- and firecrawl-type providers, by type not by name; a stealth step maps to its provider). */
  services?: Record<string, string>;
}

export interface FetchContext {
  routes: RouteName[];
  /** Index into routes of the route being tried, -1 before the first. */
  index: number;
  current: RouteName | null;
  tried: TriedEntry[];
  anyBlocked: boolean;
  /** Paid providers that timed out for this URL; they are not tried again. */
  paidTimedOut: string[];
  services: Record<string, string>;
  /** Set on entry to a final state. */
  status: FinalStatus | null;
}

export type FetchEvent =
  | { type: "OUTCOME"; outcome: Outcome; detail: string; timedOut: boolean }
  /** The URL's time limit is reached while a route runs: that route counts as a timeout and the URL ends. */
  | { type: "DEADLINE" }
  /** The URL's time ran out between routes (a wait used it): the next route was never sent, so it is not in tried. */
  | { type: "EXPIRED" };

export interface FetchOutput {
  status: FinalStatus;
  tried: TriedEntry[];
  via: RouteName | null;
}

function providerOf(ctx: { services: Record<string, string> }, route: RouteName): string | null {
  if (Object.hasOwn(ctx.services, route)) return ctx.services[route]!;
  if (route === "exa") return "exa";
  if (route === "firecrawl" || route === "firecrawl-stealth") return "firecrawl";
  return null;
}

/** A stealth step (<provider>-stealth) runs only after a blocked route. */
export function isStealth(route: RouteName): boolean {
  return route.endsWith("-stealth");
}

/** Next route index that may run, or -1 when the list is used up. */
export function nextRouteIndex(ctx: FetchContext): number {
  for (let i = ctx.index + 1; i < ctx.routes.length; i++) {
    const route = ctx.routes[i]!;
    if (isStealth(route) && !ctx.anyBlocked) continue;
    const paid = providerOf(ctx, route);
    if (paid !== null && ctx.paidTimedOut.includes(paid)) continue;
    return i;
  }
  return -1;
}

export const fetchMachine = setup({
  types: {
    context: {} as FetchContext,
    input: {} as FetchMachineInput,
    events: {} as FetchEvent,
    output: {} as FetchOutput,
  },
  guards: {
    hasNextRoute: ({ context }) => nextRouteIndex(context) !== -1,
    anyBlocked: ({ context }) => context.anyBlocked,
    isOk: ({ event }) => event.type === "OUTCOME" && event.outcome === "ok",
    isMissing: ({ event }) => event.type === "OUTCOME" && event.outcome === "missing",
  },
  actions: {
    advance: assign(({ context }) => {
      const index = nextRouteIndex(context);
      return { index, current: context.routes[index] ?? null };
    }),
    recordDeadline: assign(({ context }) => ({
      tried: [...context.tried, { route: context.current!, outcome: "failed" as const, detail: "timeout" }],
    })),
    record: assign(({ context, event }) => {
      if (event.type !== "OUTCOME") throw new Error(`fetchMachine: record got ${event.type}`);
      const route = context.current!;
      const paid = providerOf(context, route);
      return {
        tried: [...context.tried, { route, outcome: event.outcome, detail: event.detail }],
        anyBlocked: context.anyBlocked || event.outcome === "blocked",
        paidTimedOut:
          // A timeout, or the service's own 401/402 (keys used up) or 429: no other step of that service runs for this URL.
          (event.timedOut || /^provider-http(401|402|429)$/.test(event.detail)) && paid !== null && !context.paidTimedOut.includes(paid)
            ? [...context.paidTimedOut, paid]
            : context.paidTimedOut,
      };
    }),
    clearCurrent: assign({ current: null }),
    end: assign((_, params: { status: FinalStatus }) => ({ status: params.status })),
  },
}).createMachine({
  id: "fetchRoutes",
  initial: "choosing",
  context: ({ input }) => ({
    routes: input.routes,
    index: -1,
    current: null,
    tried: [],
    anyBlocked: false,
    paidTimedOut: [],
    services: input.services ?? {},
    status: null,
  }),
  states: {
    choosing: {
      always: [
        { guard: "hasNextRoute", target: "trying", actions: "advance" },
        { guard: "anyBlocked", target: "blocked" },
        { target: "failed" },
      ],
    },
    trying: {
      on: {
        OUTCOME: [
          { guard: "isOk", target: "ok", actions: "record" },
          { guard: "isMissing", target: "missing", actions: "record" },
          { target: "choosing", actions: ["record", "clearCurrent"] },
        ],
        DEADLINE: { target: "outOfTime", actions: ["recordDeadline", "clearCurrent"] },
        EXPIRED: { target: "outOfTime", actions: "clearCurrent" },
      },
    },
    outOfTime: {
      always: [{ guard: "anyBlocked", target: "blocked" }, { target: "failed" }],
    },
    ok: { type: "final", entry: { type: "end", params: { status: "ok" } } },
    missing: { type: "final", entry: { type: "end", params: { status: "missing" } } },
    blocked: { type: "final", entry: { type: "end", params: { status: "blocked" } } },
    failed: { type: "final", entry: { type: "end", params: { status: "failed" } } },
  },
  output: ({ context }) => {
    if (context.status === null) throw new Error("fetchMachine: output read before a final state");
    return {
      status: context.status,
      tried: context.tried,
      via: context.status === "ok" ? context.current : null,
    };
  },
});
