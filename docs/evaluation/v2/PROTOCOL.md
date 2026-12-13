# Holdout protocol for the improved features

Written and committed before the holdout capture exists. Nothing listed here changes after it is taken.

## Why a second experiment

The first evaluation (`../PROTOCOL.md`, `../results.md`) is the baseline experiment and stays as it is. Inspecting its data showed that hosts answering requests were windowed like clients, and that a few windows holding only network upkeep distorted the small baseline. `DEVELOPMENT.md` records how candidate E was chosen on that data. That data cannot also test it.

## Arms, frozen

| Arm | Windows | Baseline |
|---|---|---|
| Original | `traffic/features.py` | every window of the baseline capture |
| Improved (candidate E) | `traffic/features_v2.py`: only traffic a host initiated; windows holding only ARP or DHCP to fewer than three addresses are dropped; same ten features | every window of the baseline capture |
| Original features, sensor-only baseline | `traffic/features.py` | the sensor's windows only |

The third arm tests the after-the-fact observation from the first experiment. All three run the same detectors with the same settings as before: Isolation Forest (200 trees, 99th percentile), distance from baseline (99th percentile), fixed limits.

## Capture

`scripts/run_lab_capture.py 192.168.56.102 --folder data/lab-holdout --holdout --seed 23 --rounds 2 --gap-seconds 30`, a 12-minute baseline followed by two rounds, about 40 minutes in all. One sensor, one target, VirtualBox adapter trace, restored afterwards. Kali stays off.

The baseline is scripted as before. Each test round contains, in random order with normal traffic between:

| Label | Traffic | Bound |
|---|---|---|
| port scan, slow scan, connection burst, DNS burst, ping burst | as in the first experiment | as before |
| port scan variant | 150 ports | 40 packets/s |
| slow scan variant | 25 ports | one probe per 2 s |
| service probe | 150 connections across ports 21, 22, 23, 25, 80; no login | 20/s |
| DNS burst variant | 200 names with 30-character labels | about 14/s |
| ping burst variant | 200 echo requests | 10/s |
| normal busy | page loads of 10 to 25 requests with lookups; legitimate, **not** anomalous | about 10/s |

The variants and the busy traffic never appeared in development data.

## Measures

As before: confusion matrix, precision, recall, F1, false positive rate, windows flagged per activity, seeds 0 to 9. Primary labelling is by window midpoint; labelling by any overlap is reported beside it, decided here in advance.

## What would count as an improvement

The improved arm has a higher Isolation Forest F1 than the original arm on the primary labelling, without a higher false positive rate. Anything else is reported as no improvement. Machine learning is called better than the simpler detectors only if the forest's F1 exceeds both of theirs.

## Known from development, before the test

Development data shows no reliable gain for candidate E: its Isolation Forest recall ranges widely across random seeds (see `DEVELOPMENT.md`). The expectation is that it may well not improve on the original.

## Limits

Same lab, same machine, same author of attacks and features. This tests generalisation to a new session and to variants, not to another network. Windows within an episode are correlated.
