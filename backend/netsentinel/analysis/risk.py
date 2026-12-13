GRADE_FACTORS = {"confirmed": 1.0, "version_match": 0.8, "possible": 0.55}
GRADE_LABELS = {"confirmed": "Confirmed", "version_match": "Version match", "possible": "Possible"}
KEV_BONUS = 1.5
IMPORTANCE_ADJUSTMENT = {1: -1.0, 2: 0.0, 3: 1.0}


def band(score: float | None) -> str:
    if score is None:
        return "unassessed"
    if score >= 9:
        return "critical"
    if score >= 7:
        return "high"
    if score >= 4:
        return "medium"
    return "low" if score > 0 else "none"


def score(base: float | None, base_label: str, grade: str, kev: bool, importance: int) -> tuple[float | None, list[dict]]:
    if base is None:
        return None, [{"factor": "No published score", "effect": "Unassessed, not treated as zero"}]
    factor = GRADE_FACTORS[grade]
    value = base * factor
    parts = [
        {"factor": base_label, "effect": f"{base:.1f}"},
        {"factor": f"Evidence grade: {GRADE_LABELS[grade]}", "effect": f"x {factor:.2f}"},
    ]
    if kev:
        value += KEV_BONUS
        parts.append({"factor": "Listed by CISA as exploited in the wild", "effect": f"+ {KEV_BONUS:.1f}"})
    adjustment = IMPORTANCE_ADJUSTMENT.get(importance, 0.0)
    if adjustment:
        value += adjustment
        parts.append({"factor": "Asset importance set by analyst", "effect": f"{adjustment:+.1f}"})
    return round(min(max(value, 0.0), 10.0), 1), parts
