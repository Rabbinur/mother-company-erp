"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, Lock, Mail, ArrowRight } from "lucide-react";
import { useLoginMutation, useInitializeSetupMutation } from "@/redux/services/authApi";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("admin@mothercompany.com");
  const [password, setPassword] = useState("Admin@123456");
  const [error, setError] = useState("");
  const [setupMode, setSetupMode] = useState(false);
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
      setSetupMode(false);
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ||
        (err instanceof Error ? err.message : "Setup initialization failed");
      setError(msg);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-8">
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white border border-slate-200 shadow-xs">
        {/* Header */}
        <div className="bg-slate-900 px-8 py-6 text-white border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-800 border border-slate-700">
              <ShieldCheck className="h-5 w-5 text-sky-400" strokeWidth={1.75} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                <span className="text-xs font-medium text-slate-300">Central Operations</span>
              </div>
              <h1 className="text-lg font-semibold tracking-tight text-white">Mother Company ERP</h1>
            </div>
          </div>
        </div>

        {/* Form Body */}
        <div className="p-6 sm:p-8">
          {error && (
            <div role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-xs font-medium text-red-700 border border-red-200">
              {error}
            </div>
          )}

          {setupSuccess && (
            <div className="mb-4 rounded-xl bg-emerald-50 p-3 text-xs font-medium text-emerald-800 border border-emerald-200">
              {setupSuccess}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Staff email address
              </label>
              <div className="relative mt-1.5">
                <Mail className="absolute left-3 top-3.5 h-4 w-4 text-slate-400" strokeWidth={1.75} />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@mothercompany.com"
                  className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:bg-white focus:outline-hidden"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Password
              </label>
              <div className="relative mt-1.5">
                <Lock className="absolute left-3 top-3.5 h-4 w-4 text-slate-400" strokeWidth={1.75} />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:bg-white focus:outline-hidden"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 text-sm font-medium text-white hover:bg-slate-800 transition-colors disabled:opacity-50"
            >
              <span>{loading ? "Signing in..." : "Sign in to ERP"}</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </form>

          {/* Quick Setup helper for fresh databases */}
          <div className="mt-6 border-t border-slate-100 pt-4 text-center">
            <button
              type="button"
              onClick={handleInitializeSetup}
              disabled={loading}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors"
            >
              <span>Initialize first-time database setup</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
