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
  ChevronRight,
  Mail,
  Phone,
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

/* ================= NAV ITEMS ================= */
const navItems = [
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

  { path: "/admin/reports", label: "Reports", icon: BarChart3 },
  { path: "/admin/settings", label: "Security", icon: ShieldCheck },
  { path: "/admin/backup", label: "Backup & Import", icon: DatabaseBackup },
];

/* ================= SIDEBAR ================= */
const Sidebar = ({ isOpen, onClose, collapsed, onToggleCollapse }) => {
  const { profileName, user } = useAuth();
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
          className={`relative overflow-hidden border-b border-white/[0.08] py-4 ${
            collapsed ? "px-2" : "px-4"
          }`}
        >
          <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-br from-sidebar-gold/12 via-emerald-600/15 to-transparent" />
          <div
            className={`relative flex items-center ${
              collapsed ? "justify-center" : "gap-3.5 pr-9 lg:pr-0"
            }`}
          >
            <div className="w-11 h-11 rounded-full shrink-0 bg-[#082411] ring-2 ring-sidebar-gold/50 shadow-[0_0_20px_-4px_rgba(212,175,55,0.45)] overflow-hidden flex items-center justify-center">
              <img
                src="/logo.png"
                alt="Life Ledger"
                className="w-full h-full object-cover scale-[1.12] translate-y-[1.3%]"
                onError={(e) => {
                  e.target.src =
                    "https://ui-avatars.com/api/?name=LL&background=1B4D22&color=FDE68A";
                }}
              />
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="text-[17px] leading-tight font-extrabold uppercase tracking-[0.12em] bg-gradient-to-r from-sidebar-gold-soft via-[#E5B84B] to-sidebar-gold bg-clip-text text-transparent truncate">
                  Life Ledger
                </p>
                <div className="mt-1 flex items-center gap-1.5 min-w-0">
                  <p className="text-[11px] leading-none font-medium tracking-[0.04em] text-white/65 truncate">
                    Manage Your Life
                  </p>
                  <span className="shrink-0 rounded-full border border-sidebar-gold-light/30 bg-sidebar-gold/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.08em] leading-none text-sidebar-gold-soft">
                    Admin
                  </span>
                </div>
              </div>
            )}
          </div>

          <button
            onClick={onClose}
            aria-label="Close sidebar"
            className="absolute right-3 top-1/2 -translate-y-1/2 z-10 rounded-full bg-white/10 p-2 text-white transition-all hover:bg-white/20 lg:hidden"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ========== NAVIGATION ========== */}
        <nav className="flex-1 px-3 py-6 space-y-1.5 overflow-y-auto hide-scrollbar">
          {navItems
            .filter((item) => item.label !== "Customers" || showAccountProfile)
            .map((item) => {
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
        </nav>

        {/* ========== FOOTER / PROFILE ========== */}
        {showAccountProfile && (
          <div className="mt-auto border-t border-white/[0.08] p-3">
            {(() => {
              const displayName = user?.name || profileName || "Admin User";
              const initial = displayName.charAt(0).toUpperCase();
              const isProfileActive =
                location.pathname === "/admin/profile" ||
                location.pathname.startsWith("/admin/profile/");

              if (collapsed) {
                return (
                  <NavLink
                    to="/admin/profile"
                    title={displayName}
                    aria-label={displayName}
                    onClick={() => isOpen && onClose()}
                    className={`group flex items-center justify-center rounded-xl py-2 transition-all duration-200 border ${
                      isProfileActive
                        ? "bg-gradient-to-r from-sidebar-gold/20 to-white/[0.03] border-sidebar-gold-light/35"
                        : "border-transparent hover:bg-white/[0.05]"
                    }`}
                  >
                    <div className="relative">
                      <div className="w-9 h-9 rounded-full bg-gradient-to-br from-sidebar-gold-soft/25 via-sidebar-gold/20 to-emerald-700/35 ring-1 ring-sidebar-gold-light/45 flex items-center justify-center shadow-[0_0_18px_-6px_rgba(212,175,55,0.6)]">
                        <span className="text-sm font-bold text-sidebar-gold-cream">
                          {initial}
                        </span>
                      </div>
                      <span
                        aria-hidden="true"
                        className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-sidebar"
                      />
                    </div>
                  </NavLink>
                );
              }

              return (
                <NavLink
                  to="/admin/profile"
                  onClick={() => isOpen && onClose()}
                  className={`group relative block overflow-hidden rounded-2xl border p-3 transition-all duration-200 ${
                    isProfileActive
                      ? "bg-gradient-to-br from-sidebar-gold/20 via-sidebar-gold-light/10 to-white/[0.03] border-sidebar-gold-light/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_10px_24px_-12px_rgba(212,175,55,0.55)]"
                      : "bg-gradient-to-br from-white/[0.06] via-white/[0.03] to-sidebar-gold/[0.05] border-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] hover:border-sidebar-gold-light/35 hover:from-white/[0.09] hover:to-sidebar-gold/[0.1]"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="relative shrink-0">
                      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-sidebar-gold-soft/25 via-sidebar-gold/20 to-emerald-700/40 ring-1 ring-sidebar-gold-light/45 flex items-center justify-center shadow-[0_0_20px_-6px_rgba(212,175,55,0.6)]">
                        <span className="text-base font-bold text-sidebar-gold-cream">
                          {initial}
                        </span>
                      </div>
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-sidebar"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold leading-tight text-white tracking-wide truncate">
                        {displayName}
                      </p>
                      <p className="mt-1 flex items-center gap-1.5 text-[11px] leading-none text-white/60 min-w-0">
                        <Mail className="w-3 h-3 shrink-0 text-sidebar-gold-soft/70" />
                        <span className="truncate">{user?.email || "No email"}</span>
                      </p>
                    </div>

                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-all duration-200 ${
                        isProfileActive
                          ? "bg-sidebar-gold/25 text-sidebar-gold-soft"
                          : "bg-white/[0.04] text-white/45 group-hover:bg-sidebar-gold/15 group-hover:text-sidebar-gold-soft group-hover:translate-x-0.5"
                      }`}
                    >
                      <ChevronRight className="w-4 h-4" />
                    </span>
                  </div>

                  {user?.phone && (
                    <div className="mt-2.5 pt-2 border-t border-white/[0.07] flex items-center gap-2 text-[11px] text-white/55">
                      <Phone className="w-3 h-3 shrink-0 text-sidebar-gold-soft/65" />
                      <span className="truncate font-medium tracking-wide">
                        {user.phone}
                      </span>
                    </div>
                  )}
                </NavLink>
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
