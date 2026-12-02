// The fetch route lifecycle for one URL (spec "fetch"): the only place that
// decides which route runs next and how the attempt ends.
//
// States: choosing (transient) -> trying -> choosing ... -> ok | missing | blocked | failed (final).
import { assign, setup } from "xstate";
import type { FinalStatus, Outcome, RouteName, TriedEntry } from "./types.ts";

export interface FetchMachineInput {
  /** Configured routes in route order (unconfigured routes already left out). */
  routes: RouteName[];
}

export interface FetchContext {
  routes: RouteName[];
  /** Index into routes of the route being tried, -1 before the first. */
  index: number;
  current: RouteName | null;
  tried: TriedEntry[];
  anyBlocked: boolean;
  /** Paid providers that timed out for this URL; they are not tried again. */
  paidTimedOut: Array<"exa" | "firecrawl">;
  /** Set on entry to a final state. */
  status: FinalStatus | null;
}

export type FetchEvent = {
  type: "OUTCOME";
  outcome: Outcome;
  detail: string;
  timedOut: boolean;
};

export interface FetchOutput {
  status: FinalStatus;
  tried: TriedEntry[];
  via: RouteName | null;
}

function providerOf(route: RouteName): "exa" | "firecrawl" | null {
  if (route === "exa") return "exa";
  if (route === "firecrawl" || route === "firecrawl-stealth") return "firecrawl";
  return null;
}

/** Next route index that may run, or -1 when the list is used up. */
export function nextRouteIndex(ctx: FetchContext): number {
  for (let i = ctx.index + 1; i < ctx.routes.length; i++) {
    const route = ctx.routes[i]!;
    if (route === "firecrawl-stealth" && !ctx.anyBlocked) continue;
    const paid = providerOf(route);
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
    isOk: ({ event }) => event.outcome === "ok",
    isMissing: ({ event }) => event.outcome === "missing",
  },
  actions: {
    advance: assign(({ context }) => {
      const index = nextRouteIndex(context);
      return { index, current: context.routes[index] ?? null };
    }),
    record: assign(({ context, event }) => {
      const route = context.current!;
      const paid = providerOf(route);
      return {
        tried: [...context.tried, { route, outcome: event.outcome, detail: event.detail }],
        anyBlocked: context.anyBlocked || event.outcome === "blocked",
        paidTimedOut:
          event.timedOut && paid !== null && !context.paidTimedOut.includes(paid)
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
      },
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
