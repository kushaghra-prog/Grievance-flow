"use client";

import { useState } from "react";
import { CheckIcon, CopyIcon, PrinterIcon } from "./Icons";

export function CopyBadge({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked */
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      title="Copy grievance number"
      suppressHydrationWarning
      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-xs font-semibold text-white transition hover:bg-slate-800 cursor-pointer"
    >
      <span>{text}</span>
      {copied ? <CheckIcon className="h-3.5 w-3.5 text-emerald-400" /> : <CopyIcon className="h-3.5 w-3.5 text-slate-400" />}
    </button>
  );
}

export function PrintCaseButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      suppressHydrationWarning
      className="btn-secondary no-print"
      title="Print or save case dossier as PDF"
    >
      <PrinterIcon className="h-4 w-4 text-slate-500" />
      Print dossier
    </button>
  );
}
