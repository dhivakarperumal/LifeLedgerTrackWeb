import { useState, useRef, useEffect, useCallback } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import {
  Search,
  Bell,
  Settings,
  User,
  LogOut,
  ChevronDown,
  X,
  CalendarDays,
  LayoutDashboard,
  ReceiptText,
  Layers,
  Users,
  NotebookText,
  Image,
  CircleDollarSign,
  ArrowLeftRight,
  ListChecks,
  BarChart3,
  ShieldCheck,
  DatabaseBackup,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";

import api from "../api";
import { toLocalDateKey } from "../utils/date";
import { useAuth } from "../PrivateRouter/AuthContext";

const backendUrl = (import.meta.env.VITE_BACKEND_URL || "http://localhost:5000").replace(/\/$/, "");

const getHeaderProductImage = (product) => {
  const getFirstImage = (value) => {
    if (!value) return "";
    if (Array.isArray(value)) return value[0] || "";
    if (typeof value !== "string") return "";

    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed[0] || "" : parsed || "";
    } catch {
      return value;
    }
  };

  let variants = product.variants;
  if (typeof variants === "string") {
    try {
      variants = JSON.parse(variants);
    } catch {
      variants = [];
    }
  }
  const image = getFirstImage(variants?.[0]?.images) || getFirstImage(product.images);
  const fallback = `https://ui-avatars.com/api/?name=${encodeURIComponent(product.name || "Product")}&background=EDE9FE&color=7C3AED`;

  if (!image || /^(https?:|data:|blob:)/i.test(image)) return image || fallback;
  return `${backendUrl}${image.startsWith("/") ? image : `/${image}`}`;
};

const pageMeta = {
  "/admin": { title: "Dashboard", icon: LayoutDashboard },
  "/admin/expensive/all": { title: "All Expensive", icon: ReceiptText },
  "/admin/expensive/category": { title: "Categories", icon: Layers },
  "/admin/users/all": { title: "Customers", icon: Users },
  "/admin/users/new": { title: "New Users", icon: Users },
  "/admin/users/diary": { title: "My Diary", icon: NotebookText },
  "/admin/users/memories": { title: "Memories", icon: Image },
  "/admin/more/income": { title: "Income", icon: CircleDollarSign },
  "/admin/more/transfer": { title: "Transfer", icon: ArrowLeftRight },
  "/admin/planner/calendar": { title: "Calendar", icon: CalendarDays },
  "/admin/planner/reminders": { title: "Reminders", icon: Bell },
  "/admin/planner/todos": { title: "To-Do List", icon: ListChecks },
  "/admin/reports": { title: "Reports", icon: BarChart3 },
  "/admin/profile": { title: "Profile", icon: User },
  "/admin/settings": { title: "Settings", icon: Settings },
  "/admin/settings/profile": { title: "Profile Settings", icon: User },
  "/admin/code-settings": { title: "Code Settings", icon: Settings },
  "/admin/security": { title: "Security", icon: ShieldCheck },
  "/admin/backup": { title: "Backup & Import", icon: DatabaseBackup },
};

const Header = ({ onMenuClick, onLogoutClick }) => {
  const [showDropdown, setShowDropdown] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [todayReminders, setTodayReminders] = useState([]);
  const [currentTime, setCurrentTime] = useState(new Date());

  // Search state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [allOrders, setAllOrders] = useState([]);
  const searchWrapperRef = useRef(null);

  // Low stock state
  const [lowStockItems, setLowStockItems] = useState([]);
  const [showLowStock, setShowLowStock] = useState(false);
  const lowStockRef = useRef(null);

  const searchInputRef = useRef(null);
  const notifRef = useRef(null);
  const profileRef = useRef(null);

  // ✅ CORRECT AUTH VALUES
  const { profileName, role, email } = useAuth();

  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (showSearch && searchInputRef.current) {
      setTimeout(() => searchInputRef.current?.focus(), 350); // wait for animation
    }
  }, [showSearch]);

  const getActivePage = () => {
    if (pageMeta[location.pathname]) return pageMeta[location.pathname];
    const matchedEntry = Object.entries(pageMeta)
      .filter(([path]) => path !== "/admin" && location.pathname.startsWith(path + "/"))
      .sort(([a], [b]) => b.length - a.length)[0];
    return matchedEntry ? matchedEntry[1] : pageMeta["/admin"];
  };

  const activePage = getActivePage();
  const ActiveIcon = activePage.icon;

  const fetchSearchIndex = async () => {
    try {
      const [usersRes, expensesRes, eventsRes] = await Promise.all([
        api.get("/auth/users").catch(() => ({ data: [] })),
        api.get("/expenses").catch(() => ({ data: [] })),
        api.get("/calendar/events").catch(() => ({ data: { data: [] } })),
      ]);

      const users = Array.isArray(usersRes?.data) ? usersRes.data : [];
      const expenses = Array.isArray(expensesRes?.data) ? expensesRes.data : [];
      const events = Array.isArray(eventsRes?.data?.data) ? eventsRes.data.data : [];

      const searchItems = [
        ...users.map((user) => ({
          id: user.id || user.user_id,
          type: "user",
          name: user.name || user.username || "User",
          label: user.name || user.username || "User",
          subtitle: user.email || user.phone || "Customer",
          path: "/admin/users/all",
        })),
        ...expenses.map((expense) => ({
          id: expense.id,
          type: "expense",
          name: expense.title || expense.category || "Expense",
          label: expense.title || expense.category || "Expense",
          subtitle: `${expense.category || "Expense"} • ₹${Number(expense.expense_amount || 0).toLocaleString("en-IN")}`,
          path: "/admin/expensive/all",
        })),
        ...events.map((event) => ({
          id: event.id,
          type: "event",
          name: event.title || "Calendar Event",
          label: event.title || "Calendar Event",
          subtitle: event.startDate || event.reminderDate || event.date || "Calendar event",
          path: "/admin/planner/calendar",
        })),
      ];

      setAllOrders(searchItems);
    } catch (error) {
      console.error("Search index fetch failed", error);
      setAllOrders([]);
    }
  };

  const fetchTodayReminders = async () => {
    try {
      const response = await api.get("/calendar/reminders");
      const payload = response?.data;
      const reminderList = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.data)
          ? payload.data
          : Array.isArray(payload?.reminders)
            ? payload.reminders
            : [];
      const todayKey = toLocalDateKey();
      setTodayReminders(reminderList.filter((reminder) => (
        toLocalDateKey(reminder?.reminderDate || reminder?.reminder_date) === todayKey
      )));
    } catch (error) {
      console.error("Today's reminders fetch failed", error);
      setTodayReminders([]);
    }
  };

  useEffect(() => {
    setAllOrders([]);
    fetchSearchIndex();
    fetchTodayReminders();
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
      fetchTodayReminders();
    }, 60000);

    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    setCurrentTime(new Date());
  }, []);

  // Live search filter
  const handleSearchInput = (e) => {
    const q = e.target.value;
    setSearchQuery(q);
    if (!q.trim()) {
      setSearchResults([]);
      setShowSearchResults(false);
      return;
    }

    setSearchLoading(true);
    const lower = q.toLowerCase().trim();
    const matched = allOrders.filter((item) => {
      const text = `${item.label || ""} ${item.subtitle || ""} ${item.type || ""}`.toLowerCase();
      return text.includes(lower) || String(item.id || "").includes(lower);
    }).slice(0, 8);

    setSearchResults(matched);
    setShowSearchResults(true);
    setSearchLoading(false);
  };

  const handleSearchResultClick = (item) => {
    if (item?.path) {
      navigate(item.path);
    }
    setSearchQuery("");
    setSearchResults([]);
    setShowSearchResults(false);
    setShowSearch(false);
  };

  const clearSearch = () => {
    setSearchQuery("");
    setSearchResults([]);
    setShowSearchResults(false);
  };

  // Close all dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      // Search
      if (searchWrapperRef.current && !searchWrapperRef.current.contains(e.target)) {
        setShowSearchResults(false);
        // If search is open but empty, close the search bar too
        if (showSearch && !searchQuery.trim()) {
          setShowSearch(false);
        }
      }
      
      // Low Stock
      if (lowStockRef.current && !lowStockRef.current.contains(e.target)) {
        setShowLowStock(false);
      }
      
      // Notifications
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setShowNotifications(false);
      }
      
      // Profile Dropdown
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setShowDropdown(false);
      }
    };
    
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showSearch, searchQuery]); // Dependencies to check search state

  useEffect(() => {
    setLowStockItems([]);
  }, []);

  // ✅ Safe values
  const userName = profileName || "Admin";

  const userRole =
    role
      ? role.charAt(0).toUpperCase() + role.slice(1)
      : "Administrator";

  return (
    <header className="sticky top-0 z-30 border-b border-emerald-900/10 bg-white shadow-[0_1px_4px_rgba(10,38,27,0.06)]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <img
          src={`${import.meta.env.BASE_URL}adminbg.png`}
          alt=""
          className="h-full w-full object-cover object-[center_22%] opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-white/25 via-white/10 to-white/45" />
      </div>
      <div className="relative z-10 flex h-[70px] items-center justify-between gap-3 px-4 sm:px-6">
        {/* LEFT */}
        <div className="flex items-center gap-3.5 min-w-0">
          <button
            type="button"
            onClick={onMenuClick}
            aria-label="Open sidebar"
            className="lg:hidden inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200/90 bg-white text-slate-700 shadow-xs transition-all hover:border-sidebar/25 hover:bg-emerald-50/50 hover:text-sidebar active:scale-95"
          >
            <span aria-hidden="true" className="flex w-5 flex-col gap-[5px]">
              <span className="h-[2px] w-5 rounded-full bg-current" />
              <span className="h-[2px] w-3.5 rounded-full bg-current" />
              <span className="h-[2px] w-2.5 rounded-full bg-current" />
            </span>
          </button>

          <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-sidebar text-sidebar-gold-soft shadow-sm ring-1 ring-sidebar-gold/30">
            <ActiveIcon className="h-[18px] w-[18px] sm:h-[19px] sm:w-[19px]" aria-hidden="true" />
          </div>

          <div className="flex min-w-0 flex-col">
            <h1 className="max-w-[140px] truncate text-lg font-bold leading-tight tracking-tight text-slate-900 sm:max-w-none sm:text-[21px]">
              {activePage.title}
            </h1>
            <div className="hidden sm:flex items-center gap-2 mt-0.5 min-w-0">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-sidebar-gold shadow-[0_0_6px_rgba(212,175,55,0.65)]"
              />
              <p className="truncate text-xs font-medium text-slate-500">
                Welcome back,{" "}
                <span className="font-semibold text-slate-700">{userName}</span>
              </p>
              <span className="shrink-0 rounded-full border border-emerald-900/10 bg-emerald-900/[0.06] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-sidebar">
                {userRole}
              </span>
            </div>
          </div>
        </div>

        {/* RIGHT */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {/* SEARCH */}
          <div className="relative flex items-center" ref={searchWrapperRef}>
            {showSearch && (
              <div className="fixed left-4 right-4 top-[76px] z-[200] sm:static sm:z-auto sm:w-[300px] sm:mr-2">
                <div className="relative w-full">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-sidebar/70"
                  />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={handleSearchInput}
                    onFocus={() => searchQuery && setShowSearchResults(true)}
                    placeholder="Search expenses, events, users..."
                    aria-label="Search expenses, events, users"
                    className="h-10 w-full rounded-xl border border-emerald-900/20 bg-white pl-10 pr-9 text-sm font-medium text-slate-800 placeholder:text-slate-400 shadow-[0_6px_18px_-10px_rgba(10,38,27,0.2)] outline-none transition-all focus:border-sidebar focus:outline-none focus:ring-0 focus:shadow-[0_8px_22px_-10px_rgba(10,38,27,0.28)]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={clearSearch}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-lg p-1 text-slate-400 transition hover:bg-emerald-50 hover:text-sidebar"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}

                  {/* Search Results Dropdown */}
                  {showSearchResults && (
                    <div className="absolute left-0 right-0 top-full z-[210] mt-2.5 overflow-hidden rounded-2xl bg-white shadow-[0_22px_50px_-14px_rgba(10,38,27,0.28),0_6px_16px_-6px_rgba(10,38,27,0.12)] ring-1 ring-slate-900/5">
                      {searchLoading ? (
                        <div className="px-4 py-6 text-center text-xs font-semibold text-slate-500">
                          Searching records...
                        </div>
                      ) : searchResults.length > 0 ? (
                        <div>
                          <div className="flex items-center justify-between border-b border-sidebar-gold/25 bg-sidebar px-4 py-2.5 text-white">
                            <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-sidebar-gold-soft">
                              Search Results
                            </p>
                            <span className="inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-sidebar-gold/20 px-2 text-[10px] font-extrabold text-sidebar-gold-soft ring-1 ring-sidebar-gold/40 tabular-nums">
                              {searchResults.length}
                            </span>
                          </div>
                          <div className="max-h-[320px] divide-y divide-slate-100 overflow-y-auto p-1.5 custom-scrollbar">
                            {searchResults.map((item) => {
                              const typeKey = String(item.type || "").toLowerCase();
                              const avatarCls =
                                typeKey === "expense"
                                  ? "bg-rose-50 text-rose-600 ring-rose-200/80"
                                  : typeKey === "user"
                                    ? "bg-teal-50 text-teal-700 ring-teal-200/80"
                                    : "bg-sidebar text-sidebar-gold-soft ring-sidebar-gold/30";
                              const badgeCls =
                                typeKey === "expense"
                                  ? "bg-rose-50 text-rose-600 ring-rose-200/70"
                                  : typeKey === "user"
                                    ? "bg-teal-50 text-teal-700 ring-teal-200/70"
                                    : "bg-emerald-50 text-sidebar ring-emerald-200/70";
                              const initial = Array.from(String(item.label || item.name || "?"))[0]?.toUpperCase() || "?";

                              return (
                                <button
                                  key={`${item.type}-${item.id || item.label}`}
                                  type="button"
                                  onClick={() => handleSearchResultClick(item)}
                                  className="group flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-emerald-50/60"
                                >
                                  <span
                                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold ring-1 ${avatarCls}`}
                                  >
                                    {initial}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                      <p className="truncate text-[13px] font-bold text-slate-800 group-hover:text-sidebar">
                                        {item.label || item.name || "Result"}
                                      </p>
                                      <span
                                        className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide ring-1 ${badgeCls}`}
                                      >
                                        {item.type}
                                      </span>
                                    </div>
                                    <p className="mt-0.5 truncate text-[11px] font-medium text-slate-500">
                                      {item.subtitle || "Life Ledger"}
                                    </p>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <div className="px-6 py-8 text-center">
                          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-50 to-amber-50/80 text-sidebar ring-1 ring-emerald-200/70">
                            <Search className="h-5 w-5" aria-hidden="true" />
                          </div>
                          <p className="text-[13px] font-bold text-slate-700">
                            No matching records
                          </p>
                          <p className="mt-1 text-[11px] font-medium text-slate-400">
                            Try a name, category, date, or event title
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setShowSearch((p) => !p);
                if (showSearch) clearSearch();
              }}
              aria-label="Toggle search"
              className={`inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border transition-all duration-200 active:scale-95 ${
                showSearch
                  ? "border-sidebar bg-sidebar text-sidebar-gold-soft ring-1 ring-sidebar-gold/40 shadow-[0_6px_16px_-6px_rgba(10,38,27,0.38)]"
                  : "border-emerald-900/15 bg-emerald-900/[0.07] text-sidebar backdrop-blur-sm shadow-[0_2px_6px_-2px_rgba(10,38,27,0.08)] hover:border-sidebar-gold/60 hover:bg-emerald-900/[0.13] hover:text-sidebar"
              }`}
            >
              {showSearch ? (
                <X className="h-[18px] w-[18px]" strokeWidth={2.1} aria-hidden="true" />
              ) : (
                <Search className="h-[18px] w-[18px]" strokeWidth={2.1} aria-hidden="true" />
              )}
            </button>
          </div>

          {/* NOTIFICATION */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => setShowNotifications((p) => !p)}
              aria-label="Today's reminders"
              className={`relative inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border transition-all duration-200 active:scale-95 ${
                showNotifications
                  ? "border-sidebar bg-sidebar text-sidebar-gold-soft ring-1 ring-sidebar-gold/40 shadow-[0_6px_16px_-6px_rgba(10,38,27,0.38)]"
                  : "border-emerald-900/15 bg-emerald-900/[0.07] text-sidebar backdrop-blur-sm shadow-[0_2px_6px_-2px_rgba(10,38,27,0.08)] hover:border-sidebar-gold/60 hover:bg-emerald-900/[0.13] hover:text-sidebar"
              }`}
            >
              <Bell className="h-[18px] w-[18px]" strokeWidth={2.1} aria-hidden="true" />
              {todayReminders.length > 0 && (
                <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-sidebar-gold px-1 text-[10px] font-extrabold text-sidebar ring-2 ring-white shadow-xs tabular-nums">
                  {todayReminders.length}
                </span>
              )}
            </button>

            {showNotifications && (
              <div className="absolute right-0 mt-3 w-[calc(100vw-2rem)] sm:w-[340px] overflow-hidden rounded-2xl bg-white shadow-[0_22px_50px_-14px_rgba(10,38,27,0.28),0_6px_16px_-6px_rgba(10,38,27,0.12)] ring-1 ring-slate-900/5 z-50">
                {/* Header */}
                <div className="relative overflow-hidden border-b border-sidebar-gold/25 bg-sidebar px-4 py-3.5 text-white">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-6 -top-8 h-24 w-24 rounded-full bg-sidebar-gold/15 blur-2xl"
                  />
                  <div className="relative flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sidebar-gold/20 text-sidebar-gold-soft ring-1 ring-sidebar-gold/35">
                        <Bell className="h-[17px] w-[17px]" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-extrabold tracking-tight text-white">
                          Today&apos;s Reminders
                        </h3>
                        <p className="truncate text-[10px] font-medium text-sidebar-gold-cream/70">
                          {currentTime.toLocaleDateString("en-IN", {
                            weekday: "short",
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex h-6 min-w-[1.5rem] shrink-0 items-center justify-center rounded-full bg-sidebar-gold/20 px-2 text-[11px] font-extrabold text-sidebar-gold-soft ring-1 ring-sidebar-gold/40 tabular-nums">
                      {todayReminders.length}
                    </span>
                  </div>
                </div>

                {/* Body */}
                <div className="max-h-[380px] overflow-y-auto custom-scrollbar">
                  {todayReminders.length > 0 ? (
                    <div className="divide-y divide-slate-100 p-2">
                      {todayReminders.map((reminder, index) => {
                        const rawTime = reminder.reminderTime || reminder.reminder_time || "";
                        const displayTime = rawTime ? String(rawTime).slice(0, 5) : "All day";
                        const priorityText = String(reminder.priority || "Reminder");
                        const priorityKey = priorityText.toLowerCase();
                        const priorityCls =
                          priorityKey === "high"
                            ? "bg-rose-50 text-rose-700 ring-rose-200/80"
                            : priorityKey === "low"
                              ? "bg-emerald-50 text-emerald-700 ring-emerald-200/80"
                              : "bg-amber-50 text-amber-800 ring-amber-200/80";

                        return (
                          <button
                            key={reminder.id || `reminder-${index}`}
                            type="button"
                            onClick={() => {
                              navigate("/admin/planner/reminders");
                              setShowNotifications(false);
                            }}
                            className="group flex w-full cursor-pointer items-start gap-3 rounded-xl px-3 py-3 text-left transition-colors hover:bg-emerald-50/60"
                          >
                            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-sidebar ring-1 ring-emerald-200/70 transition-colors group-hover:bg-sidebar group-hover:text-sidebar-gold-soft group-hover:ring-sidebar">
                              <CalendarDays className="h-[17px] w-[17px]" aria-hidden="true" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <p className="truncate text-[13px] font-bold text-slate-800">
                                  {reminder.title || "Reminder"}
                                </p>
                                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide ring-1 ${priorityCls}`}>
                                  {priorityText}
                                </span>
                              </div>
                              <p className="mt-1 text-[11px] font-semibold text-slate-500 tabular-nums">
                                {displayTime}
                                {reminder.category ? ` · ${reminder.category}` : ""}
                              </p>
                              {reminder.notes && (
                                <p className="mt-0.5 truncate text-[11px] text-slate-400">
                                  {reminder.notes}
                                </p>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="px-6 py-9 text-center">
                      <div className="mx-auto mb-3.5 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-50 to-amber-50/80 text-sidebar ring-1 ring-emerald-200/70">
                        <CheckCircle2 className="h-6 w-6 text-emerald-600" aria-hidden="true" />
                      </div>
                      <p className="text-[13px] font-bold text-slate-800">
                        No reminders for today
                      </p>
                      <p className="mt-1 text-[11px] font-medium text-slate-400">
                        You&apos;re all caught up — enjoy your day.
                      </p>
                    </div>
                  )}
                </div>

                {/* Footer */}
                <div className="border-t border-slate-100 bg-slate-50/80 p-3">
                  <Link
                    to="/admin/planner/reminders"
                    onClick={() => setShowNotifications(false)}
                    className="group flex w-full items-center justify-center gap-1.5 rounded-xl bg-sidebar px-4 py-2.5 text-xs font-bold text-sidebar-gold-cream transition hover:bg-[#0f3526] active:scale-[0.99]"
                  >
                    <span>View Today&apos;s Reminders</span>
                    <ArrowRight className="h-3.5 w-3.5 text-sidebar-gold-soft transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            )}
          </div>

          <span
            aria-hidden="true"
            className="hidden sm:block mx-1 h-6 w-px bg-slate-200/80"
          />

          {/* PROFILE */}
          <div className="relative" ref={profileRef}>
            <button
              type="button"
              onClick={() => setShowDropdown((p) => !p)}
              className={`flex h-11 items-center gap-2.5 rounded-xl border p-1 sm:pr-3 transition-all active:scale-[0.98] ${
                showDropdown
                  ? "border-sidebar/25 bg-emerald-50/70 shadow-sm"
                  : "border-slate-200/80 bg-white hover:border-emerald-900/20 hover:bg-slate-50/80"
              }`}
            >
              <div className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-lg bg-sidebar text-xs font-bold text-sidebar-gold-soft ring-1 ring-sidebar-gold/40 shadow-xs">
                {userName.charAt(0).toUpperCase()}
              </div>

              <div className="hidden md:block text-left leading-tight min-w-0">
                <p className="max-w-[120px] truncate text-xs font-bold text-slate-800">
                  {userName}
                </p>
                <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  {userRole}
                </p>
              </div>

              <ChevronDown
                className={`hidden sm:block w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                  showDropdown ? "rotate-180 text-sidebar" : ""
                }`}
              />
            </button>

            {showDropdown && (
              <div className="absolute right-0 mt-3 w-56 overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-xl shadow-slate-900/12 z-50">
                <div className="mb-1 rounded-xl bg-slate-50/90 px-3 py-2.5 border border-slate-100">
                  <p className="truncate text-sm font-bold text-slate-900">
                    {userName}
                  </p>
                  {email && (
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {email}
                    </p>
                  )}
                </div>

                <Link
                  to="/admin/profile"
                  onClick={() => setShowDropdown(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-emerald-50 hover:text-sidebar"
                >
                  <User className="w-4 h-4 text-slate-400" />
                  Profile
                </Link>

                <Link
                  to="/admin/settings"
                  onClick={() => setShowDropdown(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-emerald-50 hover:text-sidebar"
                >
                  <Settings className="w-4 h-4 text-slate-400" />
                  Settings
                </Link>

                <div className="my-1 h-px bg-slate-100" />

                <button
                  type="button"
                  onClick={() => {
                    setShowDropdown(false);
                    onLogoutClick?.();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-rose-600 transition-colors hover:bg-rose-50"
                >
                  <LogOut className="w-4 h-4" />
                  Logout
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

export default Header;
