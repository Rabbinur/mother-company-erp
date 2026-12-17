"use client";

import React, { useState } from"react";
import { useRouter } from"next/navigation";
import { Truck, Lock, Mail, AlertCircle } from"lucide-react";
import { bootstrapOfflineSnapshot } from"@/lib/pwa/delivery-sync-engine";

export default function DeliveryManLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/auth/login", {
        method:"POST",
        headers: {"Content-Type":"application/json" },
        credentials:"include",
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message ||"Invalid credentials");
      }
      const role = json.data?.user?.role;
      if (role !=="delivery_staff" && role !=="driver") {
        await fetch("/api/v1/auth/logout", { method:"POST", credentials:"include" }).catch(() => {});
        throw new Error("Access denied: this portal is only for authorized Delivery Staff / Drivers.");
      }

      await bootstrapOfflineSnapshot().catch(() => {});
      router.push("/delivery-man/home");
    } catch (err: any) {
      setError(err.message ||"Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-4 py-8">
      <div className="w-full max-w-sm mx-auto bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="bg-slate-900 px-6 py-5 text-white border-b border-slate-800 flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-slate-800 border border-slate-700 text-sky-400 flex items-center justify-center shrink-0">
            <Truck className="w-5 h-5" strokeWidth={1.75} />
          </div>
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-300 font-medium">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
              <span>Field Delivery</span>
            </div>
            <h1 className="text-lg font-semibold text-white">Delivery Man Portal</h1>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {error && (
            <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-4" strokeWidth={1.75} />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="driver@company.com"
                  className="w-full min-h-[48px] pl-10 pr-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-sky-600 focus:outline-hidden text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-4" strokeWidth={1.75} />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-[48px] pl-10 pr-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-sky-600 focus:outline-hidden text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-colors disabled:opacity-50"
            >
              {loading ?"Signing in..." :"Sign in"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
