export type Space = "live" | "demo";
export type Level = "critical" | "high" | "medium" | "low" | "unassessed" | "none" | "unknown";
export type Grade = "confirmed" | "version_match" | "possible";

export interface Scope {
  id: number;
  name: string;
  cidr: string;
  interface: string;
  authorization_note: string;
  created_at: string;
}

export interface Scan {
  id: number;
  scope_id: number;
  profile: string;
  status: "queued" | "running" | "completed" | "failed" | "cancelled";
  phase: string;
  progress: number;
  targets: number;
  privileged: boolean;
  error: string | null;
  warnings: string[];
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  duration_seconds: number | null;
  host_count: number;
  finding_count: number;
  change_count: number;
}

export interface Port {
  protocol: string;
  port: number;
  state: string;
  reason: string;
  service: string | null;
  product: string | null;
  version: string | null;
  extra_info: string | null;
  confidence: number | null;
  cpes: string[];
  scripts: { id: string; output: string }[];
}

export interface Probe {
  responded: boolean;
  ttl?: number;
  rtt_ms?: number;
  port?: number;
  reply?: string;
  state?: string;
  mac?: string;
}

export interface Host {
  asset_id: number;
  ip: string;
  mac: string | null;
  vendor: string | null;
  hostname: string | null;
  label: string | null;
  importance: number;
  methods: Record<string, Probe>;
  enumerated: boolean;
  scanned_ports: Record<string, unknown>;
  os_matches: { name: string; accuracy: number }[];
  role: { role: string; certainty: "observed" | "inferred" | "unknown"; basis: string };
  open_ports: string[];
  services: string[];
  ports: Port[];
  risk: { level: Level; score: number | null; findings: number; unassessed: number };
  first_seen: string;
  last_seen: string;
}

export interface Finding {
  id: number;
  asset_id: number;
  ip: string;
  key: string;
  kind: "cve" | "exposure";
  grade: Grade;
  title: string;
  port: number | null;
  protocol: string | null;
  cve_id: string | null;
  description: string;
  why: string;
  remediation: string;
  cvss: number | null;
  cvss_source: string | null;
  cvss_vector: string | null;
  severity: Level;
  kev: boolean;
  score: number | null;
  score_parts: { factor: string; effect: string }[];
  references: string[];
  cia: string[];
  evidence: { source: string; detail: string }[];
}

export interface Coverage {
  enabled: boolean;
  queried: { where: string; cpe: string; fetched_at: string; stale: boolean }[];
  unmatched: { where: string; software: string; reason: string }[];
  failed: { where: string; software: string; reason: string }[];
}

export interface ScanDetail {
  scan: Scan;
  scope: Scope;
  sensor: { ip?: string; mac?: string; interface?: string; gateway?: string | null; scenario?: { title: string; lesson: string } };
  coverage: Coverage;
  commands: { tool: string; argv: string[] }[];
  outputs: { ip: string; sha256: string; size: number }[];
  hosts: Host[];
  findings: Finding[];
}

export interface ChangeEvent {
  id: number;
  scan_id: number;
  previous_scan_id: number | null;
  asset_id: number | null;
  ip: string | null;
  kind: string;
  level: "alert" | "notice" | "info";
  title: string;
  detail: Record<string, string | number | null>;
  acknowledged: boolean;
  created_at: string;
}

export interface Exposure {
  hosts: number;
  enumerated: number;
  open_ports: number;
  findings: number;
  severities: Record<string, number>;
}

export interface Comparison {
  before: Scan & { exposure: Exposure };
  after: Scan & { exposure: Exposure };
  resolved: Finding[];
  unverified: Finding[];
  introduced: Finding[];
  persisting: Finding[];
  ports_opened: { ip: string; port: string }[];
  ports_closed: { ip: string; port: string }[];
  hosts_added: string[];
  hosts_not_observed: string[];
}

export interface Status {
  nmap: boolean;
  helper: { available: boolean; reason: string };
  nvd_api_key: boolean;
  min_prefix: number;
  interfaces: { name: string; present: boolean; up: boolean; addresses: string[] }[];
  profiles: { key: string; name: string; summary: string; privileged: boolean }[];
  active_scan: number | null;
}

export interface AuditEntry {
  id: number;
  at: string;
  action: string;
  target: string;
  outcome: string;
  detail: Record<string, unknown>;
}

export interface Observation {
  scan_id: number;
  at: string;
  ip: string;
  enumerated: boolean;
  methods: string[];
  open_ports: string[];
}

export interface Preflight {
  ready: boolean;
  checks: { name: string; passed: boolean; detail: string }[];
}

export interface CaptureBrief {
  id: number;
  name: string;
  sha256: string;
  size: number;
  synthetic: boolean;
  uploaded_at: string;
  packets: number;
  duration: number;
  start: string;
  detections: number;
  windows: number;
}

export interface Detection {
  kind: string;
  level: "alert" | "warning";
  title: string;
  source: string;
  target: string | null;
  from: string | null;
  to: string | null;
  rule: string;
  evidence: string;
  caveat: string;
}

export interface Conversation {
  client: string;
  server: string;
  protocol: string;
  port: number | null;
  packets: number;
  bytes: number;
  syn: number;
  accepted: number;
  refused: number;
  first: string;
  last: string;
}

export interface Endpoint {
  ip: string;
  mac: string | null;
  sent: number;
  received: number;
  bytes_sent: number;
  inventory: { asset_id: number; label: string | null; mac: string | null } | null;
}

export interface CaptureDetail extends Omit<CaptureBrief, "detections" | "windows"> {
  summary: {
    packets: number;
    bytes: number;
    duration: number;
    truncated: boolean;
    protocols: Record<string, number>;
    timeline: { start: number; bin_seconds: number; packets: number[] };
    endpoints: Endpoint[];
    conversation_count: number;
    conversations: Conversation[];
    dns_names: { name: string; count: number }[];
    detections: Detection[];
  };
}

export interface ActivityWindow {
  source: string;
  start: number;
  score: number;
  flagged: boolean;
  also: ("robust_distance" | "fixed_rules")[];
  differences: { feature: string; value: number; usual: number }[];
}

export interface AnomalyResult {
  baseline: CaptureBrief;
  baseline_windows: number;
  baseline_detections: number;
  window_seconds: number;
  rule_limits: Record<string, number>;
  windows: ActivityWindow[];
}

export interface ImportedReport {
  id: number;
  name: string;
  sha256: string;
  imported_at: string;
  ignored: number;
  export: { total: number | null; exported: number | null; min_qod: number | null };
  results: { host: string; port: number | null; protocol: string | null; name: string; threat: string; severity: number | null; qod: number | null; cves: string[]; description: string; solution: string }[];
  comparison: {
    both: { host: string; cve: string; grade: Grade }[];
    openvas_only: { host: string; cve: string }[];
    netsentinel_only: { host: string; cve: string; grade: Grade }[];
    openvas_without_cve: number;
    netsentinel_checks: number;
  };
}

export interface Spread {
  mean: number;
  lowest: number;
  highest: number;
}

export interface DetectorResult {
  precision: Spread;
  recall: Spread;
  f1: Spread;
  false_positive_rate: Spread;
  seed_0: {
    true_positive: number;
    false_positive: number;
    false_negative: number;
    true_negative: number;
    by_kind: Record<string, { windows: number; detected: number }>;
    episodes: Record<string, { episodes: number; with_alarm: number }>;
  };
}

export type Evaluation =
  | { measured: false }
  | {
      measured: true;
      baseline_windows: number;
      test_windows: number;
      normal_windows: number;
      seeds: number;
      detectors: Record<"isolation_forest" | "robust_distance" | "fixed_rules", DetectorResult>;
      test_capture: { sha256: string; packets: number };
      posthoc: null | {
        sensor_only_baseline: { detectors: Record<"isolation_forest" | "robust_distance", { recall: number }> };
      };
      holdout: null | Record<
        "Original" | "Improved (candidate E)",
        { baseline_windows: number; test_windows: number; normal_windows: number; detectors: Record<"isolation_forest" | "robust_distance" | "fixed_rules", DetectorResult> }
      >;
    };
