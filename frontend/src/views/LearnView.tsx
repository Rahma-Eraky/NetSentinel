const LESSONS: { title: string; body: string; source: string; course: boolean }[] = [
  { title: "Scope comes before the first packet", body: "The same scan is lawful testing or an offence depending only on written authorisation. NetSentinel refuses anything outside a registered private range on an allowed interface. In Egypt, Law 175 of 2018 covers unauthorised access.", source: "Lecture 2 and Lab 2", course: true },
  { title: "Silence is not absence", body: "No reply can mean down, filtered or slow. A device that stops answering is reported as not observed, never as removed.", source: "Lectures 3 and 4", course: true },
  { title: "Compare discovery methods", body: "ICMP can be dropped by a host firewall. TCP connect only proves a host that accepts or refuses a port. ARP must be answered by any host that uses the local network, but it never crosses a router.", source: "Lab 3", course: true },
  { title: "Open, closed and filtered are inferences", body: "A SYN-ACK suggests something is listening, a reset suggests nothing is, and no answer suggests a filter. Each port shows the reason Nmap recorded.", source: "Lecture 4", course: true },
  { title: "What nmap -sn really sends", body: "On a local Ethernet segment, privileged nmap -sn uses ARP unless --send-ip is given. Without privileges it tries TCP ports 80 and 443. It is not only an ICMP ping sweep, which is why NetSentinel runs and records each method itself.", source: "Nmap reference guide, Host Discovery", course: false },
  { title: "A network map is a hypothesis", body: "Solid lines are things this sensor observed. The dashed ring is an inference from addressing: switches, cables and traffic between other hosts were never seen.", source: "Lecture 4", course: true },
  { title: "Version matching is not exploitation", body: "A matching version number means the software may be affected. Distributions often backport fixes without changing the upstream number, so package versions are graded Possible.", source: "NVD and distribution security tracker practice", course: false },
  { title: "CPE names and NVD coverage", body: "CVEs are matched to software through CPE names. Since April 2026 NIST enriches only prioritised CVEs, so some have no product data and cannot be matched.", source: "NIST NVD documentation", course: false },
  { title: "Severity is not priority", body: "CVSS describes how bad a flaw can be in general. The priority score also weighs how strong the evidence is, whether CISA lists active exploitation and how much the device matters to you.", source: "FIRST CVSS specification and NetSentinel's own rubric", course: false },
  { title: "Reduce the attack surface", body: "Every service that does not need to be reachable is one a scanner should never see. Close it, rescan and compare to show the change.", source: "Lectures 2 and 4", course: true },
  { title: "A rule you can read, a model you must measure", body: "A port scan rule says exactly what it counts. A model only says a window looks unlike the baseline, so it is judged on labelled traffic against simpler detectors.", source: "scikit-learn Isolation Forest documentation", course: false },
  { title: "Two tools, two kinds of evidence", body: "OpenVAS tests behaviour, version matching reads banners. Where they agree the case is stronger; where they differ, look before acting.", source: "Course outline: OpenVAS and Nessus", course: true },
];

export function LearnView() {
  return (
    <div tabIndex={0} className="h-full overflow-auto">
      <div className="max-w-3xl p-4">
        <h1>Reading the results</h1>
        <p className="muted mt-1">Each note says whether it comes from the course materials or from outside technical documentation.</p>
        <dl className="mt-4 divide-y divide-contour">
          {LESSONS.map((lesson) => (
            <div key={lesson.title} className="py-3">
              <dt className="font-semibold">{lesson.title}</dt>
              <dd className="mt-1">{lesson.body}</dd>
              <dd className="muted mt-1 text-xs">{lesson.course ? "Course material: " : "Beyond the course: "}{lesson.source}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
