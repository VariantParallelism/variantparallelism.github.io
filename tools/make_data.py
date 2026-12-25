"""Write assets/data.js from the results of the main repository.

    python tools/make_data.py ../variant-parallelism/results
"""
import json
import sys
from pathlib import Path

RUNS = [("CIFAR-10", "cifar10"), ("CIFAR-100", "cifar100"), ("Food-101", "food101"),
        ("ImageNet", "imagenet-2023"), ("SVHN", "svhn"), ("Fashion-MNIST", "fashion_mnist"),
        ("MNIST", "mnist")]
STRATEGIES = ["filter", "crop", "imbalance"]
root = Path(sys.argv[1])


def load(name):
    return json.loads((root / name).read_text())


def r(x, digits=2):
    return None if x is None else round(x, digits)


vp = {}
for title, run in RUNS:
    d = load(f"vp-{run}/report.json")
    base = d.get("baseline")
    vp[title] = {
        "variants": list(d["single"]),
        "subsets": {k: r(v) for k, v in d["subsets"].items()},
        "combined": r(d["k_sweep"]["2"]["top1"]),
        "paper": d["k_sweep"]["2"]["paper_top1"],
        "baseline": base and r(base["top1"]),
        "baselinePaper": base and base["paper_top1"],
    }
vip = {}
for title, run in RUNS[:2]:
    d = load(f"vip-{run}/report.json")
    first = d["ensembles"]["filter"]["paper_B_E_T"]
    vip[title] = {"teacher": [r(d["teacher"]), first[2]], **{
        s: [r(d["ensembles"][s]["ensemble"]), d["ensembles"][s]["paper_B_E_T"][1]]
        for s in STRATEGIES}}
faults = [{"phase": f["phase"], "answers": f["answers"], "top1": r(f["top1"], 1),
           "p50": r(f["p50_ms"], 1), "unanswered": f["unanswered"]}
          for f in load("faults-imagenet.json")]
out = Path(__file__).parent.parent / "assets" / "data.js"
body = json.dumps({"vp": vp, "vip": vip, "faults": faults}, separators=(",", ":"))
out.write_text(f"// Written by tools/make_data.py from variant-parallelism/results.\nconst DATA = {body};\n")
print(out)
