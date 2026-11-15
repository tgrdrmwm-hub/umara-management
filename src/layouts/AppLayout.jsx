import {
  Bell,
  LogOut,
  Menu,
  Moon,
  Search,
  Sun,
  X,
  LayoutPanelLeft,
  LayoutDashboard,
  BriefcaseBusiness,
  ClipboardList,
  CalendarCheck,
  Medal,
  MoreHorizontal,
  User,
  AlertTriangle,
  Calendar,
  ChevronDown,
} from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { navigation } from "../constants/navigation";
import { useAuth } from "../hooks/useAuth";
import { cn } from "../utils/cn";
import { StaffProfileModal } from "../components/StaffProfileModal";

export function AppLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [showMyProfile, setShowMyProfile] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const isChildActive = (child) => {
    try {
      const childUrl = new URL(child.href, "http://localhost");
      const hasStatusParam = childUrl.searchParams.has("status");

      if (hasStatusParam) {
        const targetStatus = childUrl.searchParams.get("status");
        const currentStatus =
          new URLSearchParams(location.search).get("status") || "berjalan";
        return (
          location.pathname.startsWith(childUrl.pathname) &&
          targetStatus === currentStatus
        );
      }

      if (childUrl.pathname === "/") {
        return location.pathname === "/";
      }

      return (
        location.pathname === childUrl.pathname ||
        location.pathname.startsWith(`${childUrl.pathname}/`)
      );
    } catch {
      return location.pathname === child.href;
    }
  };

  const [openDropdowns, setOpenDropdowns] = useState(() => {
    const initial = {};
    navigation.forEach((item) => {
      if (item.children?.some(isChildActive)) {
        initial[item.label] = true;
      }
    });
    return initial;
  });

  const [dark, setDark] = useState(
    () => localStorage.getItem("umara_theme") === "dark",
  );

  useEffect(() => {
    navigation.forEach((item) => {
      if (item.children?.some(isChildActive)) {
        setOpenDropdowns((prev) => ({ ...prev, [item.label]: true }));
      }
    });
  }, [location.pathname, location.search]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("umara_theme", dark ? "dark" : "light");
  }, [dark]);

  const handleDropdownToggle = (label) => {
    if (sidebarCollapsed) {
      setSidebarCollapsed(false);
      setOpenDropdowns((prev) => ({ ...prev, [label]: true }));
    } else {
      setOpenDropdowns((prev) => ({
        ...prev,
        [label]: !prev[label],
      }));
    }
  };

  const filteredNav = navigation
    .map((item) => {
      // Cek izin akses menu utama (jika ada batasan roles)
      if (item.roles && !item.roles.includes(user?.role)) {
        return null;
      }

      // Cek izin akses submenu (children)
      if (item.children && item.children.length > 0) {
        const visibleChildren = item.children.filter((child) => {
          if (!child.roles) return true;
          return child.roles.includes(user?.role);
        });

        // Jika semua submenu tidak bisa diakses role ini, sembunyikan grup utama
        if (visibleChildren.length === 0) {
          return null;
        }

        return {
          ...item,
          children: visibleChildren,
        };
      }

      return item;
    })
    .filter(Boolean);

  const userInitials = user?.name
    ? user.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "U";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 overflow-x-hidden">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex flex-col border-r border-slate-200 bg-white transition-all duration-300 dark:border-white/8 dark:bg-slate-900",
          sidebarOpen ? "translate-x-0 w-64 shadow-2xl" : "-translate-x-full lg:translate-x-0",
          sidebarCollapsed ? "lg:w-16" : "lg:w-64 w-64"
        )}
      >
        {/* Logo */}
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-100 px-4 dark:border-white/8 overflow-hidden">
          <div className="flex items-center w-full justify-center lg:justify-start">
            <img 
              src="/logo-umara-horizontal.png" 
              alt="Umaratax Logo" 
              className={cn("h-7 w-auto object-contain transition-opacity duration-200 dark:brightness-0 dark:invert", sidebarCollapsed ? "hidden lg:hidden" : "block")} 
            />
            {sidebarCollapsed && (
              <img 
                src="/logo-umara.png" 
                alt="Umaratax Logo" 
                className="hidden lg:block h-7 w-7 rounded-md object-contain mx-auto" 
              />
            )}
          </div>
          <button
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 lg:hidden dark:hover:bg-white/8 absolute right-4"
            onClick={() => setSidebarOpen(false)}
            aria-label="Tutup menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto px-3 py-3 overflow-x-hidden">
          <div className="space-y-1">
            {filteredNav.map((item) => {
              if (item.children && item.children.length > 0) {
                const isParentActive = item.children.some(isChildActive);
                const isOpen = Boolean(openDropdowns[item.label]);

                return (
                  <div key={item.label} className="space-y-1">
                    <button
                      type="button"
                      onClick={() => handleDropdownToggle(item.label)}
                      title={sidebarCollapsed ? item.label : undefined}
                      className={cn(
                        "flex w-full items-center rounded-lg transition-colors overflow-hidden text-left cursor-pointer",
                        sidebarCollapsed
                          ? "justify-center py-2.5 px-0"
                          : "justify-between px-3 py-2.5",
                        isParentActive
                          ? "bg-slate-100 text-slate-900 font-semibold dark:bg-slate-800 dark:text-slate-100"
                          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/8 dark:hover:text-slate-100",
                      )}
                    >
                      <div
                        className={cn(
                          "flex items-center",
                          sidebarCollapsed ? "justify-center" : "gap-2.5",
                        )}
                      >
                        <item.icon
                          className={cn(
                            "shrink-0",
                            sidebarCollapsed ? "h-5 w-5" : "h-4 w-4",
                            isParentActive
                              ? "text-blue-600 dark:text-blue-400"
                              : "text-slate-500 dark:text-slate-400",
                          )}
                        />
                        {!sidebarCollapsed && (
                          <span className="text-sm font-medium whitespace-nowrap">
                            {item.label}
                          </span>
                        )}
                      </div>
                      {!sidebarCollapsed && (
                        <ChevronDown
                          className={cn(
                            "h-4 w-4 shrink-0 transition-transform duration-200 text-slate-400",
                            isOpen ? "rotate-180" : "",
                          )}
                        />
                      )}
                    </button>

                    {/* Submenu Dropdown */}
                    {isOpen && !sidebarCollapsed && (
                      <div className="pl-3 pr-1 space-y-1 py-0.5 animate-in slide-in-from-top-1 duration-150">
                        {item.children.map((sub) => {
                          const isSubActive = isChildActive(sub);
                          const SubIcon = sub.icon;

                          return (
                            <NavLink
                              key={sub.href}
                              to={sub.href}
                              onClick={() => setSidebarOpen(false)}
                              className={cn(
                                "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs transition-colors",
                                isSubActive
                                  ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-bold shadow-xs"
                                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/8 dark:hover:text-slate-100",
                              )}
                            >
                              {sub.status ? (
                                <span
                                  className={cn(
                                    "h-2 w-2 rounded-full shrink-0",
                                    sub.status === "close"
                                      ? "bg-emerald-500"
                                      : "bg-blue-500",
                                  )}
                                />
                              ) : SubIcon ? (
                                <SubIcon
                                  className={cn(
                                    "h-3.5 w-3.5 shrink-0",
                                    isSubActive
                                      ? "text-white dark:text-slate-900"
                                      : "text-slate-400",
                                  )}
                                />
                              ) : (
                                <span
                                  className={cn(
                                    "h-1.5 w-1.5 rounded-full shrink-0",
                                    isSubActive
                                      ? "bg-white dark:bg-slate-900"
                                      : "bg-slate-400",
                                  )}
                                />
                              )}
                              <span className="truncate">{sub.label}</span>
                            </NavLink>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <NavLink
                  key={item.href}
                  to={item.href}
                  onClick={() => setSidebarOpen(false)}
                  title={sidebarCollapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    cn(
                      "flex items-center rounded-lg transition-colors overflow-hidden",
                      sidebarCollapsed
                        ? "justify-center py-2.5 px-0"
                        : "gap-2.5 px-3 py-2.5",
                      isActive
                        ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-xs font-semibold"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/8 dark:hover:text-slate-100",
                    )
                  }
                >
                  <item.icon
                    className={cn(
                      "shrink-0",
                      sidebarCollapsed ? "h-5 w-5" : "h-4 w-4",
                    )}
                  />
                  {!sidebarCollapsed && (
                    <span className="text-sm font-medium whitespace-nowrap">
                      {item.label}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </div>
        </nav>

        {/* User info at bottom */}
        <div className="shrink-0 border-t border-slate-100 p-3 dark:border-white/8">
          <button
            type="button"
            onClick={() => setShowMyProfile(true)}
            title="Klik untuk lihat & edit profil biodata saya"
            className={cn(
              "flex w-full items-center rounded-lg py-2 transition-colors hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer text-left",
              sidebarCollapsed ? "justify-center px-0" : "gap-2.5 px-2",
            )}
          >
            {user?.avatar &&
            (user.avatar.startsWith("http") ||
              user.avatar.startsWith("data:image")) ? (
              <img
                src={user.avatar}
                alt={user.name}
                className="h-8 w-8 rounded-full object-cover shrink-0 ring-1 ring-slate-200 dark:ring-white/10"
              />
            ) : (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white dark:bg-slate-100 dark:text-slate-900">
                {userInitials}
              </div>
            )}
            {!sidebarCollapsed && (
              <div className="min-w-0 flex-1 overflow-hidden">
                <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {user?.name}
                </p>
                <p className="truncate text-[10px] capitalize text-slate-500 dark:text-slate-400">
                  {user?.role?.replace("_", " ")}
                </p>
              </div>
            )}
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className={cn("transition-all duration-300 min-w-0", sidebarCollapsed ? "lg:pl-16" : "lg:pl-64")}>
        {/* Top header */}
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 sm:gap-3 border-b border-slate-200/80 bg-white/95 px-3 sm:px-4 backdrop-blur-md dark:border-white/8 dark:bg-slate-950/95">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSidebarOpen(true)}
            className="lg:hidden shrink-0 h-9 w-9"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </Button>
          
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="hidden lg:flex shrink-0 h-9 w-9"
            aria-label="Toggle sidebar"
          >
            <LayoutPanelLeft className="h-4 w-4" />
          </Button>

          <div className="relative max-w-xs flex-1 hidden sm:block">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <Input placeholder="Cari..." className="pl-8 h-8 text-xs" />
          </div>

          <div className="ml-auto flex items-center gap-1 sm:gap-1.5 shrink-0">
            {/* Tombol Cepat Profil Saya */}
            <button
              type="button"
              onClick={() => setShowMyProfile(true)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-slate-800 transition text-slate-700 dark:text-slate-200 cursor-pointer"
              title="Edit & Lengkapi Profil Biodata Saya"
            >
              <User className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              <span className="hidden sm:inline">Profil Saya</span>
              {(!user?.joinDate || !user?.phone) && (
                <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" title="Tanggal bergabung/biodata belum lengkap" />
              )}
            </button>

            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 sm:h-9 sm:w-9"
              onClick={() => setDark((v) => !v)}
              aria-label="Toggle theme"
            >
              {dark ? (
                <Sun className="h-4 w-4 text-amber-500" />
              ) : (
                <Moon className="h-4 w-4 text-slate-600" />
              )}
            </Button>
            <Button variant="ghost" size="icon" className="h-8 w-8 sm:h-9 sm:w-9" aria-label="Notifications">
              <Bell className="h-4 w-4 text-slate-600 dark:text-slate-400" />
            </Button>
            <div className="mx-0.5 sm:mx-1 h-5 w-px bg-slate-200 dark:bg-white/10" />
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 sm:h-9 sm:w-9 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30"
              onClick={logout}
              aria-label="Logout"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-screen-xl min-w-0 px-3 py-4 sm:px-5 sm:py-6 lg:px-8 pb-20 lg:pb-8">
          {/* Banner Pengingat Kelengkapan Profil & Tanggal Bergabung */}
          {user && user.role !== "owner" && (!user.joinDate || !user.phone || !user.address) && (
            <div className="mb-4 rounded-xl border border-amber-300/80 bg-amber-50/90 dark:border-amber-500/30 dark:bg-amber-950/40 p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-amber-950 dark:text-amber-200 shadow-2xs">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-lg bg-amber-200/80 dark:bg-amber-800/50 text-amber-800 dark:text-amber-300 shrink-0">
                  <AlertTriangle className="h-4 w-4" />
                </div>
                <div>
                  <span className="font-bold">Lengkapi Tanggal Bergabung & Profil Anda:</span>
                  <span className="ml-1 text-slate-700 dark:text-slate-300">
                    Halo {user.name}, tanggal bergabung dan biodata Anda di profil pribadi belum lengkap. Lengkapi sekarang agar skenario gaji dan presensi Anda tercatat otomatis.
                  </span>
                </div>
              </div>
              <Button
                size="sm"
                onClick={() => setShowMyProfile(true)}
                className="shrink-0 bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs h-7 px-3"
              >
                Lengkapi Profil Sekarang →
              </Button>
            </div>
          )}

          <Outlet />
        </main>

        {/* Mobile Bottom Navigation Bar */}
        <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-white/10 px-1 py-1.5 flex items-center justify-around shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
          <NavLink
            to="/dashboard"
            className={({ isActive }) =>
              cn(
                "flex flex-col items-center justify-center py-1 px-2 rounded-lg text-[10px] font-medium transition-colors select-none",
                isActive
                  ? "text-blue-600 dark:text-blue-400 font-bold"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              )
            }
          >
            <LayoutDashboard className="h-4 w-4 mb-0.5" />
            <span>Beranda</span>
          </NavLink>

          <NavLink
            to="/clients"
            className={({ isActive }) =>
              cn(
                "flex flex-col items-center justify-center py-1 px-2 rounded-lg text-[10px] font-medium transition-colors select-none",
                isActive
                  ? "text-blue-600 dark:text-blue-400 font-bold"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              )
            }
          >
            <BriefcaseBusiness className="h-4 w-4 mb-0.5" />
            <span>Client</span>
          </NavLink>

          <NavLink
            to="/tasks"
            className={({ isActive }) =>
              cn(
                "flex flex-col items-center justify-center py-1 px-2 rounded-lg text-[10px] font-medium transition-colors select-none",
                isActive
                  ? "text-blue-600 dark:text-blue-400 font-bold"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              )
            }
          >
            <ClipboardList className="h-4 w-4 mb-0.5" />
            <span>Task</span>
          </NavLink>

          <NavLink
            to="/attendance"
            className={({ isActive }) =>
              cn(
                "flex flex-col items-center justify-center py-1 px-2 rounded-lg text-[10px] font-medium transition-colors select-none",
                isActive
                  ? "text-blue-600 dark:text-blue-400 font-bold"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              )
            }
          >
            <CalendarCheck className="h-4 w-4 mb-0.5" />
            <span>Presensi</span>
          </NavLink>

          <NavLink
            to="/points"
            className={({ isActive }) =>
              cn(
                "flex flex-col items-center justify-center py-1 px-2 rounded-lg text-[10px] font-medium transition-colors select-none",
                isActive
                  ? "text-blue-600 dark:text-blue-400 font-bold"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              )
            }
          >
            <Medal className="h-4 w-4 mb-0.5" />
            <span>Point</span>
          </NavLink>

          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="flex flex-col items-center justify-center py-1 px-2 rounded-lg text-[10px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 select-none"
          >
            <MoreHorizontal className="h-4 w-4 mb-0.5" />
            <span>Semua</span>
          </button>
        </nav>
      </div>

      {/* Modal Biodata Profil Saya */}
      <StaffProfileModal
        user={user}
        isOpen={showMyProfile}
        onClose={() => setShowMyProfile(false)}
        canEdit={true}
      />
    </div>
  );
}
