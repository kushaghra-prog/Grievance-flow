"use client";

import { useState } from "react";
import { api } from "@/components/client";

export default function SetupButton() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <div>
      <button
        className="btn-primary w-full py-2.5 sm:w-auto"
        disabled={busy}
        suppressHydrationWarning
        onClick={async () => {
          setBusy(true);
          try {
            await api("/api/setup/seed", "POST");
            window.location.href = "/login";
          } catch (e) {
            setErr((e as Error).message);
            setBusy(false);
          }
        }}
      >
        {busy ? "Provisioning workspace…" : "Load demo data & continue"}
      </button>
      {err ? <p className="mt-3 text-sm font-medium text-red-600">{err}</p> : null}
    </div>
  );
}
