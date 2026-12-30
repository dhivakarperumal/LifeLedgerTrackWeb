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
            case "expenses": return <FaRupeeSign className="text-white" size={22} />;
            case "bag": return <FiShoppingBag className="text-white" size={22} />;
            case "rupee": return <FaRupeeSign className="text-white" size={22} />;
            case "pending": return <FiClock className="text-white" size={22} />;
            case "truck": return <FaTruck className="text-white" size={22} />;
            case "users": return <FiUsers className="text-white" size={22} />;
            case "lowstock": return <FiBox className="text-white" size={22} />;
            case "offer": return <FiTag className="text-white" size={22} />;
            case "memories": return <FiImage className="text-white" size={22} />;
            case "diary": return <FiBook className="text-white" size={22} />;
            case "today_expense": return <FiTrendingDown className="text-white" size={22} />;
            default: return <FiBox className="text-white" size={22} />;
        }
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center py-24 gap-4 h-[60vh]">
                <div className="w-10 h-10 border-4 border-blue-600/20 border-t-blue-600 rounded-full animate-spin"></div>
                <p className="text-gray-300 font-bold text-sm">Loading Dashboard...</p>
            </div>
        )
    }

    if (!dashboardData) {
        return (
            <div className="flex items-center justify-center h-[60vh]">
                <p className="text-gray-400 font-bold text-sm">No data available</p>
            </div>
        )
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
            backgroundColor: '#8B5CF6',
            borderColor: '#7C3AED',
            borderWidth: 1,
            borderRadius: 6,
            borderSkipped: false,
            categoryPercentage: 0.7,
            barPercentage: 0.8,
        }]
    };

    const barChartOptions = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: { display: false },
            tooltip: {
                backgroundColor: '#fff',
                titleColor: '#333',
                bodyColor: '#333',
                borderColor: '#eee',
                borderWidth: 1,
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
                    color: '#9ca3af',
                    font: { size: 10 }
                },
                grid: { color: '#f3f4f6', drawBorder: false }
            },
            x: {
                ticks: { color: '#9ca3af', font: { size: 10 } },
                grid: { display: false, drawBorder: false }
            }
        }
    };

    // ── Doughnut Chart: Expense Category Breakdown ──────────────────
    const categoryColors = ['#8B5CF6', '#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#EC4899'];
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
            borderWidth: 0,
            cutout: '70%',
        }]
    };

    const doughnutOptions = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } }
    };

    const categoryStats = categoryLabels.map((label, i) => ({
        label,
        count: categoryAnalytics[i]?.count || 0,
        amount: categoryValues[i] || 0,
        pct: totalCategoryValue > 0 ? `${((categoryValues[i] / totalCategoryValue) * 100).toFixed(1)}%` : '0%',
        color: categoryColors[i % categoryColors.length]
    }));

    const cardStyles = [
        { gradient: "from-[#6C3DE8] to-[#A855F7]", icon_bg: "bg-white/20" },
        { gradient: "from-[#2563EB] to-[#0EA5E9]", icon_bg: "bg-white/20" },
        { gradient: "from-[#059669] to-[#10B981]", icon_bg: "bg-white/20" },
        { gradient: "from-[#F59E0B] to-[#FBBF24]", icon_bg: "bg-white/20" },
        { gradient: "from-[#EF4444] to-[#F97316]", icon_bg: "bg-white/20" },
        { gradient: "from-[#0891B2] to-[#06B6D4]", icon_bg: "bg-white/20" },
        { gradient: "from-[#DB2777] to-[#EC4899]", icon_bg: "bg-white/20" },
        { gradient: "from-[#7C3AED] to-[#6D28D9]", icon_bg: "bg-white/20" },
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
        <div className="space-y-6 pb-12 bg-slate-50 min-h-screen">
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
                                    <span>Purity</span>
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
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {dashboardStats.map((stat, i) => {
                    const style = cardStyles[i % cardStyles.length];
                    return (
                        <div key={i} className={`relative bg-gradient-to-br ${style.gradient} rounded-2xl p-4 overflow-hidden shadow-lg hover:shadow-xl hover:-translate-y-1 transition-all duration-300 group cursor-pointer`}>
                            {/* Decorative circle background */}
                            <div className="absolute -top-6 -right-6 w-32 h-32 bg-white/10 rounded-full" />
                            <div className="absolute -bottom-8 -right-2 w-24 h-24 bg-white/5 rounded-full" />

                            {/* Top row: icon + trend */}
                            <div className="flex items-center justify-between mb-3 relative z-10">
                                <div className={`w-11 h-11 ${style.icon_bg} backdrop-blur-sm rounded-xl flex items-center justify-center border border-white/30`}>
                                    {getStatIcon(stat.icon)}
                                </div>
                                <span className="flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-white/20 text-white">
                                    {stat.icon === "today_expense" ? (
                                        `${Number(stat.count || 0).toLocaleString("en-IN")} records`
                                    ) : (
                                        <>
                                            {stat.trendUp ? <FiTrendingUp size={10} /> : <FiTrendingDown size={10} />}
                                            {stat.trend.replace('+', '').replace('↓', '').trim()}
                                        </>
                                    )}
                                </span>
                            </div>

                            {/* Value */}
                            <div className="relative z-10">
                                <h3 className="text-3xl font-black text-white leading-none">{stat.value}</h3>
                                <p className="text-white/70 text-xs font-semibold mt-1">{stat.label}</p>
                            </div>

                            {/* Bottom divider */}
                            <div className="mt-3 pt-3 border-t border-white/20 relative z-10">
                                <p className="text-white/60 text-[10px] font-medium">
                                    {stat.icon === "today_expense"
                                        ? "Today's expense total"
                                        : `${stat.trendUp ? '▲' : '▼'} ${stat.trend.replace('+', '').replace('↓', '').trim()} vs last month`}
                                </p>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Quick Actions */}
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-black text-slate-800 uppercase tracking-widest">Quick Actions</h3>
                    <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Shortcuts</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-9 gap-3">
                    {[
                        { label: "All Expenses",   icon: <FiBox size={20} />,          color: "from-[#6C3DE8] to-[#A855F7]", path: "/admin/expensive/all" },
                        { label: "Categories",     icon: <FiTag size={20} />,          color: "from-[#2563EB] to-[#0EA5E9]", path: "/admin/expensive/category" },
                        { label: "Income",         icon: <FaRupeeSign size={20} />,    color: "from-[#059669] to-[#10B981]", path: "/admin/more/income" },
                        { label: "Transfer",       icon: <FaTruck size={20} />,       color: "from-[#F59E0B] to-[#FBBF24]", path: "/admin/more/transfer" },
                        { label: "Customers",      icon: <FiUsers size={20} />,       color: "from-[#EF4444] to-[#F97316]", path: "/admin/users/all" },
                        { label: "Reports",        icon: <FiTrendingUp size={20} />,  color: "from-[#DB2777] to-[#EC4899]", path: "/admin/reports" },
                        { label: "Memories",       icon: <FiEye size={20} />,         color: "from-[#0891B2] to-[#06B6D4]", path: "/admin/users/memories" },
                        { label: "My Diary",       icon: <FiClock size={20} />,       color: "from-[#7C3AED] to-[#6D28D9]", path: "/admin/users/diary" },
                        { label: "Todo List",      icon: <FiCheckCircle size={20} />, color: "from-[#0F766E] to-[#14B8A6]", path: "/admin/planner/todos" },
                    ].map((action, i) => (
                        <button
                            key={i}
                            onClick={() => navigate(action.path)}
                            className="flex flex-col items-center justify-center gap-2.5 p-4 rounded-2xl border border-gray-100 hover:border-transparent hover:shadow-lg transition-all duration-200 group hover:-translate-y-0.5 bg-white min-h-[120px]"
                        >
                            <div className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${action.color} flex items-center justify-center text-white shadow-md group-hover:scale-110 transition-transform duration-200`}>
                                {action.icon}
                            </div>
                            <span className="text-xs font-bold text-slate-600 group-hover:text-slate-900 text-center leading-tight">{action.label}</span>
                        </button>
                    ))}
                </div>
            </div>

            {/* ══════════ TODAY'S ACTIVITY SECTION ══════════ */}
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                <div className="flex items-center justify-between mb-5 flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#240046] to-[#7b2cbf] flex items-center justify-center text-white">
                            <FiCalendar size={15} />
                        </div>
                        <div>
                            <h3 className="text-sm font-black text-slate-800 uppercase tracking-widest">Today's Activity</h3>
                            <p className="text-[10px] text-gray-400 font-medium">
                                {new Date().toLocaleDateString("en-IN", { weekday: "long", day: "2-digit", month: "long", year: "numeric" })}
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={fetchRecentActivity}
                        className="text-xs font-bold text-purple-600 border border-purple-100 px-3 py-1.5 rounded-lg hover:bg-purple-50 transition-all"
                    >
                        ↻ Refresh
                    </button>
                </div>

                {activityLoading ? (
                    <div className="flex items-center justify-center py-12">
                        <div className="w-8 h-8 border-4 border-[#7b2cbf]/20 border-t-[#7b2cbf] rounded-full animate-spin" />
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">

                        {/* ── Recent Events ── */}
                        <div className="rounded-xl border border-violet-100 bg-white p-3 flex flex-col gap-3 shadow-sm">
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 to-purple-500 flex items-center justify-center text-white shadow-sm shrink-0">
                                        <FiCalendar size={16} />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-sm font-black text-slate-800 truncate">Events</p>
                                        <p className="text-[10px] text-gray-500">{recentEvents.length} record{recentEvents.length !== 1 ? "s" : ""}</p>
                                    </div>
                                </div>
                                <button onClick={() => navigate("/admin/planner/calendar")} className="text-[11px] text-violet-600 font-bold hover:underline flex items-center gap-1 whitespace-nowrap">
                                    View All <FiArrowRight size={10} />
                                </button>
                            </div>

                            <div className="space-y-2">
                                {recentEvents.length === 0 ? (
                                    <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-4 text-center">
                                        <p className="text-center text-gray-400 text-xs font-semibold">No events today</p>
                                    </div>
                                ) : recentEvents.map((event) => (
                                    <div key={event.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 gap-3">
                                        <div className="min-w-0 flex-1">
                                            <p className="text-sm font-bold text-slate-700 truncate">{event.title}</p>
                                            <p className="text-[10px] text-gray-500 truncate">{event.category || "General"}</p>
                                        </div>
                                        <div className="text-right shrink-0">
                                            <p className="text-xs font-black text-violet-600">{event.start_time || event.startTime || "09:00"}</p>
                                            <p className="text-[10px] text-gray-400 truncate">{event.location || "No place"}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* ── Recent Expenses ── */}
                        <div className="rounded-xl border border-rose-100 bg-rose-50/40 p-4 flex flex-col gap-3">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-rose-500 to-pink-500 flex items-center justify-center text-white shadow-sm">
                                        <FiRepeat size={14} />
                                    </div>
                                    <div>
                                        <p className="text-xs font-black text-slate-800">Expenses</p>
                                        <p className="text-[10px] text-gray-400">{recentExpenses.length} record{recentExpenses.length !== 1 ? "s" : ""}</p>
                                    </div>
                                </div>
                                <button onClick={() => navigate("/admin/expensive/all")} className="text-[10px] text-rose-500 font-bold hover:underline flex items-center gap-1">
                                    View All <FiArrowRight size={10} />
                                </button>
                            </div>
                            <div className="space-y-2">
                                {recentExpenses.length === 0 ? (
                                    <p className="text-center text-gray-300 text-xs py-4 font-semibold">No expense records today</p>
                                ) : recentExpenses.map((e) => (
                                    <div key={e.id} className="flex items-center justify-between bg-white rounded-lg px-3 py-2 shadow-sm border border-rose-100/60">
                                        <div className="flex-1 min-w-0">
                                            <p className="text-xs font-bold text-slate-700 truncate">{e.title}</p>
                                            <p className="text-[10px] text-gray-400 truncate">{e.category || "—"}</p>
                                        </div>
                                        <div className="text-right shrink-0 ml-2">
                                            <p className="text-xs font-black text-rose-600">₹{Number(e.expense_amount || 0).toLocaleString("en-IN")}</p>
                                            <p className="text-[10px] text-gray-400">{e.payment_method || "Cash"}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            {recentExpenses.length > 0 && (
                                <div className="bg-white rounded-lg px-3 py-2 border border-rose-100 flex items-center justify-between mt-auto">
                                    <span className="text-[10px] text-gray-400 font-semibold">Total Spent</span>
                                    <span className="text-xs font-black text-rose-600">
                                        ₹{recentExpenses.reduce((s, e) => s + Number(e.expense_amount || 0), 0).toLocaleString("en-IN")}
                                    </span>
                                </div>
                            )}
                        </div>

                        {/* ── Recent Transfers ── */}
                        <div className="rounded-xl border border-blue-100 bg-blue-50/40 p-4 flex flex-col gap-3">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-500 flex items-center justify-center text-white shadow-sm">
                                        <FiSend size={14} />
                                    </div>
                                    <div>
                                        <p className="text-xs font-black text-slate-800">Transfers</p>
                                        <p className="text-[10px] text-gray-400">{recentTransfers.length} record{recentTransfers.length !== 1 ? "s" : ""}</p>
                                    </div>
                                </div>
                                <button onClick={() => navigate("/admin/more/transfer")} className="text-[10px] text-blue-500 font-bold hover:underline flex items-center gap-1">
                                    View All <FiArrowRight size={10} />
                                </button>
                            </div>
                            <div className="space-y-2">
                                {recentTransfers.length === 0 ? (
                                    <p className="text-center text-gray-300 text-xs py-4 font-semibold">No transfer records today</p>
                                ) : recentTransfers.map((t) => (
                                    <div key={t.id} className="flex items-center justify-between bg-white rounded-lg px-3 py-2 shadow-sm border border-blue-100/60">
                                        <div className="flex-1 min-w-0">
                                            <p className="text-xs font-bold text-slate-700 truncate">{t.title}</p>
                                            <p className="text-[10px] text-gray-400 truncate">{t.category || "—"}</p>
                                        </div>
                                        <div className="text-right shrink-0 ml-2">
                                            <p className="text-xs font-black text-blue-600">₹{Number(t.amount || 0).toLocaleString("en-IN")}</p>
                                            <p className="text-[10px] text-emerald-500 font-semibold">Rem: ₹{Number(t.remaining_amount || 0).toLocaleString("en-IN")}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            {recentTransfers.length > 0 && (
                                <div className="bg-white rounded-lg px-3 py-2 border border-blue-100 flex items-center justify-between mt-auto">
                                    <span className="text-[10px] text-gray-400 font-semibold">Total Transferred</span>
                                    <span className="text-xs font-black text-blue-600">
                                        ₹{recentTransfers.reduce((s, t) => s + Number(t.amount || 0), 0).toLocaleString("en-IN")}
                                    </span>
                                </div>
                            )}
                        </div>

                        {/* ── Recent Memories ── */}
                        <div className="rounded-xl border border-amber-100 bg-amber-50/40 p-4 flex flex-col gap-3">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-white shadow-sm">
                                        <FiImage size={14} />
                                    </div>
                                    <div>
                                        <p className="text-xs font-black text-slate-800">Memories</p>
                                        <p className="text-[10px] text-gray-400">{recentMemories.length} record{recentMemories.length !== 1 ? "s" : ""}</p>
                                    </div>
                                </div>
                                <button onClick={() => navigate("/admin/users/memories")} className="text-[10px] text-amber-500 font-bold hover:underline flex items-center gap-1">
                                    View All <FiArrowRight size={10} />
                                </button>
                            </div>
                            <div className="space-y-2">
                                {recentMemories.length === 0 ? (
                                    <p className="text-center text-gray-300 text-xs py-4 font-semibold">No memory records today</p>
                                ) : recentMemories.map((m) => (
                                    <div key={m.id} className="flex items-center gap-3 bg-white rounded-lg px-3 py-2 shadow-sm border border-amber-100/60">
                                        {m.thumbnail_url || m.cover_image ? (
                                            <img
                                                src={`${(import.meta.env.VITE_BACKEND_URL || "http://localhost:5000").replace(/\/$/, "")}${m.thumbnail_url || m.cover_image}`}
                                                className="w-8 h-8 rounded-lg object-cover border border-amber-100 shrink-0"
                                                alt={m.title}
                                                onError={(ev) => { ev.currentTarget.style.display = "none"; }}
                                            />
                                        ) : (
                                            <div className="w-8 h-8 rounded-lg bg-amber-100 flex items-center justify-center shrink-0">
                                                <FiImage size={14} className="text-amber-400" />
                                            </div>
                                        )}
                                        <div className="flex-1 min-w-0">
                                            <p className="text-xs font-bold text-slate-700 truncate">{m.title || "Untitled"}</p>
                                            <p className="text-[10px] text-gray-400 truncate">{m.category_name || m.location || "—"}</p>
                                        </div>
                                        {m.is_favorite && <span className="text-amber-400 text-sm shrink-0">★</span>}
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* ── Recent Diary Entries ── */}
                        <div className="rounded-xl border border-emerald-100 bg-emerald-50/40 p-4 flex flex-col gap-3">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-500 flex items-center justify-center text-white shadow-sm">
                                        <FiBook size={14} />
                                    </div>
                                    <div>
                                        <p className="text-xs font-black text-slate-800">My Diary</p>
                                        <p className="text-[10px] text-gray-400">{recentDiary.length} entr{recentDiary.length !== 1 ? "ies" : "y"}</p>
                                    </div>
                                </div>
                                <button onClick={() => navigate("/admin/users/diary")} className="text-[10px] text-emerald-600 font-bold hover:underline flex items-center gap-1">
                                    View All <FiArrowRight size={10} />
                                </button>
                            </div>
                            <div className="space-y-2">
                                {recentDiary.length === 0 ? (
                                    <p className="text-center text-gray-300 text-xs py-4 font-semibold">No diary entries today</p>
                                ) : recentDiary.map((d) => (
                                    <div key={d.id} className="bg-white rounded-lg px-3 py-2 shadow-sm border border-emerald-100/60">
                                        <div className="flex items-center justify-between mb-0.5">
                                            <p className="text-xs font-bold text-slate-700 truncate flex-1">{d.title || "Untitled Entry"}</p>
                                            {d.mood && (
                                                <span className="text-sm ml-1 shrink-0">{
                                                    d.mood === "happy" ? "😊" :
                                                    d.mood === "sad" ? "😢" :
                                                    d.mood === "angry" ? "😠" :
                                                    d.mood === "excited" ? "🤩" :
                                                    d.mood === "anxious" ? "😰" : "📝"
                                                }</span>
                                            )}
                                        </div>
                                        <p className="text-[10px] text-gray-400 line-clamp-1">
                                            {d.content ? d.content.replace(/<[^>]*>/g, "").slice(0, 60) : d.category_name || "—"}
                                        </p>
                                        {d.tags && d.tags.length > 0 && (
                                            <div className="flex flex-wrap gap-1 mt-1">
                                                {(Array.isArray(d.tags) ? d.tags : []).slice(0, 2).map((tag, ti) => (
                                                    <span key={ti} className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-600 font-semibold">#{tag}</span>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>

                    </div>
                )}
            </div>

            {/* Current Month's Incomplete Todo Tasks */}
            <section className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                    <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
                            <FiCheckCircle size={19} />
                        </div>
                        <div>
                            <h3 className="text-sm font-black uppercase tracking-widest text-slate-800">This Month's Todo List</h3>
                            <p className="text-xs font-medium text-slate-500">
                                {monthTasks.length} incomplete task{monthTasks.length === 1 ? "" : "s"} due this month
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => navigate("/admin/planner/todos")}
                        className="inline-flex items-center gap-1 text-xs font-bold text-purple-600 hover:underline"
                    >
                        View All <FiArrowRight size={12} />
                    </button>
                </div>
                <div className="overflow-x-auto px-4">
                    <table className="w-full min-w-[600px] text-left text-sm">
                        <thead className="text-xs uppercase tracking-wide text-sidebar-gold-dot">
                            <tr>
                                <th className="rounded-tl-xl bg-sidebar px-4 py-4 font-bold">S No</th>
                                <th className="bg-sidebar px-4 py-4 font-bold">Task</th>
                                <th className="bg-sidebar px-4 py-4 font-bold">Priority</th>
                                <th className="bg-sidebar px-4 py-4 font-bold">Status</th>
                                <th className="rounded-tr-xl bg-sidebar px-4 py-4 font-bold">Due Date</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {monthTasks.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="px-5 py-8 text-center font-medium text-slate-400">
                                        No incomplete tasks due this month.
                                    </td>
                                </tr>
                            ) : monthTasks.map((task, index) => (
                                <tr key={task.id} className="text-slate-700 hover:bg-violet-50/40">
                                    <td className="px-5 py-3 font-bold text-slate-500">{index + 1}</td>
                                    <td className="px-5 py-3">
                                        <p className="font-bold text-slate-800">{task.title}</p>
                                        {task.description && (
                                            <p className="mt-0.5 max-w-xl truncate text-xs text-slate-500">{task.description}</p>
                                        )}
                                    </td>
                                    <td className="px-5 py-3">
                                        <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                                            task.priority === "High"
                                                ? "bg-rose-50 text-rose-700"
                                                : task.priority === "Low"
                                                    ? "bg-emerald-50 text-emerald-700"
                                                    : "bg-amber-50 text-amber-700"
                                        }`}>
                                            {task.priority}
                                        </span>
                                    </td>
                                    <td className="px-5 py-3">
                                        <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                                            task.status === "Completed"
                                                ? "bg-emerald-50 text-emerald-700"
                                                : task.status === "In Progress"
                                                    ? "bg-blue-50 text-blue-700"
                                                    : "bg-slate-100 text-slate-600"
                                        }`}>
                                            {task.status}
                                        </span>
                                    </td>
                                    <td className="px-5 py-3 font-medium text-slate-500">{task.dueDate}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>

            {/* Middle Section: Charts & Low Stock */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Sales Overview Bar Chart */}
                <div className="lg:col-span-6 bg-white p-5 rounded-xl border border-gray-100 shadow-sm flex flex-col">
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="text-lg font-bold text-slate-800">Expense Overview</h3>
                    </div>
                    <div className="flex-1 min-h-[250px]">
                        <Bar data={barChartData} options={barChartOptions} />
                    </div>
                </div>

                {/* Category Overview Pie Chart */}
                <div className="lg:col-span-3 bg-white p-5 rounded-xl border border-gray-100 shadow-sm flex flex-col">
                    <h3 className="text-lg font-bold text-slate-800 mb-4">Category Overview</h3>
                    <div className="flex flex-col flex-1">
                        <div className="relative h-40 flex items-center justify-center mb-6">
                            <Doughnut data={doughnutData} options={doughnutOptions} />
                            <div className="absolute flex flex-col items-center">
                                <span className="text-xl font-bold text-slate-800">₹{totalCategoryValue.toLocaleString('en-IN')}</span>
                                <span className="text-xs text-gray-500">Total Spend</span>
                            </div>
                        </div>
                        <div className="space-y-2">
                            {categoryStats.map((item, i) => (
                                <div key={i} className="flex items-center justify-between text-xs">
                                    <div className="flex items-center gap-2 text-gray-600">
                                        <div className="w-2 h-2 rounded" style={{ backgroundColor: item.color }}></div>
                                        {item.label}
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="font-bold text-slate-800">₹{item.amount.toLocaleString('en-IN')}</span>
                                        <span className="text-gray-400">({item.pct})</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Low Transfer Balance */}
                <div className="lg:col-span-3 bg-white p-5 rounded-xl border border-gray-100 shadow-sm flex flex-col">
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="text-lg font-bold text-slate-800">Low Transfer Balance</h3>
                        <button onClick={() => navigate('/admin/more/transfer')} className="text-xs font-bold text-purple-600 hover:underline">View All</button>
                    </div>
                    <div className="flex-1 space-y-4 overflow-y-auto max-h-[300px]">
                        {lowStockAlerts.length > 0 ? lowStockAlerts.map((item, i) => (
                            <div key={item.id || i} className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center text-white text-sm font-black shrink-0">
                                    {(item.name || 'T').charAt(0).toUpperCase()}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-semibold text-slate-800 truncate">{item.name}</p>
                                    <p className="text-xs text-gray-500">Remaining: <span className="text-red-500 font-bold">₹{Number(item.remaining || item.stock || 0).toLocaleString('en-IN')}</span></p>
                                </div>
                                <span className="text-[10px] bg-red-50 text-red-500 px-2 py-1 rounded font-semibold whitespace-nowrap">Low</span>
                            </div>
                        )) : (
                            <p className="text-center text-gray-400 text-sm font-semibold py-8">No low transfer balances</p>
                        )}
                    </div>
                </div>
            </div>

            {/* Top Expense Categories */}
            <div className="grid grid-cols-1 gap-4">
                <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
                    <div className="flex justify-between items-center mb-5">
                        <h3 className="text-base font-black text-slate-800">Top Expense Categories</h3>
                        <button onClick={() => navigate('/admin/expensive/category')} className="text-xs font-bold text-purple-600 hover:underline">View All →</button>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[560px] text-left text-sm">
                            <thead className="text-xs uppercase tracking-wide text-sidebar-gold-dot">
                                <tr>
                                    <th className="rounded-tl-xl bg-sidebar px-4 py-4 font-bold">S No</th>
                                    <th className="bg-sidebar px-4 py-4 font-bold">Category</th>
                                    <th className="bg-sidebar px-4 py-4 text-right font-bold">Entries</th>
                                    <th className="rounded-tr-xl bg-sidebar px-4 py-4 text-right font-bold">Amount Spent</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {topProducts && topProducts.length > 0 ? topProducts.map((item, i) => (
                                    <tr key={item.label || item.name || i} className="text-slate-700 transition-colors hover:bg-violet-50/40">
                                        <td className="px-5 py-3 font-bold text-slate-500">{i + 1}</td>
                                        <td className="px-5 py-3 font-semibold text-slate-800">{item.label || item.name || "Uncategorized"}</td>
                                        <td className="px-5 py-3 text-right text-slate-500">{Number(item.count || 0).toLocaleString("en-IN")}</td>
                                        <td className="px-5 py-3 text-right font-black text-purple-600">
                                            ₹{Number(item.value || item.sales || 0).toLocaleString("en-IN")}
                                        </td>
                                    </tr>
                                )) : (
                                    <tr>
                                        <td colSpan={4} className="px-5 py-8 text-center font-semibold text-gray-400">
                                            No expense data available
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Dashboard;
