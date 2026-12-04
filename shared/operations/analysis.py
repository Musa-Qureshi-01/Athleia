"""Explainable candidate anomaly flags. No equipment-health certification."""

from statistics import linear_regression, median

MODEL_VERSION = "trailing-mad-v1"
MAX_BASELINE = 120
MIN_BASELINE = 12


def trend(hours: list[float], values: list[float]) -> float | None:
    if hours[-1] <= hours[0]:
        return None
    return linear_regression(hours, values).slope


def assess(values: list[float]) -> dict:
    baseline, last = values[:-1], values[-1]
    center = median(baseline)
    spread = median(abs(value - center) for value in baseline)
    score = min(abs(last - center) / (1.4826 * spread), 1e12) if spread else None
    return {
        "median": center,
        "mad": spread,
        "score": score,
        "change": last - center,
        "assessment": (
            "flat_baseline"
            if score is None
            else "anomaly"
            if score >= 3.5
            else "within_baseline"
        ),
    }
