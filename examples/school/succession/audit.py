"""Independent scoring of the retained lessons. Standard library, Python 3.10+."""
import json
from collections import Counter
from pathlib import Path
import sys

if not __debug__:
    raise RuntimeError("Keep Python assertions enabled")
root = Path(sys.argv[1])
dataset = json.loads(Path(__file__).with_name("founders.json").read_text())
rows = json.loads((root / "handoffs.json").read_text())
summary = json.loads((root / "summary.json").read_text())
grid = dataset["grid"]
signals = sorted(set(range(256)) - set(grid))
assert len(rows) == 2304 == len({row["id"] for row in rows})


def classify(points):
    predictions = []
    for m in range(4):
        pairs = sorted((s, y) for code, s, y in points if code == m)
        predictions.append(bytes(min(pairs, key=lambda p: abs(p[0] - x))[1]
                                 if pairs else 0 for x in signals))
    return predictions


def observed(index, signal):
    # Reconstruct in forward order with the School v0 lamp law.
    lamp = 0
    for s in [51, 209 if index & 2 else 51, 209 if index & 1 else 51, None, signal]:
        if s is None:
            continue
        v = 255 - s if index >= 4 else s
        if v < 64:
            lamp = 0
        elif v > 191:
            lamp = 1
    return lamp


world = [bytes(observed(i, x) for x in signals) for i in range(8)]
founders = [classify([(m, x, int(y)) for m, curve in enumerate(f["curves"])
                      for x, y in zip(grid, curve, strict=True)]) for f in dataset["founders"]]
prior, revised, trials = {}, Counter(), Counter()
for row in rows:
    i = 2 * row["seed"] + row["seat"]
    key = row["mode"], i
    original = founders[i]
    inputs = dataset["founders"][i]["incoming"]
    lesson = row["taught"]
    predictions = classify(lesson)
    same = sum(sum(a == b for a, b in zip(p, q)) for p, q in zip(predictions, original))
    total = corrected = lost = 0
    for h, code in enumerate(inputs):
        for gold, pred, ref in zip(world[h], predictions[code], original[code]):
            total += pred == gold
            corrected += pred == gold != ref
            lost += pred != gold == ref
    assert [total, same, corrected, lost, len(set(predictions))] == [
        row[k] for k in ("good", "same", "corrected", "lost", "distinct")]
    if key in prior:
        assert prior[key]["depth"] + 1 == row["depth"]
        assert prior[key]["learnerId"] == row["teacherId"]
        revised[row["mode"]] += prior[key]["taught"] != lesson
        trials[row["mode"]] += 1
    else:
        assert row["depth"] == 1
    prior[key] = row
for mode, curve in summary["groups"].items():
    assert trials[mode] == 352
    final = [r for (m, i), r in prior.items() if m == mode]
    assert len(final) == 32 and all(r["depth"] == 12 for r in final)
    assert sum(r["good"] for r in final) == curve[-1]["correct"]
    print(mode, revised[mode], "of", trials[mode], "later lessons changed")
print("All", len(rows) * 1920, "forecast outcomes checked.")
