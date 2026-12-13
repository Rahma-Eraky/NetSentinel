# Reading the results

Primary results are in `results.md`. The two after-the-fact checks below come from `scripts/sensitivity_analysis.py` (`posthoc.json`). The primary results are produced exactly as `PROTOCOL.md` describes. This page interprets them. Nothing was changed after the capture.

## What they show

- No detector raised a false alarm on 145 normal windows. Scripted normal traffic is very regular, so this is not an estimate of false alarms in real use.
- The Isolation Forest had the **lowest** recall, 0.19, against 0.25 for fixed limits and 0.52 for distance from the baseline median. On this data the model did not earn its place over the simplest statistical detector.
- The port scan and the DNS burst were caught by all three.
- The slow scan was seen only by the distance detector.
- No detector flagged any ping burst. Each window held 24 echo requests against a fixed limit of 25, the distance was 6.44 against a threshold of 6.59, and the forest score 0.57 against 0.625. All three were set in advance and have not been adjusted.
- The model is stable across seeds here: recall 0.173 to 0.192.

## Why the forest is behind

It flags only what scores above 99% of the baseline, and it isolates by random splits inside the range each feature took in training. A value beyond that range looks no more unusual than the largest value already seen. The distance detector grows without limit instead. This is a plausible explanation and was not tested separately.

## Labelling sensitivity, decided after seeing the results

The protocol labels a window by the phase containing its midpoint. That excluded windows at the edges of short episodes that did contain anomalous packets, including all the windows holding one of the three port scans. Labelling instead by any overlap gives:

Test windows: 216, normal: 150
| Detector | Precision | Recall | F1 | False positive rate |
|---|---|---|---|---|
| isolation forest | 1.000 | 0.242 | 0.390 | 0.000 |
| robust distance | 1.000 | 0.530 | 0.693 | 0.000 |
| fixed rules | 1.000 | 0.273 | 0.429 | 0.000 |

This is a secondary check. It was chosen after seeing the primary results and does not replace them.

## Capture-level rules

The traffic rules report one port scan per source and target, taken from the busiest minute, so several scans appear as one detection whose time span also covers normal traffic. The long DNS name rule reports no time.

## What cannot be concluded

One target, one sensor, one session, scripted normal traffic, anomalies chosen by the person who chose the features, and correlated windows. These numbers do not predict performance on another network.

## A defect found in the features, not corrected

The features were meant to describe hosts that start conversations. The target renews its DHCP lease with a few outgoing packets, which qualifies it, and then **all** its packets, mostly server replies, are cut into windows too. Of the 280 baseline windows 140 are the target's. Test scoring is unaffected in which windows are counted (only the sensor is labelled), but every detector learned its idea of normal from a mixture.

Fitting on the sensor's baseline windows only gives:

Baseline windows: 140
| Detector | Precision | Recall | F1 | False positive rate |
|---|---|---|---|---|
| isolation forest | 1.000 | 0.423 | 0.595 | 0.000 |
| robust distance | 1.000 | 0.519 | 0.684 | 0.000 |
| fixed rules | 1.000 | 0.250 | 0.400 | 0.000 |

This was computed after seeing the results, to size the problem. The application and the primary results still use the committed features. Correcting them and measuring again needs a new capture, so that the correction is not judged on the data that revealed it.

The capture and the application agree: imported through the API, the model flags the same 10 labelled windows as the offline evaluation (`app-import.txt`).
