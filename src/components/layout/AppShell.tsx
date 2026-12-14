"use client";

import React, { useEffect, useState } from "react";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import { useRouter, usePathname } from "next/navigation";
import { useGetMeQuery } from "@/redux/services/authApi";

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isAuthPage = pathname === "/login" || pathname === "/setup";

  const { data: meData, isLoading, isError } = useGetMeQuery(undefined, {
    skip: isAuthPage,
  });

  const user =
    meData?.success && meData.data
      ? "user" in meData.data
        ? meData.data.user
        : meData.data
      : null;

  useEffect(() => {
    if (isAuthPage || isLoading) return;
    if (isError || (meData && !user)) {
      router.push("/login");
    }
  }, [isAuthPage, isLoading, isError, meData, user, router]);

  if (isAuthPage) {
    return <main className="min-h-screen bg-slate-50">{children}</main>;
  }

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
          <p className="text-xs font-medium text-slate-500">Loading Mother Company ERP...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f8fafc] overflow-x-hidden">
      <Sidebar
        userRole={user?.role}
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
      />
      <div className="md:pl-64 flex flex-col min-h-screen min-w-0">
        <Header
          userName={user?.name}
          userRole={user?.role}
          onMenuClick={() => setMobileMenuOpen(true)}
        />
        <main className="flex-1 p-4 md:p-8 min-w-0">{children}</main>
      </div>
    </div>
  );
}
