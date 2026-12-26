"""Write assets/data.js, the tables in index.html, llms.txt and sitemap.xml from the results of the main
repository. The tables are plain HTML, because many crawlers do not run JavaScript.

    python tools/make_data.py ../variant-parallelism/results
"""
import datetime
import hashlib
import json
import re
import sys
from pathlib import Path

RUNS = [("CIFAR-10", "cifar10"), ("CIFAR-100", "cifar100"), ("Food-101", "food101"),
        ("ImageNet", "imagenet-2023"), ("SVHN", "svhn"), ("Fashion-MNIST", "fashion_mnist"),
        ("MNIST", "mnist")]
STRATEGIES = ["filter", "crop", "imbalance"]
KERAS = 71.3   # MobileNetV2 on ImageNet, not measured by us: https://keras.io/api/applications/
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
        "baseline": r(base["top1"]) if base else KERAS,
        "published": not base,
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
macs = {m["name"]: m["macs"] for m in load("model-sizes.json")["vp"]}
ms = {v["name"]: v["median_ms"] for f in ("bench-food101.json", "bench-food101-baseline.json")
      for v in load(f)["variants"]}
speed = {v: r(ms["mobilenetv2"] / t, 1) for v, t in ms.items()}
work = {v: r(macs["mobilenetv2"] / m, 1) for v, m in macs.items()}
sweep = {k: [r(v["top1"]), v["bytes_per_node"]]
         for k, v in load("vp-food101/report.json")["k_sweep"].items() if int(k) < 101}
# Output of three variants for one test image, from the exported models.
example = json.loads((Path(__file__).parent / "example.json").read_text())
out = Path(__file__).parent.parent / "assets" / "data.js"
body = json.dumps({"vp": vp, "vip": vip, "faults": faults, "speed": speed, "work": work,
                   "sweep": sweep, "example": example}, separators=(",", ":"))
out.write_text(f"// Written by tools/make_data.py from variant-parallelism/results.\nconst DATA = {body};\n")
print(out)

def title_case(phase):
    text = phase[0].upper() + phase[1:].replace("nodes", "devices")
    return re.sub(r"[Vv]im(\d)", r"Vim\1", text)


TABLES = {
    "t-vp": [[d, len(v["variants"]), f"{v['combined']:.1f}", f"{v['baseline']:.1f}"]
             for d, v in vp.items()],
    "t-vip": [[d, *(f"{v[s][0]:.1f}" for s in ("teacher", *STRATEGIES))] for d, v in vip.items()],
    "t-faults": [[title_case(f["phase"]), f"{f['answers']:g}", f"{f['top1']:.1f} %", f"{f['p50']:.1f} ms"]
                 for f in faults],
}
site = out.parent.parent
page = (site / "index.html").read_text()
markdown = {}
for name, rows in TABLES.items():
    pattern = rf'(<table id="{name}"><thead>)(.*?)(</thead><tbody>)(.*?)(</tbody>)'
    head = re.findall(r"<th>(.*?)</th>", re.search(pattern, page, re.DOTALL)[2])
    cells = "".join("<tr>" + "".join(f"<td>{c}</td>" for c in row) + "</tr>" for row in rows)
    page = re.sub(pattern, lambda m, c=cells: m[1] + m[2] + m[3] + c + m[5], page, flags=re.DOTALL)
    markdown[name] = "\n".join("| " + " | ".join(map(str, row)) + " |"
                               for row in [head, ["---"] * len(head), *rows])
# A version in the links, so that browsers do not combine a new page with old files from their cache.
for name in ("style.css", "data.js", "main.js"):
    digest = hashlib.sha256((site / "assets" / name).read_bytes()).hexdigest()[:8]
    page = re.sub(rf'"assets/{re.escape(name)}[^"]*"', f'"assets/{name}?v={digest}"', page)
(site / "index.html").write_text(page)
llms = (Path(__file__).parent / "llms.template.txt").read_text()
for name, table in markdown.items():
    llms = llms.replace("{" + name + "}", table)
llms = llms.replace("{speed}", ", ".join(f"{v.upper()} {x:.1f}" for v, x in speed.items()
                                          if v != "mobilenetv2"))
(site / "llms.txt").write_text(llms)
(site / "sitemap.xml").write_text(f"""<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://variantparallelism.github.io/</loc><lastmod>{datetime.date.today()}</lastmod></url>
</urlset>
""")
