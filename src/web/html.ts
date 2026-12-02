// Reduce an HTML page to text (spec fetch step 9): drop script, style, nav,
// header and footer elements, then tags; keep link targets.

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };

/** A numeric entity as a character; out of range, surrogate or zero gives U+FFFD. */
function codePoint(n: number): string {
  if (!Number.isFinite(n) || n <= 0 || n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff)) return "\uFFFD";
  return String.fromCodePoint(n);
}

function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, e: string) => {
    const lower = e.toLowerCase();
    if (lower.startsWith("#x")) return codePoint(parseInt(lower.slice(2), 16));
    if (lower.startsWith("#")) return ENTITIES[lower] ?? codePoint(parseInt(lower.slice(1), 10));
    return ENTITIES[lower] ?? m;
  });
}

export function htmlTitle(html: string): string {
  const m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  return m ? decode(m[1]!).replace(/\s+/g, " ").trim() : "";
}

export function htmlToText(html: string): string {
  let s = html.replace(/<!--[\s\S]*?-->/g, "");
  for (const tag of ["script", "style", "nav", "header", "footer", "noscript", "template", "svg"]) {
    s = s.replace(new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}\\s*>`, "gi"), " ");
  }
  s = s.replace(/<head\b[\s\S]*?<\/head\s*>/gi, " ");
  s = s.replace(/<a\b[^>]*?href\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a\s*>/gi,
    (_m, _q, d1?: string, d2?: string, d3?: string, inner?: string) => {
      const href = d1 ?? d2 ?? d3 ?? "";
      const label = (inner ?? "").replace(/<[^>]+>/g, "").trim();
      if (!href || href.startsWith("#") || href.startsWith("javascript:")) return label;
      return label ? `${label} (${href})` : href;
    });
  s = s.replace(/<(br|hr)\b[^>]*>/gi, "\n");
  s = s.replace(/<\/?(p|div|section|article|main|li|ul|ol|tr|table|h[1-6]|pre|blockquote|dd|dt|dl)\b[^>]*>/gi, "\n");
  s = s.replace(/<[^>]+>/g, "");
  s = decode(s);
  return s
    .split("\n")
    .map((l) => l.replace(/[ \t\r\f\v]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
