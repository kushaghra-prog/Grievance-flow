"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/client";
import { LockIcon, PaperclipIcon } from "@/components/Icons";
import type { Role, Status } from "@/lib/types";

type Mode = {
  action: string;
  title: string;
  button: string;
  needsBody?: boolean;
  placeholder?: string;
  files?: boolean;
  rating?: boolean;
  danger?: boolean;
  internal?: boolean;
};

export default function ActionPanel(p: {
  id: string;
  role: Role;
  status: Status;
  canAct: boolean;
  reopenCount: number;
  variantC: boolean;
  hasRating: boolean;
  closeBy: string | null;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode | null>(null);
  const [body, setBody] = useState("");
  const [rating, setRating] = useState(0);
  const [files, setFiles] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const quick = async (action: string) => {
    setBusy(true);
    setError("");
    const fd = new FormData();
    fd.set("action", action);
    try {
      await api(`/api/grievances/${p.id}/actions`, "POST", fd);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!mode) return;
    setBusy(true);
    setError("");
    const fd = new FormData(e.currentTarget);
    fd.set("action", mode.action);
    if (mode.rating) fd.set("rating", String(rating));
    try {
      await api(`/api/grievances/${p.id}/actions`, "POST", fd);
      setMode(null);
      setBody("");
      setRating(0);
      setFiles([]);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const officer = p.role !== "contractor";
  const buttons: React.ReactNode[] = [];
  const open = (m: Mode) => () => {
    setMode(m);
    setFiles([]);
    setError("");
  };

  if (officer && p.canAct) {
    if (p.status === "Submitted") {
      buttons.push(
        <button key="ack" className="btn-primary" disabled={busy} onClick={() => quick("acknowledge")} suppressHydrationWarning>
          Acknowledge
        </button>,
      );
    }
    if (["Acknowledged", "Reopened"].includes(p.status)) {
      buttons.push(
        <button key="rev" className="btn-secondary" disabled={busy} onClick={() => quick("start_review")} suppressHydrationWarning>
          Start review
        </button>,
      );
    }
    if (["Acknowledged", "Under review", "Reopened"].includes(p.status)) {
      buttons.push(
        <button
          key="info"
          className="btn-secondary"
          suppressHydrationWarning
          onClick={open({
            action: "request_info",
            title: "Ask the contractor for information",
            button: "Send request & pause clock",
            needsBody: true,
            files: true,
            placeholder: "What information or documents do you need from the contractor?",
          })}
        >
          Ask contractor for info
        </button>,
      );
      buttons.push(
        <button
          key="res"
          className="btn-primary"
          suppressHydrationWarning
          onClick={open({
            action: "resolve",
            title: "Resolve with a written reply",
            button: "Mark resolved",
            needsBody: true,
            files: true,
            placeholder: "Provide your formal written resolution to the contractor...",
          })}
        >
          Resolve
        </button>,
      );
    }
    if (p.status !== "Closed") {
      buttons.push(
        <button
          key="cmt"
          className="btn-secondary"
          suppressHydrationWarning
          onClick={open({
            action: "comment",
            title: "Reply to the contractor (visible to them)",
            button: "Post reply",
            needsBody: true,
            files: true,
            placeholder: "Write a visible update for the contractor...",
          })}
        >
          Reply to contractor
        </button>,
      );
    }
  }
  if (officer) {
    buttons.push(
      <button
        key="note"
        className="btn-secondary border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
        suppressHydrationWarning
        onClick={open({
          action: "internal_note",
          title: "Internal note (officers only — hidden from contractor)",
          button: "Add internal note",
          files: true,
          internal: true,
          placeholder: "Internal coordination notes...",
        })}
      >
        <LockIcon className="h-3.5 w-3.5 text-amber-700" />
        Internal note
      </button>,
    );
  }
  if (p.role === "contractor") {
    if (p.status === "Awaiting contractor") {
      buttons.push(
        <button
          key="reply"
          className="btn-primary"
          suppressHydrationWarning
          onClick={open({
            action: "contractor_reply",
            title: "Send the requested information",
            button: "Send reply & resume clock",
            needsBody: true,
            files: true,
            placeholder: "Provide the requested clarifications or documents...",
          })}
        >
          Reply with information
        </button>,
      );
    }
    if (p.status === "Resolved") {
      buttons.push(
        <button
          key="acc"
          className="btn-primary"
          suppressHydrationWarning
          onClick={open({
            action: "accept",
            title: "Accept the resolution and close",
            button: "Accept & close",
            rating: true,
            placeholder: "Optional satisfaction feedback",
          })}
        >
          Accept resolution
        </button>,
      );
      const blocked = p.variantC && p.reopenCount >= 2;
      if (!blocked) {
        const second = p.variantC && p.reopenCount === 1;
        buttons.push(
          <button
            key="dis"
            className="btn-danger"
            suppressHydrationWarning
            onClick={open({
              action: "dispute",
              title: second
                ? "Second dispute: escalates straight to Level 3 (3 working days)"
                : "Dispute the resolution",
              button: "Dispute & reopen",
              needsBody: true,
              files: true,
              danger: true,
              placeholder: "Explain why the resolution is not acceptable...",
            })}
          >
            Dispute
          </button>,
        );
      }
    }
    if (p.status === "Closed" && !p.hasRating) {
      buttons.push(
        <button
          key="rate"
          className="btn-secondary"
          suppressHydrationWarning
          onClick={open({
            action: "rate",
            title: "Rate how this grievance was handled",
            button: "Save rating",
            rating: true,
            placeholder: "Optional feedback",
          })}
        >
          Rate handling
        </button>,
      );
    }
    if (!["Closed"].includes(p.status)) {
      buttons.push(
        <button
          key="cmt"
          className="btn-secondary"
          suppressHydrationWarning
          onClick={open({
            action: "comment",
            title: "Add a comment",
            button: "Post comment",
            needsBody: true,
            files: true,
          })}
        >
          Comment
        </button>,
      );
    }
  }

  if (!buttons.length) return null;

  return (
    <section className="card no-print space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="h2">Actions</h2>
        {officer && !p.canAct ? (
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
            Assigned to another officer — internal notes only
          </span>
        ) : null}
      </div>

      {p.role === "contractor" && p.status === "Resolved" && p.closeBy ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs font-medium text-emerald-900">
          Please accept or dispute by{" "}
          <strong className="num">
            {new Date(p.closeBy).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}
          </strong>
          . Otherwise this grievance closes automatically.
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2.5">{buttons}</div>

      {mode ? (
        <form
          onSubmit={submit}
          className={`space-y-4 rounded-2xl border p-5 ${
            mode.internal ? "border-amber-200 bg-amber-50/80" : "border-slate-200 bg-slate-50/80"
          }`}
        >
          <div className="text-sm font-semibold text-slate-900">{mode.title}</div>
          {mode.rating ? (
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  className={`text-2xl transition hover:scale-110 cursor-pointer ${
                    n <= rating ? "text-amber-500" : "text-slate-300 hover:text-amber-300"
                  }`}
                  aria-label={`${n} stars`}
                >
                  ★
                </button>
              ))}
              <span className="ml-2 text-xs font-medium text-slate-500">{rating ? `${rating}/5 stars` : "Optional satisfaction rating"}</span>
            </div>
          ) : null}
          <textarea
            name="body"
            className="input min-h-28 bg-white"
            required={mode.needsBody}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={mode.placeholder}
          />
          {mode.files ? (
            <div className="space-y-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                <PaperclipIcon className="h-3.5 w-3.5 text-slate-400" />
                <span>Attach files (max 4 MB total)</span>
                <input
                  type="file"
                  name="files"
                  multiple
                  className="sr-only"
                  onChange={(e) => setFiles(Array.from(e.target.files ?? []).map((f) => f.name))}
                />
              </label>
              {files.length ? (
                <div className="text-xs text-slate-600">Selected: {files.join(", ")}</div>
              ) : null}
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <button className={mode.danger ? "btn-danger" : "btn-primary"} disabled={busy}>
              {busy ? "Saving…" : mode.button}
            </button>
            <button type="button" className="btn-secondary" onClick={() => setMode(null)}>
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-medium text-red-700">{error}</div>
      ) : null}
    </section>
  );
}
