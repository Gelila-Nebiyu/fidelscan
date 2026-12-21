# ፊ FidelScan

Turn photos of handwritten or printed Amharic into text you can edit, search and export.

![Editor showing a handwritten Amharic page beside the recognized words, with uncertain words highlighted](docs/editor.png)

## Abstract

Amharic is written in the Ge'ez script (fidel), which has more than 260 distinct letters. Mainstream OCR handles it poorly, and handwriting barely at all, so letters, class notes and forms stay locked in photographs. FidelScan is a web application that converts photographs and PDFs of Amharic documents into editable, searchable text. A YOLO detector locates each word, a CRNN trained with CTC loss reads it, and a 560,000-word dictionary helps choose between close readings. Words the system is unsure about are highlighted beside the original image so a person can correct them quickly. On 1,200 held-out handwritten words the recognizer reaches **99.0% character accuracy and 96.8% word accuracy**, and 92.2% word accuracy on words it never saw in training.

## Features

- **Handwritten Amharic** recognition with a YOLO word detector and a fine-tuned CRNN + CTC recognizer
- **Printed Amharic** recognition with Tesseract
- **Review workflow:** uncertain words are highlighted on the page and in the text. A setting (Fewer, Balanced, Careful) chooses how many to flag, "Next to check" jumps between them, and Enter confirms a word and moves on
- **Full-text search** across saved documents with the match highlighted, in Amharic or English
- **Export** to Word, or to PDF through the browser's print dialog, plus plain-text copy
- JPG, PNG, WebP and multi-page PDF input; light and dark themes; works on phones

## Results

Measured on the 1,200-word test split, which was used once, for these numbers only. Training choices were made on the validation split.

| Handwritten recognizer | Original model | This project |
|---|---|---|
| Character accuracy | 93.0% | **99.0%** |
| Word accuracy | 78.1% | **96.8%** |
| Word accuracy on words not in the training data | 74.9% | **92.2%** |
| Word accuracy on crops as the app produces them (binarized, tightly cropped) | 82.1% | **95.5%** |

The "original" column is the EAII-amharic-ocr checkpoint with greedy decoding. Reproduce either column with `python ocr-service/scripts/evaluate.py <path-to>/EAII-amharic-ocr/dataset` (add `--recognizer <old recognizer.onnx>` for the original).

**How the review highlights perform** (app-style crops, 54 mistakes in 1,200 words):

| Setting | Words highlighted | Mistakes caught |
|---|---|---|
| Fewer | 8.7% | 53.7% |
| Balanced (default) | 19.7% | 79.6% |
| Careful | 34.9% | 94.4% |

These are scores for words that are already cut out. Full-page accuracy also depends on the word detector finding every word, which is not measured here.

## What improved the model

1. **Fine-tuning with augmentation (character error 7.0% to 1.4%).** The original checkpoint was still at about 5% error on its own training data. I continued training for 15 epochs with random shear, rotation, scale, stroke thickness, blur, noise, tight-cropping and the same black-and-white conversion the app applies. Training runs on CPU in bfloat16 and takes about 30 minutes (`ocr-service/training/finetune.py`).
2. **Beam search plus a dictionary (word accuracy +1.3 points on top).** Greedy decoding commits to one letter at a time. Beam search keeps several readings, and a 560,000-word Amharic dictionary (extracted from Tesseract's Amharic model, independent of this dataset) breaks ties in favour of real words. The dictionary weight was chosen on the validation split.
3. **Lighting normalization.** A fixed black-and-white threshold turned dim phone photos solid black. The page is now divided by an estimate of its own paper brightness first.

Things worth knowing: 76% of test words also appear in the training set (the dataset reuses the same few thousand words), which is why the unseen-word row is reported separately and why no dictionary built from the training labels was used. The dictionary lists both spellings of many words (ሰላም and ሠላም), so it helps against non-words but cannot choose between valid variants.

## Architecture

```mermaid
flowchart LR
    B[Browser] --> W[Next.js app]
    W -->|image / PDF| O[FastAPI OCR service]
    W <-->|documents, words, search| D[(PostgreSQL)]
    O -->|handwritten| P[Lighting normalization] --> Y[YOLO word detector] --> C[CRNN + CTC] --> L[Beam search + dictionary]
    O -->|printed| T[Tesseract amh+eng]
```

**Stack:** Next.js 15, TypeScript, Tailwind CSS, PostgreSQL, FastAPI, OpenCV, ONNX Runtime, PyTorch (training only), Docker

## Run it

With Docker:

```bash
docker compose up --build
```

Then open http://localhost:3000 and use the sample buttons on the home page.

<details>
<summary>Without Docker</summary>

You need Python 3.11+, Node 20+, PostgreSQL, and Tesseract with the `amh` language pack.

```bash
# database
psql -c "create role fidel login password 'fidel'" -c "create database fidelscan owner fidel"

# OCR service
cd ocr-service
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --port 8000

# web app (second terminal)
cd web
npm install
npm run dev
```
</details>

## Retrain the recognizer

```bash
cd ocr-service
pip install torch onnx   # training only; the app itself does not need PyTorch
python training/finetune.py --data <EAII-amharic-ocr>/dataset --checkpoint "<EAII-amharic-ocr>/Bot/best_crnn (1).pth"
python training/export_onnx.py training/finetuned.pth models/recognizer.onnx
```

## Tests

```bash
cd ocr-service && pip install -r requirements-dev.txt && pytest
cd web && npm test
```

## Limitations

- The handwriting model was trained on one set of writers. Very different handwriting, slanted pages and ruled notebooks still produce many errors; the sample page on the home screen is a good example.
- There are no user accounts. It is designed to run locally; add authentication before putting it on the internet.

## Background

The detector and the starting recognizer come from my work on [EAII-amharic-ocr](https://github.com/Gelila-Nebiyu/EAII-amharic-ocr). FidelScan fine-tunes the recognizer and turns the models into a complete application.

## Screens

![Home screen](docs/home.png)

<img src="docs/mobile.png" alt="Home screen on a phone" width="280">
