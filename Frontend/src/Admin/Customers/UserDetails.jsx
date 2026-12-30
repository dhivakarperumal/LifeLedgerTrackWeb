import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "react-hot-toast";
import {
  FiActivity,
  FiArrowLeft,
  FiBookOpen,
  FiCalendar,
  FiChevronLeft,
  FiChevronRight,
  FiDollarSign,
  FiGrid,
  FiHash,
  FiImage,
  FiList,
  FiMail,
  FiPhone,
  FiRepeat,
  FiSearch,
  FiShield,
  FiTrendingDown,
  FiUserX,
  FiX,
} from "react-icons/fi";
import api from "../../api";

const sections = [
  {
    id: "expenses",
    label: "Expenses",
    amountLabel: "Expense Amount",
    icon: FiTrendingDown,
    amountClass: "text-rose-700",
    iconBg: "bg-rose-50 text-rose-600 ring-rose-200/80",
    iconGradient: "from-rose-500 to-rose-700 text-white ring-rose-300/40",
    badgeBg: "bg-rose-50 text-rose-700 ring-rose-200/70",
    surfaceBg: "border-rose-200/60 bg-rose-50/45",
    stripe: "from-[#4A1421] via-[#8C273F] to-rose-400",
  },
  {
    id: "incomes",
    label: "Income",
    amountLabel: "Income Amount",
    icon: FiDollarSign,
    amountClass: "text-emerald-700",
    iconBg: "bg-emerald-50 text-emerald-700 ring-emerald-200/80",
    iconGradient: "from-[#0A261B] to-[#1A5840] text-sidebar-gold-soft ring-sidebar-gold/30",
    badgeBg: "bg-emerald-50 text-emerald-700 ring-emerald-200/70",
    surfaceBg: "border-emerald-200/60 bg-emerald-50/45",
    stripe: "from-sidebar via-[#1A5840] to-sidebar-gold",
  },
  {
    id: "transfers",
    label: "Transfers",
    amountLabel: "Transfer Amount",
    icon: FiRepeat,
    amountClass: "text-teal-700",
    iconBg: "bg-teal-50 text-teal-700 ring-teal-200/80",
    iconGradient: "from-[#0B3938] to-[#19706B] text-teal-100 ring-teal-300/35",
    badgeBg: "bg-teal-50 text-teal-700 ring-teal-200/70",
    surfaceBg: "border-teal-200/60 bg-teal-50/45",
    stripe: "from-[#0B3938] via-[#19706B] to-teal-400",
  },
  {
    id: "memories",
    label: "Memories",
    icon: FiImage,
    amountClass: "text-amber-700",
    iconBg: "bg-amber-50 text-amber-700 ring-amber-200/80",
    iconGradient: "from-[#6E4909] to-[#BD8819] text-amber-100 ring-amber-300/40",
    badgeBg: "bg-amber-50 text-amber-800 ring-amber-200/70",
    surfaceBg: "border-amber-200/65 bg-amber-50/40",
    stripe: "from-[#6E4909] via-[#BD8819] to-sidebar-gold-light",
  },
  {
    id: "diary",
    label: "Diary",
    icon: FiBookOpen,
    amountClass: "text-sidebar",
    iconBg: "bg-emerald-900/[0.07] text-sidebar ring-emerald-900/15",
    iconGradient: "from-[#1A5840] to-[#2F7D5F] text-emerald-50 ring-emerald-200/40",
    badgeBg: "bg-emerald-900/[0.07] text-sidebar ring-emerald-900/15",
    surfaceBg: "border-emerald-200/60 bg-emerald-50/35",
    stripe: "from-sidebar via-[#256D52] to-emerald-400",
  },
  {
    id: "events",
    label: "Events",
    icon: FiCalendar,
    amountClass: "text-sky-700",
    iconBg: "bg-sky-50 text-sky-700 ring-sky-200/80",
    iconGradient: "from-[#122D42] to-[#24597E] text-sky-100 ring-sky-300/35",
    badgeBg: "bg-sky-50 text-sky-700 ring-sky-200/70",
    surfaceBg: "border-sky-200/60 bg-sky-50/40",
    stripe: "from-[#122D42] via-[#24597E] to-sky-400",
  },
];

function stripHtml(value) {
  return String(value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function formatDate(value) {
  if (!value) return "Date unavailable";
  const raw = String(value).split("T")[0];
  const [year, month, day] = raw.split("-");
  if (!year || !month || !day) return raw;
  const parsed = new Date(`${year}-${month}-${day}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return `${day}/${month}/${year}`;
  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getPaginationItems(currentPage, totalPages) {
  const pages = Array.from(
    new Set(
      [1, totalPages, currentPage - 1, currentPage, currentPage + 1].filter(
        (page) => page >= 1 && page <= totalPages
      )
    )
  ).sort((a, b) => a - b);

  return pages.flatMap((page, index) => {
    const previousPage = pages[index - 1];
    if (previousPage && page - previousPage > 1) {
      return [`ellipsis-${previousPage}-${page}`, page];
    }
    return [page];
  });
}

function formatCurrency(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function getUserInitials(name) {
  return (
    String(name || "User")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => Array.from(part)[0] || "")
      .join("")
      .toUpperCase() || "U"
  );
}

function getRoleMeta(role) {
  const normalized = String(role || "user").toLowerCase();
  if (normalized.includes("admin")) {
    return {
      label: normalized.charAt(0).toUpperCase() + normalized.slice(1),
      badge: "bg-sidebar text-sidebar-gold-soft ring-sidebar-gold/25",
      dot: "bg-sidebar-gold-dot",
      avatar: "from-sidebar-gold-soft via-sidebar-gold-light to-sidebar-gold text-sidebar",
    };
  }
  if (normalized.includes("manager")) {
    return {
      label: normalized.charAt(0).toUpperCase() + normalized.slice(1),
      badge: "bg-teal-50 text-teal-800 ring-teal-200/80",
      dot: "bg-teal-500",
      avatar: "from-teal-200 via-teal-400 to-teal-600 text-[#072B2A]",
    };
  }
  if (normalized.includes("dealer")) {
    return {
      label: normalized.charAt(0).toUpperCase() + normalized.slice(1),
      badge: "bg-amber-50 text-amber-800 ring-amber-200/80",
      dot: "bg-amber-500",
      avatar: "from-amber-200 via-amber-400 to-amber-500 text-[#3B2404]",
    };
  }
  return {
    label: normalized.charAt(0).toUpperCase() + normalized.slice(1),
    badge: "bg-emerald-50 text-emerald-700 ring-emerald-200/80",
    dot: "bg-emerald-500",
    avatar: "from-emerald-200 via-emerald-400 to-emerald-600 text-[#0A261B]",
  };
}

const recordInfo = {
  expenses: {
    date: "expense_date",
    category: "category",
    amount: "expense_amount",
    description: (record) => record.notes || "",
    meta: (record) =>
      [record.payment_method, record.recurring === "Yes" ? "Recurring" : ""]
        .filter(Boolean),
  },
  memories: {
    date: "memory_date",
    category: "category_name",
    description: (record) => stripHtml(record.description),
    meta: (record) => [record.location, record.mood, record.status].filter(Boolean),
  },
  diary: {
    date: "entry_date",
    category: "category_name",
    description: (record) => stripHtml(record.content),
    meta: (record) =>
      [record.entry_time, record.mood, record.is_private ? "Private" : ""]
        .filter(Boolean),
  },
  transfers: {
    date: "transfer_date",
    category: "category",
    amount: "amount",
    description: (record) => record.notes || "",
    meta: (record) => [
      record.payment_method,
      Number(record.total_expense || 0) > 0
        ? `Spent ${formatCurrency(record.total_expense)}`
        : "",
    ].filter(Boolean),
  },
  incomes: {
    date: "income_date",
    category: "category",
    amount: "amount",
    description: (record) => record.notes || "",
    meta: (record) =>
      [
        record.payment_method,
        record.remaining_amount !== null && record.remaining_amount !== undefined
          ? `Rem ${formatCurrency(record.remaining_amount)}`
          : "",
        record.recurring === "Yes" ? "Recurring" : "",
      ].filter(Boolean),
  },
  events: {
    date: "start_date",
    category: "category",
    description: (record) => stripHtml(record.description),
    meta: (record) => [record.start_time, record.location, record.status].filter(Boolean),
  },
};

const UserDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [activeSection, setActiveSection] = useState("expenses");
  const [viewMode, setViewMode] = useState("card");
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [userData, setUserData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setCurrentPage(1);
    setSearchTerm("");
    api
      .get(`/auth/users/${id}/records`)
      .then((response) => {
        if (active) setUserData(response.data);
      })
      .catch((error) => {
        if (!active) return;
        toast.error(error.response?.data?.message || "Unable to load customer details");
        setUserData(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const user = userData?.user;
  const records = userData?.records || {};
  const currentSection = sections.find((section) => section.id === activeSection) || sections[0];
  const currentInfo = recordInfo[activeSection];
  const ActiveIcon = currentSection.icon;

  const rawRecords = Array.isArray(records[activeSection]) ? records[activeSection] : [];
  const filteredRecords = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return rawRecords;
    return rawRecords.filter((record) => {
      const title = String(record.title || "").toLowerCase();
      const category = String(record[currentInfo.category] || "").toLowerCase();
      const desc = String(currentInfo.description(record) || "").toLowerCase();
      const meta = currentInfo.meta(record).join(" ").toLowerCase();
      return (
        title.includes(query) ||
        category.includes(query) ||
        desc.includes(query) ||
        meta.includes(query)
      );
    });
  }, [rawRecords, searchTerm, currentInfo]);

  const sectionTotals = useMemo(() => {
    const expenses = Array.isArray(records.expenses) ? records.expenses : [];
    const incomes = Array.isArray(records.incomes) ? records.incomes : [];
    const transfers = Array.isArray(records.transfers) ? records.transfers : [];
    const totalEntries = sections.reduce(
      (sum, section) => sum + (Array.isArray(records[section.id]) ? records[section.id].length : 0),
      0
    );
    return {
      expenseSum: expenses.reduce((sum, r) => sum + Number(r.expense_amount || 0), 0),
      expenseCount: expenses.length,
      incomeSum: incomes.reduce((sum, r) => sum + Number(r.amount || 0), 0),
      incomeCount: incomes.length,
      transferSum: transfers.reduce((sum, r) => sum + Number(r.amount || 0), 0),
      transferCount: transfers.length,
      totalEntries,
    };
  }, [records]);

  const activeAmountTotal = useMemo(() => {
    if (!currentInfo.amount) return 0;
    return filteredRecords.reduce(
      (sum, record) => sum + Number(record[currentInfo.amount] || 0),
      0
    );
  }, [filteredRecords, currentInfo]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (safeCurrentPage - 1) * pageSize;
  const paginatedRecords = filteredRecords.slice(startIndex, startIndex + pageSize);
  const paginationItems = getPaginationItems(safeCurrentPage, totalPages);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const roleMeta = getRoleMeta(user?.role);
  const isAccountActive = String(user?.status || "Active").toLowerCase() !== "inactive";
  const initials = getUserInitials(user?.name || user?.username);

  const handleSectionChange = (sectionId) => {
    setActiveSection(sectionId);
    setSearchTerm("");
    setCurrentPage(1);
  };

  if (loading) {
    return (
      <main
        role="status"
        aria-label="Loading customer details"
        className="mx-auto w-full max-w-[1400px] space-y-5 pb-12"
      >
        <div className="h-40 animate-pulse rounded-3xl bg-slate-200/80" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[...Array(4)].map((_, idx) => (
            <div key={idx} className="h-28 animate-pulse rounded-2xl bg-slate-200/70" />
          ))}
        </div>
        <div className="grid gap-5 lg:grid-cols-[264px_minmax(0,1fr)]">
          <div className="h-80 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-96 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto w-full max-w-[1400px] py-10">
        <div className="mx-auto max-w-md rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-200/80">
            <FiUserX size={24} />
          </div>
          <h1 className="mt-4 text-lg font-bold text-slate-900">Customer not found</h1>
          <p className="mt-1.5 text-sm text-slate-500">
            This account may have been deleted or you may not have access to view it.
          </p>
          <button
            type="button"
            onClick={() => navigate("/admin/users/all")}
            className="mt-5 inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-sidebar px-5 text-xs font-bold text-sidebar-gold-cream shadow-sm transition hover:bg-[#0f3526]"
          >
            <FiArrowLeft size={14} />
            Back to Customers
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-[1400px] space-y-5 pb-12">
      {/* Hero Banner */}
      <header className="relative isolate overflow-hidden rounded-3xl border border-sidebar-gold/20 bg-sidebar p-6 text-white shadow-[0_20px_50px_-24px_rgba(10,38,27,0.45)] sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 opacity-[0.06]"
          style={{
            backgroundImage: "radial-gradient(rgba(253,230,138,0.9) 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-20 -z-10 h-60 w-60 rounded-full bg-sidebar-gold/18 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-12 -z-10 h-52 w-52 rounded-full bg-emerald-500/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sidebar-gold-light/60 to-transparent"
        />

        <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <div
              className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-xl font-extrabold tracking-wide shadow-[0_0_24px_-4px_rgba(245,196,81,0.4)] ring-2 ring-white/20 ${roleMeta.avatar}`}
            >
              {initials}
            </div>
            <div className="min-w-0">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate("/admin/users/all")}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white/90 backdrop-blur-md transition hover:border-sidebar-gold-light/50 hover:bg-white/18"
                >
                  <FiArrowLeft size={12} />
                  Back to Customers
                </button>
                <span className="inline-flex items-center gap-2 rounded-full border border-sidebar-gold-light/30 bg-sidebar-gold/12 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-sidebar-gold-soft backdrop-blur-sm">
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-sidebar-gold-dot shadow-[0_0_8px_rgba(252,211,77,0.9)]"
                  />
                  Customer Account
                </span>
              </div>
              <h1 className="truncate text-2xl font-bold tracking-tight text-white sm:text-3xl">
                {user.name || user.username}
              </h1>
              <p className="mt-1 truncate text-xs font-medium text-white/75 sm:text-sm">
                {user.username ? `@${user.username}` : "Member"} · {user.email || "No email"}
              </p>
            </div>
          </div>

          <div
            className={`inline-flex w-fit shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold backdrop-blur-md ${
              isAccountActive
                ? "border-emerald-300/35 bg-emerald-400/15 text-emerald-100"
                : "border-amber-300/35 bg-amber-400/15 text-amber-100"
            }`}
          >
            <span className="relative flex h-2 w-2">
              {isAccountActive && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-70" />
              )}
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${
                  isAccountActive ? "bg-emerald-300" : "bg-amber-300"
                }`}
              />
            </span>
            <span>{user.status || "Active"} Account</span>
          </div>
        </div>
      </header>

      {/* Account Summary Strip */}
      <section className="grid grid-cols-1 gap-3.5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_2px_12px_-4px_rgba(10,38,27,0.06)] sm:grid-cols-2 sm:p-5 lg:grid-cols-5">
        <div className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/75 px-3.5 py-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-900/[0.08] text-sidebar">
            <FiMail size={15} />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Email</p>
            <p className="truncate text-xs font-bold text-slate-800" title={user.email}>
              {user.email || "Not provided"}
            </p>
          </div>
        </div>

        <div className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/75 px-3.5 py-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/12 text-amber-700">
            <FiPhone size={15} />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Phone</p>
            <p className="truncate text-xs font-bold text-slate-800 tabular-nums">
              {user.phone || "Not provided"}
            </p>
          </div>
        </div>

        <div className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/75 px-3.5 py-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-500/10 text-teal-700">
            <FiShield size={15} />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Role</p>
            <span
              className={`mt-0.5 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${roleMeta.badge}`}
            >
              <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${roleMeta.dot}`} />
              {roleMeta.label}
            </span>
          </div>
        </div>

        <div className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/75 px-3.5 py-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-200/70 text-slate-600">
            <FiCalendar size={15} />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Joined</p>
            <p className="truncate text-xs font-bold text-slate-800 tabular-nums">
              {formatDate(user.created_at)}
            </p>
          </div>
        </div>

        <div className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/75 px-3.5 py-3 sm:col-span-2 lg:col-span-1">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/10 text-sky-700">
            <FiHash size={15} />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">User ID</p>
            <p className="truncate font-mono text-xs font-bold text-slate-800" title={user.user_id}>
              {user.user_id || user.id}
            </p>
          </div>
        </div>
      </section>

      {/* Account Totals KPI Row */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Total Expenses",
            value: formatCurrency(sectionTotals.expenseSum),
            sub: `${sectionTotals.expenseCount} expense ${sectionTotals.expenseCount === 1 ? "record" : "records"}`,
            badge: "Spent",
            icon: <FiTrendingDown size={18} />,
            gradient: "from-[#4A1421] via-[#6B1C2F] to-[#8C273F]",
            glow: "bg-rose-300/20",
            iconClass: "bg-white/15 text-rose-100 ring-white/25",
            badgeClass: "bg-rose-300/20 text-rose-100 ring-rose-200/35",
          },
          {
            label: "Total Income",
            value: formatCurrency(sectionTotals.incomeSum),
            sub: `${sectionTotals.incomeCount} income ${sectionTotals.incomeCount === 1 ? "record" : "records"}`,
            badge: "Inflow",
            icon: <FiDollarSign size={18} />,
            gradient: "from-[#0A261B] via-[#0F3A29] to-[#1A5840]",
            glow: "bg-sidebar-gold/25",
            iconClass: "bg-sidebar-gold/20 text-sidebar-gold-soft ring-sidebar-gold-light/35",
            badgeClass: "bg-sidebar-gold/20 text-sidebar-gold-cream ring-sidebar-gold-light/35",
          },
          {
            label: "Total Transfers",
            value: formatCurrency(sectionTotals.transferSum),
            sub: `${sectionTotals.transferCount} transfer ${sectionTotals.transferCount === 1 ? "record" : "records"}`,
            badge: "Moved",
            icon: <FiRepeat size={18} />,
            gradient: "from-[#0B3938] via-[#11524F] to-[#19706B]",
            glow: "bg-teal-300/20",
            iconClass: "bg-white/15 text-teal-100 ring-white/25",
            badgeClass: "bg-emerald-400/20 text-emerald-100 ring-emerald-300/35",
          },
          {
            label: "All Records",
            value: sectionTotals.totalEntries.toLocaleString("en-IN"),
            sub: "Across all 6 modules",
            badge: "Activity",
            icon: <FiActivity size={18} />,
            gradient: "from-[#6E4909] via-[#916110] to-[#BD8819]",
            glow: "bg-amber-200/25",
            iconClass: "bg-white/15 text-amber-100 ring-white/25",
            badgeClass: "bg-amber-200/20 text-amber-100 ring-amber-200/35",
          },
        ].map((card) => (
          <div
            key={card.label}
            className={`group relative isolate flex min-h-[144px] flex-col justify-between overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br ${card.gradient} p-5 text-white shadow-[0_14px_32px_-16px_rgba(10,38,27,0.45)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_20px_38px_-16px_rgba(10,38,27,0.55)]`}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sidebar-gold-light/55 to-transparent"
            />
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute -right-10 -top-10 -z-10 h-32 w-32 rounded-full blur-2xl ${card.glow}`}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-10 -right-8 -z-10 h-28 w-28 rounded-full border border-white/[0.08]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-14 -right-12 -z-10 h-36 w-36 rounded-full border border-white/[0.05]"
            />
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[11px] font-bold uppercase tracking-[0.14em] text-white/75">
                  {card.label}
                </p>
                <p className="mt-2.5 truncate text-2xl font-extrabold leading-none tracking-tight text-white tabular-nums">
                  {card.value}
                </p>
              </div>
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 backdrop-blur-sm transition-transform duration-300 group-hover:scale-105 ${card.iconClass}`}
              >
                {card.icon}
              </div>
            </div>
            <div className="mt-4 flex items-center gap-2 border-t border-white/12 pt-3">
              <span
                className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold ring-1 backdrop-blur-sm ${card.badgeClass}`}
              >
                {card.badge}
              </span>
              <span className="truncate text-[11px] font-medium text-white/65">{card.sub}</span>
            </div>
          </div>
        ))}
      </section>

      {/* Main Content Split */}
      <section className="grid items-start gap-5 lg:grid-cols-[264px_minmax(0,1fr)]">
        {/* Sidebar Section Navigation */}
        <aside className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-[0_2px_12px_-4px_rgba(10,38,27,0.06)] lg:sticky lg:top-[88px]">
          <p className="px-3 pb-3 pt-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">
            Record Sections
          </p>
          <nav
            aria-label="Customer record categories"
            className="flex gap-1.5 overflow-x-auto border-t border-slate-100 pt-2.5 lg:flex-col lg:overflow-visible"
          >
            {sections.map((section) => {
              const Icon = section.icon;
              const isActive = activeSection === section.id;
              const count = Array.isArray(records[section.id]) ? records[section.id].length : 0;
              return (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => handleSectionChange(section.id)}
                  aria-current={isActive ? "page" : undefined}
                  className={`inline-flex min-w-max cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition-all duration-200 lg:w-full ${
                    isActive
                      ? "bg-sidebar text-sidebar-gold-cream shadow-sm"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                      isActive
                        ? "bg-sidebar-gold/20 text-sidebar-gold-soft"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    <Icon size={15} aria-hidden="true" />
                  </span>
                  <span className="flex-1">{section.label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                      isActive
                        ? "bg-sidebar-gold/20 text-sidebar-gold-cream"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Active Section Panel */}
        <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_12px_-4px_rgba(10,38,27,0.06)]">
          {/* Panel Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div className="flex min-w-0 items-center gap-3">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ${currentSection.iconBg}`}
              >
                <ActiveIcon size={18} />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold tracking-tight text-slate-900">
                  {currentSection.label}
                </h2>
                <p className="text-xs font-medium text-slate-500 tabular-nums">
                  {filteredRecords.length}
                  {searchTerm ? ` of ${rawRecords.length}` : ""}{" "}
                  {filteredRecords.length === 1 ? "record" : "records"}
                  {currentInfo.amount && filteredRecords.length > 0
                    ? ` · ${formatCurrency(activeAmountTotal)}`
                    : ""}
                </p>
              </div>
            </div>

            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <div className="relative flex-1 sm:w-52 sm:flex-none">
                <FiSearch
                  size={14}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(event) => {
                    setSearchTerm(event.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder={`Search ${currentSection.label.toLowerCase()}...`}
                  className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/75 pl-8 pr-8 text-xs font-medium text-slate-700 placeholder:text-slate-400 outline-none transition focus:border-sidebar focus:bg-white focus:ring-2 focus:ring-sidebar/10"
                />
                {searchTerm && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => {
                      setSearchTerm("");
                      setCurrentPage(1);
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  >
                    <FiX size={12} />
                  </button>
                )}
              </div>

              <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                <button
                  type="button"
                  onClick={() => setViewMode("card")}
                  aria-label="Card view"
                  aria-pressed={viewMode === "card"}
                  title="Card View"
                  className={`cursor-pointer rounded-lg p-1.5 transition-colors ${
                    viewMode === "card"
                      ? "bg-white text-sidebar shadow-xs"
                      : "text-slate-400 hover:text-slate-700"
                  }`}
                >
                  <FiGrid size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("table")}
                  aria-label="Table view"
                  aria-pressed={viewMode === "table"}
                  title="Table View"
                  className={`cursor-pointer rounded-lg p-1.5 transition-colors ${
                    viewMode === "table"
                      ? "bg-white text-sidebar shadow-xs"
                      : "text-slate-400 hover:text-slate-700"
                  }`}
                >
                  <FiList size={15} />
                </button>
              </div>
            </div>
          </div>

          {/* Records Body */}
          {filteredRecords.length === 0 ? (
            <div className="flex min-h-64 flex-col items-center justify-center px-5 py-12 text-center">
              <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ring-1 ${currentSection.iconBg}`}>
                <ActiveIcon size={21} />
              </div>
              <p className="mt-3 text-sm font-bold text-slate-700">
                {searchTerm
                  ? `No matching ${currentSection.label.toLowerCase()}`
                  : `No ${currentSection.label.toLowerCase()} yet`}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {searchTerm
                  ? "Try clearing your search to view all records."
                  : "This account has no records in this section."}
              </p>
            </div>
          ) : viewMode === "card" ? (
            <div className="grid grid-cols-1 gap-4 bg-slate-50/60 p-5 sm:grid-cols-2 sm:p-6">
              {paginatedRecords.map((record, index) => {
                const description = currentInfo.description(record);
                const metaItems = currentInfo.meta(record);
                const date = record[currentInfo.date];
                const category = record[currentInfo.category];
                const amount = currentInfo.amount ? record[currentInfo.amount] : null;
                const serial = startIndex + index + 1;

                return (
                  <article
                    key={record.id}
                    className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_12px_-4px_rgba(10,38,27,0.08)] transition-all duration-300 hover:-translate-y-0.5 hover:border-sidebar-gold/45 hover:shadow-[0_16px_30px_-16px_rgba(10,38,27,0.22)]"
                  >
                    {/* Section Accent Top Bar */}
                    <div aria-hidden="true" className={`h-1 w-full bg-gradient-to-r ${currentSection.stripe}`} />

                    <div className="flex flex-1 flex-col p-5">
                      {/* Header: Icon + Title + Serial */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br shadow-sm ring-1 transition-transform duration-300 group-hover:scale-105 ${currentSection.iconGradient}`}
                          >
                            <ActiveIcon size={17} />
                          </span>
                          <div className="min-w-0">
                            <h3 className="truncate text-[15px] font-bold tracking-tight text-slate-900">
                              {record.title || "Untitled record"}
                            </h3>
                            <p className="mt-0.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400 tabular-nums">
                              <FiCalendar size={11} className="shrink-0" />
                              {formatDate(date)}
                            </p>
                          </div>
                        </div>

                        <span className="inline-flex h-6 shrink-0 items-center rounded-lg bg-slate-100 px-2 text-[10px] font-bold text-slate-500 ring-1 ring-slate-200/80 tabular-nums">
                          #{serial}
                        </span>
                      </div>

                      {/* Financial Amount Inset OR Content Preview */}
                      {amount !== null ? (
                        <div className={`mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-3 ${currentSection.surfaceBg}`}>
                          <div className="min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">
                              {currentSection.amountLabel || "Amount"}
                            </p>
                            <p className={`mt-0.5 text-xl font-extrabold tracking-tight tabular-nums ${currentSection.amountClass}`}>
                              {formatCurrency(amount)}
                            </p>
                          </div>
                          {category && (
                            <span
                              className={`inline-flex max-w-full items-center truncate rounded-full px-2.5 py-1 text-[11px] font-bold shadow-xs ring-1 ${currentSection.badgeBg}`}
                            >
                              {category}
                            </span>
                          )}
                        </div>
                      ) : (
                        category && (
                          <div className="mt-3.5">
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ${currentSection.badgeBg}`}
                            >
                              {category}
                            </span>
                          </div>
                        )
                      )}

                      {/* Notes / Description */}
                      {description && (
                        <div
                          className={`mt-3.5 rounded-xl border px-3.5 py-2.5 ${
                            amount !== null
                              ? "border-slate-100 bg-slate-50/75"
                              : currentSection.surfaceBg
                          }`}
                        >
                          <p
                            className={`${amount !== null ? "line-clamp-2" : "line-clamp-3"} text-xs leading-relaxed text-slate-600`}
                            title={description}
                          >
                            {description}
                          </p>
                        </div>
                      )}

                      {/* Footer Metadata */}
                      {metaItems.length > 0 && (
                        <div className="mt-auto pt-4">
                          <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3.5">
                            {metaItems.map((item, idx) => (
                              <span
                                key={`${item}-${idx}`}
                                className="inline-flex items-center rounded-full border border-slate-200/80 bg-slate-50 px-2.5 py-0.5 text-[10px] font-bold text-slate-600"
                              >
                                {item}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="p-4 sm:p-5">
              <div className="overflow-x-auto rounded-md border border-slate-200/80">
                <table className="w-full text-left text-sm text-slate-600">
                  <thead className="border-b border-sidebar-gold/25 bg-sidebar text-[11px] font-bold uppercase tracking-[0.12em] text-sidebar-gold-dot">
                    <tr>
                      <th className="w-16 rounded-tl-md px-5 py-3.5">S No</th>
                      <th className="px-5 py-3.5">Title</th>
                      <th className="px-5 py-3.5">Category</th>
                      <th className={`px-5 py-3.5 ${currentInfo.amount ? "" : "rounded-tr-md"}`}>Date</th>
                      {currentInfo.amount && (
                        <th className="rounded-tr-md px-5 py-3.5 text-right">Amount</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedRecords.map((record, index) => {
                      const description = currentInfo.description(record);
                      const metaItems = currentInfo.meta(record);
                      const date = record[currentInfo.date];
                      const category = record[currentInfo.category];
                      const amount = currentInfo.amount ? record[currentInfo.amount] : null;
                      const subtitle = [metaItems.join(" · "), description]
                        .filter(Boolean)
                        .join(" — ");

                      return (
                        <tr
                          key={record.id}
                          className="transition-colors hover:bg-emerald-950/[0.025]"
                        >
                          <td className="px-5 py-3.5">
                            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-600 ring-1 ring-slate-200/80 tabular-nums">
                              {startIndex + index + 1}
                            </span>
                          </td>
                          <td className="px-5 py-3.5">
                            <p className="font-bold text-slate-900">
                              {record.title || "Untitled record"}
                            </p>
                            {subtitle && (
                              <p
                                className="mt-0.5 max-w-[300px] truncate text-xs text-slate-500"
                                title={subtitle}
                              >
                                {subtitle}
                              </p>
                            )}
                          </td>
                          <td className="px-5 py-3.5">
                            {category ? (
                              <span
                                className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${currentSection.badgeBg}`}
                              >
                                {category}
                              </span>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-xs font-semibold text-slate-600 tabular-nums">
                            {formatDate(date)}
                          </td>
                          {currentInfo.amount && (
                            <td
                              className={`whitespace-nowrap px-5 py-3.5 text-right font-extrabold tabular-nums ${currentSection.amountClass}`}
                            >
                              {formatCurrency(amount)}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                  {currentInfo.amount && (
                    <tfoot>
                      <tr className="border-t-2 border-slate-100 bg-slate-50/80">
                        <td
                          colSpan={4}
                          className="rounded-bl-md px-5 py-3.5 text-xs font-black uppercase tracking-[0.14em] text-slate-500"
                        >
                          Total ({filteredRecords.length}{" "}
                          {filteredRecords.length === 1 ? "record" : "records"})
                        </td>
                        <td
                          className={`whitespace-nowrap rounded-br-md px-5 py-3.5 text-right text-sm font-black tabular-nums ${currentSection.amountClass}`}
                        >
                          {formatCurrency(activeAmountTotal)}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          )}

          {/* Pagination */}
          {filteredRecords.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 bg-slate-50/50 px-5 py-4">
              <p className="text-xs font-semibold text-slate-500 tabular-nums">
                Showing{" "}
                <span className="font-bold text-slate-800">{startIndex + 1}</span> to{" "}
                <span className="font-bold text-slate-800">
                  {Math.min(startIndex + pageSize, filteredRecords.length)}
                </span>{" "}
                of <span className="font-bold text-sidebar">{filteredRecords.length}</span>{" "}
                {filteredRecords.length === 1 ? "record" : "records"}
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500">
                  <span>Per page</span>
                  <select
                    value={pageSize}
                    aria-label="Records per page"
                    onChange={(event) => {
                      setPageSize(Number(event.target.value));
                      setCurrentPage(1);
                    }}
                    className="h-8 cursor-pointer rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-bold text-slate-700 outline-none transition hover:border-sidebar/30 focus:border-sidebar"
                  >
                    {[6, 10, 20, 50].map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                    disabled={safeCurrentPage === 1}
                    aria-label="Previous page"
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-600 transition hover:border-sidebar/30 hover:bg-emerald-50/70 hover:text-sidebar disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <FiChevronLeft size={15} />
                  </button>

                  {paginationItems.map((item) =>
                    typeof item === "number" ? (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setCurrentPage(item)}
                        aria-label={`Go to page ${item}`}
                        aria-current={safeCurrentPage === item ? "page" : undefined}
                        className={`flex h-8 min-w-[2rem] cursor-pointer items-center justify-center rounded-lg px-2 text-xs font-bold tabular-nums transition ${
                          safeCurrentPage === item
                            ? "border border-sidebar bg-sidebar text-sidebar-gold-soft shadow-sm"
                            : "border border-slate-200/90 bg-white text-slate-600 hover:border-sidebar/30 hover:bg-emerald-50/70 hover:text-sidebar"
                        }`}
                      >
                        {item}
                      </button>
                    ) : (
                      <span
                        key={item}
                        aria-hidden="true"
                        className="flex h-8 w-6 items-center justify-center text-xs font-bold text-slate-400"
                      >
                        …
                      </span>
                    )
                  )}

                  <button
                    type="button"
                    onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                    disabled={safeCurrentPage >= totalPages}
                    aria-label="Next page"
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-600 transition hover:border-sidebar/30 hover:bg-emerald-50/70 hover:text-sidebar disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <FiChevronRight size={15} />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </main>
  );
};

export default UserDetails;
