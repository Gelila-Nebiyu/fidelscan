"""FidelScan OCR service: image or PDF in, words with boxes and confidence out."""

import base64

import cv2
import numpy as np
import pypdfium2 as pdfium
import pytesseract
from fastapi import FastAPI, File, Form, HTTPException, UploadFile

from .handwritten import read_page

MAX_BYTES = 15 * 1024 * 1024
MAX_PAGES = 10
MAX_SIDE = 2400

app = FastAPI(title="FidelScan OCR")


def load_pages(data: bytes) -> list[np.ndarray]:
    if data[:5] == b"%PDF-":
        try:
            pdf = pdfium.PdfDocument(data)
        except pdfium.PdfiumError:
            raise HTTPException(400, "This PDF could not be opened.")
        if len(pdf) > MAX_PAGES:
            raise HTTPException(400, f"PDFs can have at most {MAX_PAGES} pages.")
        pages = []
        for page in pdf:
            scale = min(2.0, MAX_SIDE / max(page.get_size()))
            pages.append(page.render(scale=scale).to_numpy()[:, :, :3].copy())
        return pages
    img = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        raise HTTPException(400, "Upload a JPG, PNG, WebP or PDF file.")
    f = MAX_SIDE / max(img.shape[:2])
    if f < 1:
        img = cv2.resize(img, None, fx=f, fy=f, interpolation=cv2.INTER_AREA)
    return [img]


def read_printed(bgr: np.ndarray) -> list[dict]:
    d = pytesseract.image_to_data(
        cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB), lang="amh+eng",
        output_type=pytesseract.Output.DICT,
    )
    words, lines = [], {}
    for i, raw in enumerate(d["text"]):
        text, conf = raw.strip(), float(d["conf"][i])
        if not text or conf < 0:
            continue
        key = (d["block_num"][i], d["par_num"][i], d["line_num"][i])
        x, y = d["left"][i], d["top"][i]
        words.append({"text": text, "confidence": round(conf / 100, 3),
                      "box": [x, y, x + d["width"][i], y + d["height"][i]],
                      "line": lines.setdefault(key, len(lines))})
    return words


@app.get("/health")
def health():
    return {"ok": True}


@app.post("/ocr")
def ocr(file: UploadFile = File(...), mode: str = Form("handwritten")):
    if mode not in ("handwritten", "printed"):
        raise HTTPException(400, "mode must be 'handwritten' or 'printed'")
    data = file.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Files can be at most 15 MB.")
    reader = read_page if mode == "handwritten" else read_printed
    out = []
    for img in load_pages(data):
        out.append({
            "width": img.shape[1], "height": img.shape[0],
            "image": base64.b64encode(cv2.imencode(".jpg", img)[1]).decode(),
            "words": reader(img),
        })
    return {"pages": out}
