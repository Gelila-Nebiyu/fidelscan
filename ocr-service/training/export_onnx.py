"""Export a trained recognizer checkpoint to ONNX with 8-bit weights (about 4x smaller).

    python training/export_onnx.py training/finetuned.pth models/recognizer.onnx

Each large weight matrix is stored as int8 with one scale per output channel and expanded back to
float at load time, so the file shrinks and accuracy is unchanged to within rounding.
"""
import sys
from pathlib import Path

import numpy as np
import onnx
import torch
from onnx import helper, numpy_helper

from crnn import CRNN


def quantize_weights(model: onnx.ModelProto) -> None:
    g = model.graph
    keep, added, dequant = [], [], []
    for t in g.initializer:
        w = numpy_helper.to_array(t)
        if w.dtype != np.float32 or w.ndim < 2 or w.size <= 2048:
            keep.append(t)
            continue
        axis = 1 if w.ndim == 3 else 0
        reduce = tuple(i for i in range(w.ndim) if i != axis)
        scale = np.abs(w).max(axis=reduce) / 127
        scale[scale == 0] = 1
        shape = [1] * w.ndim
        shape[axis] = -1
        q = np.clip(np.round(w / scale.reshape(shape)), -127, 127).astype(np.int8)
        added += [numpy_helper.from_array(q, t.name + "_q"),
                  numpy_helper.from_array(scale.astype(np.float32), t.name + "_s"),
                  numpy_helper.from_array(np.zeros(len(scale), np.int8), t.name + "_z")]
        dequant.append(helper.make_node("DequantizeLinear", [t.name + "_q", t.name + "_s", t.name + "_z"], [t.name], axis=axis))
    kept = {t.name for t in keep}
    inputs = [i for i in g.input if i.name in kept or i.name not in {t.name for t in g.initializer}]
    del g.input[:]
    g.input.extend(inputs)
    del g.initializer[:]
    g.initializer.extend(keep + added)
    nodes = list(g.node)
    del g.node[:]
    g.node.extend(dequant + nodes)


if __name__ == "__main__":
    checkpoint, out = Path(sys.argv[1]), Path(sys.argv[2])
    model = CRNN()
    model.load_state_dict(torch.load(checkpoint, map_location="cpu", weights_only=True))
    model.eval()
    tmp = out.with_suffix(".fp32.onnx")
    torch.onnx.export(model, (torch.zeros(1, 1, 32, 128),), str(tmp), input_names=["x"], output_names=["y"],
                      dynamic_axes={"x": {3: "w"}, "y": {1: "t"}}, dynamo=False, opset_version=17)
    proto = onnx.load(str(tmp))
    quantize_weights(proto)
    onnx.save(proto, str(out))
    tmp.unlink()
    print(f"wrote {out} ({out.stat().st_size / 1e6:.1f} MB)")
