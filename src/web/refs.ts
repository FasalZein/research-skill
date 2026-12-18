// Finding references: the one grammar a Brief check answer (rule d2) and a finding's reference to other
// findings (rule i) are read with. Pure.

export const PREFIX_RE = /^(?:(?:key\s+)?(?:findings?|claims?)|KF)\s*/iu;
export const GAP_RE = /^gaps?(?:\s+pass)?(?:\s+rows?(?:\s+\d{1,9})?)?(?![\p{L}\p{N}])/iu;
export const ID_RE = /^#?(\d{1,9})(?![\p{L}\p{N}])/u;
export const RANGE_SEP_RE = /^\s*(?:-|–|—|to(?![\p{L}]))\s*/iu;
export const LIST_SEP_RE = /^\s*(?:,|;|&|\+|and(?![\p{L}]))\s*|^\s+/iu;
/** An ID written with a letter or more digits than an ID holds ("6a", "1234567890"): a malformed list, not a note. */
export const BAD_ID_RE = /^#?\d/u;

export interface Parsed {
  numbers: Set<number>;
  ranges: Array<[number, number]>;
  gap: boolean;
}

/**
 * One left-to-right pass over an answer: items ("(3)", "(1-3, 5)", "finding 2 and 4", "#7", "gap",
 * "20 to 24") joined by separators, consumed whole before anything else is looked at; it ends at the end
 * of the text or at a note ("(source)", "; prose", ", prose", " - prose"). It returns "malformed" for an
 * answer that started and broke: a bad ID ("6a"), a backwards or unfinished range ("2-)"), a group of IDs
 * that never closes ("(2, #1"), or a list that runs on into a bad ID;
 * null when the text is no answer (no item, or prose right after the items).
 */
export function parseAnswer(s: string): { refs: Parsed; end: number } | "malformed" | null {
  const r = parseRefs(s);
  if (r === null || r === "malformed") return r;
  const tail = s.slice(r.end);
  // What may follow an answer: nothing, a full stop, or a note.
  if (/^\s*\.?\s*$/u.test(tail) || /^\s*(?:\(|[;,]\s*[\p{L}"'“]|\s(?:-|–|—)\s|(?:–|—)\s*)/u.test(tail)) return r;
  return null;
}

/**
 * The finding references at the start of s, read with the answer grammar but with no rule for what follows
 * them: end is where the last item stops. inline (a reference inside a finding's prose, rule i): no "gap"
 * item and no further parenthesised group after the first item, so "finding 2 (2026)" reads "finding 2" only.
 * "malformed" for a reference that started and broke, as parseAnswer; null when s starts with no item.
 */
export function parseRefs(s: string, inline = false): { refs: Parsed; end: number } | "malformed" | null {
  const refs: Parsed = { numbers: new Set(), ranges: [], gap: false };
  let i = 0;
  let items = 0;
  const atom = (): boolean | null => {
    const rest = s.slice(i);
    const g = inline ? null : GAP_RE.exec(rest);
    if (g) {
      refs.gap = true;
      i += g[0].length;
      return true;
    }
    const p = PREFIX_RE.exec(rest);
    const at = i + (p ? p[0].length : 0);
    const id = ID_RE.exec(s.slice(at));
    if (!id) return p || BAD_ID_RE.test(rest) ? null : false;
    let j = at + id[0].length;
    const lo = Number(id[1]);
    const sep = RANGE_SEP_RE.exec(s.slice(j));
    if (sep) {
      const hi = ID_RE.exec(s.slice(j + sep[0].length));
      if (hi) {
        if (Number(hi[1]) < lo) return null;
        j += sep[0].length + hi[0].length;
        if (Number(hi[1]) === lo) refs.numbers.add(lo);
        else refs.ranges.push([lo, Number(hi[1])]);
        i = j;
        return true;
      }
      const after = s.slice(j + sep[0].length);
      if (BAD_ID_RE.test(after)) return null;
      // A range left unfinished ("2-)", "3-, #1", "3 to" at the end) is a broken answer, not a note.
      if (/^\s*(?:$|[),;&+])/u.test(after)) return null;
    }
    refs.numbers.add(lo);
    i = j;
    return true;
  };
  const item = (): boolean | null => {
    if (s[i] !== "(") return atom();
    const open = i;
    const kept = { numbers: new Set(refs.numbers), ranges: [...refs.ranges], gap: refs.gap };
    i++;
    while (s[i] === " ") i++;
    let n = 0;
    for (;;) {
      const r = atom();
      if (r === null) return null;
      if (r === false) break;
      n++;
      const sep = LIST_SEP_RE.exec(s.slice(i));
      const after = sep ? s.slice(i + sep[0].length) : "";
      if (sep && after[0] !== ")" && after !== "") {
        const save = i;
        i += sep[0].length;
        const peek = s.slice(i);
        if (GAP_RE.test(peek) || PREFIX_RE.test(peek) || ID_RE.test(peek)) continue;
        if (BAD_ID_RE.test(peek)) return null;
        i = save;
      }
      break;
    }
    while (s[i] === " ") i++;
    if (n > 0 && s[i] === ")") {
      i++;
      return true;
    }
    // A group that started with an ID and never closes ("(2, #1") is a broken answer, not a note.
    if (n > 0 && !s.slice(i).includes(")")) return null;
    i = open; // not an answer group: a note, whose IDs name nothing ("(2 sources)")
    refs.numbers = kept.numbers;
    refs.ranges = kept.ranges;
    refs.gap = kept.gap;
    return false;
  };
  for (;;) {
    const r = item();
    if (r === null) return "malformed";
    if (r === false) break;
    items++;
    const sep = LIST_SEP_RE.exec(s.slice(i));
    if (!sep) break;
    const next = s.slice(i + sep[0].length);
    if (next === "") {
      i += sep[0].length;
      break;
    }
    if ((!inline && GAP_RE.test(next)) || PREFIX_RE.test(next) || ID_RE.test(next) || (!inline && next[0] === "(" && /^\(\s*(?:gaps?|(?:(?:key\s+)?(?:findings?|claims?)|KF)?\s*#?\d)/iu.test(next))) {
      i += sep[0].length;
      continue;
    }
    if (BAD_ID_RE.test(next)) return "malformed";
    break;
  }
  if (items === 0) return null;
  return { refs, end: i };
}

/**
 * True when every ID the references name is in ids. A range is checked against ids, not materialised by its
 * endpoints: a range wider than the number of findings cannot be inside them.
 */
export function allIn(refs: Parsed, ids: ReadonlySet<number>): boolean {
  if (![...refs.numbers].every((n) => ids.has(n))) return false;
  for (const [lo, hi] of refs.ranges) {
    if (hi < lo || hi - lo + 1 > ids.size) return false;
    for (let n = lo; n <= hi; n++) if (!ids.has(n)) return false;
  }
  return true;
}
