"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "./client";
import { CheckCircleIcon } from "./Icons";

export interface Field {
  name: string;
  label: string;
  type?: "text" | "email" | "password" | "date" | "select" | "number";
  options?: { value: string; label: string }[];
  required?: boolean;
  placeholder?: string;
  defaultValue?: string;
  span?: number;
}

const COLS: Record<number, string> = {
  2: "lg:grid-cols-2",
  3: "lg:grid-cols-3",
  4: "lg:grid-cols-4",
  5: "lg:grid-cols-5",
  6: "lg:grid-cols-6",
};

export function AdminForm({
  url,
  method = "POST",
  fields,
  submitLabel,
  cols = 4,
  reset = true,
}: {
  url: string;
  method?: string;
  fields: Field[];
  submitLabel: string;
  cols?: number;
  reset?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form
      className={`grid gap-4 sm:grid-cols-2 ${COLS[cols] ?? "lg:grid-cols-4"}`}
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const body = Object.fromEntries(new FormData(form).entries());
        setBusy(true);
        setMsg(null);
        try {
          await api(url, method, body);
          if (reset) form.reset();
          setMsg({ ok: true, text: "Saved" });
          router.refresh();
        } catch (err) {
          setMsg({ ok: false, text: (err as Error).message });
        } finally {
          setBusy(false);
        }
      }}
    >
      {fields.map((f) => (
        <div key={f.name} style={f.span ? { gridColumn: `span ${f.span} / span ${f.span}` } : undefined}>
          <label className="label">{f.label}</label>
          {f.type === "select" ? (
            <select name={f.name} className="input" required={f.required} defaultValue={f.defaultValue ?? ""} suppressHydrationWarning>
              {!f.required ? <option value="">—</option> : null}
              {f.options?.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          ) : (
            <input
              name={f.name}
              type={f.type ?? "text"}
              className="input"
              required={f.required}
              placeholder={f.placeholder}
              defaultValue={f.defaultValue}
              suppressHydrationWarning
            />
          )}
        </div>
      ))}
      <div className="flex items-end gap-3">
        <button className="btn-primary whitespace-nowrap" disabled={busy} suppressHydrationWarning>
          {busy ? "Saving…" : submitLabel}
        </button>
        {msg ? (
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
              msg.ok ? "text-emerald-700" : "text-red-600"
            }`}
          >
            {msg.ok ? <CheckCircleIcon className="h-4 w-4" /> : null}
            {msg.text}
          </span>
        ) : null}
      </div>
    </form>
  );
}

export function ApiButton({
  url,
  method = "POST",
  body,
  label,
  confirm: confirmText,
  className = "btn-secondary btn-sm",
}: {
  url: string;
  method?: string;
  body?: unknown;
  label: string;
  confirm?: string;
  className?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [err, setErr] = useState("");

  async function run() {
    setBusy(true);
    setErr("");
    try {
      await api(url, method, body);
      setConfirming(false);
      router.refresh();
    } catch (e) {
      setErr((e as Error).message);
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  }

  if (confirming) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-xs">
        <span className="font-medium text-red-900">{confirmText ?? "Confirm?"}</span>
        <button type="button" disabled={busy} onClick={run} className="rounded bg-red-600 px-2 py-0.5 font-semibold text-white hover:bg-red-700 cursor-pointer">
          {busy ? "…" : "Yes"}
        </button>
        <button type="button" disabled={busy} onClick={() => setConfirming(false)} className="rounded px-1.5 py-0.5 font-medium text-slate-600 hover:bg-white cursor-pointer">
          No
        </button>
      </span>
    );
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        className={className}
        disabled={busy}
        suppressHydrationWarning
        onClick={() => (confirmText ? setConfirming(true) : run())}
      >
        {busy ? "…" : label}
      </button>
      {err ? <span className="text-[11px] font-medium text-red-600">{err}</span> : null}
    </span>
  );
}
