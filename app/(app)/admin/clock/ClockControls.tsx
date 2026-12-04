"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/client";
import { ClockIcon } from "@/components/Icons";

interface Sweep {
  escalated: number;
  breached: number;
  closed: number;
}

const ist = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

/** Convert an IST wall-clock "YYYY-MM-DDTHH:mm" into an ISO instant. */
const fromIstInput = (v: string) => new Date(v + ":00+05:30").toISOString();
const toIstInput = (iso: string) => new Date(new Date(iso).getTime() + 330 * 60000).toISOString().slice(0, 16);

export default function ClockControls({ initialNow, initialOffset }: { initialNow: string; initialOffset: number }) {
  const router = useRouter();
  const [t, setT] = useState(initialNow);
  const [offset, setOffset] = useState(initialOffset);
  const [input, setInput] = useState(toIstInput(initialNow));
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function go(body: Record<string, unknown>, label: string) {
    setBusy(true);
    try {
      const r = await api<{ now: string; sweep: Sweep }>("/api/admin/clock", "POST", body);
      setT(r.now);
      setInput(toIstInput(r.now));
      setOffset(body.reset ? 0 : 1);
      setLog((l) => [
        `${label} → ${ist(r.now)} · escalated ${r.sweep.escalated}, breached ${r.sweep.breached}, auto-closed ${r.sweep.closed}`,
        ...l,
      ]);
      router.refresh();
    } catch (e) {
      setLog((l) => [`Error: ${(e as Error).message}`, ...l]);
    } finally {
      setBusy(false);
    }
  }

  async function sweepNow() {
    setBusy(true);
    try {
      const r = await api<Sweep>("/api/cron/escalate", "POST");
      setLog((l) => [`Sweep → escalated ${r.escalated}, breached ${r.breached}, auto-closed ${r.closed}`, ...l]);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const add = (min: number, label: string) => (
    <button className="btn-secondary" disabled={busy} suppressHydrationWarning onClick={() => go({ addMinutes: min }, label)}>
      {label}
    </button>
  );

  return (
    <div className="space-y-5">
      <section className="card bg-[#0b152a] p-6 text-white">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-slate-400">
              <ClockIcon className="h-4 w-4 text-brand-400" />
              Current application time
            </div>
            <div className="mt-2 text-3xl font-bold tracking-tight num">
              {ist(t)} <span className="text-base font-medium text-slate-400">IST</span>
            </div>
          </div>
          <span
            className={`badge ${
              offset === 0
                ? "bg-emerald-500/15 text-emerald-300 ring-emerald-400/30"
                : "bg-amber-500/20 text-amber-300 ring-amber-400/30"
            }`}
          >
            {offset === 0 ? "Real-time synced" : "Simulated offset active"}
          </span>
        </div>
      </section>

      <section className="card space-y-5">
        <div>
          <div className="label mb-2">Quick time advance</div>
          <div className="flex flex-wrap gap-2">
            {add(60, "+1 hour")}
            {add(6 * 60, "+6 hours")}
            {add(24 * 60, "+1 day")}
            {add(3 * 24 * 60, "+3 days")}
            {add(7 * 24 * 60, "+1 week")}
            {add(14 * 24 * 60, "+2 weeks")}
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3 border-t border-slate-100 pt-4">
          <div className="min-w-56">
            <label className="label">Set exact IST time</label>
            <input type="datetime-local" className="input num" value={input} onChange={(e) => setInput(e.target.value)} suppressHydrationWarning />
          </div>
          <button className="btn-primary" disabled={busy || !input} suppressHydrationWarning onClick={() => go({ set: fromIstInput(input) }, "Set")}>
            Set clock
          </button>
          <button className="btn-secondary" disabled={busy} suppressHydrationWarning onClick={() => go({ reset: true }, "Reset")}>
            Reset to real time
          </button>
          <button className="btn-secondary" disabled={busy} suppressHydrationWarning onClick={sweepNow}>
            Run escalation sweep
          </button>
        </div>
      </section>

      {log.length ? (
        <section className="card">
          <div className="label mb-2">Simulation sweep log</div>
          <ul className="space-y-1.5 rounded-xl bg-slate-950 p-4 font-mono text-xs text-slate-200">
            {log.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
