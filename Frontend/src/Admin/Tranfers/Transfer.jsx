import React, { useEffect, useMemo, useRef, useState } from "react";
import {
    FiDollarSign, FiSend, FiX, FiPlus, FiSearch,
    FiGrid, FiList, FiArrowRight, FiTrash2, FiRefreshCw,
    FiUpload, FiDownload, FiPaperclip, FiEye, FiEdit2,
    FiChevronLeft, FiChevronRight, FiChevronDown,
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
import { useNavigate } from "react-router-dom";
import api from "../../api";
import { toLocalDateKey } from "../../utils/date";
import { DATE_FILTER_OPTIONS, matchesDateRange, resolveDateRange } from "../../utils/dateRange";

/* ── helpers ────────────────────────────────────────────────────────────── */
const fmt = (v) =>
    `₹${Number(v || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

const getRemainingAmount = (transfer) => Math.max(
    Number(transfer.remaining_amount ?? (
        Number(transfer.amount || 0)
        - Number(transfer.total_expense || 0)
        - Number(transfer.total_transferred || 0)
        - Number(transfer.total_returned || 0)
    )),
    0,
);

const emptyForm = () => ({
    title: "",
    amount: "",
    paymentMethod: "Cash",
    category: "",
    date: toLocalDateKey(),
    notes: "",
});

const TRANSFER_CSV_COLUMNS = [
    "title", "amount", "category", "payment_method", "date", "notes",
    "source_income_id", "source_income_title",
];

const csvCell = (value) => {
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
    const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return "";
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${Number(match[3])}-${months[Number(match[2]) - 1]}-${match[1].slice(-2)}`;
};

/* ── main component ─────────────────────────────────────────────────────── */
const Transfer = () => {
    const navigate = useNavigate();

    const [transfers, setTransfers] = useState([]);
    const [incomes, setIncomes] = useState([]);
    const [transferCategoryOptions, setTransferCategoryOptions] = useState([]);
    const [selectedIncomeId, setSelectedIncomeId] = useState("");
    const [editingTransferId, setEditingTransferId] = useState(null);
    const [formData, setFormData] = useState(emptyForm());
    const [receiptFile, setReceiptFile] = useState(null);
    const [existingReceipt, setExistingReceipt] = useState(null);
    const fileInputRef = useRef(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");
    const [categoryFilter, setCategoryFilter] = useState("All Transfers");
    const [dateFilter, setDateFilter] = useState("This Month");
    const [customStartDate, setCustomStartDate] = useState("");
    const [customEndDate, setCustomEndDate] = useState("");
    const [viewMode, setViewMode] = useState("table");
    const [currentPage, setCurrentPage] = useState(1);
    const [deletingId, setDeletingId] = useState(null);
    const [returningId, setReturningId] = useState(null);
    const importInputRef = useRef(null);
    const [importing, setImporting] = useState(false);
    const [pageSize, setPageSize] = useState(10);

    /* ── data loaders ─────────────────────────────────────────────────── */
    const loadTransfers = async () => {
        try {
            const res = await api.get("/transfers");
            setTransfers(res.data || []);
        } catch (err) {
            console.error("Fetch Transfers Error:", err);
            toast.error("Failed to load transfers.");
        }
    };

    const loadIncomes = async () => {
        try {
            const res = await api.get("/incomes");
            setIncomes(res.data || []);
        } catch (err) {
            console.error("Fetch Incomes Error:", err);
        }
    };

    const loadCategories = async () => {
        try {
            const res = await api.get("/categories");
            const categories = Array.isArray(res.data) ? res.data : [];
            const transferKeywords = [
                "transfer",
                "transfers",
                "budget transfer",
                "budgettransfer",
                "saving",
                "savings",
                "investment",
                "investments",
            ];

            const filteredTransferCategories = categories
                .filter((category) => {
                    const typeValue = String(category?.catType || category?.type || category?.category_type || "")
                        .trim()
                        .toLowerCase();
                    const nameValue = String(category?.name || "").trim().toLowerCase();

                    return (
                        typeValue === "transfer"
                        || typeValue.includes("transfer")
                        || typeValue.includes("saving")
                        || typeValue.includes("investment")
                        || transferKeywords.some((keyword) => nameValue.includes(keyword))
                    );
                })
                .map((category) => String(category.name).trim())
                .filter(Boolean);

            setTransferCategoryOptions([...new Set(filteredTransferCategories)]);
        } catch (err) {
            console.error("Fetch Transfer Categories Error:", err);
            setTransferCategoryOptions([]);
        }
    };

    const loadAll = async () => {
        setLoading(true);
        await Promise.all([loadTransfers(), loadIncomes(), loadCategories()]);
        setLoading(false);
    };

    useEffect(() => { loadAll(); }, []);

    useEffect(() => {
        setCurrentPage(1);
    }, [searchTerm, categoryFilter, dateFilter, customStartDate, customEndDate]);

    /* ── selected income helpers ──────────────────────────────────────── */
    const selectedIncome = useMemo(
        () => incomes.find((i) => String(i.id) === String(selectedIncomeId)) || null,
        [incomes, selectedIncomeId],
    );
    const availableBalance   = Number(selectedIncome?.remaining_amount ?? selectedIncome?.amount ?? 0);
    const transferAmount     = Number(formData.amount || 0);
    const remainingAfterThis = selectedIncome ? Math.max(availableBalance - transferAmount, 0) : 0;

    /* ── form handlers ────────────────────────────────────────────────── */
    const handleChange = (e) =>
        setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));

    const handleIncomeSelect = (e) => {
        const id = e.target.value;
        setSelectedIncomeId(id);
        setFormData((prev) => ({ ...prev, amount: "" }));
    };

    const closeModal = () => {
        setIsModalOpen(false);
        setSelectedIncomeId("");
        setEditingTransferId(null);
        setExistingReceipt(null);
        setFormData(emptyForm());
        setReceiptFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    const openAddTransfer = () => {
        setEditingTransferId(null);
        setExistingReceipt(null);
        setSelectedIncomeId("");
        setFormData(emptyForm());
        setReceiptFile(null);
        setIsModalOpen(true);
    };

    const openEditTransfer = (transfer) => {
        setEditingTransferId(transfer.id);
        setExistingReceipt(transfer.receipt || null);
        setSelectedIncomeId(transfer.source_income_id ? String(transfer.source_income_id) : "");
        setFormData({
            title: transfer.title || "",
            amount: transfer.amount ?? "",
            category: transfer.category || "",
            paymentMethod: transfer.payment_method || "Cash",
            date: toLocalDateKey(transfer.transfer_date) || toLocalDateKey(),
            notes: transfer.notes || "",
        });
        setReceiptFile(null);
        setIsModalOpen(true);
    };

    const openViewTransfer = (transfer) => navigate(`/admin/more/transfer/${transfer.id}`);

    /* ── submit ───────────────────────────────────────────────────────── */
    const handleSubmit = async (e) => {
        e.preventDefault();
        const numericAmount = Number(formData.amount);

        if (!numericAmount || numericAmount <= 0) {
            toast.error("Transfer amount must be greater than zero.");
            return;
        }

        if (selectedIncome && numericAmount > availableBalance) {
            toast.error(
                `Insufficient income balance. Available: ${fmt(availableBalance)}`,
            );
            return;
        }

        setIsSubmitting(true);
        try {
            const payload = new FormData();
            payload.append("title", formData.title);
            payload.append("amount", numericAmount);
            payload.append("category", formData.category);
            payload.append("paymentMethod", formData.paymentMethod);
            payload.append("date", formData.date);
            payload.append("notes", formData.notes);
            payload.append("sourceIncomeId", selectedIncome ? selectedIncome.id : "");
            if (receiptFile) payload.append("receipt", receiptFile);

            let response;
            if (editingTransferId) {
                response = await api.put(`/transfers/${editingTransferId}`, payload, {
                    headers: { "Content-Type": "multipart/form-data" },
                });
                setTransfers((current) => current.map((item) => item.id === editingTransferId ? response.data.transfer : item));
                toast.success("Transfer updated successfully!");
            } else {
                response = await api.post("/transfers", payload, {
                    headers: { "Content-Type": "multipart/form-data" },
                });
                setTransfers((current) => [response.data.transfer, ...current]);
                toast.success("Transfer saved successfully!");
            }
            closeModal();
            await loadAll();
        } catch (err) {
            toast.error(err.response?.data?.message || "Transfer failed.");
        } finally {
            setIsSubmitting(false);
        }
    };

    /* ── delete ───────────────────────────────────────────────────────── */
    const handleDelete = async (id) => {
        if (!window.confirm("Delete this transfer? Any linked expenses will keep their data."))
            return;
        setDeletingId(id);
        try {
            await api.delete(`/transfers/${id}`);
            toast.success("Transfer deleted.");
            await loadAll();
        } catch (err) {
            toast.error(err.response?.data?.message || "Delete failed.");
        } finally {
            setDeletingId(null);
        }
    };

    const handleReturnRemainingToIncome = async (transfer) => {
        const remainingAmount = getRemainingAmount(transfer);
        if (!transfer.source_income_id || remainingAmount <= 0) return;

        if (!window.confirm(`Move ${fmt(remainingAmount)} from this transfer back to its linked income?`)) return;

        setReturningId(transfer.id);
        try {
            const response = await api.post(`/transfers/${transfer.id}/return-to-income`);
            const returnedAmount = Number(response.data.returned_amount || 0);
            setTransfers((current) => current.map((item) => (
                item.id === transfer.id
                    ? { ...item, ...response.data.transfer, remaining_amount: 0, total_returned: Number(item.total_returned || 0) + returnedAmount }
                    : item
            )));
            setIncomes((current) => current.map((income) => (
                String(income.id) === String(transfer.source_income_id)
                    ? { ...income, remaining_amount: response.data.income_remaining_amount }
                    : income
            )));
            toast.success(response.data.message || `${fmt(returnedAmount)} returned to income.`);
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to return the remaining amount to income.");
        } finally {
            setReturningId(null);
        }
    };

    /* ── filtered list ────────────────────────────────────────────────── */
    const visible = useMemo(() => {
        const dateRange = resolveDateRange(dateFilter, customStartDate, customEndDate);

        return transfers.filter((t) => {
            const hay = `${t.title || ""} ${t.category || ""}`.toLowerCase();
            const matchSearch = hay.includes(searchTerm.toLowerCase());
            const matchFilter = categoryFilter === "All Transfers" || t.category === categoryFilter;
            const matchDate = matchesDateRange(t.transfer_date, dateRange);
            return matchSearch && matchFilter && matchDate;
        });
    }, [transfers, searchTerm, categoryFilter, dateFilter, customStartDate, customEndDate]);

    const exportCsv = () => {
        const rows = [
            TRANSFER_CSV_COLUMNS,
            ...visible.map((transfer) => [
                transfer.title,
                transfer.amount,
                transfer.category,
                transfer.payment_method,
                formatCsvDate(transfer.transfer_date),
                transfer.notes,
                transfer.source_income_id,
                transfer.source_income_title || incomes.find((income) => String(income.id) === String(transfer.source_income_id))?.title,
            ]),
        ];
        const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
        const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = `life-ledger-transfers-${toLocalDateKey()}.csv`;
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

            const rows = parseCsv((await file.text()).replace(/^\uFEFF/, ""));
            if (rows.length < 2) throw new Error("The CSV must include a header and at least one transfer.");

            const headers = rows[0].map((header) => header.trim().toLowerCase().replace(/\s+/g, "_"));
            const headerIndexes = new Map(headers.map((header, index) => [header, index]));
            const findColumn = (...names) => names.find((name) => headerIndexes.has(name));
            const requiredColumns = {
                title: findColumn("title"),
                amount: findColumn("amount", "transfer_amount"),
                category: findColumn("category"),
                date: findColumn("date", "transfer_date"),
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
            const paymentMethods = ["Cash", "Bank Transfer", "UPI", "Card", "Other"];
            const transfersToImport = [];
            const errors = [];

            rows.slice(1).forEach((row, index) => {
                const lineNumber = index + 2;
                const title = getValue(row, "title");
                const amountText = getValue(row, "amount", "transfer_amount");
                const amount = Number(amountText);
                const category = getValue(row, "category");
                const date = normalizeCsvDate(getValue(row, "date", "transfer_date"));
                const paymentMethodInput = getValue(row, "payment_method", "paymentmethod");
                const paymentMethod = paymentMethods.find((method) => method.toLowerCase() === paymentMethodInput.toLowerCase()) || "";
                const sourceIncomeId = getValue(row, "source_income_id", "sourceincomeid");
                const issues = [];

                if (!title) issues.push("title is required");
                if (!Number.isFinite(amount) || amount <= 0) issues.push("amount must be greater than 0");
                if (!category) issues.push("category is required");
                if (!isValidDate(date)) issues.push("date must be a valid YYYY-MM-DD date");
                if (paymentMethodInput && !paymentMethod) issues.push("payment_method is invalid");
                if (sourceIncomeId && !incomes.some((income) => String(income.id) === sourceIncomeId)) {
                    issues.push("source_income_id does not match an income record");
                }

                if (issues.length) {
                    errors.push(`Row ${lineNumber}: ${issues.join(", ")}.`);
                    return;
                }

                transfersToImport.push({
                    title,
                    amount,
                    category,
                    paymentMethod: paymentMethod || "Cash",
                    date,
                    notes: getValue(row, "notes"),
                    sourceIncomeId,
                });
            });

            if (errors.length) {
                throw new Error(`Import cancelled. ${errors.slice(0, 3).join(" ")}${errors.length > 3 ? ` Plus ${errors.length - 3} more invalid row(s).` : ""}`);
            }
            if (!transfersToImport.length) throw new Error("The CSV contains no transfer rows.");
            if (!window.confirm(`Import ${transfersToImport.length} transfer${transfersToImport.length === 1 ? "" : "s"} from ${file.name}?`)) return;

            setImporting(true);
            let imported = 0;
            const failures = [];
            for (let index = 0; index < transfersToImport.length; index += 1) {
                try {
                    await api.post("/transfers", transfersToImport[index]);
                    imported += 1;
                } catch (error) {
                    failures.push(`Row ${index + 2}: ${error.response?.data?.message || "server rejected this transfer"}`);
                }
            }

            if (imported) await loadAll();
            if (failures.length) {
                toast.error(`${imported} imported, ${failures.length} failed. ${failures[0]}`);
            } else {
                toast.success(`${imported} transfer${imported === 1 ? "" : "s"} imported successfully.`);
            }
        } catch (error) {
            toast.error(error.message || "Failed to import transfers.");
        } finally {
            setImporting(false);
        }
    };

    /* ── derived stats ────────────────────────────────────────────────── */
    const totalTransferred = visible.reduce((sum, transfer) => sum + Number(transfer.amount || 0), 0);
    const totalExpense = visible.reduce((sum, transfer) => sum + Number(transfer.total_expense || 0), 0);
    const totalRemaining = visible.reduce(
        (sum, transfer) => sum + getRemainingAmount(transfer),
        0,
    );

    const totalPages = Math.max(1, Math.ceil(visible.length / pageSize));
    const safeCurrentPage = Math.min(currentPage, totalPages);
    const paginatedTransfers = visible.slice(
        (safeCurrentPage - 1) * pageSize,
        safeCurrentPage * pageSize,
    );

    useEffect(() => {
        if (currentPage > totalPages) {
            setCurrentPage(totalPages);
        }
    }, [currentPage, totalPages]);

    /* ── render ───────────────────────────────────────────────────────── */
    return (
        <div className="space-y-6 pb-20">

            {/* ── stat cards ──────────────────────────────────────────── */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                    label="Total Transfers"
                    value={visible.length}
                    caption="Filtered records"
                    badge="Records"
                    color="from-[#0A261B] via-[#0F3A29] to-[#1A5840]"
                    glow="bg-sidebar-gold/25"
                    iconClass="bg-sidebar-gold/20 text-sidebar-gold-soft ring-sidebar-gold-light/35"
                    badgeClass="bg-sidebar-gold/20 text-sidebar-gold-cream ring-sidebar-gold-light/35"
                    icon={<FiSend size={20} />}
                />
                <StatCard
                    label="Amount Transferred"
                    value={fmt(totalTransferred)}
                    caption="Total moved amount"
                    badge="Moved"
                    color="from-[#122D42] via-[#1B4260] to-[#24597E]"
                    glow="bg-sky-300/20"
                    iconClass="bg-white/15 text-sky-100 ring-white/25"
                    badgeClass="bg-sky-300/20 text-sky-100 ring-sky-200/35"
                    icon={<FiDollarSign size={20} />}
                />
                <StatCard
                    label="Total Expense"
                    value={fmt(totalExpense)}
                    caption="Spent from transfers"
                    badge="Spent"
                    color="from-[#4A1421] via-[#6B1C2F] to-[#8C273F]"
                    glow="bg-rose-300/20"
                    iconClass="bg-white/15 text-rose-100 ring-white/25"
                    badgeClass="bg-rose-300/20 text-rose-100 ring-rose-200/35"
                    icon={<FiArrowRight size={20} />}
                />
                <StatCard
                    label="Total Remaining"
                    value={fmt(totalRemaining)}
                    caption="Balance in transfers"
                    badge="Available"
                    color="from-[#0B3938] via-[#11524F] to-[#19706B]"
                    glow="bg-teal-300/20"
                    iconClass="bg-white/15 text-teal-100 ring-white/25"
                    badgeClass="bg-emerald-400/20 text-emerald-100 ring-emerald-300/35"
                    icon={<FiDollarSign size={20} />}
                />
            </div>

            {/* ── toolbar ─────────────────────────────────────────────── */}
            <div className="flex flex-col gap-2.5 rounded-xl border border-slate-200/80 bg-white p-3 sm:p-3.5 xl:flex-row xl:flex-nowrap xl:items-center">
                <input
                    ref={importInputRef}
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={importCsv}
                />

                <div className="relative w-full xl:w-[235px] xl:flex-none">
                    <FiSearch
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                        size={15}
                    />
                    <input
                        type="search"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Search transfers..."
                        aria-label="Search transfers"
                        className="h-10 w-full rounded-xl border border-slate-200/90 bg-slate-50/70 pl-9 pr-3 text-xs font-medium text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-sidebar/40 focus:bg-white focus:ring-2 focus:ring-sidebar/10"
                    />
                </div>

                <div className="flex w-full flex-wrap items-center gap-2 xl:ml-auto xl:w-auto xl:flex-nowrap">
                    <div className="relative min-w-[130px] flex-1 xl:w-[134px] xl:flex-none">
                        <select
                            value={categoryFilter}
                            onChange={(e) => setCategoryFilter(e.target.value)}
                            aria-label="Filter transfers by category"
                            className="h-10 w-full cursor-pointer appearance-none rounded-xl border border-slate-200/90 bg-white pl-3 pr-8 text-xs font-bold text-slate-700 outline-none transition hover:border-sidebar/30 focus:border-sidebar/40 focus:ring-2 focus:ring-sidebar/10"
                        >
                            <option value="All Transfers">All Transfers</option>
                            {transferCategoryOptions.map((option) => (
                                <option key={option} value={option}>{option}</option>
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
                            aria-label="Filter transfers by date"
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
                        title="Import transfers from CSV"
                        className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 text-xs font-bold text-sidebar transition hover:border-sidebar/30 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        <FiUpload size={14} /> {importing ? "Importing..." : "Import"}
                    </button>
                    <button
                        type="button"
                        onClick={exportCsv}
                        title="Export transfers to CSV"
                        className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200/90 bg-white px-3 text-xs font-bold text-slate-700 transition hover:border-sidebar/30 hover:bg-emerald-50/50 hover:text-sidebar"
                    >
                        <FiDownload size={14} /> Export
                    </button>

                    <button
                        type="button"
                        onClick={openAddTransfer}
                        className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-sidebar px-3.5 text-xs font-bold text-sidebar-gold-cream transition hover:bg-[#0f3526] active:scale-[0.98] sm:w-auto"
                    >
                        <FiPlus size={15} /> Add Transfer
                    </button>
                </div>
            </div>

            {dateFilter === "Custom Date Range" && (
                <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200/80 bg-white p-3">
                    <label className="flex min-w-[180px] flex-1 items-center gap-2 text-xs font-semibold text-slate-500 sm:flex-none">
                        <span>From</span>
                        <input
                            type="date"
                            value={customStartDate}
                            onChange={(event) => setCustomStartDate(event.target.value)}
                            aria-label="Transfer start date"
                            className="h-9 min-w-0 flex-1 rounded-xl border border-slate-200/90 bg-slate-50/70 px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-sidebar/40 focus:bg-white focus:ring-2 focus:ring-sidebar/10"
                        />
                    </label>
                    <label className="flex min-w-[180px] flex-1 items-center gap-2 text-xs font-semibold text-slate-500 sm:flex-none">
                        <span>To</span>
                        <input
                            type="date"
                            value={customEndDate}
                            onChange={(event) => setCustomEndDate(event.target.value)}
                            aria-label="Transfer end date"
                            className="h-9 min-w-0 flex-1 rounded-xl border border-slate-200/90 bg-slate-50/70 px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-sidebar/40 focus:bg-white focus:ring-2 focus:ring-sidebar/10"
                        />
                    </label>
                </div>
            )}

            {/* ── table / grid ────────────────────────────────────────── */}
            <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
                {loading ? (
                    <p className="p-8 text-center text-sm font-semibold text-slate-400">Loading transfers…</p>
                ) : viewMode === "table" ? (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="whitespace-nowrap border-b border-sidebar-gold/25 bg-sidebar text-xs uppercase tracking-wider text-sidebar-gold-dot">
                                <tr>
                                    <th className="rounded-tl-xl px-4 py-4">S No</th>
                                    <th className="px-4 py-4">Title</th>
                                    <th className="px-4 py-4">Category</th>
                                    <th className="px-4 py-4 text-right">Transfer Amt</th>
                                    <th className="px-4 py-4 text-right">Total Expense</th>
                                    <th className="px-4 py-4 text-right">Remaining</th>
                                    <th className="px-4 py-4">Payment</th>
                                    <th className="px-4 py-4">Date</th>
                                    <th className="rounded-tr-xl px-4 py-4 text-center">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {paginatedTransfers.length === 0 && (
                                    <tr>
                                        <td colSpan={9} className="py-10 text-center text-sm text-slate-400">
                                            No transfer records found.
                                        </td>
                                    </tr>
                                )}
                                {paginatedTransfers.map((t, index) => {
                                    const trAmt  = Number(t.amount || 0);
                                    const expAmt = Number(t.total_expense || 0);
                                    const remAmt = getRemainingAmount(t);
                                    return (
                                        <tr key={t.id} className="text-slate-700 hover:bg-purple-50/40">
                                            <td className="px-4 py-4 font-bold text-slate-500">{(safeCurrentPage - 1) * pageSize + index + 1}</td>
                                            <td className="px-6 py-4 font-bold">{t.title}</td>
                                            <td className="px-6 py-4 text-slate-500">{t.category || "—"}</td>
                                            <td className="px-5 py-4 text-right font-bold text-slate-800">{fmt(trAmt)}</td>
                                            <td className="px-5 py-4 text-right font-bold text-red-500">{fmt(expAmt)}</td>
                                            <td className="px-5 py-4 text-right font-black text-[#00897b]">{fmt(remAmt)}</td>
                                            <td className="px-6 py-4 text-slate-500">{t.payment_method || "—"}</td>
                                            <td className="px-6 py-4 text-slate-500">
                                                {t.transfer_date ? String(t.transfer_date).split("T")[0] : "—"}
                                            </td>
                                            <td className="whitespace-nowrap px-4 py-4 text-center">
                                                <div className="flex flex-nowrap items-center justify-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => openViewTransfer(t)}
                                                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 transition-all hover:bg-blue-500 hover:text-white"
                                                        title="View transfer"
                                                    >
                                                        <FiEye size={14} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleReturnRemainingToIncome(t)}
                                                        disabled={!t.source_income_id || remAmt <= 0 || returningId === t.id}
                                                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-800 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-40"
                                                        title={!t.source_income_id ? "This transfer has no linked income" : remAmt <= 0 ? "No remaining amount to return" : "Move remaining amount to linked income"}
                                                    >
                                                        <FiRefreshCw size={12} className={returningId === t.id ? "animate-spin" : ""} />
                                                        
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => openEditTransfer(t)}
                                                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600 transition-all hover:bg-violet-500 hover:text-white"
                                                        title="Edit transfer"
                                                    >
                                                        <FiEdit2 size={14} />
                                                    </button>
                                                    <button
                                                        onClick={() => handleDelete(t.id)}
                                                        disabled={deletingId === t.id}
                                                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-400 transition-all hover:bg-red-500 hover:text-white disabled:opacity-40"
                                                        title="Delete transfer"
                                                    >
                                                        <FiTrash2 size={14} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    /* ── grid view ──────────────────────────────────── */
                    <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2 xl:grid-cols-3">
                        {paginatedTransfers.length === 0 && (
                            <p className="col-span-full py-10 text-center text-sm text-slate-400">
                                No transfer records found.
                            </p>
                        )}
                        {paginatedTransfers.map((t, index) => {
                            const trAmt  = Number(t.amount || 0);
                            const expAmt = Number(t.total_expense || 0);
                                            const remAmt = getRemainingAmount(t);
                            const pct    = trAmt > 0 ? Math.min((expAmt / trAmt) * 100, 100) : 0;
                            return (
                                <div key={t.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                                    <div className="mb-2 flex items-center justify-between text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
                                        <span>S No {(safeCurrentPage - 1) * pageSize + index + 1}</span>
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={() => openViewTransfer(t)}
                                                className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-600 transition-all hover:bg-blue-500 hover:text-white"
                                                title="View transfer"
                                            >
                                                <FiEye size={12} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => openEditTransfer(t)}
                                                className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-50 text-violet-600 transition-all hover:bg-violet-500 hover:text-white"
                                                title="Edit transfer"
                                            >
                                                <FiEdit2 size={12} />
                                            </button>
                                            <button
                                                onClick={() => handleDelete(t.id)}
                                                disabled={deletingId === t.id}
                                                className="flex h-7 w-7 items-center justify-center rounded-lg bg-red-50 text-red-400 transition-all hover:bg-red-500 hover:text-white disabled:opacity-40 shrink-0"
                                                title="Delete transfer"
                                            >
                                                <FiTrash2 size={12} />
                                            </button>
                                        </div>
                                    </div>

                                    <div className="flex items-start justify-between gap-2 mb-3">
                                        <div>
                                            <p className="font-black text-slate-800">{t.title}</p>
                                            <p className="text-xs text-slate-400 mt-0.5">{t.category || "—"} · {t.transfer_date ? String(t.transfer_date).split("T")[0] : "—"}</p>
                                        </div>
                                    </div>

                                    <div className="w-full h-2 rounded-full bg-slate-100 mb-3">
                                        <div
                                            className="h-2 rounded-full bg-red-400 transition-all"
                                            style={{ width: `${pct}%` }}
                                        />
                                    </div>

                                    <div className="grid grid-cols-3 gap-2 text-center text-xs">
                                        <div className="rounded-lg bg-slate-50 p-2">
                                            <p className="text-slate-400 font-medium mb-1">Transfer</p>
                                            <p className="font-black text-slate-800">{fmt(trAmt)}</p>
                                        </div>
                                        <div className="rounded-lg bg-red-50 p-2">
                                            <p className="text-red-400 font-medium mb-1">Expense</p>
                                            <p className="font-black text-red-500">{fmt(expAmt)}</p>
                                        </div>
                                        <div className="rounded-lg bg-emerald-50 p-2">
                                            <p className="text-emerald-600 font-medium mb-1">Remaining</p>
                                            <p className="font-black text-[#00897b]">{fmt(remAmt)}</p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => handleReturnRemainingToIncome(t)}
                                        disabled={!t.source_income_id || remAmt <= 0 || returningId === t.id}
                                        className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-40"
                                        title={!t.source_income_id ? "This transfer has no linked income" : remAmt <= 0 ? "No remaining amount to return" : "Move remaining amount to linked income"}
                                    >
                                        <FiRefreshCw size={13} className={returningId === t.id ? "animate-spin" : ""} />
                                        {returningId === t.id ? "Moving..." : "Move to Income"}
                                    </button>
                                    {t.receipt && (
                                        <a
                                            href={`${(import.meta.env.VITE_BACKEND_URL || "http://localhost:5000").replace(/\/$/, "")}${t.receipt}`}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="mt-2 flex items-center gap-2 rounded-lg border border-purple-100 bg-purple-50 px-3 py-2 text-xs font-bold text-purple-700 hover:bg-purple-100 transition-all"
                                        >
                                            <FiPaperclip size={13} />
                                            View Receipt
                                            <FiEye size={12} className="ml-auto" />
                                        </a>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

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
                        {visible.length === 1 ? "transfer" : "transfers"}
                    </p>

                    <div className="flex flex-wrap items-center gap-3">
                        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500">
                            <span>Per page</span>
                            <select
                                value={pageSize}
                                aria-label="Transfers per page"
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

            {/* ── ADD TRANSFER MODAL ───────────────────────────────────── */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
                    <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-[2rem] bg-white shadow-2xl">
                        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-sidebar-gold/25 bg-sidebar px-6 py-5 text-white sm:px-8 sm:py-6">
                            <div>
                                <h2 className="text-2xl font-black tracking-tight text-white">{editingTransferId ? "Edit Transfer" : "Add New Transfer"}</h2>
                                <p className="mt-1 text-[10px] font-black uppercase tracking-[0.2em] text-sidebar-gold-soft">Finance Management</p>
                            </div>
                            <button type="button" onClick={closeModal} aria-label="Close transfer modal"
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white/85 transition-all hover:bg-white/20 hover:text-white"
                            ><FiX size={18} /></button>
                        </div>

                        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto space-y-5 px-6 py-6">

                       <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                         {/* income source */}
                                <label className="sm:col-span-2 mb-3">
                                    <span className="mb-2 block text-sm font-bold text-slate-700">Select Existing Income Record</span>
                                    <select
                                        value={selectedIncomeId} onChange={handleIncomeSelect}
                                        className="w-full rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:border-purple-500"
                                    >
                                        <option value="">Choose an income record (optional)</option>
                                        {incomes.map((inc) => (
                                            <option key={inc.id} value={inc.id}>
                                                {inc.title} — {fmt(inc.remaining_amount ?? inc.amount ?? 0)} available
                                            </option>
                                        ))}
                                    </select>
                                </label>
                       </div>

                            {/* balance summary */}
                            <div className="grid grid-cols-3 gap-3">
                                <SummaryBox label="Available Income" value={selectedIncome ? fmt(availableBalance) : "—"} />
                                <SummaryBox label="Transfer Amount"  value={fmt(transferAmount)} accent="text-purple-800" />
                                <SummaryBox label="Remaining Income" value={selectedIncome ? fmt(remainingAfterThis) : "—"} accent="text-emerald-700" />
                            </div>

                            {/* title */}
                            <label className="block">
                                <span className="mb-2 block text-sm font-bold text-slate-700">Transfer Title *</span>
                                <input
                                    type="text" name="title" required
                                    value={formData.title} onChange={handleChange}
                                    placeholder="e.g. Monthly savings"
                                    className="w-full rounded-lg border border-slate-200 px-4 py-3 outline-none focus:border-purple-500"
                                />
                            </label>

                            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                                {/* amount */}
                                <label>
                                    <span className="mb-2 block text-sm font-bold text-slate-700">Transfer Amount ₹ *</span>
                                    <span className="relative block">
                                        <FiDollarSign className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                        <input
                                            type="number" name="amount" required min="0.01" step="0.01"
                                            value={formData.amount} onChange={handleChange}
                                            placeholder="0.00"
                                            className="w-full rounded-lg border border-slate-200 py-3 pl-10 pr-4 outline-none focus:border-purple-500"
                                        />
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => { closeModal(); navigate("/admin/more/income", { state: { openAddIncome: true } }); }}
                                        className="mt-1 text-sm font-bold text-purple-700 hover:text-purple-900"
                                    >
                                        + Add Income Instead
                                    </button>
                                </label>

                                {/* payment method */}
                                <label>
                                    <span className="mb-2 block text-sm font-bold text-slate-700">Payment Method *</span>
                                    <select
                                        name="paymentMethod" required
                                        value={formData.paymentMethod} onChange={handleChange}
                                        className="w-full rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:border-purple-500"
                                    >
                                        <option>Cash</option>
                                        <option>Bank Transfer</option>
                                        <option>UPI</option>
                                        <option>Card</option>
                                        <option>Other</option>
                                    </select>
                                </label>

                                

                                {/* category */}
                                <label>
                                    <span className="mb-2 block text-sm font-bold text-slate-700">Category *</span>
                                    <select
                                        name="category" required
                                        value={formData.category} onChange={handleChange}
                                        className="w-full rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:border-purple-500"
                                    >
                                        <option value="">{transferCategoryOptions.length ? "Select category" : "No transfer categories available"}</option>
                                        {transferCategoryOptions.map((option) => (
                                            <option key={option} value={option}>{option}</option>
                                        ))}
                                    </select>
                                </label>

                                {/* date */}
                                <label>
                                    <span className="mb-2 block text-sm font-bold text-slate-700">Date *</span>
                                    <input
                                        type="date" name="date" required
                                        value={formData.date} onChange={handleChange}
                                        className="w-full rounded-lg border border-slate-200 px-4 py-3 outline-none focus:border-purple-500"
                                    />
                                </label>
                            </div>

                            {/* notes */}
                            <label className="block">
                                <span className="mb-2 block text-sm font-bold text-slate-700">Notes</span>
                                <textarea
                                    name="notes" rows={3}
                                    value={formData.notes} onChange={handleChange}
                                    placeholder="Add any notes here…"
                                    className="w-full resize-none rounded-lg border border-slate-200 px-4 py-3 outline-none focus:border-purple-500"
                                />
                            </label>

                            {/* ── Receipt Upload ──────────────────────────── */}
                            <div>
                                <span className="mb-2 block text-sm font-bold text-slate-700">
                                    Upload Receipt <small className="font-normal text-slate-400">(Optional — JPG, PNG, PDF · max 10 MB)</small>
                                </span>

                                {/* ── Existing receipt preview (edit mode only) ── */}
                                {existingReceipt && !receiptFile && (
                                    <div className="mb-3 flex items-start gap-3 rounded-xl border border-purple-200 bg-purple-50 p-3">
                                        <div className="shrink-0">
                                            {/\.(jpg|jpeg|png|gif|webp|svg)$/i.test(existingReceipt) ? (
                                                <a
                                                    href={`${(import.meta.env.VITE_BACKEND_URL || "http://localhost:5000").replace(/\/$/, "")}${existingReceipt}`}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                >
                                                    <img
                                                        src={`${(import.meta.env.VITE_BACKEND_URL || "http://localhost:5000").replace(/\/$/, "")}${existingReceipt}`}
                                                        alt="Current receipt"
                                                        className="h-20 w-20 rounded-lg border border-purple-200 object-cover shadow-sm hover:opacity-90 transition-opacity"
                                                    />
                                                </a>
                                            ) : (
                                                <a
                                                    href={`${(import.meta.env.VITE_BACKEND_URL || "http://localhost:5000").replace(/\/$/, "")}${existingReceipt}`}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="flex h-20 w-20 items-center justify-center rounded-lg border border-purple-200 bg-white text-purple-600 shadow-sm hover:bg-purple-100 transition-colors"
                                                >
                                                    <FiPaperclip size={24} />
                                                </a>
                                            )}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-[11px] font-black uppercase tracking-widest text-purple-600">Current Receipt</p>
                                            <a
                                                href={`${(import.meta.env.VITE_BACKEND_URL || "http://localhost:5000").replace(/\/$/, "")}${existingReceipt}`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="mt-1 block truncate text-xs font-semibold text-slate-600 hover:text-purple-700 hover:underline"
                                            >
                                                {existingReceipt.split("/").pop()}
                                            </a>
                                            <p className="mt-1 text-[10px] text-slate-400">Upload a new file below to replace it</p>
                                        </div>
                                    </div>
                                )}

                                {/* ── File picker ── */}
                                <label
                                    className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed px-4 py-4 transition-all ${
                                        receiptFile
                                            ? "border-purple-400 bg-purple-50"
                                            : "border-slate-200 bg-slate-50 hover:border-purple-300 hover:bg-purple-50/40"
                                    }`}
                                >
                                    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${receiptFile ? "bg-purple-600" : "bg-slate-200"}`}>
                                        <FiUpload size={18} className={receiptFile ? "text-white" : "text-slate-500"} />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        {receiptFile ? (
                                            <>
                                                <p className="text-sm font-bold text-purple-700 truncate">{receiptFile.name}</p>
                                                <p className="text-xs text-slate-400">{(receiptFile.size / 1024).toFixed(1)} KB</p>
                                            </>
                                        ) : (
                                            <>
                                                <p className="text-sm font-semibold text-slate-600">Click to browse or drag &amp; drop</p>
                                                <p className="text-xs text-slate-400">Supports: JPG, PNG, WEBP, PDF</p>
                                            </>
                                        )}
                                    </div>
                                    {receiptFile && (
                                        <button
                                            type="button"
                                            onClick={(ev) => { ev.preventDefault(); setReceiptFile(null); if (fileInputRef.current) fileInputRef.current.value = ""; }}
                                            className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-500"
                                        >
                                            <FiX size={16} />
                                        </button>
                                    )}
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        accept="image/*,.pdf"
                                        className="hidden"
                                        onChange={(ev) => setReceiptFile(ev.target.files?.[0] || null)}
                                    />
                                </label>
                            </div>

                            {/* actions */}
                            <div className="-mx-6 -mb-6 flex justify-end gap-3 border-t border-slate-200/80 bg-slate-50/80 px-6 py-4">
                                <button type="button" onClick={closeModal}
                                    className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50"
                                >Cancel</button>
                                <button type="submit" disabled={isSubmitting}
                                    className="rounded-xl bg-sidebar px-5 py-2.5 text-sm font-bold text-sidebar-gold-cream shadow-md shadow-sidebar/20 transition hover:bg-[#0f3526] disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                    {isSubmitting ? "Saving…" : "Save Transfer"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

/* ── small sub-components ──────────────────────────────────────────────── */
const StatCard = ({
    label,
    value,
    caption,
    badge,
    color,
    glow = "bg-white/15",
    iconClass = "bg-white/15 text-white ring-white/25",
    badgeClass = "bg-white/15 text-white ring-white/25",
    icon,
}) => (
    <div
        className={`group relative isolate flex min-h-[172px] min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br ${color} p-6 text-white shadow-[0_14px_32px_-16px_rgba(10,38,27,0.45)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_22px_40px_-16px_rgba(10,38,27,0.55)]`}
    >
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sidebar-gold-light/55 to-transparent" />
        <div aria-hidden="true" className={`pointer-events-none absolute -right-10 -top-10 -z-10 h-36 w-36 rounded-full blur-2xl ${glow}`} />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-10 -right-8 -z-10 h-32 w-32 rounded-full border border-white/[0.08]" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-16 -right-14 -z-10 h-44 w-44 rounded-full border border-white/[0.05]" />

        <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
                <p className="truncate text-[11px] font-bold uppercase tracking-[0.14em] text-white/75">
                    {label}
                </p>
                <h2 className="mt-3 break-words text-[30px] font-extrabold leading-none tracking-tight text-white tabular-nums sm:text-[32px]">
                    {value}
                </h2>
            </div>
            <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ring-1 backdrop-blur-sm transition-transform duration-300 group-hover:scale-110 ${iconClass}`}>
                {icon}
            </div>
        </div>

        <div className="mt-6 flex items-center gap-2 border-t border-white/12 pt-3.5">
            <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 backdrop-blur-sm ${badgeClass}`}>
                {badge}
            </span>
            <span className="truncate text-[11px] font-medium text-white/65">
                {caption}
            </span>
        </div>
    </div>
);

const SummaryBox = ({ label, value, accent = "text-slate-800" }) => (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">{label}</p>
        <p className={`mt-2 text-lg font-black ${accent}`}>{value}</p>
    </div>
);

export default Transfer;
