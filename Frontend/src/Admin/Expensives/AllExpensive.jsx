import React, { useState, useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import api from "../../api";
import Loader from "../../Components/CommenComponents/Loader";
import { DATE_FILTER_OPTIONS, matchesDateRange, resolveDateRange } from "../../utils/dateRange";
import { toLocalDateKey } from "../../utils/date";
import { toast } from "react-hot-toast";
import { useLocation, useNavigate } from "react-router-dom";
import { FaRupeeSign } from "react-icons/fa";
import {
    FiPlus, FiSearch, FiTrash2, FiList, FiGrid,
    FiX, FiArrowDown, FiArrowUp, FiRepeat, FiAlertCircle,
    FiDollarSign, FiCalendar, FiTag, FiCreditCard,
    FiFileText, FiRefreshCw, FiPaperclip, FiInfo,
    FiTrendingDown, FiCheckCircle, FiEye, FiEdit2, FiMapPin,
    FiDownload, FiUpload, FiChevronLeft, FiChevronRight, FiChevronDown,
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

// ─── empty form factory ───────────────────────────────────────────────────────
const getCurrentTime = () => {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
};

const emptyForm = () => ({
    title: "",
    expense_amount: "",
    transfer_amount: "",
    transfer_id: "",
    category: "",
    location: "",
    from: "",
    to: "",
    payment_method: "",
    date: toLocalDateKey(),
    time: getCurrentTime(),
    notes: "",
    attachment: null,
});

const PAYMENT_METHODS = ["Cash", "UPI", "Bank Transfer", "Card", "Cheque", "Other"];
const isTravelCategory = (value) => String(value || "").replace(/[^a-z]/gi, "").toLowerCase() === "travel";
const CSV_COLUMNS = [
    "title", "expense_amount", "transfer_amount", "category", "location",
    "from", "to", "payment_method", "date", "time", "notes", "recurring",
];

const escapeCsvCell = (value) => {
    let text = String(value ?? "");
    if (/^[=+\-@]/.test(text)) text = `\t${text}`;
    return `"${text.replace(/"/g, '""')}"`;
};

const parseCsv = (text) => {
    const rows = [];
    let row = [];
    let cell = "";
    let quoted = false;

    for (let index = 0; index < text.length; index += 1) {
        const character = text[index];
        if (quoted) {
            if (character === '"' && text[index + 1] === '"') {
                cell += '"';
                index += 1;
            } else if (character === '"') {
                quoted = false;
            } else {
                cell += character;
            }
        } else if (character === '"' && cell === "") {
            quoted = true;
        } else if (character === ",") {
            row.push(cell);
            cell = "";
        } else if (character === "\n" || character === "\r") {
            if (character === "\r" && text[index + 1] === "\n") index += 1;
            row.push(cell);
            if (row.some((value) => value.trim() !== "")) rows.push(row);
            row = [];
            cell = "";
        } else {
            cell += character;
        }
    }

    if (quoted) throw new Error("The CSV contains an unclosed quoted field.");
    row.push(cell);
    if (row.some((value) => value.trim() !== "")) rows.push(row);
    return rows;
};

const isValidDate = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};

const normalizeCsvDate = (value) => {
    if (isValidDate(value)) return value;
    const match = value.match(/^(\d{1,2})-([a-z]{3})-(\d{2})$/i);
    if (!match) return value;

    const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
    const month = months.indexOf(match[2].toLowerCase()) + 1;
    if (!month) return value;

    const shortYear = Number(match[3]);
    const year = shortYear >= 70 ? 1900 + shortYear : 2000 + shortYear;
    return `${year}-${String(month).padStart(2, "0")}-${String(Number(match[1])).padStart(2, "0")}`;
};

const formatCsvDate = (value) => {
    const date = toLocalDateKey(value);
    const match = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return date;
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${Number(match[3])}-${months[Number(match[2]) - 1]}-${match[1].slice(-2)}`;
};

// ─── helpers ─────────────────────────────────────────────────────────────────
const fmt = (n) =>
    Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const AllExpensive = () => {
    const navigate = useNavigate();
    const location = useLocation();
    // ── list state ────────────────────────────────────────────────────────────
    const [expenses, setExpenses] = useState([]);
    const [categoryOptions, setCategoryOptions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");
    const [categoryFilter, setCategoryFilter] = useState("All");
    const [dateFilter, setDateFilter] = useState("This Month");
    const [customStartDate, setCustomStartDate] = useState("");
    const [customEndDate, setCustomEndDate] = useState("");
    const [viewMode, setViewMode] = useState("table");
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const importInputRef = useRef(null);
    const [importing, setImporting] = useState(false);

    // ── transfer records for dropdown ─────────────────────────────────────────
    const [transfers, setTransfers] = useState([]);
    const availableTransfers = transfers.filter(
        (transfer) => Number(transfer.remaining_amount ?? transfer.amount ?? 0) > 0
    );

    // ── modal state ───────────────────────────────────────────────────────────
    const [isOpen, setIsOpen] = useState(false);
    const [modalMode, setModalMode] = useState("add");
    const [editId, setEditId] = useState(null);
    const [form, setForm] = useState(emptyForm());
    const [saving, setSaving] = useState(false);
    const [validationErrors, setValidationErrors] = useState({});
    // toggle: false = select from list, true = enter manually
    const [manualTransfer, setManualTransfer] = useState(false);

    // ── calculated values ─────────────────────────────────────────────────────
    const expAmt = parseFloat(form.expense_amount) || 0;
    const selectedTransfer = form.transfer_id ? transfers.find((t) => String(t.id) === String(form.transfer_id)) : null;
    const trfAmt = Number(form.transfer_amount !== "" ? form.transfer_amount : (selectedTransfer?.remaining_amount ?? selectedTransfer?.amount ?? 0));
    const remaining = form.transfer_amount !== "" || selectedTransfer ? trfAmt - expAmt : null;
    const fieldClass = (name, baseClass) => validationErrors[name]
        ? `${baseClass} !border-red-300 focus:!border-red-400 focus:!ring-rose-100`
        : baseClass;

    // ── fetch ─────────────────────────────────────────────────────────────────
    const fetchAll = async () => {
        setLoading(true);
        try {
            const [expRes, transRes, categoriesRes] = await Promise.all([
                api.get("/expenses"),
                api.get("/transfers"),
                api.get("/categories"),
            ]);

            const sharedCategories = Array.isArray(categoriesRes.data) ? categoriesRes.data : [];
            const expenseCategories = sharedCategories
                .filter((category) => {
                    const typeValue = String(category?.catType || category?.type || category?.category_type || "").trim().toLowerCase();
                    return ["expensive", "expense", "expenses", "expenditure", "expenditures"].includes(typeValue);
                })
                .map((category) => category.name);

            const transfersList = transRes.data || [];

            setExpenses(expRes.data || []);
            setTransfers(transfersList);
            setCategoryOptions(expenseCategories);
        } catch (err) {
            console.error(err);
            toast.error("Failed to load expenses.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { fetchAll(); }, []);

    useEffect(() => {
        setCurrentPage(1);
    }, [searchTerm, categoryFilter, dateFilter, customStartDate, customEndDate]);

    // ── form handlers ─────────────────────────────────────────────────────────
    const handleChange = (e) => {
        const { name, value, files } = e.target;
        if (name === "attachment") {
            setForm((f) => ({ ...f, attachment: files[0] || null }));
            return;
        }

        if (name === "category") {
            const nextIsTravel = isTravelCategory(value);
            setForm((f) => ({
                ...f,
                category: value,
                location: nextIsTravel ? "" : f.location,
                from: nextIsTravel ? f.from : "",
                to: nextIsTravel ? f.to : "",
            }));
            setValidationErrors((current) => {
                const next = { ...current };
                delete next.category;
                if (nextIsTravel) {
                    delete next.location;
                } else {
                    delete next.from;
                    delete next.to;
                }
                return next;
            });
            return;
        }

        setForm((f) => ({ ...f, [name]: value }));
        setValidationErrors((current) => {
            if (!current[name]) return current;
            const next = { ...current };
            delete next[name];
            return next;
        });
    };

    const openCreateModal = () => {
        setEditId(null);
        setModalMode("add");
        setForm(emptyForm());
        setValidationErrors({});
        setManualTransfer(false);
        setIsOpen(true);
    };

    const openEditExpense = (expense) => {
        setEditId(expense.id);
        setModalMode("edit");
        setForm({
            title: expense.title || "",
            expense_amount: expense.expense_amount ?? "",
            transfer_amount: expense.transfer_amount ?? "",
            transfer_id: expense.transfer_id ?? "",
            category: expense.category || "",
            location: expense.location || "",
            from: expense.from || "",
            to: expense.to || "",
            payment_method: expense.payment_method || "",
            date: toLocalDateKey(expense.expense_date) || toLocalDateKey(),
            time: expense.expense_time ? String(expense.expense_time).slice(0, 5) : getCurrentTime(),
            notes: expense.notes || "",
            attachment: null,
        });
        setManualTransfer(!expense.transfer_id);
        setIsOpen(true);
        setValidationErrors({});
    };

    const openViewExpense = (expense) => {
        navigate(`/admin/expensive/all/${expense.id}`);
    };

    useEffect(() => {
        const expenseToEdit = location.state?.editExpense;
        if (!expenseToEdit) return;
        openEditExpense(expenseToEdit);
        navigate(location.pathname, { replace: true, state: null });
    }, [location.pathname, location.state, navigate]);

    const closeModal = () => {
        setIsOpen(false);
        setEditId(null);
        setModalMode("add");
        setForm(emptyForm());
        setValidationErrors({});
        setManualTransfer(false);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const isTravel = isTravelCategory(form.category);
        const errors = {};
        const amount = Number(form.expense_amount);
        const [year, month, day] = form.date.split("-").map(Number);
        const parsedDate = new Date(Date.UTC(year, month - 1, day));
        const validDate = /^\d{4}-\d{2}-\d{2}$/.test(form.date)
            && parsedDate.getUTCFullYear() === year
            && parsedDate.getUTCMonth() === month - 1
            && parsedDate.getUTCDate() === day;
        const validTime = (value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

        if (!form.title.trim()) errors.title = "Expense title is required.";
        if (!form.expense_amount || !Number.isFinite(amount) || amount <= 0) errors.expense_amount = "Enter an amount greater than 0.";
        if (!form.category) errors.category = "Select an expense category.";
        if (isTravel) {
            if (!form.from.trim()) errors.from = "Enter the travel starting location.";
            if (!form.to.trim()) errors.to = "Enter the travel destination.";
        } else if (!form.location.trim()) {
            errors.location = "Enter a location.";
        }
        if (!validDate) errors.date = "Select a valid date.";
        if (!validTime(form.time)) errors.time = "Select a valid time.";
        if (!PAYMENT_METHODS.includes(form.payment_method)) errors.payment_method = "Select a payment method.";

        setValidationErrors(errors);
        if (Object.keys(errors).length) {
            toast.error("Please correct the highlighted required fields.");
            return;
        }

        setSaving(true);
        try {
            const payload = new FormData();
            Object.entries(form).forEach(([k, v]) => {
                if (k === "attachment") {
                    if (v) payload.append(k, v);
                    return;
                }

                if (k === "location" && isTravel) {
                    return;
                }

                if (k === "from" || k === "to") {
                    if (!isTravel) {
                        return;
                    }
                    if (v !== null && v !== undefined && String(v).trim() !== "") {
                        payload.append(k, String(v));
                    }
                    return;
                }

                if (v !== null && v !== undefined && v !== "") payload.append(k, v);
            });

            let res;
            if (editId) {
                res = await api.put(`/expenses/${editId}`, payload, {
                    headers: { "Content-Type": "multipart/form-data" },
                });
                setExpenses((prev) => prev.map((item) => item.id === editId ? res.data.expense : item));
                toast.success("Expense updated! 💸");
            } else {
                res = await api.post("/expenses", payload, {
                    headers: { "Content-Type": "multipart/form-data" },
                });
                setExpenses((prev) => [res.data.expense, ...prev]);
                toast.success("Expense recorded! 💸");
            }

            closeModal();
            fetchAll();
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to save expense.");
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id) => {
        if (!window.confirm("Delete this expense?")) return;
        try {
            await api.delete(`/expenses/${id}`);
            setExpenses((prev) => prev.filter((e) => e.id !== id));
            toast.success("Expense deleted.");
            fetchAll();
        } catch {
            toast.error("Failed to delete.");
        }
    };

    const exportCsv = () => {
        const rows = [
            CSV_COLUMNS,
            ...visible.map((expense) => [
                expense.title,
                expense.expense_amount,
                expense.transfer_amount,
                expense.category,
                expense.location,
                expense.from,
                expense.to,
                expense.payment_method,
                formatCsvDate(expense.expense_date),
                expense.expense_time ? String(expense.expense_time).slice(0, 5) : "",
                expense.notes,
                expense.recurring,
            ]),
        ];
        const csv = `\uFEFF${rows.map((row) => row.map(escapeCsvCell).join(",")).join("\r\n")}`;
        const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = `life-ledger-expenses-${toLocalDateKey()}.csv`;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const importCsv = async (event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;

        try {
            if (!file.name.toLowerCase().endsWith(".csv")) {
                throw new Error("Choose a CSV file to import.");
            }
            if (file.size > 10 * 1024 * 1024) {
                throw new Error("CSV files must be 10 MB or smaller.");
            }

            const parsedRows = parseCsv((await file.text()).replace(/^\uFEFF/, ""));
            if (parsedRows.length < 2) throw new Error("The CSV must include a header and at least one expense.");

            const headers = parsedRows[0].map((header) => header.trim().toLowerCase().replace(/\s+/g, "_"));
            const headerIndexes = new Map(headers.map((header, index) => [header, index]));
            const findColumn = (...names) => names.find((name) => headerIndexes.has(name));
            const requiredColumns = {
                title: findColumn("title"),
                expense_amount: findColumn("expense_amount", "amount"),
                category: findColumn("category"),
                payment_method: findColumn("payment_method"),
                date: findColumn("date", "expense_date"),
                time: findColumn("time", "expense_time"),
            };
            const missingColumns = Object.entries(requiredColumns)
                .filter(([, column]) => !column)
                .map(([name]) => name);
            if (missingColumns.length) {
                throw new Error(`Missing required CSV columns: ${missingColumns.join(", ")}.`);
            }

            const getValue = (row, ...names) => {
                const column = findColumn(...names);
                return column ? String(row[headerIndexes.get(column)] ?? "").trim() : "";
            };
            const expensesToImport = [];
            const errors = [];

            parsedRows.slice(1).forEach((row, index) => {
                const lineNumber = index + 2;
                const amountText = getValue(row, "expense_amount", "amount");
                const amount = Number(amountText);
                const category = getValue(row, "category");
                const date = normalizeCsvDate(getValue(row, "date", "expense_date"));
                const time = getValue(row, "time", "expense_time").slice(0, 5);
                const paymentMethod = getValue(row, "payment_method");
                const location = getValue(row, "location");
                const from = getValue(row, "from");
                const to = getValue(row, "to");
                const transferAmountText = getValue(row, "transfer_amount");
                const transferAmount = transferAmountText === "" ? null : Number(transferAmountText);
                const recurring = getValue(row, "recurring");
                const issues = [];

                if (!getValue(row, "title")) issues.push("title is required");
                if (!Number.isFinite(amount) || amount <= 0) issues.push("expense_amount must be greater than 0");
                if (!category) issues.push("category is required");
                if (!PAYMENT_METHODS.includes(paymentMethod)) issues.push("payment_method is invalid");
                if (!isValidDate(date)) issues.push("date must use YYYY-MM-DD");
                if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) issues.push("time must use HH:mm");
                if (isTravelCategory(category) ? (!from || !to) : !location) {
                    issues.push(isTravelCategory(category) ? "travel expenses need from and to" : "location is required");
                }
                if (transferAmount !== null && (!Number.isFinite(transferAmount) || transferAmount < 0)) {
                    issues.push("transfer_amount must be 0 or greater");
                }
                if (recurring && !["yes", "no"].includes(recurring.toLowerCase())) {
                    issues.push("recurring must be Yes or No");
                }

                if (issues.length) {
                    errors.push(`Row ${lineNumber}: ${issues.join(", ")}.`);
                    return;
                }

                expensesToImport.push({
                    title: getValue(row, "title"),
                    expense_amount: amount,
                    ...(transferAmount === null ? {} : { transfer_amount: transferAmount }),
                    category,
                    ...(isTravelCategory(category) ? { from, to } : { location }),
                    payment_method: paymentMethod,
                    date,
                    time,
                    notes: getValue(row, "notes"),
                    recurring: recurring ? recurring[0].toUpperCase() + recurring.slice(1).toLowerCase() : "No",
                });
            });

            if (errors.length) {
                throw new Error(`Import cancelled. ${errors.slice(0, 3).join(" ")}${errors.length > 3 ? ` Plus ${errors.length - 3} more invalid row(s).` : ""}`);
            }
            if (!expensesToImport.length) throw new Error("The CSV contains no expense rows.");

            const shouldImport = window.confirm(
                `Import ${expensesToImport.length} expense${expensesToImport.length === 1 ? "" : "s"} from ${file.name}?`
            );
            if (!shouldImport) return;

            setImporting(true);
            let imported = 0;
            const failures = [];
            for (let index = 0; index < expensesToImport.length; index += 1) {
                try {
                    await api.post("/expenses", expensesToImport[index]);
                    imported += 1;
                } catch (error) {
                    failures.push(`Row ${index + 2}: ${error.response?.data?.message || "server rejected this expense"}`);
                }
            }

            await fetchAll();
            if (failures.length) {
                toast.error(`${imported} imported, ${failures.length} failed. ${failures[0]}`);
            } else {
                toast.success(`${imported} expense${imported === 1 ? "" : "s"} imported successfully.`);
            }
        } catch (error) {
            toast.error(error.message || "Failed to import expenses.");
        } finally {
            setImporting(false);
        }
    };

    // ── filtered list ─────────────────────────────────────────────────────────
    const visible = useMemo(() => {
        const dateRange = resolveDateRange(dateFilter, customStartDate, customEndDate);

        return expenses.filter((ex) => {
            const q = searchTerm.trim().toLowerCase();
            const matchSearch =
                (ex.title || "").toLowerCase().includes(q) ||
                (ex.category || "").toLowerCase().includes(q) ||
                (ex.location || "").toLowerCase().includes(q) ||
                (ex.notes || "").toLowerCase().includes(q);
            const matchCat = categoryFilter === "All"
                || String(ex.category || "").trim().toLowerCase() === categoryFilter.trim().toLowerCase();
            const matchDate = matchesDateRange(ex.expense_date, dateRange);
            return matchSearch && matchCat && matchDate;
        });
    }, [expenses, searchTerm, categoryFilter, dateFilter, customStartDate, customEndDate]);

    const filteredExpenseTotal = useMemo(
        () => visible.reduce((total, expense) => total + Number(expense.expense_amount || 0), 0),
        [visible],
    );

    const filteredTodayTotal = useMemo(() => {
        const todayKey = toLocalDateKey();
        return visible.reduce((total, expense) => (
            toLocalDateKey(expense.expense_date) === todayKey
                ? total + Number(expense.expense_amount || 0)
                : total
        ), 0);
    }, [visible]);

    const filteredTransferTotal = useMemo(() => {
        const transfersById = new Map(transfers.map((transfer) => [String(transfer.id), transfer]));
        const countedTransferIds = new Set();
        return visible.reduce((total, expense) => {
            if (expense.transfer_id) {
                const transferId = String(expense.transfer_id);
                if (countedTransferIds.has(transferId)) return total;
                countedTransferIds.add(transferId);
                const transfer = transfersById.get(transferId);
                return total + Number(transfer?.amount ?? expense.transfer_amount ?? 0);
            }
            return total + Number(expense.transfer_amount || 0);
        }, 0);
    }, [visible, transfers]);

    const totalPages = Math.max(1, Math.ceil(visible.length / pageSize));
    const safeCurrentPage = Math.min(currentPage, totalPages);
    const paginatedExpenses = visible.slice(
        (safeCurrentPage - 1) * pageSize,
        safeCurrentPage * pageSize,
    );

    useEffect(() => {
        if (currentPage > totalPages) {
            setCurrentPage(totalPages);
        }
    }, [currentPage, totalPages]);

    // ── render ────────────────────────────────────────────────────────────────
    return (
        <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-700 min-h-screen pb-20">
            {/* ── STAT CARDS ── */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[
                    {
                        label: "Total Expenses",
                        value: visible.length,
                        sub: "Matching records",
                        badge: "Records",
                        icon: <FiTrendingDown size={20} />,
                        gradient: "from-[#0A261B] via-[#0F3A29] to-[#1A5840]",
                        glow: "bg-sidebar-gold/25",
                        iconClass: "bg-sidebar-gold/20 text-sidebar-gold-soft ring-sidebar-gold-light/35",
                        badgeClass: "bg-sidebar-gold/20 text-sidebar-gold-cream ring-sidebar-gold-light/35",
                    },
                    {
                        label: "Total Spent",
                        value: `₹${fmt(filteredExpenseTotal)}`,
                        sub: "Sum of matching expenses",
                        badge: "Spent",
                        icon: <FaRupeeSign size={19} />,
                        gradient: "from-[#4A1421] via-[#6B1C2F] to-[#8C273F]",
                        glow: "bg-rose-300/20",
                        iconClass: "bg-white/15 text-rose-100 ring-white/25",
                        badgeClass: "bg-rose-300/20 text-rose-100 ring-rose-200/35",
                    },
                    {
                        label: "Today's Total Expense",
                        value: `₹${fmt(filteredTodayTotal)}`,
                        sub: "Matching expenses from today",
                        badge: "Today",
                        icon: <FiCalendar size={20} />,
                        gradient: "from-[#122D42] via-[#1B4260] to-[#24597E]",
                        glow: "bg-sky-300/20",
                        iconClass: "bg-white/15 text-sky-100 ring-white/25",
                        badgeClass: "bg-sky-300/20 text-sky-100 ring-sky-200/35",
                    },
                    {
                        label: "Total Transferred",
                        value: `₹${fmt(filteredTransferTotal)}`,
                        sub: "Transfers linked to matching expenses",
                        badge: "Transfers",
                        icon: <FiRepeat size={20} />,
                        gradient: "from-[#6E4909] via-[#916110] to-[#BD8819]",
                        glow: "bg-amber-200/25",
                        iconClass: "bg-white/15 text-amber-100 ring-white/25",
                        badgeClass: "bg-amber-200/20 text-amber-100 ring-amber-200/35",
                    },
                ].map((s, i) => (
                    <div
                        key={i}
                        className={`group relative isolate flex min-h-[172px] min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br ${s.gradient} p-6 text-white shadow-[0_14px_32px_-16px_rgba(10,38,27,0.45)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_22px_40px_-16px_rgba(10,38,27,0.55)]`}
                    >
                        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sidebar-gold-light/55 to-transparent" />
                        <div aria-hidden="true" className={`pointer-events-none absolute -right-10 -top-10 -z-10 h-36 w-36 rounded-full blur-2xl ${s.glow}`} />
                        <div aria-hidden="true" className="pointer-events-none absolute -bottom-10 -right-8 -z-10 h-32 w-32 rounded-full border border-white/[0.08]" />
                        <div aria-hidden="true" className="pointer-events-none absolute -bottom-16 -right-14 -z-10 h-44 w-44 rounded-full border border-white/[0.05]" />

                        <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                                <p className="truncate text-[11px] font-bold uppercase tracking-[0.14em] text-white/75">
                                    {s.label}
                                </p>
                                <p className="mt-3 break-words text-[30px] font-extrabold leading-none tracking-tight text-white tabular-nums sm:text-[32px]">
                                    {s.value}
                                </p>
                            </div>
                            <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ring-1 backdrop-blur-sm transition-transform duration-300 group-hover:scale-110 ${s.iconClass}`}>
                                {s.icon}
                            </div>
                        </div>

                        <div className="mt-6 flex items-center gap-2 border-t border-white/12 pt-3.5">
                            <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 backdrop-blur-sm ${s.badgeClass}`}>
                                {s.badge}
                            </span>
                            <span className="truncate text-[11px] font-medium text-white/65">
                                {s.sub}
                            </span>
                        </div>
                    </div>
                ))}
            </div>

            {/* ── FILTER BAR ── */}
            <div className="flex flex-col gap-2.5 rounded-xl border border-slate-200/80 bg-white p-3 sm:p-3.5 xl:flex-row xl:flex-nowrap xl:items-center">
                <input
                    ref={importInputRef}
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={importCsv}
                />

                <div className="relative w-full xl:w-[185px] xl:flex-none">
                    <FiSearch
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                        size={15}
                    />
                    <input
                        type="search"
                        placeholder="Search expenses..."
                        aria-label="Search expenses"
                        className="h-10 w-full rounded-xl border border-slate-200/90 bg-slate-50/70 pl-9 pr-3 text-xs font-medium text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-sidebar/40 focus:bg-white focus:ring-2 focus:ring-sidebar/10"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>

                <div className="flex w-full flex-wrap items-center gap-2 xl:ml-auto xl:w-auto xl:flex-nowrap">
                    <div className="relative min-w-[130px] flex-1 xl:w-[132px] xl:flex-none">
                        <select
                            value={categoryFilter}
                            onChange={(e) => setCategoryFilter(e.target.value)}
                            aria-label="Filter expenses by category"
                            className="h-10 w-full cursor-pointer appearance-none rounded-xl border border-slate-200/90 bg-white pl-3 pr-8 text-xs font-bold text-slate-700 outline-none transition hover:border-sidebar/30 focus:border-sidebar/40 focus:ring-2 focus:ring-sidebar/10"
                        >
                            <option value="All">All Categories</option>
                            {categoryOptions.map((c) => (
                                <option key={c} value={c}>{c}</option>
                            ))}
                        </select>
                        <FiChevronDown
                            className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                            size={14}
                        />
                    </div>

                    <div className="relative min-w-[125px] flex-1 xl:w-[126px] xl:flex-none">
                        <select
                            value={dateFilter}
                            onChange={(event) => setDateFilter(event.target.value)}
                            aria-label="Filter expenses by date"
                            className="h-10 w-full cursor-pointer appearance-none rounded-xl border border-slate-200/90 bg-white pl-3 pr-8 text-xs font-bold text-slate-700 outline-none transition hover:border-sidebar/30 focus:border-sidebar/40 focus:ring-2 focus:ring-sidebar/10"
                        >
                            {DATE_FILTER_OPTIONS.map((option) => (
                                <option key={option} value={option}>{option}</option>
                            ))}
                        </select>
                        <FiChevronDown
                            className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                            size={14}
                        />
                    </div>

                    <div className="inline-flex h-10 shrink-0 items-center gap-0.5 rounded-xl border border-slate-200/90 bg-slate-100/80 p-1">
                        <button
                            type="button"
                            aria-label="Table view"
                            aria-pressed={viewMode === "table"}
                            onClick={() => setViewMode("table")}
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
                            aria-label="Grid view"
                            aria-pressed={viewMode === "grid"}
                            onClick={() => setViewMode("grid")}
                            className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition ${
                                viewMode === "grid"
                                    ? "bg-sidebar text-sidebar-gold-soft"
                                    : "text-slate-500 hover:bg-white/70 hover:text-slate-800"
                            }`}
                        >
                            <FiGrid size={15} />
                        </button>
                    </div>

                    <button
                        type="button"
                        onClick={() => importInputRef.current?.click()}
                        disabled={importing}
                        title="Import expenses from CSV"
                        className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 text-xs font-bold text-sidebar transition hover:border-sidebar/30 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        <FiUpload size={14} /> {importing ? "Importing..." : "Import"}
                    </button>
                    <button
                        type="button"
                        onClick={exportCsv}
                        title="Export expenses to CSV"
                        className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200/90 bg-white px-3 text-xs font-bold text-slate-700 transition hover:border-sidebar/30 hover:bg-emerald-50/50 hover:text-sidebar"
                    >
                        <FiDownload size={14} /> Export
                    </button>

                    <button
                        type="button"
                        onClick={openCreateModal}
                        className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-sidebar px-3.5 text-xs font-bold text-sidebar-gold-cream transition hover:bg-[#0f3526] active:scale-[0.98] sm:w-auto"
                    >
                        <FiPlus size={15} /> Add Expense
                    </button>
                </div>
            </div>

            {dateFilter === "Custom Date Range" && (
                <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200/80 bg-white p-3">
                    <label className="flex flex-1 min-w-[180px] items-center gap-2 text-xs font-semibold text-slate-500 sm:flex-none">
                        <span>From</span>
                        <input
                            type="date"
                            value={customStartDate}
                            onChange={(event) => setCustomStartDate(event.target.value)}
                            aria-label="Start date"
                            className="h-9 min-w-0 flex-1 rounded-xl border border-slate-200/90 bg-slate-50/70 px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-sidebar/40 focus:bg-white focus:ring-2 focus:ring-sidebar/10"
                        />
                    </label>
                    <label className="flex flex-1 min-w-[180px] items-center gap-2 text-xs font-semibold text-slate-500 sm:flex-none">
                        <span>To</span>
                        <input
                            type="date"
                            value={customEndDate}
                            onChange={(event) => setCustomEndDate(event.target.value)}
                            aria-label="End date"
                            className="h-9 min-w-0 flex-1 rounded-xl border border-slate-200/90 bg-slate-50/70 px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-sidebar/40 focus:bg-white focus:ring-2 focus:ring-sidebar/10"
                        />
                    </label>
                </div>
            )}

            {/* ── CONTENT ── */}
            {loading ? (
                <Loader
                    title="LIFE LEDGER"
                    subtitle="Loading expenses..."
                    fullScreen={false}
                />
            ) : viewMode === "table" ? (
                /* ── TABLE VIEW ── */
                <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead>
                                <tr className="border-b border-sidebar-gold/25 bg-sidebar">
                                    {["S No", "Title", "Category", "Expense Amt", "Transfer Amt", "Remaining", "Payment", "Date", "Action"].map((h, idx, arr) => (
                                        <th
                                            key={h}
                                            className={`px-4 py-4 text-[11px] font-bold text-sidebar-gold-dot uppercase tracking-wider whitespace-nowrap ${
                                                idx === 0 ? "rounded-tl-xl" : ""
                                            } ${idx === arr.length - 1 ? "rounded-tr-xl" : ""}`}
                                        >
                                            {h}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50">
                                {paginatedExpenses.map((ex, i) => {
                                    const hasTransfer = ex.transfer_amount != null;
                                    const rem = ex.remaining_amount;
                                    return (
                                        <tr key={ex.id} className="hover:bg-[#240046]/5 transition-colors">
                                            <td className="px-4 py-4 text-gray-500 font-medium">{(safeCurrentPage - 1) * pageSize + i + 1}</td>
                                            <td className="px-4 py-4">
                                                <p className="font-bold text-slate-800 max-w-[160px] truncate">{ex.title}</p>
                                                {ex.from && <p className="text-[11px] text-violet-600 truncate max-w-[160px]">From: {ex.from}</p>}
                                                {ex.to && <p className="text-[11px] text-violet-600 truncate max-w-[160px]">To: {ex.to}</p>}
                                                {ex.location && <p className="text-[11px] text-violet-600 truncate max-w-[160px]">{ex.location}</p>}
                                                {ex.notes && <p className="text-[11px] text-gray-400 truncate max-w-[160px]">{ex.notes}</p>}
                                            </td>
                                            <td className="px-4 py-4">
                                                <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#240046]/10 text-[#7b2cbf] border border-[#7b2cbf]/20">
                                                    {ex.category}
                                                </span>
                                            </td>
                                            <td className="px-4 py-4">
                                                <p className="font-black text-rose-600">₹{fmt(ex.expense_amount)}</p>
                                            </td>
                                            <td className="px-4 py-4">
                                                {hasTransfer
                                                    ? <p className="font-bold text-amber-600">₹{fmt(ex.transfer_amount)}</p>
                                                    : <span className="text-gray-300 text-xs">—</span>}
                                            </td>
                                            <td className="px-4 py-4">
                                                {hasTransfer ? (
                                                    <span className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${rem >= 0 ? "bg-emerald-50 text-emerald-600 border-emerald-100" : "bg-red-50 text-red-600 border-red-100"}`}>
                                                        ₹{fmt(rem)}
                                                    </span>
                                                ) : <span className="text-gray-300 text-xs">—</span>}
                                            </td>
                                            <td className="px-4 py-4 text-slate-600 text-xs font-medium">{ex.payment_method || "—"}</td>
                                            <td className="px-4 py-4 text-slate-600 text-xs whitespace-nowrap">
                                                {ex.expense_date ? String(ex.expense_date).split("T")[0] : "—"}
                                            </td>
                                           
                                            <td className="px-4 py-4">
                                                <div className="flex items-center gap-2">
                                                  

                                                     <button
                                                            type="button"
                                                            onClick={() => openViewExpense(ex)}
                                                            className="w-8 h-8 rounded-lg bg-blue-50 text-blue-500 flex items-center justify-center hover:bg-blue-500 hover:text-white transition-all"
                                                            title="View expense details"
                                                        >
                                                            <FiEye size={13} />
                                                        </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => openEditExpense(ex)}
                                                        className="w-8 h-8 rounded-lg bg-violet-50 text-violet-500 flex items-center justify-center hover:bg-violet-500 hover:text-white transition-all"
                                                        title="Edit expense"
                                                    >
                                                        <FiEdit2 size={13} />
                                                    </button>
                                                    <button
                                                        onClick={() => handleDelete(ex.id)}
                                                        className="w-8 h-8 rounded-lg bg-red-50 text-red-400 flex items-center justify-center hover:bg-red-500 hover:text-white transition-all"
                                                    >
                                                        <FiTrash2 size={13} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                    {paginatedExpenses.length === 0 && (
                        <div className="text-center py-16 text-gray-400 font-semibold text-sm">
                            No expenses found.
                        </div>
                    )}
                </div>
            ) : (
                /* ── GRID VIEW ── */
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {paginatedExpenses.map((ex) => {
                        const hasTransfer = ex.transfer_amount != null;
                        const rem = ex.remaining_amount;
                        return (
                            <div key={ex.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 flex flex-col gap-3 hover:shadow-md transition-all">
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <p className="font-bold text-slate-800 text-sm leading-tight">{ex.title}</p>
                                        {ex.location && <p className="mt-1 flex items-center gap-1 text-[10px] text-violet-600"><FiMapPin size={11} />{ex.location}</p>}
                                        <span className="mt-1 inline-block px-2.5 py-0.5 rounded-lg text-[10px] font-bold bg-[#240046]/10 text-[#7b2cbf]">
                                            {ex.category}
                                        </span>
                                    </div>
                                    <div className="flex gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => openViewExpense(ex)}
                                            className="w-7 h-7 rounded-lg bg-blue-50 text-blue-500 flex items-center justify-center hover:bg-blue-500 hover:text-white transition-all shrink-0"
                                            title="View expense details"
                                        >
                                            <FiEye size={12} />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => openEditExpense(ex)}
                                            className="w-7 h-7 rounded-lg bg-violet-50 text-violet-500 flex items-center justify-center hover:bg-violet-500 hover:text-white transition-all shrink-0"
                                            title="Edit"
                                        >
                                            <FiEdit2 size={12} />
                                        </button>
                                        <button
                                            onClick={() => handleDelete(ex.id)}
                                            className="w-7 h-7 rounded-lg bg-red-50 text-red-400 flex items-center justify-center hover:bg-red-500 hover:text-white transition-all shrink-0"
                                        >
                                            <FiTrash2 size={12} />
                                        </button>
                                    </div>
                                </div>

                                <div className="flex flex-col gap-1.5 pt-2 border-t border-gray-50">
                                    <div className="flex justify-between text-xs">
                                        <span className="text-gray-400 font-medium">Expense</span>
                                        <span className="font-black text-rose-600">₹{fmt(ex.expense_amount)}</span>
                                    </div>
                                    {hasTransfer && (
                                        <>
                                            <div className="flex justify-between text-xs">
                                                <span className="text-gray-400 font-medium">Transfer</span>
                                                <span className="font-bold text-amber-600">₹{fmt(ex.transfer_amount)}</span>
                                            </div>
                                            <div className="flex justify-between text-xs">
                                                <span className="text-gray-400 font-medium">Remaining</span>
                                                <span className={`font-bold ${rem >= 0 ? "text-emerald-600" : "text-red-500"}`}>
                                                    ₹{fmt(rem)}
                                                </span>
                                            </div>
                                        </>
                                    )}
                                </div>

                                <div className="flex items-center justify-between text-[10px] text-gray-400 font-medium mt-auto pt-2 border-t border-gray-50">
                                    <span>{ex.expense_date ? String(ex.expense_date).split("T")[0] : "—"}</span>
                                    <span>{ex.payment_method}</span>
                                    <div className="flex items-center gap-1.5">
                                        <span className={`px-2 py-0.5 rounded text-[9px] font-bold ${ex.recurring === "Yes" ? "bg-emerald-50 text-emerald-600" : "bg-gray-50 text-gray-400"}`}>
                                            {ex.recurring === "Yes" ? "Recurring" : "One-time"}
                                        </span>
                                        {ex.attachment && (
                                            <a
                                                href={`${import.meta.env.VITE_API_URL.replace("/api", "")}${ex.attachment}`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="px-2 py-0.5 rounded bg-blue-50 text-blue-500 hover:bg-blue-500 hover:text-white transition-all text-[9px] font-bold flex items-center gap-1"
                                            >
                                                <FiPaperclip size={10} /> Receipt
                                            </a>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                    {paginatedExpenses.length === 0 && (
                        <div className="col-span-full text-center py-16 text-gray-400 font-semibold text-sm">
                            No expenses found.
                        </div>
                    )}
                </div>
            )}

            {visible.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-white px-5 py-4">
                    <p className="text-xs font-semibold text-slate-500 tabular-nums">
                        Showing{" "}
                        <span className="font-bold text-slate-800">
                            {Math.min((safeCurrentPage - 1) * pageSize + 1, visible.length)}
                        </span>{" "}
                        to{" "}
                        <span className="font-bold text-slate-800">
                            {Math.min(safeCurrentPage * pageSize, visible.length)}
                        </span>{" "}
                        of <span className="font-bold text-sidebar">{visible.length}</span>{" "}
                        {visible.length === 1 ? "expense" : "expenses"}
                    </p>

                    <div className="flex flex-wrap items-center gap-3">
                        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500">
                            <span>Per page</span>
                            <select
                                value={pageSize}
                                aria-label="Expenses per page"
                                onChange={(event) => {
                                    setPageSize(Number(event.target.value));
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

            {isOpen && createPortal(
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
                    <div
                        className="absolute inset-0"
                        onClick={closeModal}
                    />
                    <div className="relative z-10 w-full max-w-2xl bg-white rounded-[2rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300 max-h-[95vh] flex flex-col">

                        {/* ── header ── */}
                        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-sidebar-gold/25 bg-sidebar px-6 py-5 text-white sm:px-8 sm:py-6">
                            <div>
                                <h2 className="text-2xl font-black tracking-tight text-white">💸 {modalMode === "edit" ? "Edit Expense" : "Add Expense"}</h2>
                                <p className="mt-1 text-[10px] font-black uppercase tracking-[0.2em] text-sidebar-gold-soft">Finance Management</p>
                            </div>
                            <button onClick={closeModal} aria-label="Close expense modal" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white/85 transition-all hover:bg-white/20 hover:text-white">
                                <FiX size={18} />
                            </button>
                        </div>

                        {/* ── body ── */}
                        <form noValidate onSubmit={handleSubmit} className="overflow-y-auto flex-1 px-8 py-6 space-y-5">

                            {/* Expense Title */}
                            <Field label="Expense Title *" icon={<FiFileText />} error={validationErrors.title}>
                                <input
                                    autoFocus
                                    type="text"
                                    name="title"
                                    value={form.title}
                                    onChange={handleChange}
                                    placeholder="e.g. Monthly Grocery"
                                    className={fieldClass("title", inputCls)}
                                />
                            </Field>

                            {/* Amount row */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                {/* Expense Amount */}
                                <Field label="Expense Amount ₹ *" icon={<FaRupeeSign />} error={validationErrors.expense_amount}>
                                    <input
                                        type="number"
                                        name="expense_amount"
                                        min="0.01"
                                        step="0.01"
                                        value={form.expense_amount}
                                        onChange={handleChange}
                                        placeholder="0.00"
                                        className={fieldClass("expense_amount", inputCls)}
                                    />
                                </Field>

                                {/* Transfer Amount (dropdown from transfers) */}
                                <div className="space-y-1.5">
                                    <div className="flex items-center justify-between">
                                        <label className="flex items-center gap-1.5 text-[10px] font-black text-gray-400 uppercase tracking-widest">
                                            <span className="text-[#7b2cbf]"><FiRepeat size={11} /></span>
                                            Transfer Amount ₹
                                        </label>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setManualTransfer((m) => !m);
                                                setForm((f) => ({ ...f, transfer_amount: "", transfer_id: "" }));
                                            }}
                                            className="text-[10px] font-bold text-[#7b2cbf] hover:underline"
                                        >
                                            {manualTransfer ? "← Select from list" : "Enter manually →"}
                                        </button>
                                    </div>

                                    {manualTransfer ? (
                                        /* Manual number input */
                                        <input
                                            type="number"
                                            name="transfer_amount"
                                            min="0"
                                            step="0.01"
                                            value={form.transfer_amount}
                                            onChange={handleChange}
                                            placeholder="0.00"
                                            className={inputCls}
                                        />
                                    ) : (
                                        /* Dropdown from saved transfer records */
                                        <select
                                            value={form.transfer_id}
                                            onChange={(e) => {
                                                const selId = e.target.value;
                                                const selTransfer = transfers.find(t => String(t.id) === String(selId));
                                                const remAmt = selTransfer
                                                    ? Number(selTransfer.remaining_amount ?? selTransfer.amount ?? 0)
                                                    : "";
                                                setForm((f) => ({
                                                    ...f,
                                                    transfer_id: selId,
                                                    transfer_amount: selId ? remAmt : ""
                                                }));
                                            }}
                                            className={selectCls}
                                        >
                                            <option value="">— No transfer / select record —</option>
                                            {availableTransfers.length === 0 && (
                                                <option disabled>No available transfer records</option>
                                            )}
                                            {availableTransfers.map((t) => {
                                                const remAmt = Number(t.remaining_amount ?? t.amount ?? 0);
                                                const remStr = remAmt.toLocaleString("en-IN", { minimumFractionDigits: 2 });
                                                return (
                                                    <option key={t.id} value={t.id}>
                                                        {t.title} — ₹{remStr}
                                                    </option>
                                                );
                                            })}
                                        </select>
                                    )}
                                </div>
                            </div>

                            {/* ── LIVE CALCULATION BOX — appears as soon as transfer is selected ── */}
                            {trfAmt > 0 && (
                                <div className="rounded-2xl border-2 border-slate-200 bg-slate-50 p-4">
                                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-1.5">
                                        <FiInfo size={12} /> Live Calculation
                                    </p>

                                    {/* Row: Available Remaining in Transfer */}
                                    <div className="flex items-center justify-between py-2 border-b border-slate-200">
                                        <span className="text-sm text-gray-500 font-medium">Available Remaining</span>
                                        <span className="text-sm font-black text-amber-600">₹{fmt(trfAmt)}</span>
                                    </div>

                                    {/* Row: Expense */}
                                    <div className="flex items-center justify-between py-2 border-b border-slate-200">
                                        <span className="text-sm text-gray-500 font-medium">Expense Amount</span>
                                        <span className="text-sm font-black text-rose-600">
                                            {expAmt > 0 ? `− ₹${fmt(expAmt)}` : <span className="text-gray-300 font-medium text-xs italic">Enter expense above ↑</span>}
                                        </span>
                                    </div>

                                    {/* Row: Remaining */}
                                    <div className={`flex items-center justify-between pt-3 mt-1 rounded-xl px-3 py-2 ${
                                        expAmt > 0
                                            ? remaining >= 0
                                                ? "bg-emerald-100 border border-emerald-200"
                                                : "bg-red-100 border border-red-200"
                                            : "bg-gray-100 border border-gray-200"
                                    }`}>
                                        <span className="text-sm font-black text-slate-700">
                                            {expAmt > 0
                                                ? remaining >= 0 ? "✅ Remaining Balance" : "⚠️ Over Budget"
                                                : "Remaining Balance"}
                                        </span>
                                        <span className={`text-xl font-black ${
                                            expAmt > 0
                                                ? remaining >= 0 ? "text-emerald-600" : "text-red-600"
                                                : "text-gray-400"
                                        }`}>
                                            ₹{expAmt > 0 ? fmt(remaining) : fmt(trfAmt)}
                                        </span>
                                    </div>
                                </div>
                            )}

                            {/* Category + Payment Method */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <Field label="Expense Category *" icon={<FiTag />} error={validationErrors.category}>
                                    <select
                                        name="category"
                                        value={form.category}
                                        onChange={handleChange}
                                        className={fieldClass("category", selectCls)}
                                    >
                                        <option value="">{categoryOptions.length ? "Select a category" : "No categories available"}</option>
                                        {categoryOptions.map((c) => <option key={c} value={c}>{c}</option>)}
                                    </select>
                                </Field>

                                <Field label="Payment Method *" icon={<FiCreditCard />} error={validationErrors.payment_method}>
                                    <select
                                        name="payment_method"
                                        value={form.payment_method}
                                        onChange={handleChange}
                                        className={fieldClass("payment_method", selectCls)}
                                    >
                                        <option value="">Select a payment method</option>
                                        {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
                                    </select>
                                </Field>
                            </div>

                            {isTravelCategory(form.category) ? (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <Field label="Travel From *" icon={<FiMapPin />} error={validationErrors.from}>
                                        <input
                                            type="text"
                                            name="from"
                                            value={form.from}
                                            onChange={handleChange}
                                            placeholder="Starting location"
                                            className={fieldClass("from", inputCls)}
                                        />
                                    </Field>
                                    <Field label="Travel To *" icon={<FiMapPin />} error={validationErrors.to}>
                                        <input
                                            type="text"
                                            name="to"
                                            value={form.to}
                                            onChange={handleChange}
                                            placeholder="Destination"
                                            className={fieldClass("to", inputCls)}
                                        />
                                    </Field>
                                </div>
                            ) : (
                                <Field label="Location *" icon={<FiMapPin />} error={validationErrors.location}>
                                    <input
                                        type="text"
                                        name="location"
                                        value={form.location}
                                        onChange={handleChange}
                                        placeholder="Where did you make this expense?"
                                        className={fieldClass("location", inputCls)}
                                    />
                                </Field>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <Field label="Date *" icon={<FiCalendar />} error={validationErrors.date}>
                                    <input
                                        type="date"
                                        name="date"
                                        value={form.date}
                                        onChange={handleChange}
                                        className={fieldClass("date", inputCls)}
                                    />
                                </Field>

                                <Field label="Time *" icon={<FiCalendar />} error={validationErrors.time}>
                                    <input
                                        type="time"
                                        name="time"
                                        value={form.time}
                                        onChange={handleChange}
                                        className={fieldClass("time", inputCls)}
                                    />
                                </Field>
                            </div>

                            {/* Notes */}
                            <Field label="Description / Notes" icon={<FiFileText />}>
                                <textarea
                                    name="notes"
                                    rows={3}
                                    value={form.notes}
                                    onChange={handleChange}
                                    placeholder="Add any extra details..."
                                    className={`${inputCls} resize-none`}
                                />
                            </Field>

                            {/* Attachment */}
                            <Field label="Attachment / Receipt — Optional" icon={<FiPaperclip />}>
                                <input
                                    type="file"
                                    name="attachment"
                                    accept="image/*,application/pdf"
                                    onChange={handleChange}
                                    className="w-full text-sm text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-[#240046]/10 file:text-[#7b2cbf] file:font-bold hover:file:bg-[#240046]/20 file:cursor-pointer cursor-pointer"
                                />
                            </Field>

                            {/* Actions */}
                            <div className="flex gap-3 -mx-8 -mb-6 mt-2 border-t border-slate-200/80 bg-slate-50/80 px-8 py-5">
                                <button
                                    type="button"
                                    onClick={closeModal}
                                    className="flex-1 py-3.5 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-600 hover:bg-slate-50 transition-all"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="flex-1 py-3.5 rounded-xl bg-sidebar hover:bg-[#0f3526] text-sidebar-gold-cream font-black text-sm uppercase tracking-widest transition-all shadow-lg shadow-sidebar/20 active:scale-95 flex items-center justify-center gap-2 disabled:opacity-60"
                                >
                                    {saving
                                        ? <><div className="w-4 h-4 border-2 border-sidebar-gold-cream/30 border-t-sidebar-gold-cream rounded-full animate-spin" /> Saving…</>
                                        : <><FiPlus size={15} /> Save Expense</>}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
};

// ── sub-components ────────────────────────────────────────────────────────────
const inputCls =
    "w-full px-4 py-3 bg-gray-50 border-2 border-transparent focus:border-[#7b2cbf]/30 rounded-xl outline-none font-medium text-slate-800 transition-all text-sm";

const selectCls =
    "w-full px-4 py-3 bg-gray-50 border-2 border-transparent focus:border-[#7b2cbf]/30 rounded-xl outline-none font-medium text-slate-700 transition-all text-sm cursor-pointer";

const Field = ({ label, icon, children, error }) => (
    <div className="space-y-1.5">
        <label className="flex items-center gap-1.5 text-[10px] font-black text-gray-400 uppercase tracking-widest">
            <span className="text-[#7b2cbf]">{icon}</span>
            {label.endsWith(" *") ? (
                <>{label.slice(0, -2)} <span className="text-red-500">*</span></>
            ) : label}
        </label>
        {children}
        {error && <p role="alert" className="text-xs font-medium text-red-600">{error}</p>}
    </div>
);

const CalcBlock = ({ label, value, color }) => (
    <div className="bg-white rounded-xl p-3 shadow-sm border border-gray-100">
        <p className="text-[10px] text-gray-400 font-medium">{label}</p>
        <p className={`text-lg font-black ${color}`}>{value}</p>
    </div>
);

export default AllExpensive;
