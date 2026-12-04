"use client";

import { api } from "@/components/client";
import { LogOutIcon } from "@/components/Icons";

export default function LogoutButton() {
  return (
    <button
      className="btn-secondary btn-sm"
      onClick={async () => {
        await api("/api/auth/logout", "POST");
        window.location.href = "/login";
      }}
    >
      <LogOutIcon className="h-3.5 w-3.5" />
      Sign out
    </button>
  );
}
