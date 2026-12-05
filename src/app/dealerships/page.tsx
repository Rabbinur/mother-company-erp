"use client";

import React, { useState, useMemo } from "react";
import { Store, Plus, Search, AlertCircle, CheckCircle2 } from "lucide-react";
import { DealershipTable, type DealershipItem } from "@/components/dealerships/DealershipTable";
import {
  DealershipModal,
  type DealershipFormData,
  type PrincipalOption,
} from "@/components/dealerships/DealershipModal";
import {
  useGetPrincipalCompaniesQuery,
  useGetDealershipsQuery,
  useCreateDealershipMutation,
  useUpdateDealershipMutation,
  useDeleteDealershipMutation,
} from "@/redux/services/customerApi";

export default function DealershipsPage() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [principalFilter, setPrincipalFilter] = useState("all");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [selectedDealership, setSelectedDealership] = useState<DealershipItem | null>(null);

  const { data: pRes } = useGetPrincipalCompaniesQuery({ limit: 100 });
  const { data: dRes, isLoading, isFetching } = useGetDealershipsQuery({
    search: search || undefined,
    status: statusFilter !== "all" ? statusFilter : undefined,
    principalCompanyId: principalFilter !== "all" ? principalFilter : undefined,
  });

  const [createDealership, { isLoading: creating }] = useCreateDealershipMutation();
  const [updateDealership, { isLoading: updating }] = useUpdateDealershipMutation();
  const [deleteDealership] = useDeleteDealershipMutation();

  const principals = useMemo(
    () => (pRes?.success && Array.isArray(pRes.data) ? (pRes.data as PrincipalOption[]) : []),
    [pRes]
  );
  const dealerships = useMemo(
    () => (dRes?.success && Array.isArray(dRes.data) ? (dRes.data as DealershipItem[]) : []),
    [dRes]
  );
  const loading = isLoading || isFetching;
  const saving = creating || updating;

  const handleOpenCreate = () => {
    setIsEditing(false);
    setSelectedDealership(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (dealership: DealershipItem) => {
    setIsEditing(true);
    setSelectedDealership(dealership);
    setModalOpen(true);
  };

  const handleSave = async (payload: DealershipFormData) => {
    try {
      setError(null);
      setSuccess(null);

      const json =
        isEditing && selectedDealership
          ? await updateDealership({
              id: selectedDealership._id,
              body: payload as unknown as Record<string, unknown>,
            }).unwrap()
          : await createDealership(payload as unknown as Record<string, unknown>).unwrap();

      if (!json.success) {
        throw new Error(json.message || `Failed to ${isEditing ? "update" : "create"} dealership`);
      }

      setSuccess(`Dealership ${isEditing ? "updated" : "created"} successfully`);
      setModalOpen(false);
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ||
        (err instanceof Error ? err.message : "Error saving dealership");
      setError(msg);
    }
  };

  const handleDelete = async (id: string, dealershipName: string) => {
    if (!confirm(`Are you sure you want to deactivate dealership "${dealershipName}"?`)) {
      return;
    }

    try {
      setError(null);
      setSuccess(null);
      const json = await deleteDealership(id).unwrap();
      if (!json.success) {
        throw new Error(json.message || "Failed to delete dealership");
      }

      setSuccess("Dealership removed successfully");
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ||
        (err instanceof Error ? err.message : "Error deleting dealership");
      setError(msg);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <Store className="h-7 w-7 text-primary" />
            Dealership Network Management
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Multi-dealership retail and distribution outlets operating under the mother company.
          </p>
        </div>
        <button
          onClick={handleOpenCreate}
          className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-primary/90 focus:outline-none"
        >
          <Plus className="h-4 w-4" />
          Add Dealership
        </button>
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

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search dealership name or code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-md border border-slate-300 bg-white pl-9 pr-4 py-2 text-sm text-slate-900 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <select
            value={principalFilter}
            onChange={(e) => setPrincipalFilter(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
          >
            <option value="all">All Principals</option>
            {principals.map((p) => (
              <option key={p._id} value={p._id}>
                {p.name} ({p.code})
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </select>
        </div>
      </div>

      {/* Table Component */}
      <DealershipTable
        dealerships={dealerships}
        loading={loading}
        onEdit={handleOpenEdit}
        onDelete={handleDelete}
      />

      {/* Modal Component */}
      <DealershipModal
        isOpen={modalOpen}
        isEditing={isEditing}
        initialData={selectedDealership}
        principals={principals}
        saving={saving}
        onClose={() => setModalOpen(false)}
        onSave={handleSave}
      />
    </div>
  );
}
