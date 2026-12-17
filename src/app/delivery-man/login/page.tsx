"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Truck, Lock, Mail, AlertCircle, Eye, EyeOff, ArrowRight, WifiOff } from "lucide-react";
import { bootstrapOfflineSnapshot } from "@/lib/pwa/delivery-sync-engine";

export default function DeliveryManLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Invalid credentials");
      }
      const role = json.data?.user?.role;
      if (role !== "delivery_staff" && role !== "driver") {
        await fetch("/api/v1/auth/logout", { method: "POST", credentials: "include" }).catch(() => {});
        throw new Error("Access denied: this portal is only for authorized Delivery Staff / Drivers.");
      }

      await bootstrapOfflineSnapshot().catch(() => {});
      router.push("/delivery-man/home");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-white flex flex-col justify-center px-4 py-8">
      <div className="w-full max-w-sm mx-auto bg-white rounded-2xl border border-[#E8F0F7] shadow-[0_20px_50px_rgba(12,27,51,0.14)] overflow-hidden">
        {/* Route-first Mobile Header */}
        <div className="bg-[#0C1B33] px-6 py-6 text-white border-b border-[#1b3157] space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#E4FF3A] text-[#0C1B33] flex items-center justify-center shrink-0">
                <Truck className="w-5 h-5" strokeWidth={2} />
              </div>
              <div>
                <h1 className="text-base font-semibold text-white tracking-tight">
                  Delivery Man Portal
                </h1>
                <p className="text-xs text-[#E8F0F7]/75">Assigned trips &amp; proof capture</p>
              </div>
            </div>
            <span className="h-2 w-2 rounded-full bg-[#E4FF3A]" aria-hidden="true" />
          </div>

          {/* Signature Route Strip */}
          <div className="flex items-center justify-between rounded-xl border border-[#1b3157] bg-[#122544] px-3.5 py-2.5 text-[11px] text-[#E8F0F7]">
            <span className="font-medium text-white">Depot</span>
            <span className="flex-1 mx-2 border-t border-dashed border-[#29436e]" aria-hidden="true" />
            <span className="px-2 py-0.5 rounded-md bg-[#E4FF3A] text-[#0C1B33] font-semibold">
              Stops
            </span>
            <span className="flex-1 mx-2 border-t border-dashed border-[#29436e]" aria-hidden="true" />
            <span className="font-medium text-[#E4FF3A]">Delivered</span>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2 font-medium"
            >
              <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="driver-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                Driver email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-4" strokeWidth={1.75} />
                <input
                  id="driver-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="driver@company.com"
                  className="w-full min-h-[48px] pl-10 pr-3 rounded-xl border border-slate-200 bg-white focus:border-slate-900 focus:outline-hidden text-sm text-slate-900"
                />
              </div>
            </div>

            <div>
              <label htmlFor="driver-password" className="block text-xs font-medium text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-4" strokeWidth={1.75} />
                <input
                  id="driver-password"
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-[48px] pl-10 pr-10 rounded-xl border border-slate-200 bg-white focus:border-slate-900 focus:outline-hidden text-sm text-slate-900"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3.5 top-4 text-slate-400 hover:text-slate-700 focus:outline-none"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" strokeWidth={1.75} />
                  ) : (
                    <Eye className="w-4 h-4" strokeWidth={1.75} />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] rounded-xl bg-[#0C1B33] text-white text-sm font-semibold hover:bg-[#16294a] transition-colors disabled:opacity-50 flex items-center justify-center gap-2 shadow-sm"
            >
              <span>{loading ? "Signing in..." : "Sign in"}</span>
              {!loading && <ArrowRight className="w-4 h-4" strokeWidth={1.75} />}
            </button>
          </form>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-center gap-2 text-xs text-slate-500">
            <WifiOff className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
            <span>Works offline after first trip sync</span>
          </div>
        </div>
      </div>
    </div>
  );
}
