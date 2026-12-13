import { useCallback, useEffect, useState } from "react";
import { HOSTED, hostedSend } from "./hosted";

const KEY = "netsentinel-token";

export function takeToken(): string {
  const match = window.location.hash.match(/token=([\w-]+)/);
  if (match) {
    sessionStorage.setItem(KEY, match[1]);
    history.replaceState(null, "", window.location.pathname);
  }
  return sessionStorage.getItem(KEY) ?? "";
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function send(path: string, init: RequestInit = {}): Promise<Response> {
  let response: Response;
  try {
    response = HOSTED ? await hostedSend(path, init) : await fetch(`/api${path}`, {
      ...init,
      headers: { "X-NetSentinel-Token": sessionStorage.getItem(KEY) ?? "", ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
    });
  } catch {
    throw new ApiError("The NetSentinel service is not answering. Check that it is still running.", 0);
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const detail = Array.isArray(body.detail) ? body.detail.map((d: { loc: string[]; msg: string }) => `${d.loc.at(-1)}: ${d.msg}`).join(". ") : body.detail;
    throw new ApiError(detail || `Request failed with status ${response.status}.`, response.status);
  }
  return response;
}

export const api = {
  get: <T>(path: string) => send(path).then((r) => r.json() as Promise<T>),
  post: <T>(path: string, body?: unknown) => send(path, { method: "POST", body: body ? JSON.stringify(body) : undefined }).then((r) => r.json() as Promise<T>),
  patch: <T>(path: string, body: unknown) => send(path, { method: "PATCH", body: JSON.stringify(body) }).then((r) => r.json() as Promise<T>),
  upload: <T>(path: string, file: File) => send(path, { method: "POST", body: file, headers: { "Content-Type": "application/vnd.tcpdump.pcap" } }).then((r) => r.json() as Promise<T>),
  remove: <T>(path: string) => send(path, { method: "DELETE" }).then((r) => r.json() as Promise<T>),
  async download(path: string, filename: string) {
    const blob = await (await send(path)).blob();
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    URL.revokeObjectURL(link.href);
  },
};

export function useResource<T>(path: string | null) {
  const [state, setState] = useState<{ path: string | null; data?: T; error?: ApiError }>({ path: null });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!path) return;
    let current = true;
    api.get<T>(path).then(
      (data) => current && setState({ path, data }),
      (error: ApiError) => current && setState((previous) => ({ path, data: previous.path === path ? previous.data : undefined, error })),
    );
    return () => {
      current = false;
    };
  }, [path, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const fresh = state.path === path;
  return { data: path && fresh ? state.data : undefined, error: fresh ? state.error : undefined, loading: Boolean(path) && !fresh, reload };
}
