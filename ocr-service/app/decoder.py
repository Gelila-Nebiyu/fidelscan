"""CTC prefix beam search with an optional dictionary preference.

Greedy decoding commits to the single most likely character at every time step. Beam search keeps
the best few readings of the word, and the dictionary then breaks ties between readings the model
finds almost equally likely, preferring the one that is a real word. It cannot choose between two
valid spellings (the dictionary lists both ሰላም and ሠላም), only against a non-word.
"""

import math
from functools import lru_cache
from pathlib import Path

import numpy as np

NEG = -math.inf
MODELS = Path(__file__).resolve().parents[1] / "models"


@lru_cache
def lexicon() -> frozenset[str]:
    path = MODELS / "lexicon.txt"
    return frozenset(path.read_text(encoding="utf-8").split()) if path.exists() else frozenset()


def is_geez_word(text: str) -> bool:
    return bool(text) and all("\u1200" <= c <= "\u135a" for c in text)


def log_softmax(logits: np.ndarray) -> np.ndarray:
    z = logits - logits.max(axis=1, keepdims=True)
    return z - np.log(np.exp(z).sum(axis=1, keepdims=True))


def beam_search(logits: np.ndarray, valid: set[int], blank: int, beam: int = 12, topk: int = 6):
    """Returns [(class ids, log probability)] best first. Probability sums over all alignments."""
    logp = log_softmax(logits)
    beams = {(): (0.0, NEG)}  # prefix -> (log P ending in blank, log P ending in a letter)
    for row in logp:
        cand = [int(c) for c in np.argsort(row)[::-1] if int(c) in valid][:topk] + [blank]
        nxt: dict[tuple, list[float]] = {}

        def add(prefix, slot, value):
            entry = nxt.setdefault(prefix, [NEG, NEG])
            entry[slot] = np.logaddexp(entry[slot], value)

        for prefix, (pb, pnb) in beams.items():
            total = np.logaddexp(pb, pnb)
            for c in cand:
                lp = float(row[c])
                if c == blank:
                    add(prefix, 0, total + lp)
                    continue
                grown = prefix + (int(c),)
                if prefix and prefix[-1] == c:
                    add(grown, 1, pb + lp)      # a repeat needs a blank in between
                    add(prefix, 1, pnb + lp)    # otherwise it collapses into the same letter
                else:
                    add(grown, 1, total + lp)
        ranked = sorted(nxt.items(), key=lambda kv: -np.logaddexp(*kv[1]))[:beam]
        beams = {k: tuple(v) for k, v in ranked}
    return [(k, float(np.logaddexp(*v))) for k, v in beams.items()]


def decode(logits: np.ndarray, charset: dict[int, str], blank: int, bonus: float = 2.5):
    """Best reading of one word -> (text, probability that this reading is right)."""
    hyps = beam_search(logits, set(charset), blank)
    texts = [("".join(charset[c] for c in ids), lp) for ids, lp in hyps]
    words = lexicon()
    scored = [(lp + (bonus if t in words else 0.0), t, lp) for t, lp in texts]
    top = max(scored)
    norm = np.logaddexp.reduce([lp for _, lp in texts])
    greedy_text = texts[0][0]
    if not is_geez_word(greedy_text):  # punctuation, digits, mixed: no dictionary to consult
        return greedy_text, float(np.exp(texts[0][1] - norm))
    return top[1], float(np.exp(top[2] - norm))
