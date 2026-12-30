import { useState, useEffect } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  Wallet,
  ReceiptText,
  Users,
  BarChart3,
  X,
  ChevronDown,
  ChevronLeft,
  Home,
  LogOut,
  NotebookText,
  Image,
  CalendarDays,
  ArrowLeftRight,
  Landmark,
  List,
  Layers,
  CircleDollarSign,
  ShieldCheck,
  ListChecks,
  DatabaseBackup,
} from "lucide-react";

import { useAuth } from "../PrivateRouter/AuthContext";

/* ================= NAV SECTIONS ================= */
const navSections = [
  {
    title: "Main",
    items: [
      { path: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
      {
        label: "More",
        icon: Landmark,
        children: [
          {
            path: "/admin/expensive/category",
            label: "Categories",
            icon: Layers,
          },
          {
            path: "/admin/more/income",
            label: "All Income",
            icon: CircleDollarSign,
          },
          {
            path: "/admin/more/transfer",
            label: "Transfer Amount",
            icon: ArrowLeftRight,
          },
        ],
      },
      {
        path: "/admin/expensive/all",
        label: "Expensive",
        icon: ReceiptText,
      },
    ],
  },
  {
    title: "Workspace",
    items: [
      {
        path: "/admin/planner/calendar",
        label: "Calendar",
        icon: CalendarDays,
      },
      {
        path: "/admin/planner/todos",
        label: "To-Do List",
        icon: ListChecks,
      },
      { path: "/admin/users/memories", label: "Memories", icon: Image },
      { path: "/admin/users/diary", label: "My Diary", icon: NotebookText },
      { path: "/admin/users/all", label: "Customers", icon: Users },
    ],
  },
  {
    title: "System",
    items: [
      { path: "/admin/reports", label: "Reports", icon: BarChart3 },
      // { path: "/admin/settings", label: "Security", icon: ShieldCheck },
      { path: "/admin/backup", label: "Backup & Import", icon: DatabaseBackup },
    ],
  },
];

const navItems = navSections.flatMap((section) => section.items);

/* ================= SIDEBAR ================= */
const Sidebar = ({ isOpen, onClose, collapsed, onToggleCollapse, onLogoutClick }) => {
  const { profileName, user, role } = useAuth();
  const showAccountProfile =
    String(user?.email || "").trim().toLowerCase() === "dhivakarp305@gmail.com";
  const location = useLocation();
  const [orderCounts, setOrderCounts] = useState({
    all: 0,
    new: 0,
    delivery: 0,
    cancelled: 0,
  });

  useEffect(() => {
    setOrderCounts({ all: 0, new: 0, delivery: 0, cancelled: 0 });
  }, []);

  /* ================= HELPERS & LOGIC ================= */
  const isChildActive = (path) => {
    const currentPath = location.pathname;
    if (!path) return false;
    return currentPath === path || currentPath.startsWith(path + "/");
  };

  const isActiveRoute = (item) => {
    const currentPath = location.pathname;

    // 1. Strict exact match for root routes to prevent Dashboard/BackHome overlap
    if (item.path === "/" || item.path === "/admin" || item.exact) {
      return currentPath === item.path;
    }

    // 2. Dropdown parent check: check if any child is perfectly active or a sub-path
    if (item.children) {
      return item.children.some((child) => isChildActive(child.path));
    }

    // 3. Normal item check: match exact or match as a parent path (with boundary)
    return isChildActive(item.path);
  };

  const [openMenu, setOpenMenu] = useState(() => {
    const activeItem = navItems.find(
      (item) => item.children && isActiveRoute(item),
    );
    return activeItem ? activeItem.label : null;
  });

  useEffect(() => {
    const activeParent = navItems.find(
      (item) =>
        item.children &&
        item.children.some(
          (child) =>
            location.pathname === child.path ||
            location.pathname.startsWith(child.path + "/"),
        ),
    );
    if (activeParent) {
      setOpenMenu(activeParent.label);
    }
  }, [location.pathname]);

  /* Dropdown logic - only one open at a time */
  const toggleMenu = (label) => {
    setOpenMenu((prev) => (prev === label ? null : label));
  };

  return (
    <>
      {/* ========== MOBILE OVERLAY ========== */}
      <div
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden
        transition-opacity ${isOpen ? "opacity-100 visible" : "opacity-0 invisible"}`}
      />

      {/* ========== SIDEBAR ========== */}
      <aside
        className={`
        fixed top-0 left-0 z-50 h-full
        bg-sidebar border-r border-white/5
        font-sans
        
        flex flex-col transition-all duration-300
        ${isOpen ? "translate-x-0" : "-translate-x-full"}
        lg:translate-x-0
        ${collapsed ? "lg:w-20 w-full" : "w-full lg:w-80"}
      `}
      >
        {/* ========== LOGO ========== */}
        <div
          className={`relative overflow-hidden border-b border-white/[0.08] py-5 ${
            collapsed ? "px-2" : "px-5"
          }`}
        >
          {/* Subtle atmospheric grid, arcs & watermark (inspired reference layout) */}
          {!collapsed && (
            <>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-[0.06]"
                style={{
                  backgroundImage:
                    "linear-gradient(to right, rgba(253,230,138,0.5) 1px, transparent 1px), linear-gradient(to bottom, rgba(253,230,138,0.5) 1px, transparent 1px)",
                  backgroundSize: "26px 26px",
                }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -left-8 top-1/2 -translate-y-1/2 h-32 w-32 rounded-full bg-emerald-400/12 blur-2xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-12 top-1/2 -translate-y-1/2 h-36 w-36 rounded-full border border-sidebar-gold-light/12"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-4 -bottom-10 h-32 w-32 rounded-full border border-sidebar-gold-light/10"
              />
              <NotebookText
                aria-hidden="true"
                className="pointer-events-none absolute right-2 bottom-2 h-11 w-11 -rotate-12 text-sidebar-gold-soft/[0.07]"
              />
            </>
          )}

          <div
            className={`relative z-10 flex items-center ${
              collapsed ? "justify-center" : "gap-4 pr-9 lg:pr-0"
            }`}
          >
            {/* Rounded-square emblem tile with gold glow */}
            <div
              className={`shrink-0 rounded-2xl bg-gradient-to-br from-[#0e3824] to-[#051810] ring-1 ring-sidebar-gold-light/45 shadow-[0_0_24px_-6px_rgba(245,196,81,0.45),inset_0_1px_0_rgba(255,255,255,0.12)] flex items-center justify-center ${
                collapsed ? "w-11 h-11 p-1" : "w-[60px] h-[60px] p-1.5"
              }`}
            >
              <div className="h-full w-full overflow-hidden rounded-full bg-[#082411] ring-1 ring-sidebar-gold/30">
                <img
                  src="/logo.png"
                  alt="Life Ledger"
                  className="h-full w-full object-cover scale-[1.12] translate-y-[1.3%]"
                  onError={(e) => {
                    e.target.src =
                      "https://ui-avatars.com/api/?name=LL&background=1B4D22&color=FDE68A";
                  }}
                />
              </div>
            </div>

            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="text-[21px] leading-none font-extrabold tracking-tight text-white truncate">
                  Life{" "}
                  <span className="bg-gradient-to-r from-sidebar-gold-soft via-sidebar-gold-light to-sidebar-gold bg-clip-text text-transparent">
                    Ledger
                  </span>
                </p>
                <p className="mt-1.5 text-[12px] leading-none font-medium text-white/70 truncate">
                  Take Control of Your Life.
                </p>
                <div className="mt-2.5 inline-flex items-center gap-2 rounded-full border border-sidebar-gold-light/35 bg-sidebar-gold/15 px-3 py-1 backdrop-blur-sm shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 shrink-0 rounded-full bg-sidebar-gold-dot shadow-[0_0_8px_rgba(252,211,77,0.95)]"
                  />
                  <span className="text-[10px] leading-none font-bold uppercase tracking-[0.18em] text-sidebar-gold-soft">
                    Admin Panel
                  </span>
                </div>
              </div>
            )}
          </div>

          <button
            onClick={onClose}
            aria-label="Close sidebar"
            className="absolute right-3 top-1/2 -translate-y-1/2 z-20 rounded-full bg-white/10 p-2 text-white transition-all hover:bg-white/20 lg:hidden"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ========== NAVIGATION ========== */}
        <nav className="flex-1 overflow-y-auto px-3 py-5 hide-scrollbar">
          {navSections
            .map((section) => ({
              ...section,
              items: section.items.filter(
                (item) => item.label !== "Customers" || showAccountProfile,
              ),
            }))
            .filter((section) => section.items.length > 0)
            .map((section, sectionIndex) => (
              <div
                key={section.title}
                className={sectionIndex === 0 ? "space-y-1.5" : "mt-5 space-y-1.5"}
              >
                {collapsed ? (
                  sectionIndex > 0 && (
                    <div
                      aria-hidden="true"
                      className="mx-2 mb-3 h-px bg-gradient-to-r from-transparent via-sidebar-gold-light/25 to-transparent"
                    />
                  )
                ) : (
                  <div className="mb-1.5 flex items-center gap-2 px-3">
                    <span
                      aria-hidden="true"
                      className="h-1 w-1 shrink-0 rounded-full bg-sidebar-gold-dot/80 shadow-[0_0_6px_rgba(252,211,77,0.7)]"
                    />
                    <span className="shrink-0 text-[10px] font-bold uppercase tracking-[0.22em] text-sidebar-gold-soft/70">
                      {section.title}
                    </span>
                    <span
                      aria-hidden="true"
                      className="h-px flex-1 bg-gradient-to-r from-sidebar-gold-light/25 to-transparent"
                    />
                  </div>
                )}

                {section.items.map((item) => {
            const Icon = item.icon;

            /* ===== DROPDOWN ITEM ===== */
            if (item.children) {
              const isMenuOpen = openMenu === item.label;
              const isAnyChildActive = isActiveRoute(item);
              const showParentAccent = isAnyChildActive && (collapsed || !isMenuOpen);

              return (
                <div key={item.label} className="space-y-1">
                  <button
                    type="button"
                    onClick={() => toggleMenu(item.label)}
                    title={collapsed ? item.label : undefined}
                    aria-label={collapsed ? item.label : undefined}
                    aria-expanded={!collapsed ? isMenuOpen : undefined}
                    className={`
                      group relative w-full flex items-center rounded-xl border transition-all duration-200 overflow-hidden
                      ${collapsed ? "justify-center px-0 py-3" : "gap-3 px-3 py-3"}
                      ${
                        showParentAccent
                          ? "bg-gradient-to-r from-sidebar-gold/20 via-sidebar-gold-light/10 to-white/[0.03] border-sidebar-gold-light/30 text-sidebar-gold-cream shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_10px_24px_-12px_rgba(212,175,55,0.55)]"
                          : isAnyChildActive
                            ? "bg-white/[0.06] border-sidebar-gold-light/20 text-white"
                            : isMenuOpen
                              ? "bg-white/[0.05] border-white/10 text-white"
                              : "border-transparent text-white/65 hover:bg-white/[0.04] hover:text-white"
                      }
                    `}
                  >
                    {showParentAccent && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-1/2 -translate-y-1/2 h-6 w-1 rounded-r-full bg-gradient-to-b from-sidebar-gold-soft via-sidebar-gold-light to-sidebar-gold shadow-[0_0_12px_rgba(251,191,36,0.8)]"
                      />
                    )}

                    <span
                      className={`
                        w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-all duration-200
                        ${
                          isAnyChildActive
                            ? "bg-sidebar-gold/20 text-sidebar-gold-soft ring-1 ring-sidebar-gold-light/35 shadow-[0_0_16px_-4px_rgba(251,191,36,0.5)]"
                            : isMenuOpen
                              ? "bg-white/10 text-white"
                              : "bg-white/[0.04] text-white/60 group-hover:bg-white/[0.09] group-hover:text-white"
                        }
                      `}
                    >
                      <Icon className="w-[18px] h-[18px]" />
                    </span>

                    {!collapsed && (
                      <>
                        <span
                          className={`flex-1 text-left text-sm tracking-wide truncate ${
                            isAnyChildActive || isMenuOpen ? "font-semibold" : "font-medium"
                          }`}
                        >
                          {item.label}
                          {item.label === "Orders" && orderCounts.all > 0 && (
                            <span className="ml-2 inline-block bg-red-500 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                              {orderCounts.all}
                            </span>
                          )}
                        </span>
                        {isAnyChildActive && !isMenuOpen && (
                          <span
                            aria-hidden="true"
                            className="w-1.5 h-1.5 rounded-full bg-sidebar-gold-dot shadow-[0_0_8px_rgba(252,211,77,0.9)]"
                          />
                        )}
                        <ChevronDown
                          className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                            isMenuOpen ? "rotate-180 text-sidebar-gold-soft" : "text-white/45 group-hover:text-white/80"
                          }`}
                        />
                      </>
                    )}
                  </button>

                  {/* ===== SUB MENU ===== */}
                  {!collapsed && (
                    <div
                      className={`overflow-hidden transition-all duration-300 ease-out
                      ${isMenuOpen ? "max-h-96 opacity-100 py-1" : "max-h-0 opacity-0 pointer-events-none"}`}
                    >
                      <div className="ml-[28px] pl-4 border-l border-white/10 space-y-1">
                        {item.children.map((sub) => {
                          const SubIcon = sub.icon;
                          const isSubActive = isChildActive(sub.path);

                          // Get count badge for this item
                          let badgeCount = 0;
                          if (sub.label === "New Orders")
                            badgeCount = orderCounts.new;
                          else if (sub.label === "All Orders")
                            badgeCount = orderCounts.all;
                          else if (sub.label === "Delivery Orders")
                            badgeCount = orderCounts.delivery;
                          else if (sub.label === "Cancelled Orders")
                            badgeCount = orderCounts.cancelled;

                          return (
                            <NavLink
                              key={sub.path}
                              to={sub.path}
                              onClick={() => isOpen && onClose()}
                              className={`
                                group relative flex items-center gap-2.5 px-3 py-3 rounded-lg border text-xs tracking-wide transition-all duration-200
                                ${
                                  isSubActive
                                    ? "bg-gradient-to-r from-sidebar-gold/20 via-sidebar-gold-light/10 to-transparent border-sidebar-gold-light/25 text-sidebar-gold-cream font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                                    : "border-transparent text-white/55 font-medium hover:text-white hover:bg-white/[0.04]"
                                }
                              `}
                            >
                              {isSubActive && (
                                <span
                                  aria-hidden="true"
                                  className="absolute -left-[19px] top-1/2 -translate-y-1/2 h-5 w-[3px] rounded-full bg-gradient-to-b from-sidebar-gold-soft via-sidebar-gold-light to-sidebar-gold shadow-[0_0_10px_rgba(251,191,36,0.85)]"
                                />
                              )}
                              <SubIcon
                                className={`w-4 h-4 shrink-0 transition-colors ${
                                  isSubActive
                                    ? "text-sidebar-gold-dot"
                                    : "text-white/45 group-hover:text-white/90"
                                }`}
                              />
                              <span className="flex-1 truncate">{sub.label}</span>
                              {isSubActive && badgeCount === 0 && (
                                <span
                                  aria-hidden="true"
                                  className="w-1.5 h-1.5 rounded-full bg-sidebar-gold-dot shadow-[0_0_8px_rgba(252,211,77,0.9)] shrink-0"
                                />
                              )}
                              {badgeCount > 0 && (
                                <span className="ml-auto bg-red-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full min-w-fit">
                                  {badgeCount}
                                </span>
                              )}
                            </NavLink>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            }

            /* ===== NORMAL ITEM ===== */
            const isActive = isActiveRoute(item);

            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.exact}
                title={collapsed ? item.label : undefined}
                aria-label={collapsed ? item.label : undefined}
                onClick={() => {
                  setOpenMenu(null);
                  if (isOpen) onClose();
                }}
                className={`
                  group relative flex items-center rounded-xl border transition-all duration-200 overflow-hidden
                  ${collapsed ? "justify-center px-0 py-3" : "gap-3 px-3 py-3"}
                  ${
                    isActive
                      ? "bg-gradient-to-r from-sidebar-gold/22 via-sidebar-gold-light/10 to-white/[0.03] border-sidebar-gold-light/30 text-sidebar-gold-cream shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_10px_24px_-12px_rgba(212,175,55,0.55)]"
                      : "border-transparent text-white/65 hover:bg-white/[0.04] hover:text-white"
                  }
                `}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1/2 -translate-y-1/2 h-6 w-1 rounded-r-full bg-gradient-to-b from-sidebar-gold-soft via-sidebar-gold-light to-sidebar-gold shadow-[0_0_12px_rgba(251,191,36,0.8)]"
                  />
                )}
                <span
                  className={`
                    w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-all duration-200
                    ${
                      isActive
                        ? "bg-sidebar-gold/20 text-sidebar-gold-soft ring-1 ring-sidebar-gold-light/35 shadow-[0_0_16px_-4px_rgba(251,191,36,0.5)]"
                        : "bg-white/[0.04] text-white/60 group-hover:bg-white/[0.09] group-hover:text-white"
                    }
                  `}
                >
                  <Icon className="w-[18px] h-[18px]" />
                </span>
                {!collapsed && (
                  <>
                    <span
                      className={`flex-1 text-sm tracking-wide truncate ${
                        isActive ? "font-semibold" : "font-medium"
                      }`}
                    >
                      {item.label}
                    </span>
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-full bg-sidebar-gold-dot shadow-[0_0_8px_rgba(252,211,77,0.9)] shrink-0"
                      />
                    )}
                  </>
                )}
              </NavLink>
            );
                })}
              </div>
            ))}
        </nav>

        {/* ========== FOOTER / PROFILE ========== */}
        {showAccountProfile && (
          <div className="relative mt-auto px-3 pb-4 pt-3">
            {/* Subtle glowing top divider */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-sidebar-gold-light/45 to-transparent"
            />
            {(() => {
              const displayName = user?.name || profileName || "Admin User";
              const displayRole = role ? String(role).toUpperCase() : "ADMIN";
              const initial = displayName.charAt(0).toUpperCase();
              const isProfileActive =
                location.pathname === "/admin/profile" ||
                location.pathname.startsWith("/admin/profile/") ||
                location.pathname === "/admin/settings/profile";

              if (collapsed) {
                return (
                  <NavLink
                    to="/admin/profile"
                    title={displayName}
                    aria-label={displayName}
                    onClick={() => isOpen && onClose()}
                    className={`flex items-center justify-center rounded-2xl py-2 transition-all duration-200 border ${
                      isProfileActive
                        ? "border-sidebar-gold-light/35 bg-sidebar-gold/12"
                        : "border-transparent hover:bg-white/[0.05]"
                    }`}
                  >
                    <div className="relative">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sidebar-gold-soft via-sidebar-gold-light to-sidebar-gold shadow-[0_0_20px_-4px_rgba(245,196,81,0.55)]">
                        <span className="text-base font-extrabold text-sidebar">
                          {initial}
                        </span>
                      </div>
                      <span
                        aria-hidden="true"
                        className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-400 ring-2 ring-sidebar shadow-[0_0_8px_rgba(52,211,153,0.85)]"
                      />
                    </div>
                  </NavLink>
                );
              }

              return (
                <div
                  className={`flex items-center gap-3 rounded-2xl border px-3 py-2.5 backdrop-blur-md transition-all duration-200 ${
                    isProfileActive
                      ? "border-sidebar-gold-light/35 bg-white/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_10px_24px_-12px_rgba(212,175,55,0.4)]"
                      : "border-white/10 bg-white/[0.05] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] hover:border-white/18 hover:bg-white/[0.07]"
                  }`}
                >
                  <NavLink
                    to="/admin/profile"
                    onClick={() => isOpen && onClose()}
                    className="group flex min-w-0 flex-1 items-center gap-3"
                  >
                    <div className="relative shrink-0">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-sidebar-gold-soft via-sidebar-gold-light to-sidebar-gold shadow-[0_0_22px_-4px_rgba(245,196,81,0.55)] transition-transform duration-200 group-hover:scale-105">
                        <span className="text-lg font-extrabold text-sidebar">
                          {initial}
                        </span>
                      </div>
                      <span
                        aria-hidden="true"
                        className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-400 ring-2 ring-sidebar shadow-[0_0_8px_rgba(52,211,153,0.9)]"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-bold leading-tight tracking-wide text-white group-hover:text-sidebar-gold-cream transition-colors">
                        {displayName}
                      </p>
                      <span className="mt-1 inline-flex items-center rounded-full border border-sidebar-gold-light/30 bg-sidebar-gold/15 px-2.5 py-0.5 text-[10px] font-bold uppercase leading-none tracking-[0.14em] text-sidebar-gold-soft">
                        {displayRole}
                      </span>
                    </div>
                  </NavLink>

                  <span
                    aria-hidden="true"
                    className="h-7 w-px shrink-0 bg-white/12"
                  />

                  <div className="flex shrink-0 items-center gap-1">
                    <NavLink
                      to="/admin"
                      end
                      title="Dashboard"
                      aria-label="Go to dashboard"
                      onClick={() => isOpen && onClose()}
                      className="flex h-9 w-9 items-center justify-center rounded-xl text-sidebar-gold-soft/85 transition-all hover:bg-sidebar-gold/15 hover:text-sidebar-gold-soft active:scale-95"
                    >
                      <Home className="h-[18px] w-[18px]" />
                    </NavLink>
                    <button
                      type="button"
                      onClick={() => onLogoutClick?.()}
                      title="Logout"
                      aria-label="Logout"
                      className="flex h-9 w-9 items-center justify-center rounded-xl text-white/55 transition-all hover:bg-rose-500/15 hover:text-rose-400 active:scale-95"
                    >
                      <LogOut className="h-[18px] w-[18px]" />
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* ========== COLLAPSE BUTTON ========== */}
        <button
          onClick={onToggleCollapse}
          className="
            hidden lg:flex absolute -right-3 top-1/2 -translate-y-1/2
            w-6 h-6 rounded-full
            bg-white border border-slate-200
            shadow-[0_4px_10px_rgba(0,0,0,0.1)]
            items-center justify-center
            text-slate-500 hover:text-blue-600 hover:scale-110 transition-all z-50
          "
        >
          <ChevronLeft
            className={`w-4 h-4 transition-transform ${
              collapsed ? "rotate-180" : ""
            }`}
          />
        </button>
      </aside>
    </>
  );
};

export default Sidebar;
