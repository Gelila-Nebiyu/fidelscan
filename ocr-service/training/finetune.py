"""Fine-tune the CRNN recognizer with augmentation (CPU, bfloat16).

    python training/finetune.py --data <EAII-amharic-ocr>/dataset --checkpoint "<...>/Bot/best_crnn (1).pth"

Trains on the train split, picks the best epoch on the validation split, and never reads the
test split. Run scripts/evaluate.py afterwards for the held-out numbers.
"""
import argparse
import time
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn

from crnn import BLANK, CRNN
from data import augment, collate, edit_distance, greedy, load_split, pipeline_view

p = argparse.ArgumentParser()
p.add_argument("--data", type=Path, required=True)
p.add_argument("--checkpoint", type=Path, required=True)
p.add_argument("--out", type=Path, default=Path("training/finetuned.pth"))
p.add_argument("--epochs", type=int, default=25)
p.add_argument("--batch", type=int, default=64)
p.add_argument("--lr", type=float, default=3e-4)
p.add_argument("--minutes", type=float, default=1e9, help="stop after this long")
p.add_argument("--seed", type=int, default=0)
args = p.parse_args()

torch.manual_seed(args.seed)
rng = np.random.default_rng(args.seed)
torch.set_num_threads(2)
tr_x, tr_y = load_split(args.data, "train")
va_x, va_y = load_split(args.data, "val")

model = CRNN()
model.load_state_dict(torch.load(args.checkpoint, map_location="cpu", weights_only=True))
ctc = nn.CTCLoss(blank=BLANK, zero_infinity=True)
opt = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=1e-4)
steps_per_epoch = len(tr_x) // args.batch
total = steps_per_epoch * args.epochs
sched = torch.optim.lr_scheduler.LambdaLR(
    opt, lambda s: min(1, (s + 1) / 100) * 0.5 * (1 + np.cos(np.pi * min(s / total, 1))) + 0.01)


@torch.no_grad()
def val_cer() -> tuple[float, float]:
    """(CER on raw validation images, CER on tight binarized crops as seen in the app)"""
    model.eval()
    out = []
    for view in (lambda im: im, pipeline_view):
        err = n = 0
        for i in range(0, len(va_x), 100):
            imgs = [view(im) for im in va_x[i : i + 100]]
            with torch.autocast("cpu", dtype=torch.bfloat16):
                logits = model(collate(imgs)).float().numpy()
            for lg, y in zip(logits, va_y[i : i + 100]):
                err += edit_distance(greedy(lg), list(y))
                n += len(y)
        out.append(err / n)
    model.train()
    return tuple(out)


raw0, pipe0 = val_cer()
print(f"start  val CER raw {raw0:.2%}  app-view {pipe0:.2%}", flush=True)
best, t0, step = raw0 + pipe0, time.time(), 0
model.train()
for epoch in range(1, args.epochs + 1):
    order = rng.permutation(len(tr_x))
    losses = []
    for b in range(steps_per_epoch):
        idx = order[b * args.batch : (b + 1) * args.batch]
        x = collate([augment(tr_x[i], rng) for i in idx])
        ys = [tr_y[i] for i in idx]
        targets = torch.tensor([c for y in ys for c in y])
        with torch.autocast("cpu", dtype=torch.bfloat16):
            logits = model(x)
        logp = logits.float().permute(1, 0, 2).log_softmax(2)
        loss = ctc(logp, targets, torch.full((len(idx),), logp.shape[0]), torch.tensor([len(y) for y in ys]))
        opt.zero_grad()
        loss.backward()
        nn.utils.clip_grad_norm_(model.parameters(), 5.0)
        opt.step()
        sched.step()
        step += 1
        losses.append(loss.item())
    raw, pipe = val_cer()
    mark = ""
    if raw + pipe < best:
        best, mark = raw + pipe, "  *saved*"
        args.out.parent.mkdir(parents=True, exist_ok=True)
        torch.save(model.state_dict(), args.out)
    print(f"epoch {epoch:2d}  loss {np.mean(losses):.3f}  val CER raw {raw:.2%}  app-view {pipe:.2%}  "
          f"[{(time.time() - t0) / 60:.1f} min]{mark}", flush=True)
    if (time.time() - t0) / 60 > args.minutes:
        print("time budget reached", flush=True)
        break
