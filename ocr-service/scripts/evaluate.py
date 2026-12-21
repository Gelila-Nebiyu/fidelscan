"""Measure the recognizer on held-out words, with and without each decoding improvement.

usage: python scripts/evaluate.py <EAII-amharic-ocr>/dataset [--tune]

--tune picks the dictionary weight on the validation split (the test split is never used for
choices). Results are reported for the test split, overall and split by whether the word also
appears in the training data.
"""
import argparse
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "training"))
from app import handwritten  # noqa: E402
from app.decoder import decode  # noqa: E402
from data import edit_distance, load_charset, load_split, pipeline_view, to_text  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument("data", type=Path)
ap.add_argument("--tune", action="store_true")
ap.add_argument("--limit", type=int, default=0)
ap.add_argument("--recognizer", type=Path, help="evaluate a different recognizer.onnx (e.g. the original model)")
args = ap.parse_args()
charset = load_charset(ROOT / "models" / "charset.json")
if args.recognizer:
    import onnxruntime as ort
    _alt = ort.InferenceSession(str(args.recognizer), providers=["CPUExecutionProvider"])
    handwritten.word_logits = lambda gray: _alt.run(None, {"x": handwritten.prepare(gray)})[0][0]


def logits_for(split, view):
    xs, ys = load_split(args.data, split)
    if args.limit:
        xs, ys = xs[: args.limit], ys[: args.limit]
    return [handwritten.word_logits(view(x)) for x in xs], [to_text(y, charset) for y in ys]


def score(logits, truths, how):
    err = n = exact = 0
    flags = []
    for lg, t in zip(logits, truths):
        text = handwritten.ctc_decode(lg)[0] if how == "greedy" else decode(lg, charset, handwritten.BLANK, how)[0]
        e = edit_distance(text, t)
        err, n, exact = err + e, n + len(t), exact + (e == 0)
        flags.append(e)
    return err / n, exact / len(truths), np.array(flags)


if args.tune:
    lg, tx = logits_for("val", lambda x: x)
    lg2, tx2 = logits_for("val", pipeline_view)
    for b in (0, 1, 2, 3, 4, 6, 8):
        c1, w1, _ = score(lg, tx, b)
        c2, w2, _ = score(lg2, tx2, b)
        print(f"val  bonus {b}:  raw CER {c1:.2%} words {w1:.2%} | app-view CER {c2:.2%} words {w2:.2%}")
    sys.exit()

train_words = {to_text(y, charset) for y in load_split(args.data, "train")[1]}
for name, view in (("test images as given", lambda x: x), ("test images as the app sees them", pipeline_view)):
    lg, tx = logits_for("test", view)
    seen = np.array([t in train_words for t in tx])
    print(f"\n{name}  ({len(tx)} words, {(~seen).sum()} not in training data)")
    print(f"{'decoder':34s} {'char acc':>9s} {'word acc':>9s} {'word acc, unseen words':>24s}")
    for label, how in (("greedy (original)", "greedy"), ("beam search", 0.0),
                       (f"beam + dictionary (bonus {handwritten.DICTIONARY_BONUS})", handwritten.DICTIONARY_BONUS)):
        cer, wacc, e = score(lg, tx, how)
        print(f"{label:34s} {1 - cer:9.2%} {wacc:9.2%} {(e[~seen] == 0).mean():24.2%}")

    # How well do the "to check" highlights point at the mistakes? (app view, dictionary decoder)
    if view is pipeline_view:
        results = [decode(lg, charset, handwritten.BLANK, handwritten.DICTIONARY_BONUS) for lg in lg]
        wrong = np.array([text != t for (text, _), t in zip(results, tx)])
        prob = np.array([p for _, p in results])
        print(f"\nreview highlights ({wrong.sum()} mistakes in {len(tx)} words):")
        for name, th in (("fewer", 0.6), ("balanced", 0.85), ("careful", 0.95)):
            flag = prob < th
            print(f"  {name:9s} (below {th:.0%} sure): {flag.mean():5.1%} of words highlighted, "
                  f"{(flag & wrong).sum() / wrong.sum():5.1%} of mistakes caught")
