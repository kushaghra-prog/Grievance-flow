"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/client";
import { XIcon } from "@/components/Icons";

export default function UserEditor({
  id,
  initial,
  officers,
  role,
}: {
  id: string;
  initial: { name: string; designation: string; company: string; alternateId: string };
  officers: { value: string; label: string }[];
  role: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({ ...initial, password: "" });
  const [err, setErr] = useState("");
  if (!open) {
    return (
      <button className="btn-secondary btn-sm" onClick={() => setOpen(true)} suppressHydrationWarning>
        Edit
      </button>
    );
  }
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 text-left backdrop-blur-xs"
      onClick={() => setOpen(false)}
    >
      <form
        className="card w-full max-w-md space-y-4 p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api(`/api/admin/users/${id}`, "PATCH", { ...v, alternateId: v.alternateId || null });
            setOpen(false);
            router.refresh();
          } catch (e2) {
            setErr((e2 as Error).message);
          }
        }}
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="h2">Edit user</h3>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            aria-label="Close"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>
        <div>
          <label className="label">Name</label>
          <input className="input" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} required />
        </div>
        {role === "contractor" ? (
          <div>
            <label className="label">Company</label>
            <input className="input" value={v.company} onChange={(e) => setV({ ...v, company: e.target.value })} />
          </div>
        ) : (
          <>
            <div>
              <label className="label">Designation</label>
              <input className="input" value={v.designation} onChange={(e) => setV({ ...v, designation: e.target.value })} />
            </div>
            <div>
              <label className="label">Alternate while on leave</label>
              <select className="input" value={v.alternateId} onChange={(e) => setV({ ...v, alternateId: e.target.value })}>
                <option value="">—</option>
                {officers.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}
        <div>
          <label className="label">New password (leave blank to keep)</label>
          <input className="input" type="password" value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} />
        </div>
        {err ? <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700">{err}</p> : null}
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
          <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>
            Cancel
          </button>
          <button className="btn-primary">Save changes</button>
        </div>
      </form>
    </div>
  );
}
