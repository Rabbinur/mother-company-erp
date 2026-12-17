"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ShieldCheck,
  Lock,
  Mail,
  ArrowRight,
  Eye,
  EyeOff,
  AlertCircle,
} from "lucide-react";
import { useLoginMutation, useInitializeSetupMutation } from "@/redux/services/authApi";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("admin@mothercompany.com");
  const [password, setPassword] = useState("Admin@123456");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [setupSuccess, setSetupSuccess] = useState("");
  const [login, { isLoading: loggingIn }] = useLoginMutation();
  const [initializeSetup, { isLoading: settingUp }] = useInitializeSetupMutation();
  const loading = loggingIn || settingUp;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    try {
      const data = await login({ email, password }).unwrap();
      if (!data.success) {
        throw new Error(data.message || "Invalid email or password");
      }

      router.push("/dashboard");
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ||
        (err instanceof Error ? err.message : "Login failed");
      setError(msg);
    }
  };

  const handleInitializeSetup = async () => {
    setError("");
    setSetupSuccess("");

    try {
      const data = await initializeSetup({
        name: "Super Administrator",
        email: "admin@mothercompany.com",
        password: "Admin@123456",
      }).unwrap();
      if (!data.success) {
        throw new Error(data.message || "Setup already initialized");
      }

      setSetupSuccess(
        "Initial Super Admin, Roles, Central Warehouse, and Chart of Accounts created! You can now log in."
      );
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ||
        (err instanceof Error ? err.message : "Setup initialization failed");
      setError(msg);
    }
  };

  return (
    <div className="min-h-screen w-full grid lg:grid-cols-12 bg-white">
      {/* Left Visual Panel — Navy #0C1B33 + Ice #E8F0F7 + Neon Yellow #E4FF3A */}
      <aside className="hidden lg:flex lg:col-span-6 flex-col justify-between bg-[#0C1B33] text-[#E8F0F7] p-10 xl:p-14 border-r border-[#1b3157] relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage: "radial-gradient(#E8F0F7 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        />

        {/* Brand */}
        <div className="relative z-10 flex items-center gap-3">
          <div className="h-9 w-9 rounded-lg bg-[#E4FF3A] flex items-center justify-center text-[#0C1B33]">
            <ShieldCheck className="h-4 w-4" strokeWidth={2} />
          </div>
          <span className="text-sm font-semibold tracking-tight text-white">
            Mother Company ERP
          </span>
        </div>

        {/* Center Visual + Short Headline */}
        <div className="relative z-10 max-w-md space-y-6 my-auto">
          <div className="rounded-2xl border border-[#1b3157] bg-[#122544] p-6 shadow-xl">
            <svg
              viewBox="0 0 360 150"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="w-full h-auto"
              aria-hidden="true"
            >
              <line x1="44" y1="75" x2="316" y2="75" stroke="#29436e" strokeWidth="2" strokeDasharray="5 5" />
              <line x1="44" y1="75" x2="180" y2="75" stroke="#E4FF3A" strokeWidth="2.5" strokeLinecap="round" />
              <rect x="20" y="51" width="48" height="48" rx="12" fill="#0C1B33" stroke="#E4FF3A" strokeWidth="2" />
              <rect x="156" y="51" width="48" height="48" rx="12" fill="#0C1B33" stroke="#E4FF3A" strokeWidth="2" />
              <rect x="292" y="51" width="48" height="48" rx="12" fill="#0C1B33" stroke="#E8F0F7" strokeWidth="2" />
              <circle cx="44" cy="75" r="5" fill="#E4FF3A" />
              <circle cx="180" cy="75" r="5" fill="#E4FF3A" />
              <circle cx="316" cy="75" r="5" fill="#E8F0F7" />
              <text x="20" y="122" fill="#E8F0F7" fontSize="11" fontFamily="system-ui, sans-serif">
                Warehouse
              </text>
              <text x="157" y="122" fill="#E4FF3A" fontSize="11" fontFamily="system-ui, sans-serif">
                Dispatch
              </text>
              <text x="298" y="122" fill="#E8F0F7" fontSize="11" fontFamily="system-ui, sans-serif">
                Ledger
              </text>
            </svg>
          </div>

          <h1 className="text-2xl xl:text-3xl font-semibold tracking-tight text-white leading-snug">
            Central stock, dispatch, and ledger
          </h1>
        </div>

        {/* Quiet Footer */}
        <div className="relative z-10 text-xs text-[#E8F0F7]/70">
          Central operations console
        </div>
      </aside>

      {/* Right Sign-In Panel — Clean White Background */}
      <main className="lg:col-span-6 flex flex-col justify-center px-6 py-10 sm:px-10 xl:px-14 bg-white">
        <div className="w-full max-w-md mx-auto space-y-6">
          {/* Mobile Brand Header */}
          <div className="flex items-center gap-3 lg:hidden">
            <div className="h-10 w-10 rounded-xl bg-slate-900 text-sky-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <div>
              <div className="text-base font-semibold tracking-tight text-slate-900">
                Mother Company ERP
              </div>
              <div className="text-xs text-slate-500">Central operations console</div>
            </div>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
              Sign in to Mother ERP
            </h2>
            <p className="text-sm text-slate-500">
              Authorized staff access for warehouse, dispatch, and finance
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-center gap-2.5 rounded-xl bg-red-50 p-3 text-xs font-medium text-red-700 border border-red-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600" strokeWidth={1.75} />
              <span>{error}</span>
            </div>
          )}

          {setupSuccess && (
            <div className="rounded-xl bg-emerald-50 p-3 text-xs font-medium text-emerald-800 border border-emerald-200">
              {setupSuccess}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="erp-email" className="block text-xs font-medium text-slate-700">
                Staff email address
              </label>
              <div className="relative">
                <Mail
                  className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400"
                  strokeWidth={1.75}
                />
                <input
                  id="erp-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@mothercompany.com"
                  className="w-full h-11 rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-hidden"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="erp-password" className="block text-xs font-medium text-slate-700">
                Password
              </label>
              <div className="relative">
                <Lock
                  className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400"
                  strokeWidth={1.75}
                />
                <input
                  id="erp-password"
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full h-11 rounded-xl border border-slate-200 bg-white pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-hidden"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-700 focus:outline-none"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" strokeWidth={1.75} />
                  ) : (
                    <Eye className="h-4 w-4" strokeWidth={1.75} />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0C1B33] text-sm font-semibold text-white hover:bg-[#16294a] transition-colors disabled:opacity-50 shadow-sm"
            >
              <span>{loading ? "Signing in..." : "Sign in to ERP"}</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </form>

          <div className="border-t border-slate-200 pt-4 flex items-center justify-between">
            <button
              type="button"
              onClick={handleInitializeSetup}
              disabled={loading}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors"
            >
              Initialize first-time database setup
            </button>
            <a
              href="/delivery-man/login"
              className="text-xs font-medium text-sky-700 hover:text-sky-900 transition-colors"
            >
              Driver Portal &rarr;
            </a>
          </div>
        </div>
      </main>
    </div>
  );
}
