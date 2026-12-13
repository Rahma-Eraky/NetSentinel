import statistics

from .anomaly import Profile
from .features import FEATURES, WINDOW_SECONDS

DETECTORS = ("isolation_forest", "robust_distance", "fixed_rules")


def label_windows(windows: list[dict], phases: list[dict], actor: str) -> list[tuple[dict, str]]:
    labelled = []
    for window in windows:
        if window["source"] != actor:
            continue
        middle = window["start"] + WINDOW_SECONDS / 2
        phase = next((p for p in phases if p["start"] <= middle < p["end"]), None)
        if phase:
            labelled.append((window, phase["label"]))
    return labelled


def label_overlapping(windows: list[dict], phases: list[dict], actor: str) -> list[tuple[dict, str]]:
    labelled = []
    for window in windows:
        if window["source"] != actor:
            continue
        touching = [p for p in phases if p["start"] < window["start"] + WINDOW_SECONDS and window["start"] < p["end"]]
        anomalous = [p for p in touching if not p["label"].startswith("normal")]
        if touching:
            labelled.append((window, (anomalous or touching)[0]["label"]))
    return labelled


def metrics(predicted: list[bool], labels: list[str]) -> dict:
    positive = [not label.startswith("normal") for label in labels]
    tp = sum(1 for p, t in zip(predicted, positive) if p and t)
    fp = sum(1 for p, t in zip(predicted, positive) if p and not t)
    fn = sum(1 for p, t in zip(predicted, positive) if not p and t)
    tn = sum(1 for p, t in zip(predicted, positive) if not p and not t)
    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    by_kind = {}
    for kind in sorted(set(labels) - {"normal"}):
        hits = [p for p, label in zip(predicted, labels) if label == kind]
        by_kind[kind] = {"windows": len(hits), "detected": sum(hits)}
    return {
        "true_positive": tp, "false_positive": fp, "false_negative": fn, "true_negative": tn,
        "precision": round(precision, 3), "recall": round(recall, 3),
        "f1": round(2 * precision * recall / (precision + recall), 3) if precision + recall else 0.0,
        "false_positive_rate": round(fp / (fp + tn), 3) if fp + tn else 0.0,
        "by_kind": by_kind,
    }


def episodes(predicted: list[bool], windows: list[dict], phases: list[dict]) -> dict:
    found: dict = {}
    for phase in phases:
        flags = [p for p, w in zip(predicted, windows) if phase["start"] <= w["start"] + WINDOW_SECONDS / 2 < phase["end"]]
        if not flags:
            continue
        entry = found.setdefault(phase["label"], {"episodes": 0, "with_alarm": 0})
        entry["episodes"] += 1
        entry["with_alarm"] += any(flags)
    return found


def evaluate(baseline: list[dict], phases: list[dict], labelled: list[tuple[dict, str]], seeds: range = range(10), names: dict = FEATURES, **forest) -> dict:
    windows, labels = [w for w, _ in labelled], [label for _, label in labelled]
    runs = []
    for seed in seeds:
        flags = {name: [bool(v) for v in values] for name, values in Profile(baseline, seed, names, **forest).flags(windows).items()}
        runs.append({name: {**metrics(flags[name], labels), "episodes": episodes(flags[name], windows, phases)} for name in DETECTORS})
    result = {"baseline_windows": len(baseline), "test_windows": len(windows), "normal_windows": sum(label.startswith("normal") for label in labels), "seeds": len(runs), "detectors": {}}
    for name in DETECTORS:
        first = runs[0][name]
        spread = {}
        for key in ("precision", "recall", "f1", "false_positive_rate"):
            values = [run[name][key] for run in runs]
            spread[key] = {"mean": round(statistics.mean(values), 3), "lowest": min(values), "highest": max(values)}
        counts = ("true_positive", "false_positive", "false_negative", "true_negative")
        per_seed = [{"seed": seed, **{k: run[name][k] for k in (*counts, "precision", "recall", "f1", "false_positive_rate")}} for seed, run in zip(seeds, runs)]
        result["detectors"][name] = {**spread, "seed_0": first, "per_seed": per_seed}
    return result
