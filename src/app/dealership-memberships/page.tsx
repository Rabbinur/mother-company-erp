"use client";

import React, { useState, useMemo } from "react";
import { Network, Plus, Search, AlertCircle, CheckCircle2 } from "lucide-react";
import {
  MembershipTable,
  type DealershipMembershipItem,
} from "@/components/dealership-memberships/MembershipTable";
import {
  MembershipModal,
  type MembershipFormData,
  type UserOption,
  type DealershipOption,
  ROLES,
} from "@/components/dealership-memberships/MembershipModal";
import {
  useGetUsersQuery,
  useGetDealershipsQuery,
  useGetDealershipStaffQuery,
  useCreateDealershipStaffMutation,
  useUpdateDealershipStaffMutation,
  useDeleteDealershipStaffMutation,
} from "@/redux/services/customerApi";

export default function DealershipMembershipsPage() {
  const [search, setSearch] = useState("");
  const [dealershipFilter, setDealershipFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [selectedMembership, setSelectedMembership] = useState<DealershipMembershipItem | null>(null);

  const { data: uRes } = useGetUsersQuery();
  const { data: dRes } = useGetDealershipsQuery({ limit: 100 });
  const { data: mRes, isLoading, isFetching } = useGetDealershipStaffQuery({
    dealershipId: dealershipFilter !== "all" ? dealershipFilter : undefined,
    role: roleFilter !== "all" ? roleFilter : undefined,
    status: statusFilter !== "all" ? statusFilter : undefined,
  });

  const [createStaff, { isLoading: creating }] = useCreateDealershipStaffMutation();
  const [updateStaff, { isLoading: updating }] = useUpdateDealershipStaffMutation();
  const [deleteStaff] = useDeleteDealershipStaffMutation();

  const users = useMemo(
    () => (uRes?.success && Array.isArray(uRes.data) ? (uRes.data as UserOption[]) : []),
    [uRes]
  );
  const dealerships = useMemo(
    () => (dRes?.success && Array.isArray(dRes.data) ? (dRes.data as DealershipOption[]) : []),
    [dRes]
  );
  const memberships = useMemo(
    () => (mRes?.success && Array.isArray(mRes.data) ? (mRes.data as DealershipMembershipItem[]) : []),
    [mRes]
  );
  const loading = isLoading || isFetching;
  const saving = creating || updating;

  const handleOpenCreate = () => {
    setIsEditing(false);
    setSelectedMembership(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (m: DealershipMembershipItem) => {
    setIsEditing(true);
    setSelectedMembership(m);
    setModalOpen(true);
  };

  const handleSave = async (payload: MembershipFormData) => {
    try {
      setError(null);
      setSuccess(null);

      const json =
        isEditing && selectedMembership
          ? await updateStaff({
              id: selectedMembership._id,
              body: payload as unknown as Record<string, unknown>,
            }).unwrap()
          : await createStaff(payload as unknown as Record<string, unknown>).unwrap();

      if (!json.success) {
        throw new Error(json.message || `Failed to ${isEditing ? "update" : "assign"} membership`);
      }

      setSuccess(`Dealership staff allocation ${isEditing ? "updated" : "assigned"} successfully`);
      setModalOpen(false);
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ||
        (err instanceof Error ? err.message : "Error saving dealership membership");
      setError(msg);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to revoke this staff member's dealership allocation?")) {
      return;
    }

    try {
      setError(null);
      setSuccess(null);
      const json = await deleteStaff(id).unwrap();
      if (!json.success) {
        throw new Error(json.message || "Failed to revoke membership");
      }

      setSuccess("Membership revoked successfully");
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ||
        (err instanceof Error ? err.message : "Error revoking membership");
      setError(msg);
    }
  };

  // Client search filtering
  const filteredMemberships = memberships.filter((m) => {
    if (!search) return true;
    const s = search.toLowerCase();
    const uName = typeof m.userId === "object" && m.userId ? m.userId.name : "";
    const uEmail = typeof m.userId === "object" && m.userId ? m.userId.email : "";
    const dName = typeof m.dealershipId === "object" && m.dealershipId ? m.dealershipId.name : "";
    const empId = m.employeeId || "";
    return (
      uName.toLowerCase().includes(s) ||
      uEmail.toLowerCase().includes(s) ||
      dName.toLowerCase().includes(s) ||
      empId.toLowerCase().includes(s)
    );
  });

  return (
    <div className="space-y-6 max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <Network className="h-7 w-7 text-primary" />
            Dealership Staff & Memberships
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Multi-dealership staff assignments, role-based branch security, and primary dealership allocations.
          </p>
        </div>
        <button
          onClick={handleOpenCreate}
          className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-primary/90 focus:outline-none"
        >
          <Plus className="h-4 w-4" />
          Assign Staff to Dealership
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
            placeholder="Search staff, email, employee ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-md border border-slate-300 bg-white pl-9 pr-4 py-2 text-sm text-slate-900 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <select
            value={dealershipFilter}
            onChange={(e) => setDealershipFilter(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
          >
            <option value="all">All Dealerships</option>
            {dealerships.map((d) => (
              <option key={d._id} value={d._id}>
                {d.name} ({d.code})
              </option>
            ))}
          </select>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
          >
            <option value="all">All Roles</option>
            {ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </div>

      {/* Table Component */}
      <MembershipTable
        memberships={filteredMemberships}
        loading={loading}
        onEdit={handleOpenEdit}
        onDelete={handleDelete}
      />

      {/* Modal Component */}
      <MembershipModal
        isOpen={modalOpen}
        isEditing={isEditing}
        initialData={selectedMembership}
        users={users}
        dealerships={dealerships}
        saving={saving}
        onClose={() => setModalOpen(false)}
        onSave={handleSave}
      />
    </div>
  );
}
