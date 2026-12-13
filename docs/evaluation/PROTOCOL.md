# Anomaly evaluation protocol

Written and committed before the capture was taken. Results are reported whatever they are. Features, thresholds and limits are not changed after seeing test data.

## Question

On this lab, how well does an Isolation Forest fitted on normal traffic separate anomalous five-second windows from normal ones, compared with two simpler detectors?

## Setting

One sensor (192.168.56.1) and one authorised target, Metasploitable2 (192.168.56.102), on the host-only network. Frames are recorded by VirtualBox's adapter trace on the target. Kali stays powered off.

## Ground truth

Labels come from the generator, `scripts/lab_traffic.py` (seed 7), which records the wall-clock start and end of everything it does. Labels do not depend on any detector.

| Label | What is sent | Rate bound |
|---|---|---|
| baseline, normal | HTTP GET, DNS A queries, SSH banner exchange, FTP SYST without login, SMTP EHLO, ping, at random intervals | about one action every 1.8 s |
| port scan | `nmap -sT`, 300 ports | 100 packets/s |
| slow scan | `nmap -sT`, 40 ports | one probe per second |
| connection burst | 250 HTTP requests | at most 50/s |
| DNS burst | 250 queries for random 48-character names | at most 25/s |
| ping burst | 120 echo requests | 5/s |

No exploitation, credential guessing or denial of service. A six-second silence separates an anomalous phase from its neighbours, longer than one window, so no window mixes two labels.

The capture clock is aligned to the label clock with marker datagrams sent before and after the run. Markers are removed.

## Split

- `baseline.pcap`: the first 12 minutes. Used only to fit detectors and set their thresholds.
- `test.pcap`: everything after it. Three rounds, each running the five anomalous activities in random order with 45 s of normal traffic between them. Used only for scoring.

The two files share no packet and no window.

A test window is labelled by the phase containing its midpoint. Only windows of the sensor are labelled. Windows in the silences are excluded.

## Detectors, fixed in advance

| Detector | Definition |
|---|---|
| Isolation Forest | scikit-learn, 200 trees, ten features, counts log-transformed; flags above the 99th percentile of baseline scores |
| Distance from baseline | largest robust z-score from the baseline median; same percentile |
| Fixed limits | 15 destination ports, 40 connection attempts, 10 addresses, 25 DNS questions or 25 echo requests in one window |

The code is `backend/netsentinel/traffic/` as of the commit that adds this file.

## Measures

Precision, recall, F1, false positive rate and confusion matrices per window; windows and episodes detected per activity; Isolation Forest over seeds 0 to 9. Capture-level traffic rules are listed separately.

## Known limits, before any result

- One target, one client, one operating session. Nothing here shows how the detectors behave on another network.
- Normal traffic is scripted, so it is more regular than real use.
- The anomalies are chosen by the same person who designed the features.
- Windows from one episode are not independent, so the window counts overstate the amount of evidence.
