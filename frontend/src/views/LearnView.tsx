import { BookOpen, ChevronDown, GraduationCap, Radar, Scale, Search, ShieldAlert, AudioWaveform } from "lucide-react";
import { useState } from "react";
import { PageHeader, Segmented } from "../design/layout";
import { Empty } from "../design/marks";

const LESSONS: { topic: string; title: string; body: string; source: string; course: boolean }[] = [
  { topic: "Scope and law", title: "Scope comes before the first packet", body: "The same scan is lawful testing or an offence depending only on written authorisation. NetSentinel refuses anything outside a registered private range on an allowed interface. In Egypt, Law 175 of 2018 covers unauthorised access.", source: "Lecture 2 and Lab 2", course: true },
  { topic: "Discovery", title: "Silence is not absence", body: "No reply can mean down, filtered or slow. A device that stops answering is reported as not observed, never as removed.", source: "Lectures 3 and 4", course: true },
  { topic: "Discovery", title: "Compare discovery methods", body: "ICMP can be dropped by a host firewall. TCP connect only proves a host that accepts or refuses a port. ARP must be answered by any host that uses the local network, but it never crosses a router.", source: "Lab 3", course: true },
  { topic: "Discovery", title: "Open, closed and filtered are inferences", body: "A SYN-ACK suggests something is listening, a reset suggests nothing is, and no answer suggests a filter. Each port shows the reason Nmap recorded.", source: "Lecture 4", course: true },
  { topic: "Discovery", title: "What nmap -sn really sends", body: "On a local Ethernet segment, privileged nmap -sn uses ARP unless --send-ip is given. Without privileges it tries TCP ports 80 and 443. It is not only an ICMP ping sweep, which is why NetSentinel runs and records each method itself.", source: "Nmap reference guide, Host Discovery", course: false },
  { topic: "Discovery", title: "A network map is a hypothesis", body: "Solid lines are things this sensor observed. The dashed ring is an inference from addressing: switches, cables and traffic between other hosts were never seen.", source: "Lecture 4", course: true },
  { topic: "Findings", title: "Version matching is not exploitation", body: "A matching version number means the software may be affected. Distributions often backport fixes without changing the upstream number, so package versions are graded Possible.", source: "NVD and distribution security tracker practice", course: false },
  { topic: "Findings", title: "CPE names and NVD coverage", body: "CVEs are matched to software through CPE names. Since April 2026 NIST enriches only prioritised CVEs, so some have no product data and cannot be matched.", source: "NIST NVD documentation", course: false },
  { topic: "Findings", title: "Severity is not priority", body: "CVSS describes how bad a flaw can be in general. The priority score also weighs how strong the evidence is, whether CISA lists active exploitation and how much the device matters to you.", source: "FIRST CVSS specification and NetSentinel's own rubric", course: false },
  { topic: "Findings", title: "Reduce the attack surface", body: "Every service that does not need to be reachable is one a scanner should never see. Close it, rescan and compare to show the change.", source: "Lectures 2 and 4", course: true },
  { topic: "Traffic and models", title: "A rule you can read, a model you must measure", body: "A port scan rule says exactly what it counts. A model only says a window looks unlike the baseline, so it is judged on labelled traffic against simpler detectors.", source: "scikit-learn Isolation Forest documentation", course: false },
  { topic: "Findings", title: "Two tools, two kinds of evidence", body: "OpenVAS tests behaviour, version matching reads banners. Where they agree the case is stronger; where they differ, look before acting.", source: "Course outline: OpenVAS and Nessus", course: true },
];

const TOPICS = { "Scope and law": Scale, Discovery: Radar, Findings: ShieldAlert, "Traffic and models": AudioWaveform };

export function LearnView() {
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState("All");
  const needle = query.trim().toLowerCase();
  const shown = LESSONS.filter((l) => (topic === "All" || l.topic === topic) && `${l.title} ${l.body} ${l.source}`.toLowerCase().includes(needle));
  return (
    <div tabIndex={0} className="h-full overflow-auto">
      <PageHeader title="Reading the results" description="Each note says whether it comes from the course materials or from outside technical documentation">
        <label className="relative">
          <Search size={14} aria-hidden className="muted absolute left-2.5 top-2.5" />
          <input className="field w-60 pl-8" type="search" aria-label="Search notes" placeholder="Search the notes" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </PageHeader>
      <div className="max-w-6xl space-y-4 px-4 pb-6 lg:px-6">
        <div tabIndex={0} className="max-w-full overflow-x-auto">
          <div className="w-fit">
            <Segmented label="Topic" value={topic} onChange={setTopic} items={[["All", "All"], ...Object.keys(TOPICS).map((t) => [t, t] as [string, string])]} />
          </div>
        </div>
        {shown.length === 0 && <Empty title="No note matches" icon={BookOpen}>Try another word, or choose All.</Empty>}
        {Object.entries(TOPICS).map(([name, Icon]) => {
          const lessons = shown.filter((l) => l.topic === name);
          if (!lessons.length) return null;
          return (
            <section key={name}>
              <h2 className="mb-2 flex items-center gap-2"><Icon size={18} aria-hidden className="text-cyan" />{name}</h2>
              <div className="stagger grid items-start gap-2 lg:grid-cols-2">
                {lessons.map((lesson) => (
                  <details key={lesson.title} open={Boolean(needle) || undefined} className="group panel lift p-4">
                    <summary className="flex list-none items-center gap-3 font-semibold">
                      <span className="flex-1">{lesson.title}</span>
                      <ChevronDown size={16} aria-hidden className="muted transition-transform group-open:rotate-180" />
                    </summary>
                    <p className="enter mt-2">{lesson.body}</p>
                    <p className={`mt-3 flex items-start gap-2 text-xs ${lesson.course ? "text-ok" : "text-lilac"}`}>
                      {lesson.course ? <GraduationCap size={14} aria-hidden /> : <BookOpen size={14} aria-hidden />}
                      {lesson.course ? "Course material: " : "Beyond the course: "}{lesson.source}
                    </p>
                  </details>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
