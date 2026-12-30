import React, { useContext, useEffect, useRef, useState } from "react";
import { AuthContext } from "../PrivateRouter/AuthContext";
import { useAdmin } from "../PrivateRouter/AdminContext";
import { StoreContext } from "../PrivateRouter/StoreContext";
import api from "../api";
import { toLocalDateKey } from "../utils/date";
import { DATE_FILTER_OPTIONS, resolveDateRange } from "../utils/dateRange";
import { toast } from "react-hot-toast";
import { useNavigate } from "react-router-dom";
import {
    FiShoppingBag,
    FiUsers,
    FiBox,
    FiClock,
    FiCheckCircle,
    FiAlertTriangle,
    FiMapPin,
    FiTrendingUp,
    FiTrendingDown,
    FiEye,
    FiTag,
    FiBook,
    FiImage,
    FiSend,
    FiRepeat,
    FiCalendar,
    FiArrowRight,
    FiRefreshCw,
} from "react-icons/fi";
import { FaRupeeSign, FaTshirt, FaTruck } from "react-icons/fa";
import { Bar, Doughnut } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
    BarElement,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
  Filler
} from 'chart.js';

const backendUrl = (import.meta.env.VITE_BACKEND_URL || "http://localhost:5000").replace(/\/$/, "");

const getDashboardImageUrl = (image) => {
    if (!image || /^(https?:|data:|blob:)/i.test(image)) return image;
    return `${backendUrl}${image.startsWith("/") ? image : `/${image}`}`;
};

const formatOrderDate = (value) => {
    if (!value) return "Date unavailable";

    let date = new Date(value);
    if (Number.isNaN(date.getTime()) && typeof value === "string") {
        date = new Date(value.replace(" ", "T"));
    }

    return Number.isNaN(date.getTime())
        ? "Date unavailable"
        : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

ChartJS.register(
  CategoryScale,
  LinearScale,
    BarElement,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
  Filler
);

const Dashboard = () => {
    const navigate = useNavigate();
    const { user } = useContext(AuthContext);
    const { monthlyBudget, setMonthlyBudget } = useContext(StoreContext);
    const { dashboardData, setDashboardCached } = useAdmin();
    const [loading, setLoading] = useState(!dashboardData);
    const [salesRange, setSalesRange] = useState("This Month");
    const [customStartDate, setCustomStartDate] = useState("");
    const [customEndDate, setCustomEndDate] = useState("");
    const [secondsUntilRefresh, setSecondsUntilRefresh] = useState(20);
    const refreshCountdownRef = useRef(20);

    // ── Recent Activity State ───────────────────────────────────────────
    const [recentExpenses,  setRecentExpenses]  = useState([]);
    const [recentTransfers, setRecentTransfers] = useState([]);
    const [recentMemories,  setRecentMemories]  = useState([]);
    const [recentDiary,     setRecentDiary]     = useState([]);
    const [recentEvents,    setRecentEvents]    = useState([]);
    const [monthTasks,      setMonthTasks]      = useState([]);
    const [activityLoading, setActivityLoading] = useState(true);

    useEffect(() => {
        fetchDashboardData("This Month");
        fetchRecentActivity();
    }, []);

    useEffect(() => {
        refreshCountdownRef.current = 20;
        setSecondsUntilRefresh(20);

        const countdownTimer = window.setInterval(() => {
            if (refreshCountdownRef.current <= 1) {
                fetchDashboardData(salesRange, customStartDate, customEndDate);
                fetchRecentActivity();
                refreshCountdownRef.current = 20;
            } else {
                refreshCountdownRef.current -= 1;
            }
            setSecondsUntilRefresh(refreshCountdownRef.current);
        }, 1_000);

        return () => window.clearInterval(countdownTimer);
    }, [salesRange, customStartDate, customEndDate]);

    useEffect(() => {
        const loadMonthlyBudget = async () => {
            try {
                const response = await api.get("/incomes/monthly-budget");
                const nextValue = Number(response.data?.monthly_budget ?? 0);
                if (Number.isFinite(nextValue)) {
                    setMonthlyBudget(nextValue);
                }
            } catch (error) {
                console.error("Fetch Monthly Budget Error:", error);
            }
        };

        loadMonthlyBudget();
    }, [setMonthlyBudget]);

    const getTodayItems = (items, primaryDateField) => {
        const list = Array.isArray(items) ? items : [];
        const todayKey = toLocalDateKey();

        return list.filter((item) => {
            if (!item) return false;
            const primaryVal = item[primaryDateField];
            if (primaryVal) {
                return toLocalDateKey(primaryVal) === todayKey;
            }
            const fallbackVal = item.created_at || item.createdAt;
            return fallbackVal ? toLocalDateKey(fallbackVal) === todayKey : false;
        });
    };

    const fetchRecentActivity = async () => {
        setActivityLoading(true);
        try {
            const [expRes, trfRes, memRes, diaRes, eveRes, todoRes] = await Promise.allSettled([
                api.get("/expenses"),
                api.get("/transfers"),
                api.get("/memories"),
                api.get("/diary"),
                api.get("/calendar/events"),
                api.get("/todos"),
            ]);

            if (expRes.status === "fulfilled") {
                const all = expRes.value.data || [];
                setRecentExpenses(getTodayItems(all, "expense_date").slice(0, 5));
            }
            if (trfRes.status === "fulfilled") {
                const all = trfRes.value.data || [];
                setRecentTransfers(getTodayItems(all, "transfer_date").slice(0, 5));
            }
            if (memRes.status === "fulfilled") {
                const all = memRes.value.data || [];
                setRecentMemories(getTodayItems(all, "memory_date").slice(0, 4));
            }
            if (diaRes.status === "fulfilled") {
                const raw = diaRes.value.data;
                const all = Array.isArray(raw) ? raw : (raw?.entries || raw?.data || []);
                setRecentDiary(getTodayItems(all, "entry_date").slice(0, 4));
            }
            if (eveRes.status === "fulfilled") {
                const payload = eveRes.value?.data || [];
                const all = Array.isArray(payload)
                    ? payload
                    : Array.isArray(payload?.data)
                        ? payload.data
                        : Array.isArray(payload?.events)
                            ? payload.events
                            : [];
                setRecentEvents(getTodayItems(all, "startDate").slice(0, 5));
            }
            if (todoRes.status === "fulfilled") {
                const tasks = Array.isArray(todoRes.value?.data?.data)
                    ? todoRes.value.data.data
                    : [];
                const currentMonth = toLocalDateKey().slice(0, 7);
                setMonthTasks(tasks.filter((task) => {
                    if (!task.dueDate || task.status === "Completed") return false;
                    const dueMonth = toLocalDateKey(task.dueDate).slice(0, 7);
                    return dueMonth === currentMonth;
                }));
            } else {
                console.error("Fetch Dashboard Tasks Error:", todoRes.reason);
                toast.error("Failed to load tasks.");
            }
        } catch (err) {
            console.error("Fetch Recent Activity Error:", err);
        } finally {
            setActivityLoading(false);
        }
    };

    const fetchDashboardData = async (
        range = salesRange,
        startDate = customStartDate,
        endDate = customEndDate,
    ) => {
        if (!dashboardData) setLoading(true);
        try {
            const dateRange = resolveDateRange(range, startDate, endDate);
            const response = await api.get('/dashboard', {
                params: { range, startDate: dateRange.start, endDate: dateRange.end },
            });
            setDashboardCached(response.data);
        } catch (error) {
            console.error("Fetch Dashboard Error:", error);
            toast.error("Failed to load dashboard data");
        } finally {
            setLoading(false);
        }
    };

    const getStatusStyle = (status) => {
        switch (status) {
            case "Delivered": return "bg-green-100 text-green-700";
            case "Confirmed": return "bg-blue-100 text-blue-700";
            case "Shipped": return "bg-orange-100 text-orange-700";
            case "Packed": return "bg-purple-100 text-purple-700";
            case "Pending": return "bg-yellow-100 text-yellow-700";
            case "Cancelled": return "bg-red-100 text-red-700";
            default: return "bg-gray-100 text-gray-700";
        }
    };

    const getStatIcon = (iconStr) => {
        switch (iconStr) {
            case "expenses": return <FaRupeeSign size={19} />;
            case "bag": return <FiShoppingBag size={19} />;
            case "rupee": return <FaRupeeSign size={19} />;
            case "pending": return <FiClock size={19} />;
            case "truck": return <FaTruck size={19} />;
            case "users": return <FiUsers size={19} />;
            case "lowstock": return <FiBox size={19} />;
            case "offer": return <FiTag size={19} />;
            case "memories": return <FiImage size={19} />;
            case "diary": return <FiBook size={19} />;
            case "today_expense": return <FiTrendingDown size={19} />;
            default: return <FiBox size={19} />;
        }
    };

    if (loading) {
        return (
            <div className="flex h-[60vh] flex-col items-center justify-center gap-4 rounded-3xl border border-slate-200/80 bg-white py-24 shadow-sm">
                <div className="h-10 w-10 animate-spin rounded-full border-[3px] border-sidebar/15 border-t-sidebar" />
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-slate-400">Loading Dashboard...</p>
            </div>
        );
    }

    if (!dashboardData) {
        return (
            <div className="flex h-[60vh] items-center justify-center rounded-3xl border border-slate-200/80 bg-white shadow-sm">
                <p className="text-sm font-bold text-slate-400">No data available</p>
            </div>
        );
    }

    const { stats, recentOrders, topProducts, lowStockAlerts, revenueTrends = [], categoryAnalytics = [] } = dashboardData;

    // ── Bar Chart: Real Expense Trends ──────────────────────────────
    const expenseSeries = revenueTrends.length > 0
        ? revenueTrends.map((item) => Number(item.total ?? item.revenue ?? 0))
        : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

    const barChartData = {
        labels: revenueTrends.length > 0
            ? revenueTrends.map((item) => item.month || item.label || 'Month')
            : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
        datasets: [{
            label: 'Expenses',
            data: expenseSeries,
            backgroundColor: '#0A261B',
            hoverBackgroundColor: '#D4AF37',
            borderColor: '#0A261B',
            hoverBorderColor: '#B5891C',
            borderWidth: 0,
            borderRadius: { topLeft: 8, topRight: 8, bottomLeft: 0, bottomRight: 0 },
            borderSkipped: false,
            categoryPercentage: 0.66,
            barPercentage: 0.78,
        }]
    };

    const barChartOptions = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: { display: false },
            tooltip: {
                backgroundColor: '#0A261B',
                titleColor: '#FEF3C7',
                bodyColor: '#FDE68A',
                borderColor: 'rgba(212,175,55,0.35)',
                borderWidth: 1,
                padding: 10,
                cornerRadius: 10,
                callbacks: {
                    label: (context) => `Expense: ₹${context.parsed.y.toLocaleString('en-IN')}`
                }
            }
        },
        scales: {
            y: {
                beginAtZero: true,
                ticks: {
                    callback: (value) => `₹${(value / 1000).toFixed(0)}k`,
                    color: '#64748b',
                    font: { size: 11, weight: '600' }
                },
                grid: { color: '#f1f5f9', drawBorder: false }
            },
            x: {
                ticks: { color: '#64748b', font: { size: 11, weight: '600' } },
                grid: { display: false, drawBorder: false }
            }
        }
    };

    // ── Doughnut Chart: Expense Category Breakdown ──────────────────
    const categoryColors = ['#0A261B', '#D4AF37', '#1E6B52', '#B8860B', '#4E8F76', '#E5B94C'];
    const categoryLabels = categoryAnalytics.length > 0
        ? categoryAnalytics.map((item) => item.label)
        : ['Food', 'Travel', 'Bills', 'Shopping', 'Health'];
    const categoryValues = categoryAnalytics.length > 0
        ? categoryAnalytics.map((item) => Number(item.value || 0))
        : [0, 0, 0, 0, 0];
    const totalCategoryValue = categoryValues.reduce((sum, value) => sum + value, 0);

    const doughnutData = {
        labels: categoryLabels,
        datasets: [{
            data: categoryValues,
            backgroundColor: categoryColors,
            borderWidth: 2,
            borderColor: '#ffffff',
            hoverOffset: 4,
            cutout: '72%',
        }]
    };

    const doughnutOptions = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: { display: false },
            tooltip: {
                backgroundColor: '#0A261B',
                titleColor: '#FEF3C7',
                bodyColor: '#FDE68A',
                borderColor: 'rgba(212,175,55,0.35)',
                borderWidth: 1,
                padding: 10,
                cornerRadius: 10,
                callbacks: {
                    label: (context) => `₹${Number(context.parsed || 0).toLocaleString('en-IN')}`
                }
            }
        }
    };

    const categoryStats = categoryLabels.map((label, i) => ({
        label,
        count: categoryAnalytics[i]?.count || 0,
        amount: categoryValues[i] || 0,
        pct: totalCategoryValue > 0 ? `${((categoryValues[i] / totalCategoryValue) * 100).toFixed(1)}%` : '0%',
        color: categoryColors[i % categoryColors.length]
    }));

    const cardStyles = [
        { gradient: "from-[#0A261B] via-[#0F3A29] to-[#1A5840]", glow: "bg-sidebar-gold/25", icon: "bg-sidebar-gold/20 text-sidebar-gold-soft ring-sidebar-gold-light/35" },
        { gradient: "from-[#6E4909] via-[#916110] to-[#BD8819]", glow: "bg-amber-200/25", icon: "bg-white/15 text-amber-100 ring-white/25" },
        { gradient: "from-[#0B3938] via-[#11524F] to-[#19706B]", glow: "bg-teal-300/20", icon: "bg-white/15 text-teal-100 ring-white/25" },
        { gradient: "from-[#4A1421] via-[#6B1C2F] to-[#8C273F]", glow: "bg-rose-300/20", icon: "bg-white/15 text-rose-100 ring-white/25" },
        { gradient: "from-[#122D42] via-[#1B4260] to-[#24597E]", glow: "bg-sky-300/20", icon: "bg-white/15 text-sky-100 ring-white/25" },
        { gradient: "from-[#1E3B1D] via-[#2B5328] to-[#3B6F36]", glow: "bg-emerald-300/20", icon: "bg-white/15 text-emerald-100 ring-white/25" },
        { gradient: "from-[#3B2414] via-[#56351E] to-[#744829]", glow: "bg-amber-300/20", icon: "bg-white/15 text-amber-100 ring-white/25" },
        { gradient: "from-[#122B25] via-[#1B3F37] to-[#28594D]", glow: "bg-sidebar-gold/20", icon: "bg-sidebar-gold/18 text-sidebar-gold-soft ring-sidebar-gold-light/30" },
    ];

    const dashboardStats = stats.map((stat) => {
        if (stat.label === "Monthly Budget") {
            const budgetValue = Number.isFinite(monthlyBudget) && monthlyBudget > 0 ? monthlyBudget : 0;
            return {
                ...stat,
                value: `₹${budgetValue.toLocaleString("en-IN")}`,
            };
        }
        return stat;
    });

    const now = new Date();
    const hour = now.getHours();
    const greeting =
        hour < 12 ? "Good Morning" : hour < 17 ? "Good Afternoon" : "Good Evening";
    const todayDisplay = now.toLocaleDateString("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "short",
        year: "numeric",
    });
    const firstName = String(user?.name || "").trim().split(/\s+/)[0] || "Admin";
    const pendingTaskCount = monthTasks.length;

    return (
        <div className="space-y-6 pb-12">
            <section className="relative isolate overflow-hidden rounded-3xl border border-sidebar-gold/25 bg-sidebar shadow-[0_20px_50px_-20px_rgba(10,38,27,0.45)]">
                {/* Welcome Banner Image */}
                <img
                    src="/login.png"
                    alt="Life Ledger overview"
                    className="absolute inset-0 h-full w-full object-cover object-[center_38%]"
                />
                {/* Directional emerald scrim: solid on left for readability, open on right for artwork */}
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-r from-sidebar from-15% via-sidebar/90 via-48% to-sidebar/15"
                />
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-sidebar/88 via-sidebar/20 to-sidebar/30"
                />
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sidebar-gold-light/65 to-transparent"
                />

                <div className="relative z-10 px-6 py-6 sm:px-8 sm:py-7">
                    {/* Main Row: Brand Copy + Controls */}
                    <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                        <div className="min-w-0 max-w-xl">
                            <div className="flex flex-wrap items-center gap-2">
                                <div className="inline-flex items-center gap-2 rounded-full border border-sidebar-gold-light/30 bg-sidebar/65 px-3 py-1 backdrop-blur-md">
                                    <span
                                        aria-hidden="true"
                                        className="h-1.5 w-1.5 rounded-full bg-sidebar-gold-dot shadow-[0_0_8px_rgba(252,211,77,0.9)]"
                                    />
                                    <span className="text-[11px] font-medium tracking-wide text-sidebar-gold-cream/95">
                                        {todayDisplay}
                                    </span>
                                </div>
                                <span className="text-[11px] font-semibold text-sidebar-gold-soft/90 drop-shadow-xs">
                                    {greeting}, {firstName}
                                </span>
                            </div>

                            <h2 className="mt-3 text-3xl font-bold tracking-tight text-white drop-shadow-sm sm:text-[38px] leading-[1.1]">
                                Life{" "}
                                <span className="bg-gradient-to-r from-sidebar-gold-soft via-sidebar-gold-light to-sidebar-gold bg-clip-text text-transparent">
                                    Ledger
                                </span>
                            </h2>

                            <p className="mt-2 max-w-lg text-sm leading-relaxed text-white/85 drop-shadow-xs">
                                Your personal hub for daily finances, meaningful memories, private
                                diary notes, and effortless planning — all in one calm workspace.
                            </p>

                            <div className="mt-4 flex flex-wrap items-center gap-3">
                                <div className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.22em] text-sidebar-gold-cream/85">
                                    <span>Clarity</span>
                                    <span aria-hidden="true" className="h-1 w-1 rounded-full bg-sidebar-gold-dot" />
                                    <span>Trust</span>
                                    <span aria-hidden="true" className="h-1 w-1 rounded-full bg-sidebar-gold-dot" />
                                    <span>Prosperity</span>
                                </div>

                                {!activityLoading && (
                                    <button
                                        type="button"
                                        onClick={() => navigate("/admin/planner/todos")}
                                        className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-sidebar/70 px-2.5 py-1 text-[11px] font-semibold text-white/95 backdrop-blur-md transition-all hover:border-sidebar-gold-light/50 hover:bg-sidebar/90"
                                    >
                                        <FiCheckCircle
                                            size={12}
                                            className={
                                                pendingTaskCount > 0
                                                    ? "text-sidebar-gold-soft"
                                                    : "text-emerald-300"
                                            }
                                        />
                                        <span>
                                            {pendingTaskCount > 0
                                                ? `${pendingTaskCount} pending ${pendingTaskCount === 1 ? "task" : "tasks"} this month`
                                                : "All monthly tasks done"}
                                        </span>
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Integrated Dashboard Controls */}
                        <div className="flex shrink-0 flex-col gap-2.5 lg:items-end">
                            <div className="flex flex-wrap items-center gap-2.5">
                                <button
                                    type="button"
                                    onClick={() => {
                                        refreshCountdownRef.current = 20;
                                        setSecondsUntilRefresh(20);
                                        fetchDashboardData(salesRange, customStartDate, customEndDate);
                                        fetchRecentActivity();
                                    }}
                                    className="group inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-white/25 bg-sidebar/70 px-3.5 text-sm font-medium text-white shadow-sm backdrop-blur-md transition-all hover:border-sidebar-gold-light/50 hover:bg-sidebar/85 active:scale-[0.98]"
                                >
                                    <FiRefreshCw
                                        size={14}
                                        className="text-sidebar-gold-soft transition-transform duration-300 group-hover:rotate-90"
                                    />
                                    <span>Refresh</span>
                                    <span className="rounded-md bg-black/30 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-sidebar-gold-cream">
                                        {secondsUntilRefresh}s
                                    </span>
                                </button>

                                <label className="flex h-10 items-center gap-2 rounded-xl border border-white/30 bg-white/95 px-3.5 text-sm font-semibold text-slate-800 shadow-md backdrop-blur-sm transition-all hover:border-sidebar-gold/60 focus-within:ring-2 focus-within:ring-sidebar-gold/40">
                                    <FiCalendar size={14} className="shrink-0 text-sidebar" />
                                    <select
                                        value={salesRange}
                                        onChange={(event) => {
                                            const range = event.target.value;
                                            setSalesRange(range);
                                            fetchDashboardData(range);
                                        }}
                                        aria-label="Filter dashboard by date"
                                        className="cursor-pointer bg-transparent pr-1 text-sm font-semibold text-slate-800 outline-none"
                                    >
                                        {DATE_FILTER_OPTIONS.map((option) => (
                                            <option key={option} value={option}>
                                                {option}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                            </div>

                            {salesRange === "Custom Date Range" && (
                                <div className="flex flex-wrap items-center gap-2">
                                    <label className="flex h-9 items-center gap-2 rounded-xl border border-white/25 bg-sidebar/75 px-3 text-xs font-medium text-white/85 backdrop-blur-md focus-within:border-sidebar-gold-light/60">
                                        From
                                        <input
                                            type="date"
                                            value={customStartDate}
                                            onChange={(event) => {
                                                const value = event.target.value;
                                                setCustomStartDate(value);
                                                fetchDashboardData(salesRange, value, customEndDate);
                                            }}
                                            aria-label="Dashboard start date"
                                            className="min-w-0 bg-transparent text-xs font-semibold text-white outline-none [color-scheme:dark]"
                                        />
                                    </label>
                                    <label className="flex h-9 items-center gap-2 rounded-xl border border-white/25 bg-sidebar/75 px-3 text-xs font-medium text-white/85 backdrop-blur-md focus-within:border-sidebar-gold-light/60">
                                        To
                                        <input
                                            type="date"
                                            value={customEndDate}
                                            onChange={(event) => {
                                                const value = event.target.value;
                                                setCustomEndDate(value);
                                                fetchDashboardData(salesRange, customStartDate, value);
                                            }}
                                            aria-label="Dashboard end date"
                                            className="min-w-0 bg-transparent text-xs font-semibold text-white outline-none [color-scheme:dark]"
                                        />
                                    </label>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Interactive Quick-Access Strip */}
                    <div className="mt-7 grid grid-cols-1 gap-2.5 border-t border-white/15 pt-4 sm:grid-cols-2 lg:grid-cols-4">
                        {[
                            {
                                label: "Expense Tracking",
                                sub: "Review daily spending",
                                icon: FiTrendingUp,
                                path: "/admin/expensive/all",
                            },
                            {
                                label: "Diary & Notes",
                                sub: "Capture your thoughts",
                                icon: FiBook,
                                path: "/admin/users/diary",
                            },
                            {
                                label: "Daily Planning",
                                sub: pendingTaskCount > 0
                                    ? `${pendingTaskCount} due this month`
                                    : "Schedules & reminders",
                                icon: FiCalendar,
                                path: "/admin/planner/todos",
                            },
                            {
                                label: "Memory Gallery",
                                sub: "Save special moments",
                                icon: FiImage,
                                path: "/admin/users/memories",
                            },
                        ].map(({ label, sub, icon: FeatureIcon, path }) => (
                            <button
                                key={label}
                                type="button"
                                onClick={() => navigate(path)}
                                className="group flex items-center gap-3 rounded-xl border border-white/12 bg-sidebar/55 px-3 py-2.5 text-left backdrop-blur-md transition-all hover:border-sidebar-gold-light/40 hover:bg-sidebar/80"
                            >
                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sidebar-gold/15 text-sidebar-gold-soft ring-1 ring-sidebar-gold-light/25 transition-colors group-hover:bg-sidebar-gold/25">
                                    <FeatureIcon size={16} />
                                </span>
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-xs font-semibold text-white">
                                        {label}
                                    </p>
                                    <p className="truncate text-[11px] text-white/65">
                                        {sub}
                                    </p>
                                </div>
                                <FiArrowRight
                                    size={14}
                                    className="shrink-0 text-white/40 transition-all group-hover:translate-x-0.5 group-hover:text-sidebar-gold-soft"
                                />
                            </button>
                        ))}
                    </div>
                </div>
            </section>

            {/* Top Stats Grid */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {dashboardStats.map((stat, i) => {
                    const style = cardStyles[i % cardStyles.length];
                    const cleanTrend = stat.trend.replace('+', '').replace('↓', '').trim();
                    return (
                        <div
                            key={i}
                            className={`group relative isolate flex min-h-[172px] flex-col justify-between overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br ${style.gradient} p-6 text-white shadow-[0_14px_32px_-16px_rgba(10,38,27,0.45)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_22px_40px_-16px_rgba(10,38,27,0.55)]`}
                        >
                            {/* Top champagne highlight hairline */}
                            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sidebar-gold-light/55 to-transparent" />
                            {/* Ambient corner glow & subtle watermark rings */}
                            <div aria-hidden="true" className={`pointer-events-none absolute -right-10 -top-10 -z-10 h-36 w-36 rounded-full blur-2xl ${style.glow}`} />
                            <div aria-hidden="true" className="pointer-events-none absolute -bottom-10 -right-8 -z-10 h-32 w-32 rounded-full border border-white/[0.08]" />
                            <div aria-hidden="true" className="pointer-events-none absolute -bottom-16 -right-14 -z-10 h-44 w-44 rounded-full border border-white/[0.05]" />

                            {/* Label + Icon row */}
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="truncate text-[11px] font-bold uppercase tracking-[0.14em] text-white/75">
                                        {stat.label}
                                    </p>
                                    <h3 className="mt-3 text-[30px] font-extrabold leading-none tracking-tight text-white tabular-nums sm:text-[34px]">
                                        {stat.value}
                                    </h3>
                                </div>
                                <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ring-1 backdrop-blur-sm transition-transform duration-300 group-hover:scale-110 ${style.icon}`}>
                                    {getStatIcon(stat.icon)}
                                </div>
                            </div>

                            {/* Compact bottom status row */}
                            <div className="mt-6 flex items-center gap-2 border-t border-white/12 pt-3.5">
                                {stat.icon === "today_expense" ? (
                                    <>
                                        <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-white ring-1 ring-white/20 backdrop-blur-sm tabular-nums">
                                            {Number(stat.count || 0).toLocaleString("en-IN")} records
                                        </span>
                                        <span className="truncate text-[11px] font-medium text-white/65">
                                            Today's expense total
                                        </span>
                                    </>
                                ) : (
                                    <>
                                        <span
                                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 backdrop-blur-sm tabular-nums ${
                                                stat.trendUp
                                                    ? "bg-emerald-400/20 text-emerald-100 ring-emerald-300/35"
                                                    : "bg-rose-400/20 text-rose-100 ring-rose-300/35"
                                            }`}
                                        >
                                            {stat.trendUp ? <FiTrendingUp size={11} /> : <FiTrendingDown size={11} />}
                                            {cleanTrend}
                                        </span>
                                        <span className="truncate text-[11px] font-medium text-white/65">
                                            vs last month
                                        </span>
                                    </>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Quick Actions */}
            <div className="relative isolate overflow-hidden rounded-3xl border border-sidebar-gold/25 bg-sidebar p-4 shadow-[0_18px_40px_-20px_rgba(10,38,27,0.55)] sm:p-5">
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 -z-10 opacity-[0.055]"
                    style={{
                        backgroundImage: "radial-gradient(rgba(253,230,138,0.9) 1px, transparent 1px)",
                        backgroundSize: "22px 22px",
                    }}
                />
                <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sidebar-gold-light/60 to-transparent" />
                <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-12 -z-10 h-40 w-40 rounded-full bg-sidebar-gold/15 blur-3xl" />

                <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 px-1">
                    <div className="flex items-center gap-2">
                        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-sidebar-gold-dot shadow-[0_0_8px_rgba(252,211,77,0.9)]" />
                        <h3 className="text-xs font-black uppercase tracking-[0.2em] text-sidebar-gold-cream">Quick Actions</h3>
                    </div>
                    <span className="rounded-full border border-sidebar-gold-light/25 bg-sidebar-gold/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.16em] text-sidebar-gold-soft">Shortcuts</span>
                </div>

                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 xl:grid-cols-9">
                    {[
                        { label: "All Expenses",   icon: <FiBox size={18} />,         iconBg: "from-rose-500 to-rose-700 text-white ring-rose-300/40", path: "/admin/expensive/all" },
                        { label: "Categories",     icon: <FiTag size={18} />,         iconBg: "from-amber-400 to-orange-500 text-white ring-amber-200/45", path: "/admin/expensive/category" },
                        { label: "Income",         icon: <FaRupeeSign size={17} />,   iconBg: "from-emerald-400 to-emerald-600 text-white ring-emerald-200/45", path: "/admin/more/income" },
                        { label: "Transfer",       icon: <FaTruck size={18} />,       iconBg: "from-cyan-400 to-teal-600 text-white ring-cyan-200/45", path: "/admin/more/transfer" },
                        { label: "Customers",      icon: <FiUsers size={18} />,       iconBg: "from-sky-400 to-blue-600 text-white ring-sky-200/45", path: "/admin/users/all" },
                        { label: "Reports",        icon: <FiTrendingUp size={18} />,  iconBg: "from-indigo-400 to-blue-700 text-white ring-indigo-200/45", path: "/admin/reports" },
                        { label: "Memories",       icon: <FiEye size={18} />,         iconBg: "from-pink-500 to-rose-600 text-white ring-pink-300/40", path: "/admin/users/memories" },
                        { label: "My Diary",       icon: <FiClock size={18} />,       iconBg: "from-yellow-400 to-amber-500 text-[#1F1502] ring-yellow-200/50", path: "/admin/users/diary" },
                        { label: "Todo List",      icon: <FiCheckCircle size={18} />, iconBg: "from-lime-400 to-emerald-600 text-[#0A261B] ring-lime-200/45", path: "/admin/planner/todos" },
                    ].map((action, i) => (
                        <button
                            key={i}
                            type="button"
                            onClick={() => navigate(action.path)}
                            className="group flex flex-col items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.05] px-2 py-3 text-center backdrop-blur-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-sidebar-gold-light/50 hover:bg-white/[0.11] hover:shadow-[0_10px_22px_-12px_rgba(245,196,81,0.4)] active:translate-y-0"
                        >
                            <span className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ring-1 shadow-md transition-transform duration-200 group-hover:scale-110 ${action.iconBg}`}>
                                {action.icon}
                            </span>
                            <span className="w-full truncate text-[11px] font-semibold tracking-wide text-white/90 transition-colors group-hover:text-sidebar-gold-cream">
                                {action.label}
                            </span>
                        </button>
                    ))}
                </div>
            </div>

            {/* ══════════ TODAY'S ACTIVITY SECTION ══════════ */}
            {(() => {
                const todayTotalCount =
                    recentEvents.length +
                    recentExpenses.length +
                    recentTransfers.length +
                    recentMemories.length +
                    recentDiary.length;
                const todayExpenseTotal = recentExpenses.reduce(
                    (s, e) => s + Number(e.expense_amount || 0),
                    0
                );
                const todayTransferTotal = recentTransfers.reduce(
                    (s, t) => s + Number(t.amount || 0),
                    0
                );
                const backendBase = (import.meta.env.VITE_BACKEND_URL || "http://localhost:5000").replace(/\/$/, "");

                const activityColumns = [
                    {
                        key: "events",
                        title: "Events",
                        count: recentEvents.length,
                        unit: recentEvents.length === 1 ? "record" : "records",
                        icon: <FiCalendar size={15} />,
                        accentBar: "from-sidebar via-[#144734] to-sidebar-gold",
                        iconBg: "bg-sidebar text-sidebar-gold-soft",
                        badgeCls: recentEvents.length > 0 ? "bg-emerald-50 text-sidebar ring-emerald-200/80" : "bg-slate-100 text-slate-400 ring-slate-200/70",
                        emptyIconBg: "bg-emerald-50/70 text-sidebar/55 ring-emerald-200/60",
                        linkCls: "text-sidebar hover:text-amber-700",
                        emptyText: "No events today",
                        emptySub: "Your schedule is clear",
                        path: "/admin/planner/calendar",
                        content: recentEvents.map((event) => (
                            <div
                                key={event.id}
                                className="flex items-center justify-between gap-2.5 rounded-xl bg-slate-50/70 px-3 py-2.5 transition-colors hover:bg-emerald-50/60"
                            >
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-xs font-bold text-slate-800">{event.title}</p>
                                    <p className="mt-0.5 truncate text-[10px] font-medium text-slate-400">
                                        {event.category || "General"}
                                    </p>
                                </div>
                                <div className="shrink-0 text-right">
                                    <p className="text-[11px] font-extrabold text-sidebar tabular-nums">
                                        {String(event.start_time || event.startTime || "09:00").slice(0, 5)}
                                    </p>
                                    <p className="mt-0.5 max-w-[72px] truncate text-[10px] text-slate-400">
                                        {event.location || "No place"}
                                    </p>
                                </div>
                            </div>
                        )),
                    },
                    {
                        key: "expenses",
                        title: "Expenses",
                        count: recentExpenses.length,
                        unit: recentExpenses.length === 1 ? "record" : "records",
                        icon: <FiRepeat size={15} />,
                        accentBar: "from-rose-500 to-rose-400",
                        iconBg: "bg-rose-50 text-rose-600 ring-1 ring-rose-200/80",
                        badgeCls: recentExpenses.length > 0 ? "bg-rose-50 text-rose-600 ring-rose-200/80" : "bg-slate-100 text-slate-400 ring-slate-200/70",
                        emptyIconBg: "bg-rose-50/70 text-rose-400 ring-rose-200/60",
                        linkCls: "text-rose-600 hover:text-rose-700",
                        emptyText: "No expenses today",
                        emptySub: "Nothing spent yet",
                        path: "/admin/expensive/all",
                        content: recentExpenses.map((e) => (
                            <div
                                key={e.id}
                                className="flex items-center justify-between gap-2.5 rounded-xl bg-slate-50/70 px-3 py-2.5 transition-colors hover:bg-rose-50/60"
                            >
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-xs font-bold text-slate-800">{e.title}</p>
                                    <p className="mt-0.5 truncate text-[10px] font-medium text-slate-400">
                                        {e.category || "—"}
                                    </p>
                                </div>
                                <div className="shrink-0 text-right">
                                    <p className="text-xs font-extrabold text-rose-600 tabular-nums">
                                        ₹{Number(e.expense_amount || 0).toLocaleString("en-IN")}
                                    </p>
                                    <p className="mt-0.5 text-[10px] font-medium text-slate-400">
                                        {e.payment_method || "Cash"}
                                    </p>
                                </div>
                            </div>
                        )),
                        footer: recentExpenses.length > 0 ? (
                            <div className="flex items-center justify-between rounded-xl bg-rose-50/80 px-3 py-2 ring-1 ring-rose-200/70">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700/80">
                                    Total Spent
                                </span>
                                <span className="text-xs font-black text-rose-600 tabular-nums">
                                    ₹{todayExpenseTotal.toLocaleString("en-IN")}
                                </span>
                            </div>
                        ) : null,
                    },
                    {
                        key: "transfers",
                        title: "Transfers",
                        count: recentTransfers.length,
                        unit: recentTransfers.length === 1 ? "record" : "records",
                        icon: <FiSend size={15} />,
                        accentBar: "from-teal-600 to-teal-400",
                        iconBg: "bg-teal-50 text-teal-700 ring-1 ring-teal-200/80",
                        badgeCls: recentTransfers.length > 0 ? "bg-teal-50 text-teal-700 ring-teal-200/80" : "bg-slate-100 text-slate-400 ring-slate-200/70",
                        emptyIconBg: "bg-teal-50/70 text-teal-500/80 ring-teal-200/60",
                        linkCls: "text-teal-700 hover:text-teal-800",
                        emptyText: "No transfers today",
                        emptySub: "No funds moved yet",
                        path: "/admin/more/transfer",
                        content: recentTransfers.map((t) => (
                            <div
                                key={t.id}
                                className="flex items-center justify-between gap-2.5 rounded-xl bg-slate-50/70 px-3 py-2.5 transition-colors hover:bg-teal-50/60"
                            >
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-xs font-bold text-slate-800">{t.title}</p>
                                    <p className="mt-0.5 truncate text-[10px] font-medium text-slate-400">
                                        {t.category || "—"}
                                    </p>
                                </div>
                                <div className="shrink-0 text-right">
                                    <p className="text-xs font-extrabold text-teal-700 tabular-nums">
                                        ₹{Number(t.amount || 0).toLocaleString("en-IN")}
                                    </p>
                                    <p className="mt-0.5 text-[10px] font-semibold text-emerald-600 tabular-nums">
                                        Rem: ₹{Number(t.remaining_amount || 0).toLocaleString("en-IN")}
                                    </p>
                                </div>
                            </div>
                        )),
                        footer: recentTransfers.length > 0 ? (
                            <div className="flex items-center justify-between rounded-xl bg-teal-50/80 px-3 py-2 ring-1 ring-teal-200/70">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-teal-700/80">
                                    Total Moved
                                </span>
                                <span className="text-xs font-black text-teal-700 tabular-nums">
                                    ₹{todayTransferTotal.toLocaleString("en-IN")}
                                </span>
                            </div>
                        ) : null,
                    },
                    {
                        key: "memories",
                        title: "Memories",
                        count: recentMemories.length,
                        unit: recentMemories.length === 1 ? "record" : "records",
                        icon: <FiImage size={15} />,
                        accentBar: "from-sidebar-gold via-amber-400 to-amber-500",
                        iconBg: "bg-amber-50 text-amber-700 ring-1 ring-amber-200/80",
                        badgeCls: recentMemories.length > 0 ? "bg-amber-50 text-amber-800 ring-amber-200/80" : "bg-slate-100 text-slate-400 ring-slate-200/70",
                        emptyIconBg: "bg-amber-50/70 text-amber-500/80 ring-amber-200/60",
                        linkCls: "text-amber-700 hover:text-amber-800",
                        emptyText: "No memories today",
                        emptySub: "Capture a moment",
                        path: "/admin/users/memories",
                        content: recentMemories.map((m) => (
                            <div
                                key={m.id}
                                className="flex items-center gap-2.5 rounded-xl bg-slate-50/70 px-3 py-2.5 transition-colors hover:bg-amber-50/60"
                            >
                                {m.thumbnail_url || m.cover_image ? (
                                    <img
                                        src={`${backendBase}${m.thumbnail_url || m.cover_image}`}
                                        className="h-8 w-8 shrink-0 rounded-lg border border-amber-100 object-cover"
                                        alt={m.title}
                                        onError={(ev) => { ev.currentTarget.style.display = "none"; }}
                                    />
                                ) : (
                                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100/80 text-amber-700">
                                        <FiImage size={14} />
                                    </div>
                                )}
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-xs font-bold text-slate-800">{m.title || "Untitled"}</p>
                                    <p className="mt-0.5 truncate text-[10px] font-medium text-slate-400">
                                        {m.category_name || m.location || "—"}
                                    </p>
                                </div>
                                {m.is_favorite && <span className="shrink-0 text-xs text-amber-500">★</span>}
                            </div>
                        )),
                    },
                    {
                        key: "diary",
                        title: "My Diary",
                        count: recentDiary.length,
                        unit: recentDiary.length === 1 ? "entry" : "entries",
                        icon: <FiBook size={15} />,
                        accentBar: "from-emerald-700 to-emerald-400",
                        iconBg: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80",
                        badgeCls: recentDiary.length > 0 ? "bg-emerald-50 text-emerald-700 ring-emerald-200/80" : "bg-slate-100 text-slate-400 ring-slate-200/70",
                        emptyIconBg: "bg-emerald-50/70 text-emerald-500/80 ring-emerald-200/60",
                        linkCls: "text-emerald-700 hover:text-emerald-800",
                        emptyText: "No diary entries",
                        emptySub: "Write today's note",
                        path: "/admin/users/diary",
                        content: recentDiary.map((d) => (
                            <div
                                key={d.id}
                                className="rounded-xl bg-slate-50/70 px-3 py-2.5 transition-colors hover:bg-emerald-50/60"
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <p className="min-w-0 flex-1 truncate text-xs font-bold text-slate-800">
                                        {d.title || "Untitled Entry"}
                                    </p>
                                    {d.mood && (
                                        <span className="shrink-0 text-xs">
                                            {d.mood === "happy" ? "😊" :
                                                d.mood === "sad" ? "😢" :
                                                    d.mood === "angry" ? "😠" :
                                                        d.mood === "excited" ? "🤩" :
                                                            d.mood === "anxious" ? "😰" : "📝"}
                                        </span>
                                    )}
                                </div>
                                <p className="mt-0.5 line-clamp-1 text-[10px] text-slate-400">
                                    {d.content ? d.content.replace(/<[^>]*>/g, "").slice(0, 60) : d.category_name || "—"}
                                </p>
                                {Array.isArray(d.tags) && d.tags.length > 0 && (
                                    <div className="mt-1.5 flex flex-wrap gap-1">
                                        {d.tags.slice(0, 2).map((tag, ti) => (
                                            <span key={ti} className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700 ring-1 ring-emerald-200/70">
                                                #{tag}
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )),
                    },
                ];

                return (
                    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6">
                        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                            <div className="flex items-center gap-3">
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sidebar text-sidebar-gold-soft ring-1 ring-sidebar-gold/30">
                                    <FiCalendar size={17} />
                                </div>
                                <div>
                                    <h3 className="text-sm font-black uppercase tracking-[0.14em] text-slate-900">
                                        Today&apos;s Activity
                                    </h3>
                                    <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                                        {new Date().toLocaleDateString("en-IN", {
                                            weekday: "long",
                                            day: "2-digit",
                                            month: "long",
                                            year: "numeric",
                                        })}
                                    </p>
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                {!activityLoading && (
                                    <>
                                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-sidebar ring-1 ring-emerald-200/80 tabular-nums">
                                            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                            {todayTotalCount} {todayTotalCount === 1 ? "item" : "items"} today
                                        </span>
                                        {todayExpenseTotal > 0 && (
                                            <span className="inline-flex items-center rounded-full bg-rose-50 px-3 py-1 text-[11px] font-bold text-rose-600 ring-1 ring-rose-200/80 tabular-nums">
                                                ₹{todayExpenseTotal.toLocaleString("en-IN")} spent
                                            </span>
                                        )}
                                    </>
                                )}
                                <button
                                    type="button"
                                    onClick={fetchRecentActivity}
                                    disabled={activityLoading}
                                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-3.5 py-2 text-xs font-bold text-sidebar transition hover:border-sidebar/30 hover:bg-emerald-50/70 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                    <FiRefreshCw size={13} className={activityLoading ? "animate-spin" : ""} />
                                    Refresh
                                </button>
                            </div>
                        </div>

                        {activityLoading ? (
                            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                                {Array.from({ length: 5 }).map((_, idx) => (
                                    <div key={idx} className="h-48 animate-pulse rounded-2xl border border-slate-200/70 bg-slate-50/80 p-4">
                                        <div className="flex items-center gap-2.5">
                                            <div className="h-8 w-8 rounded-lg bg-slate-200/80" />
                                            <div className="space-y-1.5 flex-1">
                                                <div className="h-3 w-16 rounded bg-slate-200/80" />
                                                <div className="h-2 w-12 rounded bg-slate-200/60" />
                                            </div>
                                        </div>
                                        <div className="mt-6 space-y-2.5">
                                            <div className="h-10 rounded-xl bg-slate-200/60" />
                                            <div className="h-10 rounded-xl bg-slate-200/45" />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                                {activityColumns.map((col) => (
                                    <div
                                        key={col.key}
                                        className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white transition-all duration-200 hover:border-slate-300/90 hover:shadow-[0_10px_26px_-16px_rgba(10,38,27,0.22)]"
                                    >
                                        <div className={`h-[3px] w-full bg-gradient-to-r ${col.accentBar}`} />

                                        <div className="flex flex-1 flex-col p-3.5">
                                            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                                                <div className="flex min-w-0 items-center gap-2.5">
                                                    <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${col.iconBg}`}>
                                                        {col.icon}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="truncate text-[13px] font-bold leading-tight text-slate-900">
                                                            {col.title}
                                                        </p>
                                                        <span className={`mt-1 inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ring-1 tabular-nums ${col.badgeCls}`}>
                                                            {col.count} {col.unit}
                                                        </span>
                                                    </div>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => navigate(col.path)}
                                                    className={`inline-flex shrink-0 cursor-pointer items-center gap-0.5 whitespace-nowrap text-[10px] font-bold transition hover:underline ${col.linkCls}`}
                                                >
                                                    View All <FiArrowRight size={10} />
                                                </button>
                                            </div>

                                            <div className="flex flex-1 flex-col pt-3">
                                                {col.count === 0 ? (
                                                    <div className="flex flex-1 flex-col items-center justify-center px-2 py-7 text-center">
                                                        <div className={`flex h-10 w-10 items-center justify-center rounded-full ring-1 ${col.emptyIconBg}`}>
                                                            {col.icon}
                                                        </div>
                                                        <p className="mt-2.5 text-xs font-bold text-slate-500">
                                                            {col.emptyText}
                                                        </p>
                                                        <p className="mt-0.5 text-[10px] font-medium text-slate-400">
                                                            {col.emptySub}
                                                        </p>
                                                    </div>
                                                ) : (
                                                    <div className="space-y-2">{col.content}</div>
                                                )}

                                                {col.footer && (
                                                    <div className="mt-auto pt-3">{col.footer}</div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                );
            })()}

            {/* Current Month's Incomplete Todo Tasks */}
            {(() => {
                const todayKey = toLocalDateKey();
                const highCount = monthTasks.filter((t) => t.priority === "High").length;
                const inProgressCount = monthTasks.filter((t) => t.status === "In Progress").length;

                return (
                    <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_2px_14px_-6px_rgba(10,38,27,0.08)]">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
                            <div className="flex items-center gap-3">
                                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sidebar text-sidebar-gold-soft shadow-sm">
                                    <FiCheckCircle size={18} />
                                </div>
                                <div>
                                    <h3 className="text-sm font-black uppercase tracking-[0.16em] text-slate-900">This Month's Todo List</h3>
                                    <p className="mt-0.5 text-xs font-medium text-slate-500">
                                        {monthTasks.length} incomplete task{monthTasks.length === 1 ? "" : "s"} due this month
                                    </p>
                                </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                {highCount > 0 && (
                                    <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200/80 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 tabular-nums">
                                        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                                        {highCount} High
                                    </span>
                                )}
                                {inProgressCount > 0 && (
                                    <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200/80 bg-teal-50 px-2.5 py-1 text-[11px] font-bold text-teal-700 tabular-nums">
                                        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-teal-500" />
                                        {inProgressCount} In Progress
                                    </span>
                                )}
                                <button
                                    type="button"
                                    onClick={() => navigate("/admin/planner/todos")}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-sidebar transition hover:border-sidebar-gold/50 hover:bg-emerald-50/50"
                                >
                                    View All <FiArrowRight size={12} />
                                </button>
                            </div>
                        </div>

                        <div className="overflow-x-auto px-5 pb-5 pt-4 sm:px-6">
                            <table className="w-full min-w-[680px] text-left text-sm">
                                <thead className="text-xs uppercase tracking-wider text-sidebar-gold-dot">
                                    <tr>
                                        <th className="w-16 rounded-tl-xl bg-sidebar px-4 py-4 font-bold">S No</th>
                                        <th className="bg-sidebar px-4 py-4 font-bold">Task</th>
                                        <th className="w-32 bg-sidebar px-4 py-4 font-bold">Priority</th>
                                        <th className="w-36 bg-sidebar px-4 py-4 font-bold">Status</th>
                                        <th className="w-44 rounded-tr-xl bg-sidebar px-4 py-4 text-right font-bold">Due Date</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {monthTasks.length === 0 ? (
                                        <tr>
                                            <td colSpan={5} className="px-5 py-12 text-center">
                                                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/70">
                                                    <FiCheckCircle size={20} />
                                                </div>
                                                <p className="mt-3 text-sm font-bold text-slate-600">No incomplete tasks due this month.</p>
                                            </td>
                                        </tr>
                                    ) : monthTasks.map((task, index) => {
                                        const dueKey = task.dueDate ? toLocalDateKey(task.dueDate) : "";
                                        const isOverdue = Boolean(dueKey && dueKey < todayKey);
                                        const isDueToday = Boolean(dueKey && dueKey === todayKey);
                                        const priorityMeta =
                                            task.priority === "High"
                                                ? { badge: "bg-rose-50 text-rose-700 ring-rose-200/80", dot: "bg-rose-500", icon: "from-[#4A1421] to-[#8C273F] text-rose-100", rank: "bg-rose-50 text-rose-700 ring-rose-200/80" }
                                                : task.priority === "Low"
                                                    ? { badge: "bg-emerald-50 text-emerald-700 ring-emerald-200/80", dot: "bg-emerald-500", icon: "from-[#0B3938] to-[#19706B] text-teal-100", rank: "bg-emerald-50 text-emerald-700 ring-emerald-200/80" }
                                                    : { badge: "bg-amber-50 text-amber-800 ring-amber-200/80", dot: "bg-amber-500", icon: "from-[#6E4909] to-[#BD8819] text-amber-100", rank: "bg-amber-50 text-amber-800 ring-amber-200/80" };
                                        const statusMeta =
                                            task.status === "Completed"
                                                ? { badge: "bg-emerald-50 text-emerald-700 ring-emerald-200/80", dot: "bg-emerald-500" }
                                                : task.status === "In Progress"
                                                    ? { badge: "bg-teal-50 text-teal-700 ring-teal-200/80", dot: "bg-teal-500" }
                                                    : { badge: "bg-slate-100 text-slate-600 ring-slate-200/80", dot: "bg-slate-400" };

                                        return (
                                            <tr key={task.id} className="group text-slate-700 transition-colors hover:bg-emerald-950/[0.025]">
                                                <td className="px-4 py-3.5">
                                                    <span className={`inline-flex h-7 w-7 items-center justify-center rounded-lg text-xs font-black ring-1 tabular-nums ${priorityMeta.rank}`}>
                                                        {index + 1}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <div className="flex items-start gap-3">
                                                        <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-xs font-black shadow-sm ${priorityMeta.icon}`}>
                                                            {(task.title || "T").trim().charAt(0).toUpperCase()}
                                                        </span>
                                                        <div className="min-w-0">
                                                            <p className="font-bold text-slate-900">{task.title}</p>
                                                            {task.description && (
                                                                <p className="mt-0.5 max-w-xl truncate text-xs text-slate-500">{task.description}</p>
                                                            )}
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ring-1 ${priorityMeta.badge}`}>
                                                        <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${priorityMeta.dot}`} />
                                                        {task.priority}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ring-1 ${statusMeta.badge}`}>
                                                        <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />
                                                        {task.status}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3.5 text-right">
                                                    <span
                                                        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-bold ring-1 tabular-nums ${
                                                            isOverdue
                                                                ? "bg-rose-50 text-rose-700 ring-rose-200/80"
                                                                : isDueToday
                                                                    ? "bg-amber-50 text-amber-800 ring-amber-200/80"
                                                                    : "bg-slate-50 text-slate-600 ring-slate-200/80"
                                                        }`}
                                                    >
                                                        <FiCalendar size={12} />
                                                        {formatOrderDate(task.dueDate)}
                                                    </span>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                                {monthTasks.length > 0 && (
                                    <tfoot>
                                        <tr className="border-t-2 border-slate-100 bg-slate-50/80">
                                            <td colSpan={4} className="rounded-bl-xl px-4 py-3.5 text-xs font-black uppercase tracking-[0.14em] text-slate-500">
                                                Monthly Summary
                                            </td>
                                            <td className="rounded-br-xl px-4 py-3.5 text-right text-xs font-extrabold text-sidebar tabular-nums">
                                                {monthTasks.length} incomplete task{monthTasks.length === 1 ? "" : "s"}
                                            </td>
                                        </tr>
                                    </tfoot>
                                )}
                            </table>
                        </div>
                    </section>
                );
            })()}

            {/* Middle Section: Charts & Low Stock */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                {/* Sales Overview Bar Chart */}
                <div className="flex flex-col rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_14px_-6px_rgba(10,38,27,0.08)] sm:p-6 lg:col-span-6">
                    <div className="mb-5 flex items-center gap-2.5">
                        <span aria-hidden="true" className="h-5 w-1 rounded-full bg-gradient-to-b from-sidebar to-sidebar-gold" />
                        <h3 className="text-base font-black tracking-tight text-slate-900">Expense Overview</h3>
                    </div>
                    <div className="min-h-[260px] flex-1">
                        <Bar data={barChartData} options={barChartOptions} />
                    </div>
                </div>

                {/* Category Overview Pie Chart */}
                <div className="flex flex-col rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_14px_-6px_rgba(10,38,27,0.08)] sm:p-6 lg:col-span-3">
                    <div className="mb-4 flex items-center gap-2.5">
                        <span aria-hidden="true" className="h-5 w-1 rounded-full bg-gradient-to-b from-sidebar-gold to-sidebar" />
                        <h3 className="text-base font-black tracking-tight text-slate-900">Category Overview</h3>
                    </div>
                    <div className="flex flex-1 flex-col">
                        <div className="relative mb-5 flex h-44 items-center justify-center">
                            <Doughnut data={doughnutData} options={doughnutOptions} />
                            <div className="pointer-events-none absolute flex flex-col items-center">
                                <span className="text-xl font-extrabold tracking-tight text-sidebar tabular-nums">₹{totalCategoryValue.toLocaleString('en-IN')}</span>
                                <span className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">Total Spend</span>
                            </div>
                        </div>
                        <div className="space-y-2">
                            {categoryStats.map((item, i) => (
                                <div key={i} className="flex items-center justify-between rounded-lg px-2 py-1 text-xs transition hover:bg-slate-50">
                                    <div className="flex min-w-0 items-center gap-2 text-slate-600">
                                        <div className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                                        <span className="truncate font-medium">{item.label}</span>
                                    </div>
                                    <div className="ml-2 flex shrink-0 items-center gap-1.5 tabular-nums">
                                        <span className="font-bold text-slate-800">₹{item.amount.toLocaleString('en-IN')}</span>
                                        <span className="text-[11px] text-slate-400">({item.pct})</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Low Transfer Balance */}
                <div className="flex flex-col rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_14px_-6px_rgba(10,38,27,0.08)] sm:p-6 lg:col-span-3">
                    <div className="mb-4 flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                            <span aria-hidden="true" className="h-5 w-1 shrink-0 rounded-full bg-gradient-to-b from-rose-500 to-amber-500" />
                            <h3 className="truncate text-base font-black tracking-tight text-slate-900">Low Transfer Balance</h3>
                        </div>
                        <button onClick={() => navigate('/admin/more/transfer')} className="shrink-0 text-xs font-bold text-sidebar transition hover:text-amber-700 hover:underline">View All</button>
                    </div>
                    <div className="max-h-[300px] flex-1 space-y-2.5 overflow-y-auto">
                        {lowStockAlerts.length > 0 ? lowStockAlerts.map((item, i) => (
                            <div key={item.id || i} className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/75 p-3 transition hover:border-rose-200/80">
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sidebar text-sm font-black text-sidebar-gold-soft shadow-sm">
                                    {(item.name || 'T').charAt(0).toUpperCase()}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-bold text-slate-800">{item.name}</p>
                                    <p className="text-xs text-slate-500">Remaining: <span className="font-bold text-rose-600 tabular-nums">₹{Number(item.remaining || item.stock || 0).toLocaleString('en-IN')}</span></p>
                                </div>
                                <span className="whitespace-nowrap rounded-full bg-rose-50 px-2.5 py-1 text-[10px] font-bold text-rose-600 ring-1 ring-rose-200/70">Low</span>
                            </div>
                        )) : (
                            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-10 text-center">
                                <p className="text-sm font-semibold text-slate-400">No low transfer balances</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Top Expense Categories */}
            {(() => {
                const list = Array.isArray(topProducts) ? topProducts : [];
                const totalSpent = list.reduce((sum, item) => sum + Number(item.value || item.sales || 0), 0);
                const totalEntries = list.reduce((sum, item) => sum + Number(item.count || 0), 0);
                const maxSpent = list.reduce((max, item) => Math.max(max, Number(item.value || item.sales || 0)), 0);
                const avatarTones = [
                    "from-[#0A261B] to-[#1A5840] text-sidebar-gold-soft",
                    "from-[#6E4909] to-[#BD8819] text-amber-100",
                    "from-[#0B3938] to-[#19706B] text-teal-100",
                    "from-[#4A1421] to-[#8C273F] text-rose-100",
                    "from-[#122D42] to-[#24597E] text-sky-100",
                    "from-[#1E3B1D] to-[#3B6F36] text-emerald-100",
                ];

                return (
                    <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_2px_14px_-6px_rgba(10,38,27,0.08)]">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
                            <div className="flex items-center gap-3">
                                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sidebar text-sidebar-gold-soft shadow-sm">
                                    <FiTag size={17} />
                                </div>
                                <div>
                                    <h3 className="text-sm font-black uppercase tracking-[0.16em] text-slate-900">Top Expense Categories</h3>
                                    <p className="mt-0.5 text-xs font-medium text-slate-500">
                                        {list.length} {list.length === 1 ? "category" : "categories"} · ₹{totalSpent.toLocaleString("en-IN")} total
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => navigate('/admin/expensive/category')}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-sidebar transition hover:border-sidebar-gold/50 hover:bg-emerald-50/50"
                            >
                                View All <FiArrowRight size={12} />
                            </button>
                        </div>

                        <div className="overflow-x-auto px-5 pb-5 pt-4 sm:px-6">
                            <table className="w-full min-w-[680px] text-left text-sm">
                                <thead className="text-xs uppercase tracking-wider text-sidebar-gold-dot">
                                    <tr>
                                        <th className="w-16 rounded-tl-xl bg-sidebar px-4 py-4 font-bold">S No</th>
                                        <th className="bg-sidebar px-4 py-4 font-bold">Category</th>
                                        <th className="w-64 bg-sidebar px-4 py-4 font-bold">Spend Share</th>
                                        <th className="w-32 bg-sidebar px-4 py-4 text-center font-bold">Entries</th>
                                        <th className="w-40 rounded-tr-xl bg-sidebar px-4 py-4 text-right font-bold">Amount Spent</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {list.length > 0 ? list.map((item, i) => {
                                        const label = item.label || item.name || "Uncategorized";
                                        const count = Number(item.count || 0);
                                        const amount = Number(item.value || item.sales || 0);
                                        const sharePct = totalSpent > 0 ? (amount / totalSpent) * 100 : 0;
                                        const barPct = maxSpent > 0 ? Math.max(4, (amount / maxSpent) * 100) : 0;
                                        const rankStyle =
                                            i === 0
                                                ? "bg-gradient-to-br from-sidebar-gold-soft via-sidebar-gold-light to-sidebar-gold text-sidebar shadow-sm ring-1 ring-amber-300/60"
                                                : i === 1
                                                    ? "bg-sidebar text-sidebar-gold-soft ring-1 ring-sidebar-gold/30"
                                                    : i === 2
                                                        ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200/80"
                                                        : "bg-slate-100 text-slate-500 ring-1 ring-slate-200/70";

                                        return (
                                            <tr key={label + i} className="group text-slate-700 transition-colors hover:bg-emerald-950/[0.025]">
                                                <td className="px-4 py-3.5">
                                                    <span className={`inline-flex h-7 w-7 items-center justify-center rounded-lg text-xs font-black tabular-nums ${rankStyle}`}>
                                                        {i + 1}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <div className="flex items-center gap-3">
                                                        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-xs font-black shadow-sm ${avatarTones[i % avatarTones.length]}`}>
                                                            {label.charAt(0).toUpperCase()}
                                                        </span>
                                                        <span className="font-bold text-slate-900">{label}</span>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <div className="flex items-center gap-3">
                                                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                                                            <div
                                                                className="h-full rounded-full bg-gradient-to-r from-sidebar via-[#1a5840] to-sidebar-gold transition-all duration-500"
                                                                style={{ width: `${barPct}%` }}
                                                            />
                                                        </div>
                                                        <span className="w-12 shrink-0 text-right text-xs font-bold text-slate-600 tabular-nums">
                                                            {sharePct.toFixed(1)}%
                                                        </span>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3.5 text-center">
                                                    <span className="inline-flex items-center rounded-full border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-600 tabular-nums">
                                                        {count.toLocaleString("en-IN")} {count === 1 ? "entry" : "entries"}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3.5 text-right">
                                                    <span className="text-[15px] font-extrabold text-sidebar tabular-nums">
                                                        ₹{amount.toLocaleString("en-IN")}
                                                    </span>
                                                </td>
                                            </tr>
                                        );
                                    }) : (
                                        <tr>
                                            <td colSpan={5} className="px-5 py-12 text-center font-semibold text-slate-400">
                                                No expense data available
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                                {list.length > 0 && (
                                    <tfoot>
                                        <tr className="border-t-2 border-slate-100 bg-slate-50/80">
                                            <td colSpan={3} className="rounded-bl-xl px-4 py-3.5 text-xs font-black uppercase tracking-[0.14em] text-slate-500">
                                                Total Summary
                                            </td>
                                            <td className="px-4 py-3.5 text-center text-xs font-bold text-slate-700 tabular-nums">
                                                {totalEntries.toLocaleString("en-IN")} {totalEntries === 1 ? "entry" : "entries"}
                                            </td>
                                            <td className="rounded-br-xl px-4 py-3.5 text-right text-base font-black text-sidebar tabular-nums">
                                                ₹{totalSpent.toLocaleString("en-IN")}
                                            </td>
                                        </tr>
                                    </tfoot>
                                )}
                            </table>
                        </div>
                    </section>
                );
            })()}
        </div>
    );
};

export default Dashboard;
