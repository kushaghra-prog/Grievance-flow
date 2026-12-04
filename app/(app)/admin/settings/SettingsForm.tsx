"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/client";
import { CheckCircleIcon } from "@/components/Icons";
import type { Config } from "@/lib/types";

const VARIANTS: { key: keyof Config["variants"]; tag: string; title: string; text: string }[] = [
  {
    key: "A",
    tag: "Variant A",
    title: "High-value grievances skip Level 1",
    text: "Grievances with a disputed amount exceeding the threshold route directly to Level 2 (Project Director).",
  },
  {
    key: "B",
    tag: "Variant B",
    title: "SLA measured in working hours",
    text: "Deadlines count business hours 09:30–18:00 IST instead of whole working days (1 working day = 8.5 h).",
  },
  {
    key: "C",
    tag: "Variant C",
    title: "Single reopen policy",
    text: "Contractors can reopen once. A second dispute escalates straight to Level 3 with a 3-working-day deadline.",
  },
  {
    key: "D",
    tag: "Variant D",
    title: "Leave & alternate routing",
    text: "Grievances arriving or escalating while an officer is on leave route to their designated alternate.",
  },
];

export default function SettingsForm({ initial }: { initial: Config }) {
  const router = useRouter();
  const [c, setC] = useState<Config>(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);

  const num = (path: string, label: string, value: number) => (
    <div>
      <label className="label">{label}</label>
      <input
        className="input num"
        type="number"
        min={1}
        value={value}
        suppressHydrationWarning
        onChange={(e) => {
          const v = Number(e.target.value);
          const [a, b] = path.split(".");
          setC((prev) =>
            (b
              ? { ...prev, [a]: { ...(prev as unknown as Record<string, Record<string, number>>)[a], [b]: v } }
              : { ...prev, [a]: v }) as Config,
          );
        }}
      />
    </div>
  );

  return (
    <form
      className="space-y-6"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMsg(null);
        try {
          setC(await api<Config>("/api/admin/settings", "PUT", c));
          setMsg({ ok: true, t: "Settings saved" });
          router.refresh();
        } catch (err) {
          setMsg({ ok: false, t: (err as Error).message });
        } finally {
          setBusy(false);
        }
      }}
    >
      <section className="card space-y-4">
        <div>
          <h2 className="h2">Assignment variants</h2>
          <p className="muted mt-0.5">Toggle specialized SLA and routing policies for this deployment.</p>
        </div>
        <div className="space-y-2.5">
          {VARIANTS.map((v) => {
            const active = c.variants[v.key];
            return (
              <label
                key={v.key}
                className={`flex cursor-pointer items-start gap-3.5 rounded-2xl border p-4 transition ${
                  active ? "border-brand-300 bg-brand-50/50 ring-1 ring-brand-200" : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                  checked={active}
                  suppressHydrationWarning
                  onChange={(e) => setC({ ...c, variants: { ...c.variants, [v.key]: e.target.checked } })}
                />
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                      {v.tag}
                    </span>
                    <span className="font-semibold text-slate-900">{v.title}</span>
                  </div>
                  <span className="mt-1 block text-xs leading-relaxed text-slate-500">{v.text}</span>
                </div>
              </label>
            );
          })}
        </div>
        <div className="max-w-xs pt-2">{num("amountThreshold", "Variant A amount threshold (₹)", c.amountThreshold)}</div>
      </section>

      <section className="card space-y-4">
        <div>
          <h2 className="h2">SLA deadlines (working days)</h2>
          <p className="muted mt-0.5">Time allowances per escalation tier before automatic escalation or breach.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {num("sla.l1Ack", "L1 acknowledge", c.sla.l1Ack)}
          {num("sla.l1Resolve", "L1 resolve", c.sla.l1Resolve)}
          {num("sla.l2", "Level 2 resolve", c.sla.l2)}
          {num("sla.l3", "Level 3 resolve", c.sla.l3)}
          {num("sla.reopenL3", "2nd dispute at L3 (Var. C)", c.sla.reopenL3)}
        </div>
      </section>

      <section className="card space-y-4">
        <div>
          <h2 className="h2">Closure &amp; duplicate detection</h2>
          <p className="muted mt-0.5">Windows for auto-closure, contractor disputes, and similar-submission checks.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {num("autoCloseDays", "Auto-close (working days)", c.autoCloseDays)}
          {num("reopenWindowDays", "Dispute window (working days)", c.reopenWindowDays)}
          {num("duplicateWindowDays", "Duplicate check (calendar days)", c.duplicateWindowDays)}
        </div>
      </section>

      <div className="flex items-center gap-3">
        <button className="btn-primary px-6" disabled={busy} suppressHydrationWarning>
          {busy ? "Saving…" : "Save settings"}
        </button>
        {msg ? (
          <span className={`inline-flex items-center gap-1.5 text-sm font-medium ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>
            {msg.ok ? <CheckCircleIcon className="h-4 w-4" /> : null}
            {msg.t}
          </span>
        ) : null}
      </div>
    </form>
  );
}
