import { Download } from "lucide-react";
import { useState } from "react";
import { api, useResource } from "../api";
import { Empty, Loading, Notice } from "../design/marks";
import { when } from "../format";
import type { AuditEntry, Space } from "../types";

export function LogView({ space }: { space: Space }) {
  const log = useResource<AuditEntry[]>(`/${space}/audit`);
  const [error, setError] = useState("");
  return (
    <div tabIndex={0} className="h-full overflow-auto">
      <div className="flex items-center gap-3 border-b border-contour px-4 py-2">
        <h1>Activity log</h1>
        <button className="btn ml-auto" onClick={() => api.download(`/${space}/audit.md`, "activity-log.md").catch((e: Error) => setError(e.message))}>
          <Download size={14} />Export as Markdown
        </button>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {log.error && <Notice tone="error">{log.error.message}</Notice>}
      {log.loading && <Loading what="activity log" />}
      {log.data?.length === 0 && <Empty title="Nothing recorded">Scope changes, scan requests, refusals and exports are listed here.</Empty>}
      {Boolean(log.data?.length) && (
        <table className="data-table">
          <thead><tr><th>Time</th><th>Action</th><th>Target</th><th>Result</th><th>Detail</th></tr></thead>
          <tbody>
            {log.data?.map((e) => (
              <tr key={e.id}>
                <td className="whitespace-nowrap">{when(e.at)}</td>
                <td className="ident">{e.action}</td>
                <td className="ident">{e.target}</td>
                <td className={e.outcome === "refused" || e.outcome === "failed" ? "text-high" : ""}>{e.outcome}</td>
                <td className="muted break-all text-xs">{Object.entries(e.detail).filter(([, v]) => v !== null && v !== "").map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(" ") : String(v)}`).join("; ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
