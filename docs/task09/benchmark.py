"""Run a controlled C-MAPSS FD001 experiment using a local ZIP archive."""

from argparse import ArgumentParser
from hashlib import sha256
import json
from pathlib import Path
from statistics import median
from zipfile import ZipFile

import numpy as np

from shared.operations.analysis import MAX_BASELINE, MIN_BASELINE, assess


def read_trajectories(archive, member):
    with archive.open(member) as stream:
        rows = np.loadtxt(stream)
    return [rows[rows[:, 0] == unit] for unit in np.unique(rows[:, 0])]


def evaluate_flags(trajectories, detector):
    tp = fp = fn = tn = 0
    lead_times = []
    for trajectory in trajectories:
        predicted = np.asarray(detector(trajectory))
        remaining = np.arange(len(trajectory) - 1, -1, -1)[MIN_BASELINE:]
        positive = remaining < 20
        tp += int(np.sum(predicted & positive))
        fp += int(np.sum(predicted & ~positive))
        fn += int(np.sum(~predicted & positive))
        tn += int(np.sum(~predicted & ~positive))
        if (predicted & positive).any():
            lead_times.append(int(max(remaining[predicted & positive])))
    return {
        "precision": tp / (tp + fp) if tp + fp else None,
        "recall": tp / (tp + fn),
        "false_alarm_rate": fp / (fp + tn),
        "median_lead_cycles_among_detected": median(lead_times) if lead_times else None,
        "detected_engines": len(lead_times),
        "counts": {"tp": tp, "fp": fp, "fn": fn, "tn": tn},
    }


def window_features(trajectory, stop):
    return np.r_[
        trajectory[stop - 1, 1], trajectory[max(0, stop - 10) : stop, 5:].mean(axis=0)
    ]


def error(target, predictions):
    residuals = predictions - target
    return {
        "mae_cycles": float(np.abs(residuals).mean()),
        "rmse_cycles": float(np.sqrt((residuals**2).mean())),
    }


def run(path):
    with ZipFile(path) as archive:
        train = read_trajectories(archive, "train_FD001.txt")
        test = read_trajectories(archive, "test_FD001.txt")
        with archive.open("RUL_FD001.txt") as stream:
            target = np.loadtxt(stream)
    # Evaluate degradation detection on full trajectories withheld by engine.
    training, held_out = train[:80], train[80:]
    sensor7 = 11
    healthy = np.concatenate([rows[:40, sensor7] for rows in training])
    lower, upper = np.quantile(healthy, [0.01, 0.99])

    def baseline(trajectory):
        values = trajectory[:, sensor7].tolist()
        return [
            assess(values[max(0, i - MAX_BASELINE) : i + 1])["assessment"] == "anomaly"
            for i in range(MIN_BASELINE, len(values))
        ]

    def fixed_limits(trajectory):
        values = trajectory[MIN_BASELINE:, sensor7]
        return (values < lower) | (values > upper)

    x, y = [], []
    for engine in train:
        for step in range(10, len(engine) + 1, 2):
            x.append(window_features(engine, step))
            y.append(len(engine) - step)
    train_features = np.asarray(x)
    center = train_features.mean(axis=0)
    scale = train_features.std(axis=0)
    scale[scale < 1e-9] = 1
    scaled = (train_features - center) / scale
    # Solve ridge regression using an augmented least-squares system.
    reg = np.eye(scaled.shape[1] + 1)
    reg[0, 0] = 0
    coefficients = np.linalg.lstsq(
        np.vstack((np.c_[np.ones(len(x)), scaled], reg)),
        np.r_[y, np.zeros(len(reg))],
        rcond=None,
    )[0]
    features = np.asarray([window_features(engine, len(engine)) for engine in test])
    predictions = np.maximum(
        0, np.c_[np.ones(len(test)), (features - center) / scale] @ coefficients
    )
    survival_baseline = [
        max(0, median(map(len, train)) - engine[-1, 1]) for engine in test
    ]
    return {
        "dataset": "NASA C-MAPSS FD001 simulator",
        "archive_sha256": sha256(path.read_bytes()).hexdigest(),
        "numpy": np.__version__,
        "degradation_detection_proxy": {
            "definition": "last 20 cycles on 20 held-out run-to-failure training engines",
            "feature": "sensor 7",
            "trailing_mad": evaluate_flags(held_out, baseline),
            "trained_percentile_limits": evaluate_flags(held_out, fixed_limits),
        },
        "rul_offline_only": {
            "test_engines": len(test),
            "lifetime_median": error(target, np.asarray(survival_baseline)),
            "ridge_regression": error(target, predictions),
        },
    }


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    print(json.dumps(run(parser.parse_args().archive), indent=2))
