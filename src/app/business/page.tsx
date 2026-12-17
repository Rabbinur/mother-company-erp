"use client";

import React, { useState } from"react";
import { Building, AlertCircle, CheckCircle2, Plus } from"lucide-react";
import { LegalEntityGateBanner } from"@/components/business/LegalEntityGateBanner";
import { BusinessProfileForm, type BusinessFormData } from"@/components/business/BusinessProfileForm";
import {
  useGetBusinessQuery,
  useUpdateBusinessMutation,
  useCreateBusinessMutation,
} from"@/redux/services/customerApi";
import { useGetMeQuery } from"@/redux/services/authApi";

interface BusinessProfile {
  _id: string;
  name: string;
  code: string;
  legalName?: string;
  currency: string;
  timezone: string;
  status:"active" |"inactive" |"suspended";
  email?: string;
  phone?: string;
  website?: string;
  address?: {
    street?: string;
    city?: string;
    state?: string;
    postalCode?: string;
    country?: string;
  };
}

export default function BusinessSettingsPage() {
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [newCode, setNewCode] = useState("");
  const [newCurrency, setNewCurrency] = useState("BDT");
  const [newTimezone, setNewTimezone] = useState("Asia/Dhaka");
  const [newEmail, setNewEmail] = useState("");
  const [newPhone, setNewPhone] = useState("");

  const { data: meRes } = useGetMeQuery();
  const meRaw = meRes?.data as { user?: { role?: string }; role?: string } | undefined;
  const isSuperAdmin = (meRaw?.user?.role || meRaw?.role) === "super_admin";

  const { data: bizRes, isLoading: loading } = useGetBusinessQuery();
  const [updateBusiness, { isLoading: saving }] = useUpdateBusinessMutation();
  const [createBusiness, { isLoading: creating }] = useCreateBusinessMutation();
  const [createdBusiness, setCreatedBusiness] = useState<BusinessProfile | null>(null);
  const business = createdBusiness || (bizRes?.success ? (bizRes.data as BusinessProfile) : null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setError(null);
      setSuccess(null);
      const json = await createBusiness({
        name: newName,
        code: newCode,
        currency: newCurrency,
        timezone: newTimezone,
        email: newEmail || undefined,
        phone: newPhone || undefined,
      }).unwrap();
      if (!json.success) {
        throw new Error(json.message || "Failed to create business");
      }
      setCreatedBusiness(json.data as BusinessProfile);
      setSuccess("Business organization created successfully!");
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ||
        (err instanceof Error ? err.message : "Error creating business");
      setError(msg);
    }
  };

  const handleSave = async (formData: BusinessFormData) => {
    try {
      setError(null);
      setSuccess(null);

      const json = await updateBusiness({
        ...(formData as unknown as Record<string, unknown>),
        ...(business?._id ? { businessId: business._id } : {}),
      }).unwrap();
      if (!json.success) {
        throw new Error(json.message ||"Failed to update business profile");
      }

      setSuccess("Business profile updated successfully");
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ||
        (err instanceof Error ? err.message :"Error updating business details");
      if (
        msg.toLowerCase().includes("emergency") ||
        msg.toLowerCase().includes("read-only") ||
        msg.toLowerCase().includes("super-admin")
      ) {
        setError(
          "You are not allowed to update business settings as Super Admin. Please sign in as a Business Owner."
        );
      } else {
        setError(msg);
      }
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto p-4 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <Building className="h-7 w-7 text-primary" />
            Business Organization & Settings
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Mother Company distribution enterprise root settings and parameters.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${
              business?.status ==="active"
                ?"bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                :"bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
            }`}
          >
            Status: {business?.status?.toUpperCase()}
          </span>
          <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            Code: {business?.code}
          </span>
        </div>
      </div>

      {/* Notifications */}
      {error && (
        <div className="flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
          <AlertCircle className="h-5 w-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
          <CheckCircle2 className="h-5 w-5 flex-shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Super Admin Read-Only Notice */}
      {isSuperAdmin && business && (
        <div className="flex items-center gap-3 rounded-lg border border-[#E8F0F7] bg-[#E8F0F7]/60 p-4 text-sm text-[#0C1B33]">
          <AlertCircle className="h-5 w-5 shrink-0 text-[#0C1B33]" />
          <span>
            You are not allowed to update commercial business settings as Super Admin. Sign in as a Business Owner account to edit.
          </span>
        </div>
      )}

      {/* Legal Entity Gate 1 Banner */}
      <LegalEntityGateBanner legalName={business?.legalName} />

      {/* Profile Form or Create Business Form */}
      {business ? (
        <BusinessProfileForm
          initialData={business}
          onSave={handleSave}
          saving={saving}
        />
      ) : (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-[#E8F0F7] bg-white p-6 shadow-sm space-y-5"
        >
          <div>
            <h2 className="text-base font-semibold text-[#0C1B33]">
              Create Mother Business Organization
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              No business organization is linked yet. Create your Mother Company root organization to unlock Principal Companies and Dealerships.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Business Name *
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Mother Distribution Ltd."
                className="w-full h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-[#0C1B33] focus:border-[#0C1B33] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Business Code *
              </label>
              <input
                type="text"
                required
                value={newCode}
                onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                placeholder="e.g. MDL-01"
                className="w-full h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-[#0C1B33] font-mono focus:border-[#0C1B33] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Currency
              </label>
              <input
                type="text"
                value={newCurrency}
                onChange={(e) => setNewCurrency(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-[#0C1B33] focus:border-[#0C1B33] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Timezone
              </label>
              <input
                type="text"
                value={newTimezone}
                onChange={(e) => setNewTimezone(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-[#0C1B33] focus:border-[#0C1B33] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Contact Email
              </label>
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="info@company.com"
                className="w-full h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-[#0C1B33] focus:border-[#0C1B33] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Phone
              </label>
              <input
                type="text"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="+8801700000000"
                className="w-full h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-[#0C1B33] focus:border-[#0C1B33] focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0C1B33] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#16294a] disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>{creating ? "Creating..." : "Create Business"}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
