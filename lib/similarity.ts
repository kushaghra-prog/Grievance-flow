const STOP = new Set(
  "a an the of for to in on at by and or not is are was were be been with from our your their this that has have had no yet still pending regarding re ref sir".split(" "),
);

export function tokens(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9ऀ-ॿ]+/g, " ")
    .split(" ")
    .filter((t) => t && !STOP.has(t));
}

function bigrams(s: string): Map<string, number> {
  const clean = s.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const m = new Map<string, number>();
  for (let i = 0; i < clean.length - 1; i++) {
    const b = clean.slice(i, i + 2);
    m.set(b, (m.get(b) ?? 0) + 1);
  }
  return m;
}

/** Sørensen–Dice on character bigrams: tolerant of typos and word order. */
export function dice(a: string, b: string): number {
  const A = bigrams(a);
  const B = bigrams(b);
  let inter = 0;
  let total = 0;
  for (const v of A.values()) total += v;
  for (const v of B.values()) total += v;
  for (const [k, v] of A) inter += Math.min(v, B.get(k) ?? 0);
  return total ? (2 * inter) / total : 0;
}

export function jaccard(a: string, b: string): number {
  const A = new Set(tokens(a));
  const B = new Set(tokens(b));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  return inter / (A.size + B.size - inter);
}

/**
 * 0..1. Takes the better of word overlap and character-bigram overlap. If both subjects carry
 * numbers (bill / RFI numbers) and none of them match, they are about different items: halve it.
 */
export function similarity(a: string, b: string): number {
  const s = Math.max(jaccard(a, b), dice(a, b));
  const na = tokens(a).filter((t) => /^\d+$/.test(t));
  const nb = new Set(tokens(b).filter((t) => /^\d+$/.test(t)));
  if (na.length && nb.size && !na.some((n) => nb.has(n))) return s / 2;
  return s;
}

export const SIMILAR_THRESHOLD = 0.5;
export const isSimilar = (a: string, b: string) => similarity(a, b) >= SIMILAR_THRESHOLD;
