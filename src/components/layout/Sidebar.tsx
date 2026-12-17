"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Package,
  Layers,
  Tags,
  Warehouse,
  Truck,
  ShoppingCart,
  Users,
  Building2,
  RotateCcw,
  CreditCard,
  Receipt,
  BookOpen,
  BarChart3,
  UserCog,
  ShieldAlert,
  ChevronRight,
  LogOut,
  Sliders,
  Cpu,
  Store,
  Briefcase,
  Network,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useLogoutMutation } from "@/redux/services/authApi";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: string;
}

const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Dealerships", href: "/dealerships", icon: Store },
  { label: "Principal Companies", href: "/principal-companies", icon: Briefcase },
  { label: "Warehouses", href: "/warehouses", icon: Warehouse },
  { label: "Dealership Staff", href: "/dealership-memberships", icon: Network },
  { label: "Business Settings", href: "/business", icon: Sliders },
  { label: "External Integrations", href: "/integrations", icon: Cpu },
  { label: "Products & Variants", href: "/products", icon: Package },
  { label: "Categories & Brands", href: "/categories", icon: Layers },
  { label: "Pricing Management", href: "/pricing", icon: Tags },
  { label: "Central Inventory", href: "/inventory", icon: Warehouse },
  { label: "Purchase Orders", href: "/purchases", icon: Truck },
  { label: "Sales Orders", href: "/orders", icon: ShoppingCart },
  { label: "Order Planning", href: "/delivery/order-planning", icon: Truck },
  { label: "Delivery & Dispatch", href: "/delivery", icon: Truck },
  { label: "Customers / Retailers", href: "/customers", icon: Users },
  { label: "Vendors / Suppliers", href: "/vendors", icon: Building2 },
  { label: "Returns Management", href: "/returns", icon: RotateCcw },
  { label: "Payments & Receipts", href: "/payments", icon: CreditCard },
  { label: "Operating Expenses", href: "/expenses", icon: Receipt },
  { label: "Financial Accounts", href: "/accounts", icon: BookOpen },
  { label: "Business Reports", href: "/reports", icon: BarChart3 },
  { label: "Staff & User Roles", href: "/users", icon: UserCog },
  { label: "Audit Logs", href: "/audit-logs", icon: ShieldAlert },
];

export function Sidebar({
  userRole,
  isOpen = false,
  onClose,
}: {
  userRole?: string;
  isOpen?: boolean;
  onClose?: () => void;
}) {
  const pathname = usePathname();
  const [logout] = useLogoutMutation();

  const handleLogout = async () => {
    try {
      await logout().unwrap();
    } finally {
      window.location.href = "/login";
    }
  };

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-20 bg-transparent md:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        className={cn(
          "fixed left-0 top-0 z-30 flex h-screen w-64 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-transform duration-200 md:translate-x-0",
          isOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
      <div className="flex h-16 items-center gap-3 border-b border-sidebar-border px-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-800 border border-slate-700 text-sky-400 text-xs font-semibold">
          MC
        </div>
        <div>
          <h2 className="text-sm font-semibold text-white">
            Mother Company
          </h2>
          <p className="text-xs text-slate-400">Enterprise ERP</p>
        </div>
      </div>

      {/* Navigation Links */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const isActive =
            pathname === item.href || pathname?.startsWith(`${item.href}/`);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors border",
                isActive
                  ? "bg-slate-800 text-white border-slate-700"
                  : "border-transparent text-slate-300 hover:bg-slate-800/70 hover:text-white"
              )}
            >
              <div className="flex items-center gap-2.5">
                <Icon className={cn("h-4 w-4", isActive ? "text-sky-400" : "text-slate-400")} />
                <span>{item.label}</span>
              </div>
              {isActive && <ChevronRight className="h-4 w-4 text-slate-400" />}
            </Link>
          );
        })}
      </div>

      {/* Footer Profile & Logout */}
      <div className="border-t border-sidebar-border p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="text-xs text-slate-400">
            Role:{" "}
            <span className="font-medium capitalize text-slate-200">
              {userRole?.replace(/_/g, " ") || "Admin"}
            </span>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-md border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-medium text-red-300 hover:bg-red-950/40 hover:text-red-200 transition-colors"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </aside>
    </>
  );
}
