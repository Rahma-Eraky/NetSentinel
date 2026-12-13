import numpy as np
from sklearn.ensemble import IsolationForest

from .features import FEATURES, RATIOS, WINDOW_SECONDS

MINIMUM_BASELINE = 30
QUANTILE = 0.99
RULE_LIMITS = {"ports": 15, "syn": 40, "hosts": 10, "dns_queries": 25, "icmp": 25}


class NotEnoughBaseline(ValueError):
    pass


def matrix(windows: list[dict], names: dict = FEATURES) -> np.ndarray:
    return np.array([[w["features"][n] if n in RATIOS else np.log1p(w["features"][n]) for n in names] for w in windows], dtype=float)


class Profile:
    def __init__(self, baseline: list[dict], seed: int = 0, names: dict = FEATURES, **forest):
        if len(baseline) < MINIMUM_BASELINE:
            raise NotEnoughBaseline(f"The baseline has {len(baseline)} activity windows. At least {MINIMUM_BASELINE} are needed; capture normal traffic for longer.")
        self.names = names
        values = matrix(baseline, names)
        self.median = np.median(values, axis=0)
        spread = 1.4826 * np.median(np.abs(values - self.median), axis=0)
        floor = np.array([0.1 if n in RATIOS else 0.5 for n in names])
        self.scale = np.maximum(spread, floor)
        self.raw_median = {n: float(np.median([w["features"][n] for w in baseline])) for n in names}
        self.forest = IsolationForest(random_state=seed, **{"n_estimators": 200, **forest}).fit(values)
        self.forest_threshold = float(np.quantile(self.forest_scores(values), QUANTILE))
        self.distance_threshold = float(np.quantile(self.distance_scores(values), QUANTILE))
        self.baseline_windows = len(baseline)

    def forest_scores(self, values: np.ndarray) -> np.ndarray:
        return -self.forest.score_samples(values)

    def distance_scores(self, values: np.ndarray) -> np.ndarray:
        return np.abs((values - self.median) / self.scale).max(axis=1)

    def flags(self, windows: list[dict]) -> dict[str, np.ndarray]:
        values = matrix(windows, self.names)
        return {
            "isolation_forest": self.forest_scores(values) > self.forest_threshold,
            "robust_distance": self.distance_scores(values) > self.distance_threshold,
            "fixed_rules": np.array([any(w["features"][n] >= limit for n, limit in RULE_LIMITS.items()) for w in windows]),
        }

    def differences(self, window: dict, count: int = 3) -> list[dict]:
        deviation = (matrix([window], self.names)[0] - self.median) / self.scale
        ranked = sorted(zip(self.names, deviation), key=lambda item: -abs(item[1]))[:count]
        return [
            {"feature": self.names[name], "value": window["features"][name], "usual": self.raw_median[name]}
            for name, amount in ranked
            if abs(amount) >= 1
        ]

    def score(self, windows: list[dict]) -> list[dict]:
        if not windows:
            return []
        forest = self.forest_scores(matrix(windows, self.names))
        flags = self.flags(windows)
        return [
            {
                "source": w["source"],
                "start": w["start"],
                "score": round(float(forest[i]), 4),
                "flagged": bool(flags["isolation_forest"][i]),
                "also": [name for name in ("robust_distance", "fixed_rules") if flags[name][i]],
                "differences": self.differences(w) if any(flag[i] for flag in flags.values()) else [],
            }
            for i, w in enumerate(windows)
        ]
