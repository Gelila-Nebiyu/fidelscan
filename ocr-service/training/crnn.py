"""CRNN word recognizer (architecture from the EAII-amharic-ocr project).

Layer names match the original checkpoint so its weights load unchanged.
"""
import torch.nn as nn

BLANK = 302
NUM_CLASSES = 303


class CRNN(nn.Module):
    def __init__(self, nc=1, nclass=NUM_CLASSES, nh=256):
        super().__init__()
        self.cnn = nn.Sequential(
            nn.Conv2d(nc, 64, 3, 1, 1), nn.ReLU(True), nn.MaxPool2d(2, 2),
            nn.Conv2d(64, 128, 3, 1, 1), nn.ReLU(True), nn.MaxPool2d(2, 2),
            nn.Conv2d(128, 256, 3, 1, 1), nn.ReLU(True),
            nn.Conv2d(256, 256, 3, 1, 1), nn.ReLU(True), nn.MaxPool2d((2, 2), (2, 1), (0, 1)),
            nn.Conv2d(256, 512, 3, 1, 1), nn.BatchNorm2d(512), nn.ReLU(True),
            nn.Conv2d(512, 512, 3, 1, 1), nn.BatchNorm2d(512), nn.ReLU(True),
            nn.MaxPool2d((2, 2), (2, 1), (0, 1)),
            nn.Conv2d(512, 512, 2, 1, 0), nn.ReLU(True),
        )
        # num_layers=1 with dropout is a no-op (PyTorch warns); kept so the checkpoint matches
        self.rnn1 = nn.LSTM(512, nh, bidirectional=True, dropout=0.3)
        self.rnn2 = nn.LSTM(nh * 2, nh, bidirectional=True, dropout=0.3)
        self.fc = nn.Linear(nh * 2, nclass)

    def forward(self, x):
        conv = self.cnn(x).squeeze(2).permute(2, 0, 1)  # (T, B, C)
        out, _ = self.rnn1(conv)
        out, _ = self.rnn2(out)
        return self.fc(out).permute(1, 0, 2)  # (B, T, classes)
