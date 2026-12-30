import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../api";
import {
    FiSearch,
    FiUserPlus,
    FiEye,
    FiMail,
    FiPhone,
    FiCalendar,
    FiUserX,
    FiX,
    FiEdit2,
    FiTrash2,
    FiGrid,
    FiList,
    FiChevronLeft,
    FiChevronRight
} from "react-icons/fi";

const getPaginationItems = (currentPage, totalPages) => {
    const pages = Array.from(
        new Set(
            [1, totalPages, currentPage - 1, currentPage, currentPage + 1].filter(
                (page) => page >= 1 && page <= totalPages,
            ),
        ),
    ).sort((a, b) => a - b);

    return pages.flatMap((page, index) => {
        const previousPage = pages[index - 1];
        if (previousPage && page - previousPage > 1) {
            return [`ellipsis-${previousPage}-${page}`, page];
        }
        return [page];
    });
};
import { toast } from "react-hot-toast";

const mapUser = (user) => ({
    ...user,
    id: user.id,
    name: user.name || user.username || "Unnamed user",
    username: user.username || "",
    email: user.email || "",
    phone: user.phone || "",
    role: String(user.role || "user").toLowerCase(),
    status: String(user.status || "Active").toLowerCase() === "inactive" ? "Inactive" : "Active",
    joined: user.created_at ? new Date(user.created_at).toLocaleDateString() : "N/A",
    rawCreated_at: user.created_at,
    avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(user.name || user.username || "User")}&background=random`,
});

const getUserInitials = (name) =>
    String(name || "User")
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => Array.from(part)[0] || "")
        .join("")
        .toUpperCase() || "U";

const getUserRoleMeta = (role) => {
    const normalized = String(role || "user").toLowerCase();
    if (normalized.includes("admin")) {
        return {
            avatar: "from-[#0A261B] via-[#0F3A29] to-[#1A5840] text-sidebar-gold-soft ring-sidebar-gold/30",
            badge: "bg-sidebar text-sidebar-gold-soft ring-sidebar-gold/25",
            dot: "bg-sidebar-gold-dot",
            stripe: "from-sidebar via-[#1A5840] to-sidebar-gold",
        };
    }
    if (normalized.includes("manager")) {
        return {
            avatar: "from-[#0B3938] via-[#11524F] to-[#19706B] text-teal-100 ring-teal-300/30",
            badge: "bg-teal-50 text-teal-800 ring-teal-200/80",
            dot: "bg-teal-500",
            stripe: "from-[#0B3938] via-[#19706B] to-teal-400",
        };
    }
    if (normalized.includes("dealer")) {
        return {
            avatar: "from-[#6E4909] via-[#916110] to-[#BD8819] text-amber-100 ring-amber-300/30",
            badge: "bg-amber-50 text-amber-800 ring-amber-200/80",
            dot: "bg-amber-500",
            stripe: "from-[#6E4909] via-[#BD8819] to-sidebar-gold-light",
        };
    }
    return {
        avatar: "from-[#1A5840] via-[#256D52] to-[#3B8B6C] text-emerald-50 ring-emerald-200/40",
        badge: "bg-emerald-50 text-emerald-700 ring-emerald-200/80",
        dot: "bg-emerald-500",
        stripe: "from-sidebar-gold via-[#1A5840] to-emerald-500",
    };
};

const Users = ({ initialTab = "All" }) => {
    const navigate = useNavigate();
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedTab, setSelectedTab] = useState(initialTab);
    const [searchTerm, setSearchTerm] = useState("");
    const [viewMode, setViewMode] = useState("table"); // "table" | "card"

    // Pagination State
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(10);

    // Update tab when initialTab prop changes
    useEffect(() => {
        setSelectedTab(initialTab);
    }, [initialTab]);

    // ---- Modal State for Registering/Editing User ----
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [editUserId, setEditUserId] = useState(null);
    const [formData, setFormData] = useState({
        username: "",
        name: "",
        email: "",
        phone: "",
        role: "user",
        password: ""
    });
    const [submitLoading, setSubmitLoading] = useState(false);

    const fetchUsers = async () => {
        setLoading(true);
        try {
            const response = await api.get("/auth/users");
            setUsers((response.data || []).map(mapUser));
        } catch (error) {
            console.error("Failed to fetch users:", error);
            toast.error(error.response?.data?.message || "Failed to load users");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchUsers();
    }, []);

    const handleInputChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const handleSaveUser = async () => {
        if (!formData.username || !formData.email) return;
        if (!isEditing && !formData.password) return;

        setSubmitLoading(true);
        try {
            if (isEditing) {
                await api.put(`/auth/users/${editUserId}`, { ...formData, role: formData.role.toLowerCase() });
                toast.success("User updated successfully!");
            } else {
                await api.post("/auth/register", { ...formData, role: formData.role.toLowerCase() });
                toast.success("User registered successfully!");
            }
            setIsModalOpen(false);
            setFormData({ username: "", name: "", email: "", phone: "", role: "user", password: "" });
            setIsEditing(false);
            setEditUserId(null);
            fetchUsers();
        } catch (error) {
            console.error("Operation failed:", error);
            toast.error(error.response?.data?.message || "Operation failed");
        } finally {
            setSubmitLoading(false);
        }
    };

    const handleDeleteUser = async (id) => {
        if (!window.confirm("Are you sure you want to delete this user? This action cannot be undone.")) return;
        try {
            await api.delete(`/auth/users/${id}`);
            setUsers((current) => current.filter((user) => user.id !== id));
            toast.success("User deleted successfully.");
        } catch (error) {
            toast.error(error.response?.data?.message || "Failed to delete user");
        }
    };

    const handleStatusToggle = async (user) => {
        const nextStatus = user.status === "Active" ? "Inactive" : "Active";
        try {
            await api.patch(`/auth/users/${user.id}/status`, { status: nextStatus });
            setUsers((current) => current.map((item) => (
                item.id === user.id ? { ...item, status: nextStatus } : item
            )));
            toast.success(`Account marked ${nextStatus.toLowerCase()}`);
        } catch (error) {
            toast.error(error.response?.data?.message || "Failed to update account status");
        }
    };

    const openEditModal = (user) => {
        setFormData({
            username: user.username,
            name: user.name,
            email: user.email,
            phone: user.phone || "",
            role: user.role,
            password: "" // Don't show password on edit
        });
        setEditUserId(user.id);
        setIsEditing(true);
        setIsModalOpen(true);
    };

    const getRoleStyle = (role) => {
        const normalizedRole = role ? role.toLowerCase() : "";
        if (normalizedRole.includes("admin")) return "bg-slate-900 text-white shadow-sm";
        if (normalizedRole.includes("manager")) return "bg-indigo-50 text-indigo-600 border border-indigo-100";
        if (normalizedRole.includes("dealer")) return "bg-amber-50 text-amber-600 border border-amber-100";
        return "bg-emerald-50 text-emerald-600 border border-emerald-100"; // User / Customer
    };

    const isToday = (dateString) => {
        if (!dateString || dateString === 'N/A') return false;
        const date = new Date(dateString);
        const today = new Date();
        return date.getDate() === today.getDate() &&
            date.getMonth() === today.getMonth() &&
            date.getFullYear() === today.getFullYear();
    };

    const filteredUsers = users.filter(user => {
        const matchesSearch = user.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
            user.email.toLowerCase().includes(searchTerm.toLowerCase());

        const matchesTab = selectedTab === "All" || (selectedTab === "New" && isToday(user.rawCreated_at));
        return matchesSearch && matchesTab;
    });

    const newUsersCount = users.filter(u => isToday(u.rawCreated_at)).length;

    // Pagination Logic
    const totalPages = Math.max(1, Math.ceil(filteredUsers.length / itemsPerPage));
    const safeCurrentPage = Math.min(currentPage, totalPages);
    const indexOfLastItem = safeCurrentPage * itemsPerPage;
    const indexOfFirstItem = indexOfLastItem - itemsPerPage;
    const currentItems = filteredUsers.slice(indexOfFirstItem, indexOfLastItem);

    // Reset to page 1 when filters change
    useEffect(() => {
        setCurrentPage(1);
    }, [searchTerm, selectedTab]);

    useEffect(() => {
        if (currentPage > totalPages) {
            setCurrentPage(totalPages);
        }
    }, [currentPage, totalPages]);

    // Computed Stats from real data
    const totalUsers = users.length;
    const activeUsers = users.filter(u => u.status === 'Active').length;
    const inactiveUsers = users.filter(u => u.status === 'Inactive').length;

    return (
        <div className="bg-[#f8f9fc] min-h-screen pb-10 font-sans">
            <div className="max-w-[1600px] mx-auto px-2 sm:px-6 lg:px-2 py-6 space-y-6">
                
                {/* Header */}
               

                {/* Stat Cards */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    {[
                        {
                            label: "Total Customers",
                            value: totalUsers,
                            badge: "Customers",
                            sub: "All registered customers",
                            icon: <FiUserPlus size={20} />,
                            gradient: "from-[#0A261B] via-[#0F3A29] to-[#1A5840]",
                            glow: "bg-sidebar-gold/25",
                            iconClass: "bg-sidebar-gold/20 text-sidebar-gold-soft ring-sidebar-gold-light/35",
                            badgeClass: "bg-sidebar-gold/20 text-sidebar-gold-cream ring-sidebar-gold-light/35",
                        },
                        {
                            label: "Active Customers",
                            value: activeUsers,
                            badge: "Active",
                            sub: "Active accounts",
                            icon: <FiUserPlus size={20} />,
                            gradient: "from-[#0B3938] via-[#11524F] to-[#19706B]",
                            glow: "bg-teal-300/20",
                            iconClass: "bg-white/15 text-teal-100 ring-white/25",
                            badgeClass: "bg-emerald-400/20 text-emerald-100 ring-emerald-300/35",
                        },
                        {
                            label: "Inactive Customers",
                            value: inactiveUsers,
                            badge: "Inactive",
                            sub: "Inactive accounts",
                            icon: <FiUserX size={20} />,
                            gradient: "from-[#6E4909] via-[#916110] to-[#BD8819]",
                            glow: "bg-amber-200/25",
                            iconClass: "bg-white/15 text-amber-100 ring-white/25",
                            badgeClass: "bg-amber-200/20 text-amber-100 ring-amber-200/35",
                        },
                    ].map((card) => (
                        <div
                            key={card.label}
                            className={`group relative isolate flex min-h-[172px] flex-col justify-between overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br ${card.gradient} p-6 text-white shadow-[0_14px_32px_-16px_rgba(10,38,27,0.45)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_22px_40px_-16px_rgba(10,38,27,0.55)]`}
                        >
                            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sidebar-gold-light/55 to-transparent" />
                            <div aria-hidden="true" className={`pointer-events-none absolute -right-10 -top-10 -z-10 h-36 w-36 rounded-full blur-2xl ${card.glow}`} />
                            <div aria-hidden="true" className="pointer-events-none absolute -bottom-10 -right-8 -z-10 h-32 w-32 rounded-full border border-white/[0.08]" />
                            <div aria-hidden="true" className="pointer-events-none absolute -bottom-16 -right-14 -z-10 h-44 w-44 rounded-full border border-white/[0.05]" />

                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="truncate text-[11px] font-bold uppercase tracking-[0.14em] text-white/75">
                                        {card.label}
                                    </p>
                                    <p className="mt-3 text-[30px] font-extrabold leading-none tracking-tight text-white tabular-nums sm:text-[34px]">
                                        {card.value.toLocaleString()}
                                    </p>
                                </div>
                                <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ring-1 backdrop-blur-sm transition-transform duration-300 group-hover:scale-110 ${card.iconClass}`}>
                                    {card.icon}
                                </div>
                            </div>

                            <div className="mt-6 flex items-center gap-2 border-t border-white/12 pt-3.5">
                                <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 backdrop-blur-sm ${card.badgeClass}`}>
                                    {card.badge}
                                </span>
                                <span className="truncate text-[11px] font-medium text-white/65">
                                    {card.sub}
                                </span>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Filter Bar */}
                <div className="flex flex-col gap-2.5 rounded-xl border border-slate-200/80 bg-white p-3 sm:p-3.5 md:flex-row md:items-center md:justify-between">
                    <div className="relative w-full md:w-[300px] md:flex-none">
                        <FiSearch
                            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                            size={15}
                        />
                        <input
                            type="search"
                            placeholder="Search name, email, phone..."
                            aria-label="Search customers"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="h-10 w-full rounded-xl border border-slate-200/90 bg-slate-50/70 pl-9 pr-3 text-xs font-medium text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-sidebar/40 focus:bg-white focus:ring-2 focus:ring-sidebar/10"
                        />
                    </div>

                    <div className="flex w-full flex-wrap items-center gap-2 md:w-auto md:flex-nowrap md:justify-end">
                        <div className="inline-flex h-10 shrink-0 items-center gap-0.5 rounded-xl border border-slate-200/90 bg-slate-100/80 p-1">
                            <button
                                type="button"
                                onClick={() => setViewMode("table")}
                                aria-label="Table mode"
                                aria-pressed={viewMode === "table"}
                                className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition ${
                                    viewMode === "table"
                                        ? "bg-sidebar text-sidebar-gold-soft"
                                        : "text-slate-500 hover:bg-white/70 hover:text-slate-800"
                                }`}
                            >
                                <FiList size={15} />
                            </button>
                            <button
                                type="button"
                                onClick={() => setViewMode("card")}
                                aria-label="Card mode"
                                aria-pressed={viewMode === "card"}
                                className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition ${
                                    viewMode === "card"
                                        ? "bg-sidebar text-sidebar-gold-soft"
                                        : "text-slate-500 hover:bg-white/70 hover:text-slate-800"
                                }`}
                            >
                                <FiGrid size={15} />
                            </button>
                        </div>

                        <button
                            type="button"
                            onClick={() => { setIsEditing(false); setFormData({ username: "", name: "", email: "", phone: "", role: "user", password: "" }); setIsModalOpen(true); }}
                            className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-sidebar px-4 text-xs font-bold text-sidebar-gold-cream transition hover:bg-[#0f3526] active:scale-[0.98] sm:w-auto"
                        >
                            <FiUserPlus size={14} /> Add Customer
                        </button>
                    </div>
                </div>

                {/* Table / Card View */}
                <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-[0_2px_12px_-4px_rgba(10,38,27,0.08)]">
                    {viewMode === "table" ? (
                        <div className="overflow-x-auto">
                            <table className="w-full whitespace-nowrap border-collapse text-left">
                                <thead>
                                    <tr className="border-b border-sidebar-gold/25 bg-sidebar text-[11px] font-bold uppercase tracking-[0.12em] text-sidebar-gold-dot">
                                        <th className="w-20 rounded-tl-xl px-4 py-4">S No</th>
                                        <th className="px-4 py-4">Customer</th>
                                        <th className="px-4 py-4">Email</th>
                                        <th className="px-4 py-4">Role</th>
                                        <th className="px-4 py-4 text-center">Status</th>
                                        <th className="px-4 py-4">Joined Date</th>
                                        <th className="rounded-tr-xl px-4 py-4 text-center">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {loading ? (
                                        <tr>
                                            <td colSpan="7" className="px-6 py-14 text-center">
                                                <div className="mx-auto h-8 w-8 animate-spin rounded-full border-[3px] border-sidebar/15 border-t-sidebar" />
                                                <p className="mt-3 text-xs font-bold uppercase tracking-[0.16em] text-slate-400">
                                                    Loading customers...
                                                </p>
                                            </td>
                                        </tr>
                                    ) : currentItems.length === 0 ? (
                                        <tr>
                                            <td colSpan="7" className="px-6 py-14 text-center">
                                                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-sidebar ring-1 ring-emerald-200/70">
                                                    <FiUserX size={20} />
                                                </div>
                                                <p className="mt-3 text-sm font-bold text-slate-700">No customers found</p>
                                                <p className="mt-1 text-xs text-slate-400">Try adjusting your search.</p>
                                            </td>
                                        </tr>
                                    ) : (
                                        currentItems.map((user, index) => {
                                            const role = String(user.role || "user").toLowerCase();
                                            const roleLabel = role ? role.charAt(0).toUpperCase() + role.slice(1) : "User";
                                            const isActive = user.status === "Active";
                                            const roleMeta = getUserRoleMeta(role);
                                            const initials = getUserInitials(user.name || user.username);

                                            return (
                                                <tr
                                                    key={user.id}
                                                    className="group transition-colors hover:bg-emerald-950/[0.025]"
                                                >
                                                    <td className="px-6 py-4">
                                                        <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-600 ring-1 ring-slate-200/80 tabular-nums">
                                                            {indexOfFirstItem + index + 1}
                                                        </span>
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <div className="flex items-center gap-3">
                                                            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-xs font-extrabold tracking-wide shadow-xs ring-1 transition-transform duration-200 group-hover:scale-105 ${roleMeta.avatar}`}>
                                                                {initials}
                                                            </div>
                                                            <div className="min-w-0">
                                                                <p className="text-[13px] font-bold text-slate-900">{user.name}</p>
                                                                <p className="mt-0.5 text-[11px] font-medium text-slate-500 tabular-nums">
                                                                    {user.phone || "No phone number"}
                                                                </p>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <span className="text-[13px] font-medium text-slate-700">
                                                            {user.email || "—"}
                                                        </span>
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ${roleMeta.badge}`}>
                                                            <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${roleMeta.dot}`} />
                                                            {roleLabel}
                                                        </span>
                                                    </td>
                                                    <td className="px-6 py-4 text-center">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleStatusToggle(user)}
                                                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 transition-colors ${
                                                                isActive
                                                                    ? "bg-emerald-50 text-emerald-700 ring-emerald-200/80 hover:bg-emerald-100"
                                                                    : "bg-amber-50 text-amber-700 ring-amber-200/80 hover:bg-amber-100"
                                                            }`}
                                                            title="Click to change account status"
                                                        >
                                                            <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${isActive ? "bg-emerald-500" : "bg-amber-500"}`} />
                                                            {user.status || "Active"}
                                                        </button>
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 tabular-nums">
                                                            <FiCalendar size={12} className="text-slate-400" />
                                                            {user.joined}
                                                        </span>
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <div className="flex items-center justify-center gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => navigate(`/admin/users/all/${user.id}`)}
                                                                aria-label={`View ${user.name}`}
                                                                title="View user"
                                                                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-600 transition-colors hover:border-sidebar/30 hover:bg-emerald-50/70 hover:text-sidebar"
                                                            >
                                                                <FiEye size={14} />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => openEditModal(user)}
                                                                aria-label={`Edit ${user.name}`}
                                                                title="Edit user"
                                                                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-600 transition-colors hover:border-sidebar-gold/50 hover:bg-amber-50/70 hover:text-amber-700"
                                                            >
                                                                <FiEdit2 size={14} />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleDeleteUser(user.id)}
                                                                aria-label={`Delete ${user.name}`}
                                                                title="Delete user"
                                                                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-rose-200/80 bg-rose-50/50 text-rose-600 transition-colors hover:border-rose-300 hover:bg-rose-100"
                                                            >
                                                                <FiTrash2 size={14} />
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-5 bg-slate-50/60 p-5 sm:p-6 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                            {loading ? (
                                [...Array(3)].map((_, idx) => (
                                    <div key={idx} className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="flex items-center gap-3">
                                                <div className="h-12 w-12 animate-pulse rounded-2xl bg-slate-200/80" />
                                                <div className="space-y-2">
                                                    <div className="h-4 w-28 animate-pulse rounded bg-slate-200/80" />
                                                    <div className="h-3 w-20 animate-pulse rounded bg-slate-100" />
                                                </div>
                                            </div>
                                            <div className="h-6 w-16 animate-pulse rounded-full bg-slate-100" />
                                        </div>
                                        <div className="mt-5 space-y-2.5 rounded-xl bg-slate-50 p-3.5">
                                            <div className="h-3.5 w-3/4 animate-pulse rounded bg-slate-200/70" />
                                            <div className="h-3.5 w-1/2 animate-pulse rounded bg-slate-200/60" />
                                            <div className="h-3.5 w-2/3 animate-pulse rounded bg-slate-200/60" />
                                        </div>
                                    </div>
                                ))
                            ) : currentItems.length === 0 ? (
                                <div className="col-span-full flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-14 text-center">
                                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-sidebar ring-1 ring-emerald-200/70">
                                        <FiUserX size={20} />
                                    </div>
                                    <p className="mt-3 text-sm font-bold text-slate-700">No customers found</p>
                                    <p className="mt-1 text-xs text-slate-400">Try adjusting your search.</p>
                                </div>
                            ) : (
                                currentItems.map((user) => {
                                    const role = String(user.role || "user").toLowerCase();
                                    const roleLabel = role ? role.charAt(0).toUpperCase() + role.slice(1) : "User";
                                    const isActive = user.status === "Active";
                                    const initials = getUserInitials(user.name || user.username);
                                    const roleMeta = getUserRoleMeta(role);

                                    return (
                                        <article
                                            key={user.id}
                                            className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_12px_-4px_rgba(10,38,27,0.08)] transition-all duration-300 hover:-translate-y-0.5 hover:border-sidebar-gold/45 hover:shadow-[0_16px_32px_-16px_rgba(10,38,27,0.22)]"
                                        >
                                            {/* Accent top bar */}
                                            <div aria-hidden="true" className={`h-1 w-full bg-gradient-to-r ${roleMeta.stripe}`} />

                                            <div className="flex flex-1 flex-col p-5">
                                                {/* Identity header */}
                                                <div className="flex items-start justify-between gap-3">
                                                    <div className="flex min-w-0 items-center gap-3.5">
                                                        <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-sm font-extrabold tracking-wide shadow-sm ring-1 transition-transform duration-300 group-hover:scale-105 ${roleMeta.avatar}`}>
                                                            {initials}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <h4 className="truncate text-[15px] font-bold tracking-tight text-slate-900">
                                                                {user.name}
                                                            </h4>
                                                            <p className="mt-0.5 truncate text-[11px] font-medium text-slate-400">
                                                                {user.username ? `@${user.username}` : (user.user_id || "Account")}
                                                            </p>
                                                        </div>
                                                    </div>

                                                    <button
                                                        type="button"
                                                        onClick={() => handleStatusToggle(user)}
                                                        className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold whitespace-nowrap ring-1 transition-colors ${
                                                            isActive
                                                                ? "bg-emerald-50 text-emerald-700 ring-emerald-200/80 hover:bg-emerald-100"
                                                                : "bg-amber-50 text-amber-700 ring-amber-200/80 hover:bg-amber-100"
                                                        }`}
                                                        title="Click to change account status"
                                                    >
                                                        <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${isActive ? "bg-emerald-500" : "bg-amber-500"}`} />
                                                        {user.status || "Active"}
                                                    </button>
                                                </div>

                                                {/* Contact & meta block */}
                                                <div className="mt-4 flex-1 space-y-2 rounded-xl border border-slate-100 bg-slate-50/75 p-3.5 text-xs text-slate-600">
                                                    <div className="flex min-w-0 items-center gap-2.5">
                                                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-900/[0.07] text-sidebar">
                                                            <FiMail size={13} />
                                                        </span>
                                                        <span className="truncate font-medium text-slate-700" title={user.email}>
                                                            {user.email || "No email address"}
                                                        </span>
                                                    </div>
                                                    <div className="flex min-w-0 items-center gap-2.5">
                                                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-700">
                                                            <FiPhone size={13} />
                                                        </span>
                                                        <span className="truncate font-medium text-slate-700 tabular-nums">
                                                            {user.phone || "No phone number"}
                                                        </span>
                                                    </div>
                                                    <div className="flex min-w-0 items-center gap-2.5">
                                                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-200/70 text-slate-600">
                                                            <FiCalendar size={13} />
                                                        </span>
                                                        <span className="truncate text-slate-500 tabular-nums">
                                                            Joined {user.joined}
                                                        </span>
                                                    </div>
                                                </div>

                                                {/* Footer: Role + Actions */}
                                                <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3.5">
                                                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ${roleMeta.badge}`}>
                                                        <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${roleMeta.dot}`} />
                                                        {roleLabel}
                                                    </span>

                                                    <div className="flex items-center gap-1.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => navigate(`/admin/users/all/${user.id}`)}
                                                            aria-label={`View ${user.name}`}
                                                            title="View user"
                                                            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-600 transition-colors hover:border-sidebar/30 hover:bg-emerald-50/70 hover:text-sidebar"
                                                        >
                                                            <FiEye size={14} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => openEditModal(user)}
                                                            aria-label={`Edit ${user.name}`}
                                                            title="Edit user"
                                                            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-600 transition-colors hover:border-sidebar-gold/50 hover:bg-amber-50/70 hover:text-amber-700"
                                                        >
                                                            <FiEdit2 size={14} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeleteUser(user.id)}
                                                            aria-label={`Delete ${user.name}`}
                                                            title="Delete user"
                                                            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-rose-200/80 bg-rose-50/50 text-rose-600 transition-colors hover:border-rose-300 hover:bg-rose-100"
                                                        >
                                                            <FiTrash2 size={14} />
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        </article>
                                    );
                                })
                            )}
                        </div>
                    )}

                </div>

                {/* Pagination */}
                {!loading && filteredUsers.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-white px-5 py-4">
                        <p className="text-xs font-semibold text-slate-500 tabular-nums">
                            Showing{" "}
                            <span className="font-bold text-slate-800">
                                {Math.min(indexOfFirstItem + 1, filteredUsers.length)}
                            </span>{" "}
                            to{" "}
                            <span className="font-bold text-slate-800">
                                {Math.min(indexOfLastItem, filteredUsers.length)}
                            </span>{" "}
                            of <span className="font-bold text-sidebar">{filteredUsers.length}</span>{" "}
                            {filteredUsers.length === 1 ? "customer" : "customers"}
                        </p>

                        <div className="flex flex-wrap items-center gap-3">
                            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500">
                                <span>Per page</span>
                                <select
                                    value={itemsPerPage}
                                    aria-label="Customers per page"
                                    onChange={(event) => {
                                        setItemsPerPage(Number(event.target.value));
                                        setCurrentPage(1);
                                    }}
                                    className="h-8 cursor-pointer rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-bold text-slate-700 outline-none transition hover:border-sidebar/30 focus:border-sidebar"
                                >
                                    {[10, 20, 50, 100].map((size) => (
                                        <option key={size} value={size}>
                                            {size}
                                        </option>
                                    ))}
                                </select>
                            </label>

                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                                    disabled={safeCurrentPage === 1}
                                    aria-label="Previous page"
                                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-600 transition hover:border-sidebar/30 hover:bg-emerald-50/70 hover:text-sidebar disabled:cursor-not-allowed disabled:opacity-45"
                                >
                                    <FiChevronLeft size={15} />
                                </button>

                                {getPaginationItems(safeCurrentPage, totalPages).map((item) =>
                                    typeof item === "number" ? (
                                        <button
                                            key={item}
                                            type="button"
                                            onClick={() => setCurrentPage(item)}
                                            aria-label={`Go to page ${item}`}
                                            aria-current={item === safeCurrentPage ? "page" : undefined}
                                            className={`flex h-8 min-w-[2rem] cursor-pointer items-center justify-center rounded-lg px-2 text-xs font-bold tabular-nums transition ${
                                                item === safeCurrentPage
                                                    ? "border border-sidebar bg-sidebar text-sidebar-gold-soft"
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
                                    ),
                                )}

                                <button
                                    type="button"
                                    onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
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

                {/* Add/Edit User Modal */}
                {isModalOpen && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
                        <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-[2rem] bg-white shadow-2xl animate-in zoom-in-95 duration-200">
                            <div className="flex shrink-0 items-center justify-between gap-4 border-b border-sidebar-gold/25 bg-sidebar px-6 py-5 text-white sm:px-8 sm:py-6">
                                <div>
                                    <h2 className="text-2xl font-black tracking-tight text-white">{isEditing ? 'Modify Domain Privileges' : 'Register New Customer'}</h2>
                                    <p className="mt-1 text-[10px] font-black uppercase tracking-[0.2em] text-sidebar-gold-soft">
                                        {isEditing ? `Customer Management · ID: ${editUserId}` : 'Customer Management'}
                                    </p>
                                </div>
                                <button
                                    onClick={() => setIsModalOpen(false)}
                                    aria-label="Close customer modal"
                                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white/85 transition-all hover:bg-white/20 hover:text-white"
                                >
                                    <FiX size={18} />
                                </button>
                            </div>

                            <div className="p-6 overflow-y-auto space-y-4">
                                <div>
                                    <label className="block text-[11px] font-bold text-gray-500 uppercase tracking-widest mb-2">Username *</label>
                                    <input
                                        type="text"
                                        name="username"
                                        value={formData.username}
                                        onChange={handleInputChange}
                                        placeholder="e.g. johndoe"
                                        className="w-full bg-white border border-gray-200 text-slate-800 rounded-lg px-4 py-3 focus:outline-none focus:ring-1 focus:ring-[#4318FF] focus:border-[#4318FF] transition-all text-sm font-medium"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-bold text-gray-500 uppercase tracking-widest mb-2">Full Name</label>
                                    <input
                                        type="text"
                                        name="name"
                                        value={formData.name}
                                        onChange={handleInputChange}
                                        placeholder="e.g. Priya Sharma"
                                        className="w-full bg-white border border-gray-200 text-slate-800 rounded-lg px-4 py-3 focus:outline-none focus:ring-1 focus:ring-[#4318FF] focus:border-[#4318FF] transition-all text-sm font-medium"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-bold text-gray-500 uppercase tracking-widest mb-2">Email Address *</label>
                                    <input
                                        type="email"
                                        name="email"
                                        value={formData.email}
                                        onChange={handleInputChange}
                                        placeholder="priya.sharma@gmail.com"
                                        className="w-full bg-white border border-gray-200 text-slate-800 rounded-lg px-4 py-3 focus:outline-none focus:ring-1 focus:ring-[#4318FF] focus:border-[#4318FF] transition-all text-sm font-medium"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-bold text-gray-500 uppercase tracking-widest mb-2">Phone Number</label>
                                    <input
                                        type="text"
                                        name="phone"
                                        value={formData.phone}
                                        onChange={handleInputChange}
                                        placeholder="+91 98765 43210"
                                        className="w-full bg-white border border-gray-200 text-slate-800 rounded-lg px-4 py-3 focus:outline-none focus:ring-1 focus:ring-[#4318FF] focus:border-[#4318FF] transition-all text-sm font-medium"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-bold text-gray-500 uppercase tracking-widest mb-2">Role</label>
                                    {isEditing && formData.role === "manager" ? (
                                        <input
                                            value="Manager (existing account)"
                                            readOnly
                                            className="w-full rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm font-medium text-slate-500"
                                        />
                                    ) : (
                                        <select
                                            name="role"
                                            value={formData.role}
                                            onChange={handleInputChange}
                                            className="w-full bg-white border border-gray-200 text-slate-800 rounded-lg px-4 py-3 focus:outline-none focus:ring-1 focus:ring-[#4318FF] focus:border-[#4318FF] transition-all text-sm font-medium"
                                        >
                                            <option value="user">User</option>
                                            <option value="admin">Admin</option>
                                        </select>
                                    )}
                                </div>
                                {!isEditing && (
                                    <div>
                                        <label className="block text-[11px] font-bold text-gray-500 uppercase tracking-widest mb-2">Password *</label>
                                        <input
                                            type="password"
                                            name="password"
                                            value={formData.password}
                                            onChange={handleInputChange}
                                            placeholder="••••••••"
                                            className="w-full bg-white border border-gray-200 text-slate-800 rounded-lg px-4 py-3 focus:outline-none focus:ring-1 focus:ring-[#4318FF] focus:border-[#4318FF] transition-all text-sm font-medium"
                                        />
                                    </div>
                                )}
                            </div>

                            <div className="border-t border-slate-200/80 bg-slate-50/80 p-5 shrink-0 flex gap-4">
                                <button
                                    onClick={() => setIsModalOpen(false)}
                                    className="flex-1 px-4 py-2.5 border border-slate-200 bg-white rounded-xl font-bold text-slate-600 hover:bg-slate-50 transition-colors text-sm"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleSaveUser}
                                    disabled={submitLoading || !formData.username || !formData.email}
                                    className="flex-1 bg-sidebar hover:bg-[#0f3526] disabled:bg-slate-300 disabled:text-white disabled:cursor-not-allowed text-sidebar-gold-cream px-4 py-2.5 rounded-xl font-bold shadow-md shadow-sidebar/20 transition-colors flex items-center justify-center gap-2 text-sm"
                                >
                                    {submitLoading ? (
                                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                    ) : isEditing ? 'Update Customer' : 'Register Customer'}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

            </div>
        </div>
    );
}

export default Users;
