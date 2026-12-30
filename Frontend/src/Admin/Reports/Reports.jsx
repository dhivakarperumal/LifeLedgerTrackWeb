import React, { useState, useEffect, useMemo } from "react";
import { jsPDF } from "jspdf";
import api from "../../api";
import { toast } from "react-hot-toast";
import {
    FiBarChart2, FiSearch, FiFilter, FiDownload,
    FiTrendingDown, FiSend, FiRepeat, FiCalendar,
    FiTag, FiCreditCard, FiRefreshCw, FiX, FiList, FiGrid,
    FiChevronDown, FiChevronLeft, FiChevronRight, FiCheckCircle, FiAlertCircle,
} from "react-icons/fi";
import { FaRupeeSign } from "react-icons/fa";
import { formatDateOnly, toLocalDateKey } from "../../utils/date";

/* ── helpers ──────────────────────────────────────────────────────────────── */
const fmt = (n) =>
    Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const fmtDate = (d) => {
    if (!d) return "—";
    return formatDateOnly(d, "en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

const getPaginationItems = (currentPage, totalPages) => {
    const pages = Array.from(
        new Set([1, totalPages, currentPage - 1, currentPage, currentPage + 1]
            .filter((page) => page >= 1 && page <= totalPages))
    ).sort((a, b) => a - b);

    return pages.flatMap((page, index) => {
        const previousPage = pages[index - 1];
        if (previousPage && page - previousPage > 1) {
            return [`ellipsis-${previousPage}-${page}`, page];
        }
        return [page];
    });
};

const buildReportPdf = ({ visible, stats, reportType, datePreset, dateFrom, dateTo, categoryFilter, paymentFilter, searchTerm }) => {
    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 30;
    const tableWidth = pageWidth - margin * 2;
    const bottomLimit = pageHeight - 42;
    const rowLineHeight = 9;
    const colors = {
        purple: [36, 0, 70],
        violet: [123, 44, 191],
        pale: [247, 245, 251],
        border: [225, 222, 232],
        text: [40, 35, 48],
        muted: [108, 101, 116],
        headerText: [255, 255, 255],
    };
    const columns = [
        { label: "#", ratio: 0.035 },
        { label: "Date", ratio: 0.08 },
        { label: "Type", ratio: 0.065 },
        { label: "Title", ratio: 0.14 },
        { label: "Category", ratio: 0.085 },
        { label: "Amount", ratio: 0.09 },
        { label: "Payment", ratio: 0.09 },
        { label: "Recurring / Balance", ratio: 0.105 },
        { label: "Location / Route", ratio: 0.12 },
        { label: "Notes", ratio: 0.19 },
    ].map((column) => ({ ...column, width: tableWidth * column.ratio }));
    const rangeLabel = datePreset === "Custom Range"
        ? `${dateFrom || "Start"} to ${dateTo || "Today"}`
        : datePreset;
    const typeLabel = reportType === "all" ? "Expenses and transfers" : `${reportType}s`;
    const filename = `life-ledger-${reportType}-report-${toLocalDateKey()}.pdf`;
    let pageNumber = 0;
    let y = 0;

    const drawTableHeader = () => {
        const headerHeight = 22;
        doc.setFillColor(...colors.purple);
        doc.roundedRect(margin, y, tableWidth, headerHeight, 4, 4, "F");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(7.5);
        doc.setTextColor(...colors.headerText);
        let x = margin;
        columns.forEach((column) => {
            const text = doc.splitTextToSize(column.label, column.width - 8);
            doc.text(text, x + 4, y + 14);
            x += column.width;
        });
        y += headerHeight;
    };

    const addPage = (firstPage = false) => {
        if (pageNumber > 0) doc.addPage();
        pageNumber += 1;
        doc.setFillColor(255, 255, 255);
        doc.rect(0, 0, pageWidth, pageHeight, "F");
        doc.setFillColor(...colors.purple);
        doc.rect(0, 0, pageWidth, 62, "F");
        doc.setFont("helvetica", "bold");
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(20);
        doc.text("Life Ledger", margin, 28);
        doc.setFontSize(13);
        doc.text("Expense & Transfer Report", margin, 48);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.text(`Generated ${fmtDate(new Date())}`, pageWidth - margin, 25, { align: "right" });
        doc.text(`Period: ${rangeLabel}  |  Included: ${typeLabel}`, pageWidth - margin, 42, { align: "right" });

        if (firstPage) {
            const cardGap = 10;
            const cardWidth = (tableWidth - cardGap * 3) / 4;
            const cards = [
                { label: "TRANSACTIONS", value: String(stats.totalRecords), detail: `${stats.expCount} expenses  |  ${stats.trfCount} transfers` },
                { label: "TOTAL EXPENSES", value: `INR ${fmt(stats.totalExpense)}`, detail: `${stats.recurring} recurring` },
                { label: "TOTAL TRANSFERS", value: `INR ${fmt(stats.totalTransfer)}`, detail: "Transferred in selected results" },
                { label: "REMAINING TRANSFER BALANCE", value: `INR ${fmt(stats.totalRemaining)}`, detail: "Across selected transfers" },
            ];
            cards.forEach((card, index) => {
                const x = margin + index * (cardWidth + cardGap);
                doc.setFillColor(...colors.pale);
                doc.setDrawColor(...colors.border);
                doc.roundedRect(x, 74, cardWidth, 50, 6, 6, "FD");
                doc.setFont("helvetica", "bold");
                doc.setFontSize(7);
                doc.setTextColor(...colors.muted);
                doc.text(card.label, x + 9, 87);
                doc.setFontSize(11);
                doc.setTextColor(...colors.text);
                const valueLines = doc.splitTextToSize(card.value, cardWidth - 18);
                doc.text(valueLines[0], x + 9, 101);
                doc.setFont("helvetica", "normal");
                doc.setFontSize(7);
                doc.setTextColor(...colors.muted);
                doc.text(doc.splitTextToSize(card.detail, cardWidth - 18)[0] || "", x + 9, 115);
            });
            const activeFilters = [
                categoryFilter !== "All" ? `Category: ${categoryFilter}` : "",
                paymentFilter !== "All" ? `Payment: ${paymentFilter}` : "",
                searchTerm ? `Search: ${searchTerm}` : "",
            ].filter(Boolean);
            doc.setFont("helvetica", "normal");
            doc.setFontSize(8);
            doc.setTextColor(...colors.muted);
            const filterLines = doc.splitTextToSize(
                `Filters: ${activeFilters.length ? activeFilters.join("  |  ") : "None"}`,
                tableWidth
            );
            doc.text(filterLines, margin, 141);
            y = 141 + filterLines.length * 9 + 5;
        } else {
            y = 78;
        }
        drawTableHeader();
    };

    addPage(true);
    visible.forEach((record, index) => {
        const isExpense = record._type === "expense";
        const amount = isExpense ? record.expense_amount : record.amount;
        const time = isExpense ? record.expense_time : "";
        const details = isExpense
            ? [
                time ? `Time: ${String(time).slice(0, 5)}` : "",
                record.location ? `Location: ${record.location}` : "",
                record.from ? `From: ${record.from}` : "",
                record.to ? `To: ${record.to}` : "",
            ].filter(Boolean).join("\n")
            : [
                record.transfer_from ? `From: ${record.transfer_from}` : "",
                record.transfer_to ? `To: ${record.transfer_to}` : "",
            ].filter(Boolean).join("\n");
        const values = [
            String(index + 1),
            fmtDate(record._date),
            isExpense ? "Expense" : "Transfer",
            record.title || "—",
            record.category || "—",
            `INR ${fmt(amount)}`,
            record.payment_method || record.paymentMethod || "—",
            isExpense ? `Recurring: ${record.recurring || "No"}` : `Remaining: INR ${fmt(record.remaining_amount)}`,
            details || "—",
            record.notes || "—",
        ];
        const wrapped = values.map((value, columnIndex) => doc.splitTextToSize(
            String(value).replace(/\r/g, ""),
            columns[columnIndex].width - 10
        ));
        const maxLines = Math.max(1, ...wrapped.map((lines) => lines.length));
        let lineOffset = 0;
        while (lineOffset < maxLines) {
            let capacity = Math.floor((bottomLimit - y - 8) / rowLineHeight);
            if (capacity < 1) {
                addPage();
                capacity = Math.floor((bottomLimit - y - 8) / rowLineHeight);
            }
            const linesInSegment = Math.min(capacity, maxLines - lineOffset);
            const rowHeight = linesInSegment * rowLineHeight + 8;
            doc.setFillColor(...(index % 2 === 0 ? [250, 249, 252] : [255, 255, 255]));
            doc.rect(margin, y, tableWidth, rowHeight, "F");
            doc.setDrawColor(...colors.border);
            doc.setLineWidth(0.35);
            doc.line(margin, y + rowHeight, margin + tableWidth, y + rowHeight);
            doc.setFont("helvetica", "normal");
            doc.setFontSize(7.3);
            doc.setTextColor(...colors.text);
            let x = margin;
            wrapped.forEach((lines, columnIndex) => {
                const segment = lines.slice(lineOffset, lineOffset + linesInSegment);
                if (segment.length) doc.text(segment, x + 5, y + 12);
                x += columns[columnIndex].width;
            });
            y += rowHeight;
            lineOffset += linesInSegment;
            if (lineOffset < maxLines) addPage();
        }
    });

    const totalLine = `Total: ${stats.totalRecords} records  |  Expenses: INR ${fmt(stats.totalExpense)}  |  Transfers: INR ${fmt(stats.totalTransfer)}  |  Remaining: INR ${fmt(stats.totalRemaining)}`;
    if (y + 28 > bottomLimit) addPage();
    doc.setFillColor(...colors.pale);
    doc.roundedRect(margin, y + 5, tableWidth, 22, 4, 4, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...colors.purple);
    doc.text(totalLine, margin + 8, y + 20);

    const totalPages = doc.getNumberOfPages();
    for (let page = 1; page <= totalPages; page += 1) {
        doc.setPage(page);
        doc.setDrawColor(...colors.border);
        doc.line(margin, pageHeight - 30, pageWidth - margin, pageHeight - 30);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);
        doc.setTextColor(...colors.muted);
        doc.text("Life Ledger | Financial report", margin, pageHeight - 17);
        doc.text(`Page ${page} of ${totalPages}`, pageWidth - margin, pageHeight - 17, { align: "right" });
    }

    return { blob: doc.output("blob"), fileName: filename };
};

/* ── badge colours ───────────────────────────────────────────────────────── */
const typeColors = {
    expense: "bg-rose-50 text-rose-600 border-rose-200",
    transfer: "bg-blue-50 text-blue-600 border-blue-200",
};

/* ── main component ───────────────────────────────────────────────────────── */
const Reports = () => {
    /* data */
    const [expenses, setExpenses]   = useState([]);
    const [transfers, setTransfers] = useState([]);
    const [loading, setLoading]     = useState(true);

    /* filters */
    const [reportType, setReportType]       = useState("all");   // all | expense | transfer
    const [searchTerm, setSearchTerm]       = useState("");
    const [categoryFilter, setCategoryFilter] = useState("All");
    const [paymentFilter, setPaymentFilter] = useState("All");
    const [datePreset, setDatePreset]       = useState("All");
    const [dateFrom, setDateFrom]           = useState("");
    const [dateTo, setDateTo]               = useState("");
    const [viewMode, setViewMode]           = useState("table"); // table | grid
    const [currentPage, setCurrentPage]     = useState(1);

    /* ── fetch ────────────────────────────────────────────────────────────── */
    const fetchAll = async () => {
        setLoading(true);
        try {
            const [expRes, trfRes] = await Promise.all([
                api.get("/expenses"),
                api.get("/transfers"),
            ]);
            setExpenses(
                (expRes.data || []).map((e) => ({ ...e, _type: "expense", _date: e.expense_date }))
            );
            setTransfers(
                (trfRes.data || []).map((t) => ({ ...t, _type: "transfer", _date: t.transfer_date }))
            );
        } catch (err) {
            console.error(err);
            toast.error("Failed to load report data.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { fetchAll(); }, []);

    /* ── merged & filtered list ───────────────────────────────────────────── */
    const allRecords = useMemo(() => {
        const exp = reportType === "transfer" ? [] : expenses;
        const trf = reportType === "expense"  ? [] : transfers;
        return [...exp, ...trf].sort((a, b) => toLocalDateKey(b._date).localeCompare(toLocalDateKey(a._date)));
    }, [expenses, transfers, reportType]);

    /* unique categories & payment methods */
    const categories = useMemo(() => {
        const set = new Set(allRecords.map((r) => r.category).filter(Boolean));
        return ["All", ...Array.from(set).sort()];
    }, [allRecords]);

    const paymentMethods = useMemo(() => {
        const set = new Set(
            allRecords.map((r) => r.payment_method || r.paymentMethod).filter(Boolean)
        );
        return ["All", ...Array.from(set).sort()];
    }, [allRecords]);

    const getDateRange = (preset, from, to) => {
        const today = new Date();
        const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());

        if (preset === "Custom Range") {
            return {
                from: from || null,
                to: to || null,
            };
        }

        if (preset === "All") {
            return { from: null, to: null };
        }

        if (preset === "Today") {
            return {
                from: startOfToday,
                to: new Date(startOfToday.getTime() + 24 * 60 * 60 * 1000 - 1),
            };
        }

        if (preset === "Yesterday") {
            const start = new Date(startOfToday);
            start.setDate(start.getDate() - 1);
            const end = new Date(start);
            end.setHours(23, 59, 59, 999);
            return { from: start, to: end };
        }

        if (preset === "This Week") {
            const day = startOfToday.getDay();
            const diffToMonday = (day === 0 ? -6 : 1) - day;
            const from = new Date(startOfToday);
            from.setDate(startOfToday.getDate() + diffToMonday);
            const to = new Date(from);
            to.setDate(from.getDate() + 6);
            to.setHours(23, 59, 59, 999);
            return { from, to };
        }

        if (preset === "Last Week") {
            const todayDate = startOfToday.getDate();
            const day = startOfToday.getDay();
            const diffToMonday = (day === 0 ? -6 : 1) - day;
            const currentWeekStart = new Date(startOfToday);
            currentWeekStart.setDate(todayDate + diffToMonday);

            const from = new Date(currentWeekStart);
            from.setDate(currentWeekStart.getDate() - 7);
            const to = new Date(from);
            to.setDate(from.getDate() + 6);
            to.setHours(23, 59, 59, 999);
            return { from, to };
        }

        if (preset === "This Month") {
            const from = new Date(today.getFullYear(), today.getMonth(), 1);
            const to = new Date(today.getFullYear(), today.getMonth() + 1, 0, 23, 59, 59, 999);
            return { from, to };
        }

        if (preset === "Last Month") {
            const from = new Date(today.getFullYear(), today.getMonth() - 1, 1);
            const to = new Date(today.getFullYear(), today.getMonth(), 0, 23, 59, 59, 999);
            return { from, to };
        }

        if (preset === "This Year") {
            const from = new Date(today.getFullYear(), 0, 1);
            const to = new Date(today.getFullYear(), 11, 31, 23, 59, 59, 999);
            return { from, to };
        }

        if (preset === "Last Year") {
            const from = new Date(today.getFullYear() - 1, 0, 1);
            const to = new Date(today.getFullYear() - 1, 11, 31, 23, 59, 59, 999);
            return { from, to };
        }

        return { from: null, to: null };
    };

    const activeDateRange = useMemo(() => getDateRange(datePreset, dateFrom, dateTo), [datePreset, dateFrom, dateTo]);

    const visible = useMemo(() => {
        const q = searchTerm.toLowerCase();
        return allRecords.filter((r) => {
            const payment = r.payment_method || r.paymentMethod || "";
            const amount  = r._type === "expense" ? r.expense_amount : r.amount;

            const matchSearch =
                (r.title  || "").toLowerCase().includes(q) ||
                (r.category || "").toLowerCase().includes(q) ||
                (r.notes  || "").toLowerCase().includes(q) ||
                String(amount || "").includes(q);

            const matchCat     = categoryFilter === "All" || r.category === categoryFilter;
            const matchPayment = paymentFilter  === "All" || payment === paymentFilter;

            const rDate = toLocalDateKey(r._date);
            const rangeStart = activeDateRange.from instanceof Date ? toLocalDateKey(activeDateRange.from) : activeDateRange.from;
            const rangeEnd = activeDateRange.to instanceof Date ? toLocalDateKey(activeDateRange.to) : activeDateRange.to;
            const matchFrom = !rangeStart || (rDate && rDate >= rangeStart);
            const matchTo   = !rangeEnd || (rDate && rDate <= rangeEnd);

            return matchSearch && matchCat && matchPayment && matchFrom && matchTo;
        });
    }, [allRecords, searchTerm, categoryFilter, paymentFilter, activeDateRange]);

    useEffect(() => {
        setCurrentPage(1);
    }, [reportType, searchTerm, categoryFilter, paymentFilter, datePreset, dateFrom, dateTo]);

    const [pageSize, setPageSize] = useState(10);
    const totalPages = Math.max(1, Math.ceil(visible.length / pageSize));
    const safeCurrentPage = Math.min(currentPage, totalPages);
    const paginatedRecords = visible.slice(
        (safeCurrentPage - 1) * pageSize,
        safeCurrentPage * pageSize,
    );

    useEffect(() => {
        if (currentPage > totalPages) {
            setCurrentPage(totalPages);
        }
    }, [currentPage, totalPages]);

    /* ── summary stats (from visible rows) ───────────────────────────────── */
    const stats = useMemo(() => {
        const expRows = visible.filter((r) => r._type === "expense");
        const trfRows = visible.filter((r) => r._type === "transfer");
        return {
            totalRecords:   visible.length,
            totalExpense:   expRows.reduce((s, r) => s + Number(r.expense_amount || 0), 0),
            totalTransfer:  trfRows.reduce((s, r) => s + Number(r.amount        || 0), 0),
            totalRemaining: trfRows.reduce((s, r) => s + Number(r.remaining_amount || 0), 0),
            expCount:       expRows.length,
            trfCount:       trfRows.length,
            recurring:      expRows.filter((r) => r.recurring === "Yes").length,
        };
    }, [visible]);

    /* ── reset filters ────────────────────────────────────────────────────── */
    const resetFilters = () => {
        setSearchTerm("");
        setCategoryFilter("All");
        setPaymentFilter("All");
        setDatePreset("All");
        setDateFrom("");
        setDateTo("");
        setReportType("all");
    };

    const generatePdfBlob = () => buildReportPdf({
        visible,
        stats,
        reportType,
        datePreset,
        dateFrom,
        dateTo,
        categoryFilter,
        paymentFilter,
        searchTerm,
    });

    const exportPDF = () => {
        if (!visible.length) {
            toast.error("No records available to export.");
            return;
        }

        try {
            const { blob, fileName } = generatePdfBlob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = fileName;
            a.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
            toast.success("PDF report downloaded!");
        } catch (error) {
            console.error("PDF report export failed:", error);
            toast.error("Unable to generate the PDF report.");
        }
    };

    const sharePDF = async () => {
        if (!visible.length) {
            toast.error("No records available to share.");
            return;
        }

        try {
            const { blob, fileName } = generatePdfBlob();
            const file = new File([blob], fileName, { type: "application/pdf" });

            if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
                await navigator.share({
                    title: "Life Ledger Report",
                    text: "Generated report from Life Ledger.",
                    files: [file],
                });
                toast.success("Report shared successfully!");
                return;
            }

            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = fileName;
            a.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
            toast.success("Report downloaded. Sharing is not supported in this browser.");
        } catch (error) {
            console.error(error);
            toast.error("Unable to share the PDF right now.");
        }
    };

    /* ── CSV export ───────────────────────────────────────────────────────── */
    const exportCSV = () => {
        const headers = ["#", "Type", "Title", "Category", "Amount (₹)", "Payment Method", "Date", "Notes", "Recurring"];
        const rows = visible.map((r, i) => [
            i + 1,
            r._type === "expense" ? "Expense" : "Transfer",
            `"${(r.title || "").replace(/"/g, '""')}"`,
            r.category || "—",
            r._type === "expense" ? r.expense_amount : r.amount,
            r.payment_method || r.paymentMethod || "—",
            fmtDate(r._date),
            `"${(r.notes || "").replace(/"/g, '""')}"`,
            r._type === "expense" ? (r.recurring || "No") : "—",
        ]);
        const csv = [headers, ...rows].map((row) => row.join(",")).join("\n");
        const blob = new Blob([csv], { type: "text/csv" });
        const url  = URL.createObjectURL(blob);
        const a    = document.createElement("a");
        a.href = url;
        a.download = `life-ledger-report-${toLocalDateKey()}.csv`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success("Report exported!");
    };

    /* ═══════════════════════ RENDER ═══════════════════════════════════════ */
    return (
        <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-700 min-h-screen pb-20">

            {/* ── PAGE HEADER ── */}
            <header className="relative isolate overflow-hidden rounded-3xl border border-sidebar-gold/20 bg-sidebar p-6 text-white shadow-[0_20px_50px_-24px_rgba(10,38,27,0.45)] sm:p-7">
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 -z-10 opacity-[0.06]"
                    style={{
                        backgroundImage: "radial-gradient(rgba(253,230,138,0.9) 1px, transparent 1px)",
                        backgroundSize: "24px 24px",
                    }}
                />
                <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 -z-10 h-60 w-60 rounded-full bg-sidebar-gold/18 blur-3xl" />
                <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 left-12 -z-10 h-52 w-52 rounded-full bg-emerald-500/15 blur-3xl" />
                <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sidebar-gold-light/60 to-transparent" />

                <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex min-w-0 items-start gap-4">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-sidebar-gold-light/25 bg-sidebar-gold/12 text-sidebar-gold-soft shadow-sm backdrop-blur-sm">
                            <FiBarChart2 size={21} />
                        </div>
                        <div className="min-w-0">
                            <span className="mb-2 inline-flex items-center gap-2 rounded-full border border-sidebar-gold-light/30 bg-sidebar-gold/12 px-3 py-1 text-[10px] font-bold uppercase leading-4 tracking-[0.2em] text-sidebar-gold-soft backdrop-blur-sm">
                                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-sidebar-gold-dot shadow-[0_0_8px_rgba(252,211,77,0.9)]" />
                                Life Ledger
                            </span>
                            <h1 className="text-2xl font-bold leading-tight tracking-tight text-white sm:text-3xl">
                                Financial{" "}
                                <span className="bg-gradient-to-r from-sidebar-gold-soft via-sidebar-gold-light to-sidebar-gold bg-clip-text text-transparent">
                                    Reports
                                </span>
                            </h1>
                            <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-white/75 sm:text-sm">
                                Expense &amp; Transfer event history with filters
                            </p>
                        </div>
                    </div>

                    <div className="flex w-full shrink-0 flex-col gap-2.5 sm:flex-row sm:flex-wrap lg:w-auto lg:justify-end">
                        <button
                            type="button"
                            onClick={exportPDF}
                            className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-bold text-white shadow-sm backdrop-blur-sm transition-all hover:border-sidebar-gold-light/45 hover:bg-white/18 active:scale-[0.98] sm:w-auto"
                        >
                            <FiDownload size={15} className="shrink-0" /> Download PDF
                        </button>

                        <button
                            type="button"
                            onClick={sharePDF}
                            className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-bold text-white shadow-sm backdrop-blur-sm transition-all hover:border-sidebar-gold-light/45 hover:bg-white/18 active:scale-[0.98] sm:w-auto"
                        >
                            <FiSend size={15} className="shrink-0" /> Share PDF
                        </button>

                        <button
                            type="button"
                            onClick={exportCSV}
                            className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-sidebar-gold-soft via-sidebar-gold-light to-sidebar-gold px-4 py-2.5 text-sm font-bold text-sidebar shadow-lg shadow-black/20 transition-all hover:brightness-105 active:scale-[0.98] sm:w-auto"
                        >
                            <FiDownload size={15} className="shrink-0" /> Export CSV
                        </button>
                    </div>
                </div>
            </header>

            {/* ── STAT CARDS ── */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {[
                    {
                        label: "Total Records",
                        value: stats.totalRecords,
                        badge: "Records",
                        sub: "Matching report rows",
                        icon: <FiList size={19} />,
                        gradient: "from-[#0A261B] via-[#0F3A29] to-[#1A5840]",
                        glow: "bg-sidebar-gold/25",
                        iconClass: "bg-sidebar-gold/20 text-sidebar-gold-soft ring-sidebar-gold-light/35",
                        badgeClass: "bg-sidebar-gold/20 text-sidebar-gold-cream ring-sidebar-gold-light/35",
                    },
                    {
                        label: "Expenses",
                        value: stats.expCount,
                        badge: "Expenses",
                        sub: "Expense records",
                        icon: <FiTrendingDown size={19} />,
                        gradient: "from-[#4A1421] via-[#6B1C2F] to-[#8C273F]",
                        glow: "bg-rose-300/20",
                        iconClass: "bg-white/15 text-rose-100 ring-white/25",
                        badgeClass: "bg-rose-300/20 text-rose-100 ring-rose-200/35",
                    },
                    {
                        label: "Transfers",
                        value: stats.trfCount,
                        badge: "Transfers",
                        sub: "Transfer records",
                        icon: <FiSend size={19} />,
                        gradient: "from-[#122D42] via-[#1B4260] to-[#24597E]",
                        glow: "bg-sky-300/20",
                        iconClass: "bg-white/15 text-sky-100 ring-white/25",
                        badgeClass: "bg-sky-300/20 text-sky-100 ring-sky-200/35",
                    },
                    {
                        label: "Total Spent",
                        value: `₹${fmt(stats.totalExpense)}`,
                        badge: "Spent",
                        sub: "Expense total",
                        icon: <FaRupeeSign size={18} />,
                        gradient: "from-[#3B2414] via-[#56351E] to-[#744829]",
                        glow: "bg-amber-300/20",
                        iconClass: "bg-white/15 text-amber-100 ring-white/25",
                        badgeClass: "bg-amber-200/20 text-amber-100 ring-amber-200/35",
                    },
                    {
                        label: "Total Transferred",
                        value: `₹${fmt(stats.totalTransfer)}`,
                        badge: "Moved",
                        sub: "Transferred total",
                        icon: <FiRepeat size={19} />,
                        gradient: "from-[#6E4909] via-[#916110] to-[#BD8819]",
                        glow: "bg-amber-200/25",
                        iconClass: "bg-white/15 text-amber-100 ring-white/25",
                        badgeClass: "bg-amber-200/20 text-amber-100 ring-amber-200/35",
                    },
                    {
                        label: "Remaining",
                        value: `₹${fmt(stats.totalRemaining)}`,
                        badge: "Balance",
                        sub: "Remaining transfer balance",
                        icon: <FiCheckCircle size={19} />,
                        gradient: "from-[#0B3938] via-[#11524F] to-[#19706B]",
                        glow: "bg-teal-300/20",
                        iconClass: "bg-white/15 text-teal-100 ring-white/25",
                        badgeClass: "bg-emerald-400/20 text-emerald-100 ring-emerald-300/35",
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
            <div className="rounded-xl border border-slate-200/80 bg-white p-3 sm:p-3.5">
                <div className="flex flex-col gap-2 xl:flex-row xl:flex-nowrap xl:items-center xl:gap-1.5">
                    {/* Search */}
                    <div className="relative w-full xl:min-w-[185px] xl:max-w-[245px] xl:flex-1">
                        <FiSearch
                            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                            size={15}
                        />
                        <input
                            type="search"
                            placeholder="Search reports..."
                            aria-label="Search reports"
                            className="h-10 w-full rounded-xl border border-slate-200/90 bg-slate-50/70 pl-9 pr-3 text-xs font-medium text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-sidebar/40 focus:bg-white focus:ring-2 focus:ring-sidebar/10"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>

                    <div className="flex w-full flex-wrap items-center gap-1.5 xl:ml-auto xl:w-auto xl:flex-nowrap">
                        {/* Report type tabs */}
                        <div className="inline-flex h-10 shrink-0 items-center gap-0.5 rounded-xl border border-slate-200/90 bg-slate-100/80 p-0.5">
                            {[
                                { value: "all", label: "All" },
                                { value: "expense", label: "Expenses" },
                                { value: "transfer", label: "Transfers" },
                            ].map((t) => (
                                <button
                                    key={t.value}
                                    type="button"
                                    aria-pressed={reportType === t.value}
                                    onClick={() => setReportType(t.value)}
                                    className={`h-8 cursor-pointer rounded-lg px-2.5 text-xs font-bold transition ${
                                        reportType === t.value
                                            ? "bg-sidebar text-sidebar-gold-soft"
                                            : "text-slate-500 hover:bg-white/70 hover:text-slate-800"
                                    }`}
                                >
                                    {t.label}
                                </button>
                            ))}
                        </div>

                        <div className="relative min-w-[120px] flex-1 xl:w-[126px] xl:flex-none">
                            <select
                                value={categoryFilter}
                                onChange={(e) => setCategoryFilter(e.target.value)}
                                aria-label="Filter reports by category"
                                className="h-10 w-full cursor-pointer appearance-none rounded-xl border border-slate-200/90 bg-white pl-2.5 pr-6 text-xs font-bold text-slate-700 outline-none transition hover:border-sidebar/30 focus:border-sidebar/40 focus:ring-2 focus:ring-sidebar/10"
                            >
                                {categories.map((c) => (
                                    <option key={c} value={c}>{c === "All" ? "All Categories" : c}</option>
                                ))}
                            </select>
                            <FiChevronDown
                                className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-400"
                                size={13}
                            />
                        </div>

                        <div className="relative min-w-[125px] flex-1 xl:w-[134px] xl:flex-none">
                            <select
                                value={paymentFilter}
                                onChange={(e) => setPaymentFilter(e.target.value)}
                                aria-label="Filter reports by payment method"
                                className="h-10 w-full cursor-pointer appearance-none rounded-xl border border-slate-200/90 bg-white pl-2.5 pr-6 text-xs font-bold text-slate-700 outline-none transition hover:border-sidebar/30 focus:border-sidebar/40 focus:ring-2 focus:ring-sidebar/10"
                            >
                                {paymentMethods.map((m) => (
                                    <option key={m} value={m}>{m === "All" ? "All Payments" : m}</option>
                                ))}
                            </select>
                            <FiChevronDown
                                className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-400"
                                size={13}
                            />
                        </div>

                        <div className="relative min-w-[110px] flex-1 xl:w-[116px] xl:flex-none">
                            <select
                                value={datePreset}
                                onChange={(e) => {
                                    const nextPreset = e.target.value;
                                    setDatePreset(nextPreset);
                                    if (nextPreset !== "Custom Range") {
                                        setDateFrom("");
                                        setDateTo("");
                                    }
                                }}
                                aria-label="Filter reports by date preset"
                                className="h-10 w-full cursor-pointer appearance-none rounded-xl border border-slate-200/90 bg-white pl-2.5 pr-6 text-xs font-bold text-slate-700 outline-none transition hover:border-sidebar/30 focus:border-sidebar/40 focus:ring-2 focus:ring-sidebar/10"
                            >
                                {[
                                    "All",
                                    "Today",
                                    "Yesterday",
                                    "This Week",
                                    "Last Week",
                                    "This Month",
                                    "Last Month",
                                    "This Year",
                                    "Last Year",
                                    "Custom Range",
                                ].map((preset) => (
                                    <option key={preset} value={preset}>{preset}</option>
                                ))}
                            </select>
                            <FiChevronDown
                                className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-400"
                                size={13}
                            />
                        </div>

                        {/* View mode */}
                        <div className="inline-flex h-10 shrink-0 items-center gap-0.5 rounded-xl border border-slate-200/90 bg-slate-100/80 p-0.5">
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
                                <FiGrid size={14} />
                            </button>
                        </div>

                        <span className="hidden whitespace-nowrap px-1.5 text-xs font-semibold text-slate-500 tabular-nums 2xl:inline">
                            <span className="font-bold text-sidebar">{visible.length}</span> records
                        </span>
                    </div>
                </div>

                {(datePreset === "Custom Range" || searchTerm || categoryFilter !== "All" || paymentFilter !== "All" || datePreset !== "All" || dateFrom || dateTo || reportType !== "all") && (
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-2.5">
                        <div className="flex flex-wrap items-center gap-2.5">
                            {datePreset === "Custom Range" && (
                                <>
                                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                                        <span>From</span>
                                        <input
                                            type="date"
                                            value={dateFrom}
                                            onChange={(e) => {
                                                setDateFrom(e.target.value);
                                                setDatePreset("Custom Range");
                                            }}
                                            className="h-9 rounded-xl border border-slate-200/90 bg-slate-50/70 px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-sidebar/40 focus:bg-white focus:ring-2 focus:ring-sidebar/10"
                                        />
                                    </label>
                                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                                        <span>To</span>
                                        <input
                                            type="date"
                                            value={dateTo}
                                            onChange={(e) => {
                                                setDateTo(e.target.value);
                                                setDatePreset("Custom Range");
                                            }}
                                            className="h-9 rounded-xl border border-slate-200/90 bg-slate-50/70 px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-sidebar/40 focus:bg-white focus:ring-2 focus:ring-sidebar/10"
                                        />
                                    </label>
                                </>
                            )}
                            <button
                                type="button"
                                onClick={resetFilters}
                                className="inline-flex h-8 cursor-pointer items-center justify-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-bold text-rose-600 transition hover:bg-rose-100"
                            >
                                <FiX size={13} /> Reset Filters
                            </button>
                        </div>

                        <span className="text-xs font-semibold text-slate-500 tabular-nums">
                            Showing <span className="font-bold text-sidebar">{visible.length}</span> records
                        </span>
                    </div>
                )}
            </div>

            {/* ── CONTENT ── */}
            {loading ? (
                <div className="flex flex-col items-center justify-center py-32 bg-white rounded-2xl border border-gray-100 shadow-sm">
                    <div className="w-10 h-10 border-4 border-[#7b2cbf]/20 border-t-[#7b2cbf] rounded-full animate-spin mb-4" />
                    <p className="text-gray-400 font-bold text-sm">Loading report data...</p>
                </div>
            ) : viewMode === "table" ? (

                /* ═══════════════ TABLE VIEW ═══════════════ */
                <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead>
                                <tr className="border-b border-sidebar-gold/25 bg-sidebar">
                                    {["S No", "Type", "Title", "Category", "Amount", "Payment", "Date", "Recurring / Remaining", "Notes"].map((h, idx, arr) => (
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
                                {paginatedRecords.length === 0 ? (
                                    <tr>
                                        <td colSpan={9} className="px-4 py-16 text-center">
                                            <FiAlertCircle size={40} className="mx-auto text-gray-300 mb-3" />
                                            <p className="text-gray-400 font-bold text-sm">No records found</p>
                                            <p className="text-gray-300 text-xs mt-1">Try adjusting your filters</p>
                                        </td>
                                    </tr>
                                ) : paginatedRecords.map((r, i) => {
                                    const isExp    = r._type === "expense";
                                    const amount   = isExp ? r.expense_amount : r.amount;
                                    const payment  = r.payment_method || r.paymentMethod || "—";

                                    return (
                                        <tr key={`${r._type}-${r.id}`} className="hover:bg-[#240046]/5 transition-colors">
                                            <td className="px-4 py-3.5 text-gray-500 font-medium text-xs">{(safeCurrentPage - 1) * pageSize + i + 1}</td>

                                            {/* Type badge */}
                                            <td className="px-4 py-3.5">
                                                <span className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${typeColors[r._type]}`}>
                                                    {isExp ? "Expense" : "Transfer"}
                                                </span>
                                            </td>

                                            {/* Title */}
                                            <td className="px-4 py-3.5">
                                                <p className="font-bold text-slate-800 max-w-[160px] truncate">{r.title}</p>
                                            </td>

                                            {/* Category */}
                                            <td className="px-4 py-3.5">
                                                {r.category
                                                    ? <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#240046]/10 text-[#7b2cbf] border border-[#7b2cbf]/20">{r.category}</span>
                                                    : <span className="text-gray-300 text-xs">—</span>
                                                }
                                            </td>

                                            {/* Amount */}
                                            <td className="px-4 py-3.5">
                                                <p className={`font-black ${isExp ? "text-rose-600" : "text-blue-600"}`}>
                                                    ₹{fmt(amount)}
                                                </p>
                                            </td>

                                            {/* Payment Method */}
                                            <td className="px-4 py-3.5">
                                                <span className="px-2 py-1 rounded-md text-[11px] font-semibold bg-gray-100 text-gray-600">{payment}</span>
                                            </td>

                                            {/* Date */}
                                            <td className="px-4 py-3.5 text-gray-600 font-medium text-xs whitespace-nowrap">
                                                {fmtDate(r._date)}
                                            </td>

                                            {/* Recurring / Remaining */}
                                            <td className="px-4 py-3.5">
                                                {isExp ? (
                                                    r.recurring === "Yes"
                                                        ? <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-600 border border-emerald-100">Recurring</span>
                                                        : <span className="text-gray-300 text-xs">—</span>
                                                ) : (
                                                    <span className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${Number(r.remaining_amount) > 0 ? "bg-emerald-50 text-emerald-600 border-emerald-100" : "bg-red-50 text-red-500 border-red-100"}`}>
                                                        ₹{fmt(r.remaining_amount)}
                                                    </span>
                                                )}
                                            </td>

                                            {/* Notes */}
                                            <td className="px-4 py-3.5 text-gray-400 text-xs max-w-[160px] truncate">
                                                {r.notes || "—"}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>

                            {/* Totals footer */}
                            <tfoot>
                                <tr className="bg-gradient-to-r from-[#1F0A3C]/5 to-[#3c096c]/5 border-t-2 border-[#1F0A3C]/10">
                                    <td colSpan={4} className="px-4 py-3 text-xs font-bold text-slate-600">
                                        Totals ({visible.length} records)
                                    </td>
                                    <td className="px-4 py-3">
                                        <div className="space-y-0.5">
                                            {stats.expCount > 0 && <p className="text-xs font-black text-rose-600">-₹{fmt(stats.totalExpense)}</p>}
                                            {stats.trfCount > 0 && <p className="text-xs font-black text-blue-600">₹{fmt(stats.totalTransfer)}</p>}
                                        </div>
                                    </td>
                                    <td colSpan={4} />
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                </div>

            ) : visible.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-32 bg-white rounded-2xl border border-gray-100 shadow-sm">
                    <FiAlertCircle size={40} className="text-gray-300 mb-3" />
                    <p className="text-gray-400 font-bold text-sm">No records found</p>
                    <p className="text-gray-300 text-xs mt-1">Try adjusting your filters</p>
                </div>
            ) : (

                /* ═══════════════ GRID VIEW ═══════════════ */
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {paginatedRecords.map((r) => {
                        const isExp   = r._type === "expense";
                        const amount  = isExp ? r.expense_amount : r.amount;
                        const payment = r.payment_method || r.paymentMethod || "—";

                        return (
                            <div
                                key={`${r._type}-${r.id}`}
                                className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 hover:shadow-md transition-all flex flex-col gap-3"
                            >
                                {/* Header */}
                                <div className="flex items-start justify-between gap-2">
                                    <div className="flex-1 min-w-0">
                                        <p className="font-bold text-slate-800 truncate">{r.title}</p>
                                        <p className="text-[11px] text-gray-400 mt-0.5">{fmtDate(r._date)}</p>
                                    </div>
                                    <span className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border shrink-0 ${typeColors[r._type]}`}>
                                        {isExp ? "Expense" : "Transfer"}
                                    </span>
                                </div>

                                {/* Amount */}
                                <div className={`text-2xl font-black ${isExp ? "text-rose-600" : "text-blue-600"}`}>
                                    ₹{fmt(amount)}
                                </div>

                                {/* Tags */}
                                <div className="flex flex-wrap gap-2">
                                    {r.category && (
                                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#240046]/10 text-[#7b2cbf] border border-[#7b2cbf]/20">
                                            {r.category}
                                        </span>
                                    )}
                                    <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-gray-100 text-gray-600">
                                        {payment}
                                    </span>
                                    {isExp && r.recurring === "Yes" && (
                                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-600 border border-emerald-100">
                                            Recurring
                                        </span>
                                    )}
                                </div>

                                {/* Transfer remaining */}
                                {!isExp && (
                                    <div className="flex items-center justify-between border-t border-gray-50 pt-2">
                                        <span className="text-[11px] text-gray-400">Remaining</span>
                                        <span className={`text-sm font-black ${Number(r.remaining_amount) > 0 ? "text-emerald-600" : "text-red-500"}`}>
                                            ₹{fmt(r.remaining_amount)}
                                        </span>
                                    </div>
                                )}

                                {/* Notes */}
                                {r.notes && (
                                    <p className="text-[11px] text-gray-400 border-t border-gray-50 pt-2 line-clamp-2">{r.notes}</p>
                                )}
                            </div>
                        );
                    })}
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
                        {visible.length === 1 ? "record" : "records"}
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
                                        aria-current={safeCurrentPage === item ? "page" : undefined}
                                        className={`flex h-8 min-w-[2rem] cursor-pointer items-center justify-center rounded-lg px-2 text-xs font-bold tabular-nums transition ${
                                            safeCurrentPage === item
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
        </div>
    );
};

export default Reports;
