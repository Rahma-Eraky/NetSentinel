export function when(value: string | null | undefined): string {
  if (!value) return "not recorded";
  return new Date(value).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function seconds(value: number | null): string {
  if (value === null) return "";
  const whole = Math.round(value);
  return whole < 90 ? `${whole} s` : `${Math.floor(whole / 60)} min ${whole % 60} s`;
}

export function plural(count: number, word: string, many = `${word}s`): string {
  return `${count} ${count === 1 ? word : many}`;
}

export const LEVEL_ORDER = ["critical", "high", "medium", "low", "unassessed", "none", "unknown"] as const;

export const LEVEL_LABEL: Record<string, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
  unassessed: "Unassessed",
  none: "No findings",
  unknown: "Not enumerated",
};

export const LEVEL_LETTER: Record<string, string> = { critical: "C", high: "H", medium: "M", low: "L", unassessed: "?", none: "", unknown: "" };

export const GRADE_LABEL: Record<string, string> = { confirmed: "Confirmed", version_match: "Version match", possible: "Possible" };

export const GRADE_MEANING: Record<string, string> = {
  confirmed: "A non-intrusive check observed the condition itself.",
  version_match: "The exact version is listed as affected. Not verified on the host.",
  possible: "Weakened by a distribution package, a platform condition or a missing version range.",
};

export function priorityBand(score: number | null): "critical" | "high" | "medium" | "low" | "unassessed" {
  if (score === null) return "unassessed";
  if (score >= 9) return "critical";
  if (score >= 7) return "high";
  return score >= 4 ? "medium" : "low";
}

export function size(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function clock(value: number): string {
  return new Date(value * 1000).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}
