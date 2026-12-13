#!/usr/bin/env python3
import argparse
import hashlib
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from netsentinel.traffic.decode import read_capture
from netsentinel.traffic.evaluate import DETECTORS, evaluate, label_windows
from netsentinel.traffic.features import windows

NAMES = {"isolation_forest": "Isolation Forest", "robust_distance": "Distance from baseline", "fixed_rules": "Fixed limits"}


def main() -> int:
    parser = argparse.ArgumentParser(description="Measure the anomaly detectors on a labelled capture.")
    parser.add_argument("capture", type=Path)
    parser.add_argument("labels", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    content = args.capture.read_bytes()
    labels = json.loads(args.labels.read_text())
    packets, truncated = read_capture(content)
    all_windows = windows(packets)
    baseline_phase = [p for p in labels["phases"] if p["label"] == "baseline"]
    others = [p for p in labels["phases"] if p["label"] != "baseline"]
    baseline = [w for w, _ in label_windows(all_windows, baseline_phase, labels["actor"])]
    test = label_windows(all_windows, others, labels["actor"])
    result = evaluate(baseline, test)
    result["capture"] = {"sha256": hashlib.sha256(content).hexdigest(), "packets": len(packets), "truncated": truncated, "seed": labels["seed"]}
    args.output.mkdir(parents=True, exist_ok=True)
    (args.output / "results.json").write_text(json.dumps(result, indent=1))
    lines = [
        "# Anomaly detector evaluation", "",
        f"Capture SHA-256 `{result['capture']['sha256']}`, {len(packets)} packets. {result['baseline_windows']} baseline windows, "
        f"{result['test_windows']} test windows of which {result['normal_windows']} normal. Means over {result['seeds']} random seeds, ranges in brackets.", "",
        "| Detector | Precision | Recall | F1 | False positive rate |", "|---|---|---|---|---|",
    ]
    for name in DETECTORS:
        d = result["detectors"][name]
        cells = [f"{d[k]['mean']:.3f} ({d[k]['lowest']:.3f} to {d[k]['highest']:.3f})" for k in ("precision", "recall", "f1", "false_positive_rate")]
        lines.append(f"| {NAMES[name]} | " + " | ".join(cells) + " |")
    lines += ["", "Windows detected per kind of activity, seed 0:", "", "| Activity | Windows | " + " | ".join(NAMES.values()) + " |", "|---|---|" + "---|" * len(DETECTORS)]
    for kind, info in result["detectors"][DETECTORS[0]]["seed_0"]["by_kind"].items():
        hits = [str(result["detectors"][name]["seed_0"]["by_kind"][kind]["detected"]) for name in DETECTORS]
        lines.append(f"| {kind.replace('_', ' ')} | {info['windows']} | " + " | ".join(hits) + " |")
    (args.output / "results.md").write_text("\n".join(lines) + "\n")
    print("\n".join(lines))
    return 0


if __name__ == "__main__":
    sys.exit(main())
