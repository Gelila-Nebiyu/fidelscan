"""Handwritten Amharic OCR: YOLO word detector + CRNN/CTC recognizer, on ONNX Runtime."""

import json
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort

from .decoder import decode

MODELS = Path(__file__).resolve().parents[1] / "models"
BLANK = 302
DETECTOR_SIZE = 1024


@lru_cache
def _session(name: str) -> ort.InferenceSession:
    return ort.InferenceSession(str(MODELS / name), providers=["CPUExecutionProvider"])


@lru_cache
def charset() -> dict[int, str]:
    raw = json.loads((MODELS / "charset.json").read_text(encoding="utf-8"))
    return {int(k): v for k, v in raw.items()}


def ctc_decode(logits: np.ndarray) -> tuple[str, float]:
    """Greedy CTC decode of (T, classes) logits -> (text, confidence in [0, 1])."""
    e = np.exp(logits - logits.max(axis=1, keepdims=True))
    probs = e / e.sum(axis=1, keepdims=True)
    chars, scores, prev = [], [], -1
    for idx, p in zip(probs.argmax(axis=1), probs.max(axis=1)):
        if idx != prev and idx != BLANK and int(idx) in charset():
            chars.append(charset()[int(idx)])
            scores.append(float(p))
        prev = idx
    return "".join(chars), (min(scores) if scores else 0.0)


DICTIONARY_BONUS = 2.5  # log-probability bonus for readings that are real Amharic words


def prepare(gray: np.ndarray) -> np.ndarray:
    h, w = gray.shape
    img = cv2.resize(gray, (max(int(32 * w / h), 32), 32))
    return ((img / 255.0 - 0.5) / 0.5).astype(np.float32)[None, None]


def word_logits(gray: np.ndarray) -> np.ndarray:
    return _session("recognizer.onnx").run(None, {"x": prepare(gray)})[0][0]


def recognize_word(gray: np.ndarray, bonus: float = DICTIONARY_BONUS) -> tuple[str, float]:
    """-> (text, probability the reading is right)"""
    return decode(word_logits(gray), charset(), BLANK, bonus)


def detect_words(bgr: np.ndarray, conf: float = 0.2, iou: float = 0.2):
    h, w = bgr.shape[:2]
    scale = DETECTOR_SIZE / max(h, w)
    nh, nw = round(h * scale), round(w * scale)
    top, left = (DETECTOR_SIZE - nh) // 2, (DETECTOR_SIZE - nw) // 2
    canvas = np.full((DETECTOR_SIZE, DETECTOR_SIZE, 3), 114, np.uint8)
    canvas[top : top + nh, left : left + nw] = cv2.resize(bgr, (nw, nh))
    x = canvas[:, :, ::-1].transpose(2, 0, 1)[None].astype(np.float32) / 255
    pred = _session("detector.onnx").run(None, {"images": x})[0][0].T
    pred = pred[pred[:, 4] > conf]
    if not len(pred):
        return []
    cx, cy, bw, bh = pred[:, :4].T
    xywh = np.stack([cx - bw / 2, cy - bh / 2, bw, bh], axis=1)
    keep = cv2.dnn.NMSBoxes(xywh.tolist(), pred[:, 4].tolist(), conf, iou)
    boxes = []
    for bx, by, ww, hh in xywh[np.array(keep).flatten()]:
        x1, y1 = max(int((bx - left) / scale), 0), max(int((by - top) / scale), 0)
        x2, y2 = min(int((bx + ww - left) / scale), w), min(int((by + hh - top) / scale), h)
        if x2 > x1 and y2 > y1:
            boxes.append((x1, y1, x2, y2))
    return boxes


def reading_order(boxes, row_tolerance: float = 0.6):
    """Group boxes into text lines (top to bottom), each sorted left to right."""
    if not boxes:
        return []
    ordered = sorted(boxes, key=lambda b: b[1] + b[3])
    rows = [[ordered[0]]]
    for box in ordered[1:]:
        row = rows[-1]
        center = np.median([(b[1] + b[3]) / 2 for b in row])
        height = np.median([b[3] - b[1] for b in row])
        if abs((box[1] + box[3]) / 2 - center) <= row_tolerance * height:
            row.append(box)
        else:
            rows.append([box])
    return [sorted(r) for r in rows]


def binarize(gray: np.ndarray) -> np.ndarray:
    """Flatten uneven lighting, then threshold.

    A fixed threshold alone turns dim phone photos solid black. Dividing by an
    estimate of the paper brightness first makes the threshold lighting-invariant.
    """
    h, w = gray.shape
    f = min(1.0, 512 / max(h, w))
    small = cv2.resize(gray, (max(int(w * f), 1), max(int(h * f), 1)))
    paper = cv2.medianBlur(cv2.dilate(small, np.ones((7, 7), np.uint8)), 21)
    flat = cv2.divide(gray, cv2.resize(paper, (w, h)), scale=255)
    return cv2.threshold(flat, 200, 255, cv2.THRESH_BINARY)[1]


def read_page(bgr: np.ndarray) -> list[dict]:
    bw = binarize(cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY))
    words = []
    for line, row in enumerate(reading_order(detect_words(cv2.cvtColor(bw, cv2.COLOR_GRAY2BGR)))):
        for x1, y1, x2, y2 in row:
            text, confidence = recognize_word(bw[y1:y2, x1:x2])
            if text:
                words.append({"text": text, "confidence": round(confidence, 3),
                              "box": [x1, y1, x2, y2], "line": line})
    return words
