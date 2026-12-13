import { History, Pause, Play, Square } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { Select } from "../design/select";
import { EASE } from "../design/motion";
import { clock, plural, size } from "../format";
import type { ActivityWindow, CaptureDetail } from "../types";
import { links, packetsBy, SPEEDS, usualSpeed } from "./replay";
import { TrafficTimeline } from "./TrafficTimeline";

const MAP_LINKS = 14;

function ConversationMap({ detail, time }: { detail: CaptureDetail; time: number | null }) {
  const start = detail.summary.timeline.start;
  const all = useMemo(() => links(detail.summary.conversations, start), [detail, start]);
  const shown = all.slice(0, MAP_LINKS);
  const addresses = [...new Set(shown.flatMap((l) => [l.a, l.b]))];
  const degree = (ip: string) => shown.filter((l) => l.a === ip || l.b === ip).length;
  const ordered = [...addresses].sort((a, b) => degree(b) - degree(a) || a.localeCompare(b, undefined, { numeric: true }));
  const place = new Map(ordered.map((ip, i) => {
    const angle = Math.PI + (i / ordered.length) * Math.PI * 2;
    return [ip, { x: 300 + Math.cos(angle) * 210, y: 130 + Math.sin(angle) * 92 }];
  }));
  const peak = Math.log1p(Math.max(1, ...shown.map((l) => l.bytes)));
  const open = time === null ? [] : shown.filter((l) => time >= l.first && time <= l.last);
  const flagged = time === null ? [] : detail.summary.detections.filter((d) => d.from && d.to && time >= Date.parse(d.from) / 1000 - start && time <= Date.parse(d.to) / 1000 - start);

  if (!shown.length) return <p className="muted p-4 text-sm">This capture holds no conversation between IP addresses.</p>;
  return (
    <figure className="min-w-0">
      <svg viewBox="0 0 600 270" className="h-64 w-full" role="img" aria-label={`Conversations between ${addresses.length} addresses`}>
        {shown.map((l) => {
          const from = place.get(l.a) as { x: number; y: number };
          const to = place.get(l.b) as { x: number; y: number };
          const lit = open.includes(l);
          const alarm = flagged.some((d) => (d.source === l.a && d.target === l.b) || (d.source === l.b && d.target === l.a));
          const ahead = time !== null && time < l.first;
          return (
            <motion.path
              key={l.key}
              d={`M${from.x} ${from.y} Q ${(from.x + to.x) / 2 + (300 - (from.x + to.x) / 2) * 0.35} ${(from.y + to.y) / 2 + (130 - (from.y + to.y) / 2) * 0.35 - 14} ${to.x} ${to.y}`}
              fill="none"
              stroke={alarm ? "#ff7b25" : "#20c9df"}
              strokeWidth={1 + (Math.log1p(l.bytes) / peak) * 4}
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1, strokeOpacity: ahead ? 0.06 : time === null ? 0.45 : lit ? 0.95 : 0.16 }}
              transition={{ pathLength: { duration: 0.9, ease: EASE }, strokeOpacity: { duration: 0.25 } }}
              style={lit ? { filter: `drop-shadow(0 0 6px ${alarm ? "#ff7b25" : "#20c9df"})` } : undefined}
            >
              <title>{`${l.a} and ${l.b}: ${plural(l.packets, "packet")}, ${size(l.bytes)}`}</title>
            </motion.path>
          );
        })}
        {ordered.map((ip, i) => {
          const at = place.get(ip) as { x: number; y: number };
          const lit = open.some((l) => l.a === ip || l.b === ip);
          return (
            <motion.g key={ip} initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.04, type: "spring", stiffness: 260, damping: 20 }} style={{ transformOrigin: `${at.x}px ${at.y}px` }}>
              <circle cx={at.x} cy={at.y} r="9" fill={lit ? "#20c9df" : "#181b20"} stroke="#20c9df" strokeWidth="1.6" />
              <text x={at.x} y={at.y > 130 ? at.y + 24 : at.y - 15} textAnchor="middle" fill="#f1f5f9" className="font-mono text-[12px] max-sm:text-[20px]" stroke="#090b0d" strokeWidth="4" style={{ paintOrder: "stroke" }}>{ip}</text>
            </motion.g>
          );
        })}
      </svg>
      <figcaption className="muted px-1 text-xs">
        {time === null ? "Line width follows bytes exchanged." : `${plural(open.length, "address pair")} between first and last packet at this moment.`}
        {all.length > shown.length && ` Largest ${shown.length} of ${all.length} pairs shown.`}
      </figcaption>
    </figure>
  );
}

export function Playback({ detail, windows, focus }: { detail: CaptureDetail; windows: ActivityWindow[]; focus: number | null }) {
  const { start, bin_seconds: width, packets } = detail.summary.timeline;
  const duration = Math.max(detail.summary.duration, width);
  const [time, setTime] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(() => usualSpeed(duration));

  useEffect(() => {
    if (!playing) return;
    let previous = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const passed = ((now - previous) / 1000) * speed;
      previous = now;
      setTime((t) => Math.min(duration, (t ?? 0) + passed));
    }, 50);
    return () => window.clearInterval(timer);
  }, [playing, speed, duration]);

  useEffect(() => {
    if (playing && time !== null && time >= duration) setPlaying(false);
  }, [playing, time, duration]);

  const toggle = () => {
    if (!playing && (time === null || time >= duration)) setTime(0);
    setPlaying(!playing);
  };
  const stop = () => {
    setPlaying(false);
    setTime(null);
  };

  const timed = detail.summary.detections.filter((d) => d.from && d.to);
  const untimed = detail.summary.detections.length - timed.length;
  const flagged = windows.filter((w) => w.flagged);
  const reached = (at: number) => time !== null && time >= at - start;
  const current = time === null ? null : Math.min(packets.length - 1, Math.floor(time / width));

  return (
    <section aria-label="Replay" className="panel overflow-hidden">
      <TrafficTimeline detail={detail} windows={windows} focus={focus} time={time} />
      <div className="flex flex-wrap items-center gap-3 border-y border-line bg-deep px-4 py-2">
        <button className="btn btn-primary w-24" onClick={toggle}>{playing ? <><Pause size={14} />Pause</> : <><Play size={14} />Replay</>}</button>
        <button className="btn btn-icon" aria-label="Stop replay" title="Stop and show everything" disabled={time === null} onClick={stop}><Square size={14} /></button>
        <Select label="Replay speed" className="!w-32" value={String(speed)} onChange={(v) => setSpeed(Number(v))} options={SPEEDS.map((s) => ({ value: String(s), label: `${s}× speed` }))} />
        <input type="range" className="min-w-40 flex-1 accent-cyan" aria-label="Replay position" min={0} max={duration} step={width / 2} value={time ?? 0} aria-valuetext={clock(start + (time ?? 0))} onChange={(e) => { setPlaying(false); setTime(Number(e.target.value)); }} />
        <p className="ident whitespace-nowrap">{clock(start + (time ?? 0))}</p>
        <p className="chip flex items-center gap-1.5 border-medium/60 text-medium"><History size={12} aria-hidden />Recorded capture, not live</p>
      </div>
      <div className="grid gap-px bg-line lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="bg-surface p-3"><ConversationMap detail={detail} time={time} /></div>
        <div className="space-y-3 bg-surface p-4">
          <dl className="grid grid-cols-2 gap-3">
            <div>
              <dt className="muted text-xs">{time === null ? "packets in the capture" : "packets up to here"}</dt>
              <dd className="text-2xl font-medium tabular-nums">{time === null ? detail.summary.packets : Math.min(detail.summary.packets, packetsBy(packets, width, time))}</dd>
            </div>
            <div>
              <dt className="muted text-xs">{current === null ? "busiest interval" : "packets in this interval"}</dt>
              <dd className="text-2xl font-medium tabular-nums">{current === null ? Math.max(...packets) : packets[current]}</dd>
            </div>
          </dl>
          {timed.length > 0 && (
            <ul aria-label="Rule detections in time order" className="max-h-32 space-y-1 overflow-auto">
              {[...timed].sort((a, b) => Date.parse(a.from as string) - Date.parse(b.from as string)).map((d) => {
                const on = reached(Date.parse(d.from as string) / 1000);
                return (
                  <li key={`${d.kind}${d.source}${d.from}`}>
                    <button className={`flex w-full items-start gap-2 rounded-md border-l-2 px-2 py-1 text-left text-sm transition-all duration-300 hover:bg-raised ${on ? "border-high bg-high/10 text-text" : "muted border-line"}`} onClick={() => { setPlaying(false); setTime(Math.max(0, Date.parse(d.from as string) / 1000 - start)); }}>
                      <span className="ident shrink-0 !text-xs">{clock(Date.parse(d.from as string) / 1000)}</span>
                      <span>{d.source} {d.kind === "port_scan" ? "port scan" : "address sweep"}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {untimed > 0 && <p className="muted text-xs">{plural(untimed, "other rule detection")} cover{untimed === 1 ? "s" : ""} the whole capture, with no single time.</p>}
          {windows.length > 0 && <p className="text-sm text-lilac">{time === null ? flagged.length : flagged.filter((w) => reached(w.start)).length} of {flagged.length} model flags {time === null ? "in this capture" : "reached"}</p>}
        </div>
      </div>
    </section>
  );
}
