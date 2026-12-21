export type Word = { text: string; confidence: number; box: number[]; line: number };

export function wordsToText(words: Word[]): string {
  const lines = new Map<number, string[]>();
  for (const w of words) {
    if (!w.text.trim()) continue;
    const line = lines.get(w.line) ?? [];
    line.push(w.text.trim());
    lines.set(w.line, line);
  }
  return [...lines.entries()].sort((a, b) => a[0] - b[0]).map(([, l]) => l.join(" ")).join("\n");
}

export function isWord(v: unknown): v is Word {
  const w = v as Word;
  return !!w && typeof w.text === "string" && typeof w.confidence === "number" &&
    Number.isInteger(w.line) && Array.isArray(w.box) && w.box.length === 4 &&
    w.box.every((n) => typeof n === "number");
}

export function escapeLike(q: string): string {
  return q.replace(/[\\%_]/g, "\\$&");
}

/** A short stretch of `text` around the first match of `q`, split so the match can be highlighted. */
export function snippet(text: string, q: string, radius = 45): { before: string; hit: string; after: string } {
  const flat = text.replace(/\s+/g, " ").trim();
  const at = q ? flat.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (at < 0) return { before: flat.slice(0, radius * 2), hit: "", after: "" };
  const from = Math.max(at - radius, 0);
  return {
    before: (from > 0 ? "…" : "") + flat.slice(from, at),
    hit: flat.slice(at, at + q.length),
    after: flat.slice(at + q.length, at + q.length + radius),
  };
}

/** How sure the model must be before a word is left unhighlighted. Measured on held-out words. */
export const REVIEW_LEVELS = [
  { id: "fewer", label: "Fewer", threshold: 0.6, hint: "Highlights about 1 word in 10 and catches about half of the mistakes" },
  { id: "balanced", label: "Balanced", threshold: 0.85, hint: "Highlights about 1 word in 5 and catches about four in five mistakes" },
  { id: "careful", label: "Careful", threshold: 0.95, hint: "Highlights about 1 word in 3 and catches more than nine in ten mistakes" },
] as const;
export const DEFAULT_THRESHOLD = 0.85;
