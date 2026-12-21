import { describe, expect, it } from "vitest";
import { escapeLike, isWord, snippet, wordsToText } from "./text";

const w = (text: string, line: number) => ({ text, line, confidence: 1, box: [0, 0, 1, 1] });

describe("wordsToText", () => {
  it("joins words by line", () => {
    expect(wordsToText([w("ሰላም", 0), w("ዓለም", 0), w("ዋና", 1)])).toBe("ሰላም ዓለም\nዋና");
  });
  it("skips words the user cleared", () => {
    expect(wordsToText([w("ሰላም", 0), w("  ", 0)])).toBe("ሰላም");
  });
});

describe("isWord", () => {
  it("accepts a valid word", () => expect(isWord(w("ሀ", 0))).toBe(true));
  it("rejects a bad box", () => expect(isWord({ ...w("ሀ", 0), box: [1] })).toBe(false));
});

describe("escapeLike", () => {
  it("escapes SQL wildcards", () => expect(escapeLike("50%_")).toBe("50\\%\\_"));
});

describe("snippet", () => {
  it("centers on the match", () => {
    const r = snippet("ሰላም ዓለም ዋና ዋና ነገር ነው", "ዋና", 4);
    expect(r.hit).toBe("ዋና");
    expect(r.before.startsWith("…")).toBe(true);
  });
  it("falls back to the start when nothing matches", () => {
    expect(snippet("ሰላም", "xyz")).toEqual({ before: "ሰላም", hit: "", after: "" });
  });
});
