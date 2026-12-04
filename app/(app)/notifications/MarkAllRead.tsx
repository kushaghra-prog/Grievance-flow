"use client";

import { useRouter } from "next/navigation";
import { api } from "@/components/client";
import { CheckCircleIcon } from "@/components/Icons";

export default function MarkAllRead() {
  const router = useRouter();
  return (
    <button
      className="btn-secondary"
      suppressHydrationWarning
      onClick={async () => {
        await api("/api/notifications", "POST", { all: true });
        router.refresh();
      }}
    >
      <CheckCircleIcon className="h-4 w-4 text-slate-500" />
      Mark all read
    </button>
  );
}
