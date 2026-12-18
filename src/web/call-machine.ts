// The one place for the decisions of a single provider call (docs/web-command.md "Keys"): which key goes
// next, when the call's one time budget is used up, and what a 429 means (the wait before the next service).
// The adapters do the I/O; this machine decides. Fetch routes (fetch-machine.ts) and the search loop take
// the wait from its output and never compute one themselves.
//
// States: attempting -RESULT 401/402 with keys and time left-> attempting (next key)
//         attempting -RESULT 429-> rateLimited (final, waitMs from Retry-After or the provider default)
//         attempting -RESULT other / 401-402 with no key left-> done (final)
//         attempting -OUT_OF_TIME-> done (final, timedOut)
import { assign, setup } from "xstate";
import { keyOrder, retryWaitMs } from "./keys.ts";

export interface CallInput {
  /** Number of keys; 1 for a keyless provider (one attempt). */
  keyCount: number;
  /** The provider's turn: the first key index. */
  start: number;
  /** Seconds to wait after a 429 with no Retry-After (settings retryAfterDefault, else the documented limit, else 0). */
  retryDefaultS: number;
}

export interface CallContext {
  kind: "done" | "rateLimited";
  order: number[];
  pos: number;
  tried: number[];
  retryDefaultS: number;
  waitMs: number;
  timedOut: boolean;
}

export type CallEvent =
  | { type: "RESULT"; status: number | null; retryAfter: string | null; now: number }
  | { type: "OUT_OF_TIME" };

export interface CallOutput {
  /** done: the last answer stands; rateLimited: the service said 429, wait waitMs then the next service. */
  kind: "done" | "rateLimited";
  waitMs: number;
  /** Key indexes tried, in order. */
  tried: number[];
  timedOut: boolean;
}

const authRefused = (s: number | null) => s === 401 || s === 402;

export const callMachine = setup({
  types: { context: {} as CallContext, input: {} as CallInput, events: {} as CallEvent, output: {} as CallOutput },
  guards: {
    nextKey: ({ context, event }) => event.type === "RESULT" && authRefused(event.status) && context.pos + 1 < context.order.length,
    rateLimited: ({ event }) => event.type === "RESULT" && event.status === 429,
  },
  actions: {
    record: assign(({ context }) => ({ tried: [...context.tried, context.order[context.pos]!] })),
    advance: assign(({ context }) => ({ pos: context.pos + 1 })),
    setWait: assign(({ context, event }) => (event.type === "RESULT" ? { kind: "rateLimited" as const, waitMs: retryWaitMs(event.retryAfter, context.retryDefaultS, event.now) } : {})),
    markTimedOut: assign(() => ({ timedOut: true })),
  },
}).createMachine({
  id: "call",
  context: ({ input }) => ({ kind: "done" as const, order: keyOrder(input.start, Math.max(1, input.keyCount)), pos: 0, tried: [], retryDefaultS: input.retryDefaultS, waitMs: 0, timedOut: false }),
  initial: "attempting",
  states: {
    attempting: {
      on: {
        RESULT: [
          { guard: "rateLimited", target: "rateLimited", actions: ["record", "setWait"] },
          { guard: "nextKey", target: "attempting", reenter: true, actions: ["record", "advance"] },
          { target: "done", actions: "record" },
        ],
        OUT_OF_TIME: { target: "done", actions: "markTimedOut" },
      },
    },
    rateLimited: { type: "final" },
    done: { type: "final" },
  },
  output: ({ context }) => ({
    kind: context.kind,
    waitMs: context.waitMs,
    tried: context.tried,
    timedOut: context.timedOut,
  }),
});

/** The key index the machine wants tried now. */
export function currentKey(ctx: CallContext): number {
  return ctx.order[ctx.pos]!;
}
