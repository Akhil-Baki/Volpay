import React, { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  Bell,
  CheckSquare,
  ChevronDown,
  CreditCard,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Terminal,
  Users,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/common/BrandLogo";
import { SearchInput } from "@/components/ui/FormPrimitives";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { apiRequest } from "@/services/api";
import { cn, formatRelativeTime } from "@/lib/utils";
import type { DashboardSummary, SubscriptionState } from "@/types";

const WORKSPACE_NAV = [
  { to: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { to: "/projects", label: "Projects", icon: FolderKanban },
  { to: "/tasks", label: "Tasks", icon: CheckSquare },
  { to: "/approvals", label: "Approvals", icon: ShieldCheck },
  { to: "/activity", label: "Activity", icon: Activity },
];

const MANAGE_NAV = [
  { to: "/clients", label: "Clients", icon: Users },
  { to: "/billing", label: "Billing", icon: CreditCard },
  { to: "/settings", label: "Settings", icon: Settings },
];

interface AppLayoutProps {
  title: string;
  subtitle?: string;
  breadcrumb?: string;
  primaryAction?: React.ReactNode;
  children: React.ReactNode;
}

export function AppLayout({ title, subtitle, breadcrumb, primaryAction, children }: AppLayoutProps) {
  const { user, workspace, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const { data: summary } = useQuery<DashboardSummary>({
    queryKey: ["dashboard-summary"],
    queryFn: () => apiRequest<DashboardSummary>("/api/dashboard/summary"),
    staleTime: 30_000,
  });

  const { data: sub } = useQuery<SubscriptionState>({
    queryKey: ["billing-subscription"],
    queryFn: () => apiRequest<SubscriptionState>("/api/billing/subscription"),
    staleTime: 60_000,
  });

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  async function handleLogout() {
    await logout();
    navigate("/login");
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (globalSearch.trim()) {
      navigate(`/projects?q=${encodeURIComponent(globalSearch.trim())}`);
    }
  }

  const initials = (user?.full_name || "U")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

  const pendingNotifCount = summary?.pending_approvals_count ?? 0;

  const renderSidebar = (isMobile = false) => {
    const isCompact = !isMobile && collapsed;
    return (
      <div className="flex h-full flex-col bg-white dark:bg-[#10131E] border-r border-[#E8EAF0] dark:border-slate-800">
        <div className="flex h-16 items-center justify-between px-4 border-b border-[#E8EAF0] dark:border-slate-800">
          <Link to="/dashboard" className="min-w-0">
            <BrandLogo showWordmark={!isCompact} />
          </Link>
          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg p-1.5 text-[#737789] hover:bg-[#F8F9FC] dark:hover:bg-slate-800"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="hidden lg:inline-flex rounded-lg p-1.5 text-[#737789] hover:bg-[#F8F9FC] dark:hover:bg-slate-800 hover:text-[#171923] dark:hover:text-white transition"
              title={isCompact ? "Expand sidebar" : "Collapse sidebar"}
              aria-label={isCompact ? "Expand sidebar" : "Collapse sidebar"}
            >
              {isCompact ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
          <div>
            {!isCompact && (
              <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#737789]">
                Workspace
              </p>
            )}
            <nav className="space-y-1">
              {WORKSPACE_NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    title={isCompact ? item.label : undefined}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        "flex items-center gap-2.5 rounded-[10px] px-3 py-2 text-sm font-medium transition",
                        isCompact && "justify-center px-2",
                        isActive || (item.to === "/projects" && location.pathname.startsWith("/projects/"))
                          ? "bg-[#EEF0FF] text-[#635BFF] dark:bg-[#635BFF]/15 dark:text-indigo-300"
                          : "text-[#737789] hover:bg-[#F8F9FC] hover:text-[#171923] dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-white"
                      )
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {!isCompact && <span>{item.label}</span>}
                  </NavLink>
                );
              })}
            </nav>
          </div>

          <div>
            {!isCompact && (
              <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#737789]">
                Manage
              </p>
            )}
            <nav className="space-y-1">
              {MANAGE_NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    title={isCompact ? item.label : undefined}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        "flex items-center gap-2.5 rounded-[10px] px-3 py-2 text-sm font-medium transition",
                        isCompact && "justify-center px-2",
                        isActive
                          ? "bg-[#EEF0FF] text-[#635BFF] dark:bg-[#635BFF]/15 dark:text-indigo-300"
                          : "text-[#737789] hover:bg-[#F8F9FC] hover:text-[#171923] dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-white"
                      )
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {!isCompact && <span>{item.label}</span>}
                  </NavLink>
                );
              })}
            </nav>
          </div>
        </div>

        {/* Sidebar Bottom */}
        <div className="border-t border-[#E8EAF0] dark:border-slate-800 p-3 space-y-3">
          {!isCompact && sub?.plan_code === "starter" && (
            <Link
              to="/billing"
              className="block rounded-[12px] border border-[#635BFF]/20 bg-gradient-to-br from-[#EEF0FF] via-white to-[#F0F7FF] dark:from-[#635BFF]/15 dark:via-[#161A29] dark:to-[#131622] p-3.5 transition hover:border-[#635BFF]/40"
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#635BFF] dark:text-indigo-300">
                <Sparkles className="h-3.5 w-3.5" />
                Upgrade to Solo
              </div>
              <p className="mt-1 text-[11px] text-[#737789] dark:text-slate-400 leading-snug">
                Unlock 10 active projects, unlimited clients &amp; 3 team seats.
              </p>
            </Link>
          )}

          {!isCompact && (
            <div className="rounded-[10px] bg-[#F8F9FC] dark:bg-[#161A29] px-3 py-2.5 border border-[#E8EAF0] dark:border-slate-800">
              <p className="text-xs font-semibold text-[#171923] dark:text-white truncate">
                {workspace?.name || "Workspace"}
              </p>
              <p className="text-[11px] text-[#737789] truncate">{user?.email}</p>
            </div>
          )}

          <div className={cn("flex items-center gap-2", isCompact && "flex-col")}>
            <button
              type="button"
              onClick={toggleTheme}
              className="w-full cf-btn-secondary py-2 px-2.5 text-xs"
              aria-label="Toggle theme"
              title={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
            >
              {theme === "light" ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
              {!isCompact && <span>{theme === "light" ? "Dark" : "Light"}</span>}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="w-full cf-btn-secondary py-2 px-2.5 text-xs text-rose-600 dark:text-rose-400"
              title="Log out"
            >
              <LogOut className="h-3.5 w-3.5" />
              {!isCompact && <span>Log out</span>}
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen flex bg-[#F8F9FC] dark:bg-[#0B0D14]">
      {/* Desktop sidebar */}
      <aside className={cn("hidden lg:block shrink-0 sticky top-0 h-screen transition-all duration-200", collapsed ? "w-[74px]" : "w-64")}>
        {renderSidebar(false)}
      </aside>

      {/* Mobile sidebar drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-64 max-w-[80vw] h-full">{renderSidebar(true)}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white/90 dark:bg-[#10131E]/90 backdrop-blur border-b border-[#E8EAF0] dark:border-slate-800 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg p-2 text-[#737789] hover:bg-[#F8F9FC]"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              {breadcrumb && <p className="text-[11px] font-medium text-[#737789]">{breadcrumb}</p>}
              <h1 className="text-base sm:text-lg font-semibold text-[#171923] dark:text-white truncate">
                {title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <form onSubmit={handleSearchSubmit} className="hidden md:block w-60">
              <SearchInput
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                onClear={() => setGlobalSearch("")}
                placeholder="Search projects..."
                className="h-9 bg-[#F8F9FC] dark:bg-[#0B0D14]"
              />
            </form>

            {/* Notifications popover */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                className="relative flex h-9 w-9 items-center justify-center rounded-[10px] border border-[#E8EAF0] dark:border-slate-700 bg-white dark:bg-[#131622] text-[#737789] hover:text-[#171923] dark:hover:text-white transition"
              >
                <Bell className="h-4 w-4" />
                {pendingNotifCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#635BFF] px-1 text-[10px] font-bold text-white">
                    {pendingNotifCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-[12px] border border-[#E8EAF0] dark:border-slate-800 bg-white dark:bg-[#131622] shadow-xl z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#E8EAF0] dark:border-slate-800 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#737789]">
                      Workspace Updates
                    </span>
                    <Link
                      to="/activity"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs font-medium text-[#635BFF] hover:underline"
                    >
                      View all
                    </Link>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#E8EAF0] dark:divide-slate-800">
                    {!summary?.recent_activity?.length ? (
                      <p className="p-5 text-center text-xs text-[#737789]">No recent updates.</p>
                    ) : (
                      summary.recent_activity.slice(0, 5).map((act) => (
                        <div key={act.id} className="px-4 py-3 text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#171923] dark:text-white inline-flex items-center gap-1">
                              {act.actor_type === "claude" && <Terminal className="h-3 w-3 text-[#635BFF]" />}
                              {act.actor}
                            </span>
                            <span className="text-[11px] text-[#737789]">{formatRelativeTime(act.created_at)}</span>
                          </div>
                          <p className="text-[#737789] dark:text-slate-400">{act.description}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {primaryAction ?? (
              <Link to="/projects?new=1" className="cf-btn-primary h-9 py-0 px-3.5 text-xs sm:text-sm">
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">New Project</span>
              </Link>
            )}

            {/* Profile menu */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                className="flex items-center gap-2 rounded-[10px] border border-[#E8EAF0] dark:border-slate-700 bg-white dark:bg-[#131622] px-2 py-1 hover:bg-[#F8F9FC] dark:hover:bg-slate-800 transition"
                aria-label="Profile menu"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#635BFF] text-xs font-semibold text-white">
                  {initials}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-[#737789] hidden sm:block" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-[12px] border border-[#E8EAF0] dark:border-slate-800 bg-white dark:bg-[#131622] shadow-xl z-50 py-1.5 text-sm">
                  <div className="px-3.5 py-2 border-b border-[#E8EAF0] dark:border-slate-800">
                    <p className="font-semibold text-xs truncate">{user?.full_name}</p>
                    <p className="text-[11px] text-[#737789] truncate">{workspace?.name}</p>
                  </div>
                  <Link
                    to="/settings"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 px-3.5 py-2 text-xs hover:bg-[#F8F9FC] dark:hover:bg-slate-800"
                  >
                    <Settings className="h-3.5 w-3.5 text-[#737789]" /> Settings &amp; Claude MCP
                  </Link>
                  <Link
                    to="/billing"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 px-3.5 py-2 text-xs hover:bg-[#F8F9FC] dark:hover:bg-slate-800"
                  >
                    <CreditCard className="h-3.5 w-3.5 text-[#737789]" /> Billing &amp; Plan
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2 px-3.5 py-2 text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-left"
                  >
                    <LogOut className="h-3.5 w-3.5" /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {subtitle && <p className="text-sm text-[#737789] dark:text-slate-400 mb-6">{subtitle}</p>}
          {children}
        </main>
      </div>
    </div>
  );
}
