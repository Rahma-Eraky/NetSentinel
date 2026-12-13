# Holdout result

Tables: `holdout.md`. Method, fixed in commit `2eacc98` before the capture: `PROTOCOL.md`.

## Run

One capture on 2026-12-13, 36 minutes, sensor to 192.168.56.102 only, Kali powered off. Tracing was off before and after (`capture-run.log`), isolation is in `isolation.txt`. Host memory stayed above 7.4 GB free and load under 0.4 (`resources.log`). A first attempt stopped at import because it used the system Python without Scapy; tracing had not been enabled, no traffic was sent and no data exists from it. Nothing was tuned, rerun or relabelled after scoring.

## Result on the primary labelling, means over 10 seeds

F1 / false positive rate.

| Detector | Original features | Revised features (E) |
|---|---|---|
| Isolation Forest | 0.29 / 0.09 | 0.35 / 0.02 |
| Distance from baseline | 0.77 / 0.00 | 0.70 / 0.00 |
| Fixed limits | 0.56 / 0.00 | 0.56 / 0.00 |

## Against the protocol's criteria

- **Improvement of the forest: met.** F1 rose and the false positive rate fell. Seed by seed, false alarms were lower in 10 of 10 and F1 higher in 8 of 10.
- **The gain is in false alarms, not detection.** Recall was 0.20 and 0.22, with overlapping ranges (0.15 to 0.23, 0.12 to 0.26).
- **Machine learning better than the simpler detectors: not met.** The forest ranked last with either feature set.

## Decision: the application keeps the original features

The three detectors share one feature set. Revised features lowered the distance detector, the strongest one, from F1 0.77 to 0.70: it no longer caught the connection bursts (4 of 4 before) or the service probe (2 of 2 before). The protocol's criterion covered only the forest, so this decision goes beyond it and was made after seeing the results. It is a choice not to adopt, not a tuned alternative. `features_v2.py` stays as the recorded experiment.

## The sensor-only arm

The original features with a baseline of the sensor's windows only gave the forest F1 0.45 and false positive rate 0.04, its best figure here, with recall from 0.24 to 0.41 across seeds. It is still below both simpler detectors, lowers the distance detector to 0.71, and was included to test an observation, not as a candidate. Adopting it now would be choosing on the test data.

## What changed from the first experiment

The forest raised no false alarms on the first capture. On this one it flagged 9% of normal windows on average (3% to 15% by seed), including busy legitimate traffic. The first capture's zero should not be quoted on its own. The distance detector and fixed limits raised none on either.

## Still missed

With the features in use, the forest and fixed limits caught no slow scan in either variant; the distance detector caught about half. Ping bursts at the first experiment's rate went almost entirely unnoticed.

## Limits

One lab, one target, one sensor, two rounds, and the same author for attacks and features. Windows within an episode are correlated, so the counts overstate how much independent evidence there is. Seeds vary only the forest, not the traffic. These figures do not predict performance on a real network.
