# Demonstration guide

About ten minutes. Part A needs no virtual machine and cannot fail because of the lab. Part B uses real results already stored on this computer. Part C is optional and live.

## Before the day

```bash
cd NetSentinel/frontend && npm run build && cd .. && ./scripts/start.sh
```

Open the printed link. Check that Demo shows a chart under Network, and that Live, Traffic lists "Lab baseline" and "Lab test". Those two are in `data/`, which Git does not track, so they exist only on the machine that captured them. Keep a copy of `data/`.

## Part A: demo workspace, nothing is sent

| Step | Do | Say |
|---|---|---|
| 1 | Live, Add scope, `8.8.8.0/24` | It is refused and logged. Scope is enforced by code |
| 2 | Demo, Network, then Scan 1 from the scan history menu at the top right | Solid means observed, dashed means inferred, hatched means unknown |
| 3 | Discovery methods | `.41` answered ARP only. Silence on ICMP is not absence |
| 4 | Findings, `vsftpd` | Severity is CVSS. Priority also weighs evidence. A version match is not proof |
| 5 | Scan 2, Changes, then Compare 1 with 3 | New device, opened port, reduced exposure. Apache CVEs are "not rechecked" because hiding a version fixes nothing |

## Part B: real lab results

| Step | Do | Say |
|---|---|---|
| 6 | Live, Network, Scan 3 from the scan history menu, click the device to open its panel. Live opens on Scan 5, which found nothing, so pick Scan 3 first | A real scan of Metasploitable2. 23 ports, identical to a separate Nmap run |
| 7 | Findings, `CVE` on PostgreSQL | Graded Possible because Nmap could only narrow the version to a range |
| 7b | Findings, OpenVAS comparison. Click "Reported by both" under the circles | A genuine Greenbone report agrees on one CVE, the vsftpd backdoor. The tools test different things, and the export was filtered |
| 8 | Reports, raw scanner output | The exact XML and its hash, so the result can be checked |
| 9 | Scan 5, Changes | The VM was stopped. The device is "not observed", never "removed" |
| 10 | Traffic, Lab test, Detections | Rules state their threshold: 300 ports, 750 long DNS names, exactly what was sent |
| 10b | Live, Traffic, Lab test, press Replay | This is the recorded capture played back from its own timestamps, not live monitoring |
| 11 | Traffic, Unusual activity, baseline "Lab baseline", open "Model evaluation" at the bottom. "Second capture" is already selected | A simple distance measure beat the model twice. A fix that helped the model hurt the distance detector, so it was not adopted |

Scan numbers are those of the validation run on 2026-12-13.

If you open Compare in Live, it shows scans 2 and 3 with five introduced MySQL findings. The target did not change: NetSentinel's MySQL lookup was fixed between those two scans. Say so.

## Part C: optional live scan

```bash
python3 scripts/check_lab.py Metasploitable2
VBoxManage startvm Metasploitable2 --type headless
```

The VM was left in a saved state, so it resumes. Wait for it to answer, then in Live choose the `192.168.56.102/32` scope, New scan, Standard. Allow two minutes. If anything fails, go back to Part B; nothing in the argument depends on a live scan.

## Questions to expect

| Question | Answer |
|---|---|
| Is this just an Nmap wrapper? | Nmap supplies port data. Scope policy, three-method discovery, the certainty model, graded matching, change detection, traffic analysis and risk ranking are NetSentinel's |
| Why not draw switches? | Nothing observed them |
| Why can't you confirm a CVE? | Confirming needs exploitation or an authenticated check, and the tool does neither |
| Does the AI work? | Weakly. It caught about a fifth of anomalous windows, and raised 9% false alarms on the second capture. Both simpler detectors did better, so all three are shown |
| Why not tune it until it looks better? | Each protocol was committed before its capture, and candidates were chosen on older data. Tuning on test data would make the numbers meaningless |
| Where does it fail? | `KNOWN_LIMITATIONS.md` |
