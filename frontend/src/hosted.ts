import type { ChangeEvent, Host, ScanDetail } from "./types";

export const HOSTED = import.meta.env.MODE === "hosted";
export const REPOSITORY = "https://github.com/Rahma-Eraky/NetSentinel";

const labels = new Map<string, string | null>();
const importances = new Map<string, number>();
const reviewed = new Map<string, boolean>();

type Reweighed = Record<string, { risk: Host["risk"]; findings: Record<string, [number | null, ScanDetail["findings"][number]["score_parts"]]> }>;

export function fileFor(path: string): string {
  const [route, query] = path.replace(/^\//, "").split("?");
  const extension = route.match(/\.(json|pdf|md|xml)$/)?.[0];
  const stem = extension ? route.slice(0, -extension.length) : route;
  const suffix = query ? `.${query.replace(/=/g, "-").replace(/&/g, ".")}` : "";
  return `${stem}${suffix}${extension ?? ".json"}`;
}

const refusal = (status: number, detail: string) => new Response(JSON.stringify({ detail }), { status });
const answer = (value: unknown) => new Response(JSON.stringify(value), { status: 200 });

async function stored(path: string): Promise<Response> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/${fileFor(path)}`);
  return response.ok ? response : refusal(response.status, "That record is not part of the hosted demonstration.");
}

async function withChanges(space: string, scan: number, detail: ScanDetail): Promise<ScanDetail> {
  for (const host of detail.hosts) {
    const key = `${space}/${host.asset_id}`;
    if (labels.has(key)) host.label = labels.get(key) ?? null;
    const level = importances.get(key);
    if (level === undefined) continue;
    host.importance = level;
    const file = await stored(`/${space}/assets/${host.asset_id}/importance-${level}`);
    if (!file.ok) continue;
    const change = ((await file.json()) as Reweighed)[scan];
    if (!change) continue;
    host.risk = change.risk;
    for (const finding of detail.findings) {
      const score = change.findings[finding.id];
      if (score) [finding.score, finding.score_parts] = score;
    }
    detail.findings.sort((a, b) => Number(a.score === null) - Number(b.score === null) || (b.score ?? 0) - (a.score ?? 0) || a.key.localeCompare(b.key));
  }
  return detail;
}

export async function hostedSend(path: string, init: RequestInit): Promise<Response> {
  const method = init.method ?? "GET";
  const [, space, resource, identifier] = path.split("?")[0].split("/");

  if (method === "PATCH" && resource === "assets") {
    const body = JSON.parse(init.body as string) as { label?: string; importance?: number };
    const key = `${space}/${identifier}`;
    if (body.label !== undefined) labels.set(key, body.label.trim() || null);
    if (body.importance !== undefined) importances.set(key, body.importance);
    return answer({});
  }
  if (method === "PATCH" && resource === "events") {
    reviewed.set(`${space}/${identifier}`, (JSON.parse(init.body as string) as { acknowledged: boolean }).acknowledged);
    return answer({});
  }
  if (method !== "GET") return refusal(403, "This hosted demonstration is read-only. Run NetSentinel locally to do this.");

  const response = await stored(path);
  if (!response.ok) return response;
  if (resource === "events") {
    const events = (await response.json()) as ChangeEvent[];
    return answer(events.map((e) => ({ ...e, acknowledged: reviewed.get(`${space}/${e.id}`) ?? e.acknowledged })));
  }
  if (resource === "scans" && identifier && path.split("/").length === 4) {
    return answer(await withChanges(space, Number(identifier), (await response.json()) as ScanDetail));
  }
  if (path.includes("/anomalies")) {
    const body = await response.clone().json();
    if (body.refused) return refusal(body.refused, body.detail);
  }
  return response;
}
