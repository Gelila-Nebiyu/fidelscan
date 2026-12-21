"""Dataset loading, augmentation and metrics for the word recognizer.

Dataset layout (from the EAII-amharic-ocr repo): X_<split>.zip with image_<i>.png (32x128,
dark ink on white) plus y_<split>.npy / <split>_label_length.npy. The model's class index is
the dataset label, shifted up by one from 22 onward because the dataset's own character table
skips the letter ሗ (class 22). Class 302 is the CTC blank.
"""
import ast
import json
import zipfile
from pathlib import Path

import cv2
import numpy as np

from crnn import BLANK

SPLITS = {"train": ("X_train.zip", "X_train", "y_train", "train_label_length"),
          "val": ("X_val.zip", "X_val", "y_val", "valid_label_length"),
          "test": ("X_Test.zip", "X_Test", "y_test", "test_label_length")}


def load_split(root: Path, name: str):
    """Returns (list of 32x128 uint8 images, list of label tuples in model class ids)."""
    zname, folder, y, ln = SPLITS[name]
    labels = np.load(root / f"{y}.npy")
    lengths = np.load(root / f"{ln}.npy")
    with zipfile.ZipFile(root / zname) as z:
        imgs = [cv2.imdecode(np.frombuffer(z.read(f"{folder}/image_{i}.png"), np.uint8), cv2.IMREAD_GRAYSCALE)
                for i in range(len(labels))]
    return imgs, [tuple(label_to_class(c) for c in row[:n]) for row, n in zip(labels, lengths)]


def label_to_class(label) -> int:
    return int(label) + (1 if label >= 22 else 0)


def load_charset(path: Path) -> dict[int, str]:
    return {int(k): v for k, v in json.loads(path.read_text(encoding="utf-8")).items()}


def to_text(ids, charset) -> str:
    return "".join(charset.get(i, "") for i in ids)


def tight_crop(im: np.ndarray, left: int = 3, right: int = 3) -> np.ndarray:
    """Crop to the ink, like the word detector does at inference time."""
    cols = np.where((im < 128).any(0))[0]
    if len(cols) < 2:
        return im
    return im[:, max(cols[0] - left, 0): min(cols[-1] + right + 1, im.shape[1])]


def pipeline_view(im: np.ndarray) -> np.ndarray:
    """What the recognizer sees in the app: a tight, binarized crop."""
    return np.where(tight_crop(im) > 200, 255, 0).astype(np.uint8)


def augment(im: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    if rng.random() < 0.6:
        im = tight_crop(im, int(rng.integers(0, 9)), int(rng.integers(0, 9)))
    ink = 255 - im
    r = rng.random()
    if r < 0.2:
        ink = cv2.dilate(ink, np.ones((2, 2), np.uint8))
    elif r < 0.35:
        ink = cv2.erode(ink, np.ones((2, 2), np.uint8))
    h, w = ink.shape
    ang = np.deg2rad(rng.normal(0, 2.0))
    shear, sx, sy = rng.uniform(-0.25, 0.25), rng.uniform(0.85, 1.15), rng.uniform(0.85, 1.1)
    a = np.array([[np.cos(ang), -np.sin(ang) + shear], [np.sin(ang), np.cos(ang)]]) @ np.diag([sx, sy])
    c = np.array([w / 2, h / 2])
    m = np.hstack([a, (c - a @ c + rng.uniform(-3, 3, 2))[:, None]])
    ink = cv2.warpAffine(ink, m, (w, h), flags=cv2.INTER_LINEAR, borderValue=0)
    if rng.random() < 0.3:
        ink = cv2.GaussianBlur(ink, (0, 0), rng.uniform(0.3, 1.0))
    if rng.random() < 0.5:  # the app binarizes crops before recognition
        ink = np.where(ink >= rng.integers(40, 110), 255, 0).astype(np.uint8)
    if rng.random() < 0.2:
        noise = rng.random(ink.shape) < 0.01
        ink = np.where(noise, 255 - ink, ink)
    return 255 - ink


def collate(images, min_width: int = 32):
    """Pad a list of 32xW images with white on the right into one (B,1,32,Wmax) tensor."""
    import torch
    wmax = max(max(i.shape[1] for i in images), min_width)
    batch = np.full((len(images), 32, wmax), 255, np.uint8)
    for k, im in enumerate(images):
        batch[k, :, : im.shape[1]] = im
    return torch.from_numpy(((batch / 255.0 - 0.5) / 0.5).astype(np.float32))[:, None]


def greedy(logits: np.ndarray) -> list[int]:
    out, prev = [], -1
    for c in logits.argmax(1):
        if c != prev and c != BLANK:
            out.append(int(c))
        prev = c
    return out


def edit_distance(a, b) -> int:
    d = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        prev, d[0] = d[0], i
        for j, y in enumerate(b, 1):
            prev, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, prev + (x != y))
    return d[-1]
