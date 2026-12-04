"use client";

import { useState } from "react";
import { api } from "@/components/client";
import { EyeIcon, EyeOffIcon, LockIcon, MailIcon } from "@/components/Icons";

interface DemoAccount {
  email: string;
  role: string;
  detail: string;
}

export default function LoginForm({ demoAccounts }: { demoAccounts?: DemoAccount[] }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [activeDemo, setActiveDemo] = useState<string | null>(null);

  async function doLogin(loginEmail: string, loginPassword: string) {
    setBusy(true);
    setError("");
    try {
      await api("/api/auth/login", "POST", { email: loginEmail, password: loginPassword });
      window.location.href = "/grievances";
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
      setActiveDemo(null);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    await doLogin(email, password);
  }

  async function quickLogin(accEmail: string) {
    setEmail(accEmail);
    setPassword("demo1234");
    setActiveDemo(accEmail);
    await doLogin(accEmail, "demo1234");
  }

  return (
    <div className="space-y-6">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label" htmlFor="login-email">Email address</label>
          <div className="relative">
            <MailIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="login-email"
              className="input pl-10"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              required
              autoFocus
              suppressHydrationWarning
            />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="login-password">Password</label>
          <div className="relative">
            <LockIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="login-password"
              className="input pl-10 pr-10"
              type={showPw ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              required
              suppressHydrationWarning
            />
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              aria-label={showPw ? "Hide password" : "Show password"}
              suppressHydrationWarning
            >
              {showPw ? <EyeOffIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
            </button>
          </div>
        </div>
        {error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
            {error}
          </div>
        ) : null}
        <button className="btn-primary w-full py-2.5" disabled={busy} suppressHydrationWarning>
          {busy && !activeDemo ? "Signing in…" : "Sign in"}
        </button>
      </form>

      {demoAccounts?.length ? (
        <div className="border-t border-slate-100 pt-5">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">One-click demo access</span>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">pw: demo1234</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {demoAccounts.map((a) => (
              <button
                key={a.email}
                type="button"
                disabled={busy}
                onClick={() => quickLogin(a.email)}
                suppressHydrationWarning
                className="group flex flex-col items-start rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-left transition hover:border-brand-300 hover:bg-brand-50/60 disabled:opacity-50 cursor-pointer"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800 group-hover:text-brand-700">{a.role}</span>
                  <span className="font-mono text-[10px] text-slate-400 group-hover:text-brand-600">
                    {activeDemo === a.email ? "Signing in…" : a.email.split("@")[0]}
                  </span>
                </div>
                <span className="mt-0.5 truncate text-[11px] text-slate-500 w-full">{a.detail}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
