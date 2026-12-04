"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api, ApiError } from "@/components/client";
import { AlertTriangleIcon, PaperclipIcon, UploadCloudIcon } from "@/components/Icons";

interface Dup {
  id: string;
  number: string;
  subject: string;
  status: string;
  createdAt: string;
  score: number;
}

const REF_HINT: Record<string, string> = {
  "Payment delay": "Bill number, e.g. RA-14",
  "RFI or inspection delay": "RFI number, e.g. RFI/PKG01/0231",
  "Drawing approval delay": "Drawing number",
};

export default function NewGrievanceForm({
  packages,
  categories,
  variantA,
}: {
  packages: { id: string; label: string }[];
  categories: string[];
  variantA: number | null;
}) {
  const [packageId, setPackageId] = useState(packages[0]?.id ?? "");
  const [category, setCategory] = useState(categories[0]);
  const [subject, setSubject] = useState("");
  const [amount, setAmount] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<{ name: string; size: number }[]>([]);
  const [dups, setDups] = useState<Dup[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const h = setTimeout(async () => {
      if (subject.trim().length < 4 || !packageId) return setDups([]);
      try {
        const r = await api<{ duplicates: Dup[] }>(`/api/grievances/duplicates?${new URLSearchParams({ packageId, category, subject })}`);
        setDups(r.duplicates);
      } catch {
        /* ignore */
      }
    }, 400);
    return () => clearTimeout(h);
  }, [packageId, category, subject]);

  async function submit(extra: Record<string, string>) {
    if (!formRef.current?.reportValidity()) return;
    setBusy(true);
    setError("");
    const fd = new FormData(formRef.current!);
    for (const [k, v] of Object.entries(extra)) fd.set(k, v);
    try {
      const r = await api<{ id: string; number: string; linked: boolean }>("/api/grievances", "POST", fd);
      window.location.href = `/grievances/${r.id}${r.linked ? "?linked=1" : "?created=1"}`;
    } catch (e) {
      if (e instanceof ApiError && e.status === 409 && Array.isArray(e.data.duplicates)) {
        setDups(e.data.duplicates as Dup[]);
        setError("A similar grievance already exists. Link to it, or submit as a new grievance anyway.");
      } else setError((e as Error).message);
      setBusy(false);
    }
  }

  if (!packages.length) {
    return (
      <div className="card border-amber-200 bg-amber-50/70 text-sm text-amber-900">
        Your company currently has no active packages assigned. Please contact the portal administrator.
      </div>
    );
  }

  const amt = Number(amount.replace(/,/g, ""));
  const totalBytes = selectedFiles.reduce((s, f) => s + f.size, 0);
  const overLimit = totalBytes > 4 * 1024 * 1024;

  return (
    <form ref={formRef} className="card space-y-6 p-6 sm:p-8" onSubmit={(e) => { e.preventDefault(); submit({}); }}>
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label className="label">Work package</label>
          <select name="packageId" className="input" value={packageId} onChange={(e) => setPackageId(e.target.value)} required suppressHydrationWarning>
            {packages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Grievance category</label>
          <select name="category" className="input" value={category} onChange={(e) => setCategory(e.target.value)} required suppressHydrationWarning>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="label">Subject summary</label>
        <input
          name="subject"
          className="input"
          maxLength={200}
          required
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="e.g. RA bill 14 unpaid for 60 days"
          suppressHydrationWarning
        />
        <p className="mt-1.5 text-xs text-slate-400">Clear subjects help check for recent duplicates and speed up L1 triage.</p>
      </div>

      {dups.length ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50/85 p-4 text-sm">
          <div className="mb-2.5 flex items-center gap-2 font-semibold text-amber-950">
            <AlertTriangleIcon className="h-4 w-4 text-amber-600" />
            Similar grievance raised in the last 30 days
          </div>
          <ul className="space-y-2.5">
            {dups.map((d) => (
              <li
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white p-3 shadow-2xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/grievances/${d.id}`} target="_blank" className="font-mono text-xs font-semibold text-brand-700 hover:underline">
                      {d.number}
                    </Link>
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 num">
                      {d.score}% match
                    </span>
                  </div>
                  <div className="mt-1 font-medium text-slate-800">{d.subject}</div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    {d.status} · raised {new Date(d.createdAt).toLocaleDateString("en-IN")}
                  </div>
                </div>
                <button type="button" className="btn-primary btn-sm shrink-0" disabled={busy} onClick={() => submit({ linkToId: d.id })}>
                  Link to this one
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-2.5 text-xs text-amber-900">
            Linking appends your details and attachments to the earlier grievance instead of creating a duplicate ticket.
          </p>
        </div>
      ) : null}

      <div>
        <label className="label">Detailed description</label>
        <textarea
          name="description"
          className="input min-h-36"
          required
          suppressHydrationWarning
          placeholder="Describe what happened, the timeline, contract impact, and the action required..."
        />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label className="label">Amount involved (₹, optional)</label>
          <input
            name="amount"
            className="input num"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="e.g. 3450000"
            suppressHydrationWarning
          />
          {variantA != null && amt > variantA ? (
            <div className="mt-2 rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 text-xs font-medium text-orange-800">
              Exceeds ₹{variantA.toLocaleString("en-IN")}: routes straight to <strong>Level 2 (Project Director)</strong>.
            </div>
          ) : null}
        </div>
        <div>
          <label className="label">Related reference (optional)</label>
          <input name="reference" className="input" maxLength={100} suppressHydrationWarning placeholder={REF_HINT[category] ?? "Bill / RFI / letter number"} />
        </div>
      </div>

      <div>
        <label className="label">Supporting attachments (up to 4 MB total)</label>
        <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/60 px-4 py-6 text-center transition hover:border-brand-300 hover:bg-brand-50/30">
          <UploadCloudIcon className="mb-2 h-7 w-7 text-slate-400" />
          <span className="text-sm font-medium text-slate-700">Click to select supporting files</span>
          <span className="mt-0.5 text-xs text-slate-500">PDFs, images, spreadsheets, or correspondence (max 4 MB combined)</span>
          <input
            name="files"
            type="file"
            multiple
            className="sr-only"
            onChange={(e) => {
              const list = Array.from(e.target.files ?? []).map((f) => ({ name: f.name, size: f.size }));
              setSelectedFiles(list);
            }}
          />
        </label>
        {selectedFiles.length ? (
          <div className="mt-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600">{selectedFiles.length} file(s) selected</span>
              <span className={`font-semibold num ${overLimit ? "text-red-600" : "text-slate-500"}`}>
                {(totalBytes / (1024 * 1024)).toFixed(2)} / 4.00 MB
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {selectedFiles.map((f, idx) => (
                <span
                  key={`${f.name}-${idx}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700"
                >
                  <PaperclipIcon className="h-3.5 w-3.5 text-slate-400" />
                  {f.name}
                  <span className="text-slate-400 num">({Math.max(1, Math.round(f.size / 1024))} KB)</span>
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</div>
      ) : null}

      <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5">
        <button className="btn-primary px-6" disabled={busy || overLimit} suppressHydrationWarning>
          {busy ? "Submitting…" : "Submit grievance"}
        </button>
        {dups.length ? (
          <button type="button" className="btn-secondary" disabled={busy || overLimit} onClick={() => submit({ ignoreDuplicates: "true" })}>
            Submit as a new grievance anyway
          </button>
        ) : null}
      </div>
    </form>
  );
}
