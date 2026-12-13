#!/usr/bin/env python3
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from netsentinel.traffic.decode import read_capture
from netsentinel.traffic.evaluate import DETECTORS, evaluate, label_windows
from netsentinel.traffic.features import WINDOW_SECONDS, windows


def overlap_labels(all_windows: list, phases: list, actor: str) -> list:
    labelled = []
    for window in all_windows:
        if window["source"] != actor:
            continue
        touching = [p for p in phases if p["start"] < window["start"] + WINDOW_SECONDS and window["start"] < p["end"]]
        anomalous = [p for p in touching if p["label"] != "normal"]
        if touching:
            labelled.append((window, (anomalous or touching)[0]["label"]))
    return labelled


def seed_zero(result: dict) -> dict:
    keys = ("precision", "recall", "f1", "false_positive_rate")
    return {
        "baseline_windows": result["baseline_windows"], "test_windows": result["test_windows"], "normal_windows": result["normal_windows"],
        "detectors": {name: {k: result["detectors"][name]["seed_0"][k] for k in keys} for name in DETECTORS},
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Checks decided after the primary results were seen. They do not replace them.")
    parser.add_argument("baseline", type=Path)
    parser.add_argument("test", type=Path)
    parser.add_argument("labels", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    labels = json.loads(args.labels.read_text())
    phases = [p for p in labels["phases"] if p["label"] != "baseline"]
    baseline = windows(read_capture(args.baseline.read_bytes())[0])
    test = windows(read_capture(args.test.read_bytes())[0])
    own = [w for w in baseline if w["source"] == labels["actor"]]
    checks = {
        "overlap_labelling": seed_zero(evaluate(baseline, phases, overlap_labels(test, phases, labels["actor"]))),
        "sensor_only_baseline": seed_zero(evaluate(own, phases, label_windows(test, phases, labels["actor"]))),
    }
    args.output.write_text(json.dumps(checks, indent=1))
    for title, check in checks.items():
        print(f"\n{title.replace('_', ' ')}: {check['baseline_windows']} baseline, {check['test_windows']} test windows")
        print("| Detector | Precision | Recall | F1 | False positive rate |\n|---|---|---|---|---|")
        for name, m in check["detectors"].items():
            print(f"| {name.replace('_', ' ')} | {m['precision']:.3f} | {m['recall']:.3f} | {m['f1']:.3f} | {m['false_positive_rate']:.3f} |")
    return 0


if __name__ == "__main__":
    sys.exit(main())
