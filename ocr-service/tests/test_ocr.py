import sys
from pathlib import Path

import cv2
import numpy as np
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.handwritten import binarize, ctc_decode, reading_order  # noqa: E402
from app.main import app  # noqa: E402

client = TestClient(app)


def logits_for(indices, classes=303):
    out = np.zeros((len(indices), classes), np.float32)
    out[np.arange(len(indices)), indices] = 20
    return out


def test_ctc_collapses_repeats_and_drops_blanks():
    assert ctc_decode(logits_for([154, 154, 302, 113, 113]))[0] == "ዋና"


def test_ctc_keeps_repeats_separated_by_blank():
    assert ctc_decode(logits_for([113, 302, 113]))[0] == "ናና"


def test_ctc_empty():
    assert ctc_decode(logits_for([302, 302])) == ("", 0.0)


def test_reading_order():
    boxes = [(200, 102, 260, 130), (10, 100, 80, 130), (15, 200, 90, 230)]
    assert reading_order(boxes) == [[boxes[1], boxes[0]], [boxes[2]]]


def test_binarize_survives_dim_lighting():
    img = np.full((400, 600), 130, np.uint8)
    img[190:198, 100:500] = 30
    out = binarize(img)
    assert out[50, 50] == 255 and out[194, 300] == 0


def test_health():
    assert client.get("/health").json() == {"ok": True}


def test_rejects_non_image():
    r = client.post("/ocr", files={"file": ("a.txt", b"hello")})
    assert r.status_code == 400


def test_rejects_bad_mode():
    r = client.post("/ocr", files={"file": ("a.png", b"x")}, data={"mode": "magic"})
    assert r.status_code == 400


def test_blank_page_has_no_words():
    png = cv2.imencode(".png", np.full((300, 300, 3), 255, np.uint8))[1].tobytes()
    r = client.post("/ocr", files={"file": ("blank.png", png)})
    assert r.status_code == 200 and r.json()["pages"][0]["words"] == []


# ---- beam search and dictionary ----
from app.decoder import beam_search, decode, is_geez_word, lexicon  # noqa: E402

CHARS = {0: "ሀ", 1: "ሐ", 2: "ኀ", 3: "ሰ", 4: "ሠ", 5: "ላ"}
BLANK = 302


def frames(*rows, classes=303):
    """Build logits from rows of {class: probability}; leftover mass goes to blank."""
    out = np.full((len(rows), classes), 1e-6, np.float32)
    for t, row in enumerate(rows):
        for c, p in row.items():
            out[t, c] = p
        out[t, BLANK] = max(1 - sum(row.values()), 1e-6)
    return np.log(out)


def test_beam_search_matches_greedy_when_model_is_sure():
    lg = frames({3: 0.99}, {BLANK: 0.99}, {5: 0.99})
    assert beam_search(lg, set(CHARS), BLANK)[0][0] == (3, 5)


def test_beam_search_merges_alignments():
    # "ሰ" can be read as frame 0 or frame 1; the word probability adds up both paths
    lg = frames({3: 0.5}, {3: 0.5})
    (best, score), *_ = beam_search(lg, set(CHARS), BLANK)
    assert best == (3,) and score > np.log(0.5)


def test_dictionary_breaks_a_tie_between_lookalike_letters():
    words = lexicon()
    assert "አገር" in words and "ዐገር" not in words  # አ and ዐ look alike; only one spelling is a word
    chars = {9: "አ", 10: "ዐ", 11: "ገ", 12: "ር"}
    lg = frames({10: 0.46, 9: 0.44}, {11: 0.95}, {12: 0.95})
    assert decode(lg, chars, BLANK, bonus=0)[0] == "ዐገር"
    assert decode(lg, chars, BLANK, bonus=2.5)[0] == "አገር"


def test_dictionary_does_not_override_a_confident_reading():
    chars = {9: "አ", 10: "ዐ", 11: "ገ", 12: "ር"}
    lg = frames({10: 0.97}, {11: 0.97}, {12: 0.97})
    assert decode(lg, chars, BLANK, bonus=2.5)[0] == "ዐገር"


def test_punctuation_is_left_alone():
    chars = {0: "።", 1: "ሀ"}
    assert decode(frames({0: 0.6, 1: 0.35}), chars, BLANK)[0] == "።"
    assert not is_geez_word("።") and is_geez_word("ሰላም")


def test_confidence_is_a_probability():
    _, p = decode(frames({3: 0.9}, {5: 0.8}), CHARS, BLANK)
    assert 0 < p <= 1
