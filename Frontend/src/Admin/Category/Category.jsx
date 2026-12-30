import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import api from "../../api";
import {
    FiPlus,
    FiEdit2,
    FiTrash2,
    FiX,
    FiImage,
    FiUploadCloud,
    FiSearch,
    FiGrid,
    FiList,
    FiChevronLeft,
    FiChevronRight,
    FiCheckCircle,
    FiAlertCircle,
    FiBox,
    FiLayers,
    FiFilter,
    FiDownload,
    FiUpload,
    FiChevronDown
} from "react-icons/fi";
import imageCompression from "browser-image-compression";
import { toast } from "react-hot-toast";
import { useAuth } from "../../PrivateRouter/AuthContext";

const getCategoryType = (category) =>
    String(category.catType || category.category_type || category.type || "Expensive").trim();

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

const CATEGORY_CSV_COLUMNS = ["catId", "name", "description", "status", "catType", "subcategory"];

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

const Category = () => {
    const { user } = useAuth();
    // ---- Global State ----
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(true);
    const importInputRef = useRef(null);
    const [importing, setImporting] = useState(false);

    useEffect(() => {
        if (user?.user_id) {
            fetchCategories();
        }
    }, [user?.user_id]);

    const fetchCategories = async () => {
        try {
            setLoading(true);
            const response = await api.get("/categories");
            const userCategories = response.data.filter(cat => {
                const currentUserId = user?.user_id;
                return !currentUserId || cat.user_id === currentUserId || cat.user_id === null || cat.user_id === undefined || cat.user_id === "";
            });
            setCategories(userCategories);
        } catch (error) {
            console.error("Failed to fetch categories:", error);
        } finally {
            setLoading(false);
        }
    };

    // ---- View & Pagination State ----
    const [viewMode, setViewMode] = useState("table");
    const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);
    const [searchQuery, setSearchQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState("All");
    const [typeFilter, setTypeFilter] = useState("Expensive");
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(10);

    useEffect(() => {
        const handleResize = () => {
            const mobile = window.innerWidth < 768;
            setIsMobile(mobile);
            if (mobile) {
                setViewMode("grid");
            }
        };

        handleResize();
        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
    }, []);

    const handleViewModeChange = (nextMode) => {
        if (isMobile) {
            setViewMode("grid");
            return;
        }
        setViewMode(nextMode);
    };

    // ---- Modal State ----
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [formData, setFormData] = useState({
        catId: "",
        name: "",
        description: "",
        status: "Active",
        catType: "Expensive",
        subcategory: "",
        images: []
    });

    const [subcategories, setSubcategories] = useState([""]);

    // ---- Derived Data (Search & Pagination) ----
    const filteredCategories = useMemo(() => {
        return categories.filter(cat => {
            const matchesSearch = cat.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                                  cat.catId.toLowerCase().includes(searchQuery.toLowerCase());
            const catStatus = cat.status || 'Active';
            const matchesStatus = statusFilter === 'All' || catStatus === statusFilter;
            const matchesType = typeFilter === "All" || getCategoryType(cat).toLowerCase() === typeFilter.toLowerCase();
            return matchesSearch && matchesStatus && matchesType;
        });
    }, [categories, searchQuery, statusFilter, typeFilter]);

    const totalPages = Math.ceil(filteredCategories.length / itemsPerPage) || 1;
    const currentCategories = filteredCategories.slice(
        (currentPage - 1) * itemsPerPage,
        currentPage * itemsPerPage
    );

    const exportCsv = () => {
        const rows = [
            CATEGORY_CSV_COLUMNS,
            ...filteredCategories.map((category) => [
                category.catId,
                category.name,
                category.description,
                category.status || "Active",
                getCategoryType(category),
                JSON.stringify(Array.isArray(category.subcategory) ? category.subcategory : []),
            ]),
        ];
        const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
        const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = `life-ledger-categories-${new Date().toISOString().slice(0, 10)}.csv`;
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
            if (rows.length < 2) throw new Error("The CSV must include a header and at least one category.");

            const headers = rows[0].map((header) => header.trim().toLowerCase().replace(/\s+/g, "_"));
            const headerIndexes = new Map(headers.map((header, index) => [header, index]));
            const findColumn = (...names) => names.find((name) => headerIndexes.has(name));
            const missingHeaders = ["name"].filter((name) => !findColumn(name));
            if (missingHeaders.length) throw new Error(`Missing required CSV columns: ${missingHeaders.join(", ")}.`);

            const getValue = (row, ...names) => {
                const column = findColumn(...names);
                return column ? String(row[headerIndexes.get(column)] ?? "").trim() : "";
            };
            const categoryTypes = ["Expensive", "Income", "Transfer", "Memories", "Diary", "CalendarEvent"];
            const statuses = ["Active", "Inactive"];
            const categoriesToImport = [];
            const errors = [];

            rows.slice(1).forEach((row, index) => {
                const lineNumber = index + 2;
                const name = getValue(row, "name");
                const catId = getValue(row, "catid", "cat_id");
                const statusInput = getValue(row, "status");
                const typeInput = getValue(row, "cattype", "cat_type", "category_type", "type");
                const status = statuses.find((value) => value.toLowerCase() === statusInput.toLowerCase()) || "";
                const catType = categoryTypes.find((value) => value.toLowerCase() === typeInput.toLowerCase()) || "";
                const subcategoryText = getValue(row, "subcategory", "subcategories");
                let subcategory = [];
                const issues = [];

                if (!name) issues.push("name is required");
                if (statusInput && !status) issues.push("status must be Active or Inactive");
                if (typeInput && !catType) issues.push("catType is not supported");
                if (subcategoryText) {
                    try {
                        const parsed = JSON.parse(subcategoryText);
                        if (!Array.isArray(parsed) || parsed.some((value) => typeof value !== "string")) {
                            issues.push("subcategory must be a JSON array of strings");
                        } else {
                            subcategory = parsed.map((value) => value.trim()).filter(Boolean);
                        }
                    } catch {
                        issues.push("subcategory must be valid JSON, such as [\"Food\",\"Coffee\"]");
                    }
                }

                if (issues.length) {
                    errors.push(`Row ${lineNumber}: ${issues.join(", ")}.`);
                    return;
                }

                categoriesToImport.push({
                    catId,
                    name,
                    description: getValue(row, "description"),
                    status: status || "Active",
                    catType: catType || "Expensive",
                    subcategory,
                });
            });

            if (errors.length) {
                throw new Error(`Import cancelled. ${errors.slice(0, 3).join(" ")}${errors.length > 3 ? ` Plus ${errors.length - 3} more invalid row(s).` : ""}`);
            }
            if (!categoriesToImport.length) throw new Error("The CSV contains no category rows.");
            if (!window.confirm(`Import ${categoriesToImport.length} categor${categoriesToImport.length === 1 ? "y" : "ies"} from ${file.name}? Category images are not included.`)) return;

            setImporting(true);
            let imported = 0;
            const failures = [];
            const createdCategories = [];
            for (let index = 0; index < categoriesToImport.length; index += 1) {
                const category = categoriesToImport[index];
                try {
                    const response = await api.post("/categories", {
                        ...category,
                        images: [],
                        user_id: user?.user_id || null,
                    });
                    imported += 1;
                    createdCategories.push({
                        ...category,
                        images: [],
                        user_id: user?.user_id || null,
                        id: response.data.id,
                        catId: response.data.catId || category.catId,
                    });
                } catch (error) {
                    failures.push(`Row ${index + 2}: ${error.response?.data?.message || "server rejected this category"}`);
                }
            }

            if (createdCategories.length) {
                setCategories((current) => [...createdCategories, ...current]);
                setCurrentPage(1);
            }
            if (failures.length) {
                toast.error(`${imported} imported, ${failures.length} failed. ${failures[0]}`);
            } else {
                toast.success(`${imported} categor${imported === 1 ? "y" : "ies"} imported successfully.`);
            }
        } catch (error) {
            toast.error(error.message || "Failed to import categories.");
        } finally {
            setImporting(false);
        }
    };

    // Stats calculations
    const activeCount = categories.filter(c => (c.status || 'Active') === 'Active').length;
    const inactiveCount = categories.filter(c => c.status === 'Inactive').length;

    // ---- Event Handlers ----
    const handleSearch = (e) => {
        setSearchQuery(e.target.value);
        setCurrentPage(1);
    };

    const addSubcategoryField = () => {
        setSubcategories(prev => [...prev, ""]);
    };

    const updateSubcategory = (index, value) => {
        setSubcategories(prev => prev.map((item, idx) => idx === index ? value : item));
    };

    const removeSubcategory = (index) => {
        setSubcategories(prev => prev.filter((_, idx) => idx !== index));
    };

    const handleInputChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const getNextCategoryId = () => {
        const highestId = categories.reduce((highest, category) => {
            const match = String(category.catId || "").match(/^CAT(\d+)$/i);
            return match ? Math.max(highest, Number(match[1])) : highest;
        }, 0);

        return `CAT${String(highestId + 1).padStart(3, "0")}`;
    };

    const handleImageUpload = async (e) => {
        try {
            const files = Array.from(e.target.files);
            const imagesArray = await Promise.all(
                files.map(async (file) => {
                    const compressed = await imageCompression(file, {
                        maxSizeMB: 0.2,
                        maxWidthOrHeight: 600,
                    });
                    return imageCompression.getDataUrlFromFile(compressed);
                })
            );

            setFormData((p) => ({
                ...p,
                images: [...(Array.isArray(p.images) ? p.images : []), ...imagesArray],
            }));
            toast.success("Images added!");
        } catch (error) {
            console.error("Image upload failed:", error);
            toast.error("Image upload failed");
        }
    };

    const removeImage = (indexToRemove) => {
        setFormData(p => ({
            ...p,
            images: p.images.filter((_, idx) => idx !== indexToRemove)
        }));
    };

    const handleSaveCategory = async () => {
        if (!formData.name) return;

        const selectedSubcategories = subcategories
            .map(value => value.trim())
            .filter(Boolean);

        const existingCatIds = new Set(categories.map(cat => cat.catId));
        const safeCatId = formData.catId && !existingCatIds.has(formData.catId)
            ? formData.catId
            : getNextCategoryId();

        const newCatData = {
            ...formData,
            catId: safeCatId,
            status: formData.status || "Active",
            subcategory: selectedSubcategories,
            user_id: user?.user_id || formData.user_id || null,
        };

        try {
            if (isEditing) {
                await api.put(`/categories/${formData.catId}`, newCatData);
                setCategories(categories.map(cat =>
                    cat.catId === formData.catId ? { ...newCatData, id: cat.id } : cat
                ));
            } else {
                const response = await api.post("/categories", newCatData);
                setCategories([{ ...newCatData, id: response.data.id }, ...categories]);
                toast.success("Category created successfully!");
            }
            setIsModalOpen(false);
            resetModalForm();
        } catch (error) {
            console.error("Failed to save category:", error);
            toast.error(error.response?.data?.message || "Failed to save category.");
        }
    };

    const handleDeleteCategory = async (catIdToDelete) => {
        if (window.confirm("Are you sure you want to delete this category?")) {
            try {
                await api.delete(`/categories/${catIdToDelete}`);
                setCategories(categories.filter(cat => cat.catId !== catIdToDelete));

                if (currentCategories.length === 1 && currentPage > 1) {
                    setCurrentPage(currentPage - 1);
                }
            } catch (error) {
                console.error("Failed to delete category:", error);
                alert("Failed to delete category.");
            }
        }
    };

    const resetModalForm = () => {
        setFormData({ catId: "", name: "", description: "", status: "Active", catType: "Expensive", subcategory: "", images: [] });
        setSubcategories([""]);
        setIsEditing(false);
    };

    const openAddModal = () => {
        resetModalForm();
        setFormData(prev => ({ ...prev, catId: getNextCategoryId(), catType: "Expensive" }));
        setIsModalOpen(true);
    };

    const openEditModal = (category) => {
        setFormData({
            catId: category.catId,
            name: category.name,
            description: category.description,
            status: category.status || "Active",
            catType: category.catType || "Expensive",
            subcategory: "",
            images: Array.isArray(category.images) ? category.images : (category.images ? [category.images] : [])
        });
        setSubcategories(
            Array.isArray(category.subcategory) && category.subcategory.length > 0
                ? category.subcategory
                : [""]
        );
        setIsEditing(true);
        setIsModalOpen(true);
    };

    // Helper for dummy date formatting if missing
    const formatDate = (dateString) => {
        if (!dateString) {
            return {
                date: "20 May 2024",
                time: "10:30 AM"
            };
        }
        const d = new Date(dateString);
        return {
            date: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
            time: d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
        };
    };

    // ---- Renderers ----
    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700 min-h-screen pb-20 font-sans">
            {/* Stats Cards Row */}
            <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
                {[
                    {
                        label: "Total Categories",
                        value: categories.length,
                        badge: "All collections",
                        footer: "All category collections",
                        icon: <FiBox size={21} />,
                        gradient: "from-[#0A261B] via-[#0F3A29] to-[#1A5840]",
                        glow: "bg-sidebar-gold/25",
                        iconClass: "bg-sidebar-gold/20 text-sidebar-gold-soft ring-sidebar-gold-light/35",
                        badgeClass: "bg-sidebar-gold/20 text-sidebar-gold-cream ring-sidebar-gold-light/35",
                    },
                    {
                        label: "Active Categories",
                        value: activeCount,
                        badge: "Available",
                        footer: "Active collections",
                        icon: <FiCheckCircle size={21} />,
                        gradient: "from-[#0B3938] via-[#11524F] to-[#19706B]",
                        glow: "bg-teal-300/20",
                        iconClass: "bg-white/15 text-teal-100 ring-white/25",
                        badgeClass: "bg-emerald-400/20 text-emerald-100 ring-emerald-300/35",
                    },
                    {
                        label: "Inactive Categories",
                        value: inactiveCount,
                        badge: "Unavailable",
                        footer: "Inactive collections",
                        icon: <FiAlertCircle size={21} />,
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
                                <h3 className="mt-3 text-[30px] font-extrabold leading-none tracking-tight text-white tabular-nums sm:text-[34px]">
                                    {card.value}
                                </h3>
                            </div>
                            <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ring-1 backdrop-blur-sm transition-transform duration-300 group-hover:scale-110 ${card.iconClass}`}>
                                {card.icon}
                            </div>
                        </div>

                        <div className="mt-6 flex items-center gap-2 border-t border-white/12 pt-3.5">
                            <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 backdrop-blur-sm ${card.badgeClass}`}>
                                {card.badge}
                            </span>
                            <span className="truncate text-[11px] font-medium text-white/65">
                                {card.footer}
                            </span>
                        </div>
                    </div>
                ))}
            </div>

            {/* Filter Bar */}
            <div className="mb-6 flex w-full flex-col gap-2.5 rounded-xl border border-slate-200/80 bg-white p-3 sm:p-3.5 lg:flex-row lg:items-center">
                <div className="relative w-full lg:w-[260px] lg:flex-none">
                    <FiSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                    <input
                        type="text"
                        placeholder="Search categories..."
                        value={searchQuery}
                        onChange={handleSearch}
                        aria-label="Search categories"
                        className="h-10 w-full rounded-xl border border-slate-200/90 bg-slate-50/70 pl-9 pr-3 text-xs font-medium text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-sidebar/40 focus:bg-white focus:ring-2 focus:ring-sidebar/10"
                    />
                </div>

                <div className="flex w-full flex-wrap items-center gap-2 lg:ml-auto lg:w-auto lg:flex-nowrap">
                    <div className="relative flex-1 min-w-[135px] lg:w-[148px] lg:flex-none">
                        <select
                            value={typeFilter}
                            onChange={(e) => { setTypeFilter(e.target.value); setCurrentPage(1); }}
                            aria-label="Filter by category type"
                            className="h-10 w-full cursor-pointer appearance-none rounded-xl border border-slate-200/90 bg-white pl-3.5 pr-9 text-xs font-bold text-slate-700 outline-none transition hover:border-sidebar/30 focus:border-sidebar/40 focus:ring-2 focus:ring-sidebar/10"
                        >
                            <option value="All">All Types</option>
                            <option value="Expensive">Expenses</option>
                            <option value="Income">Income</option>
                            <option value="Transfer">Transfer</option>
                            <option value="Memories">Memories</option>
                            <option value="Diary">Diary</option>
                            <option value="CalendarEvent">Calendar Event</option>
                        </select>
                        <FiChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                    </div>

                    <div className="relative flex-1 min-w-[125px] lg:w-[134px] lg:flex-none">
                        <select
                            value={statusFilter}
                            onChange={(e) => { setStatusFilter(e.target.value); setCurrentPage(1); }}
                            aria-label="Filter by category status"
                            className="h-10 w-full cursor-pointer appearance-none rounded-xl border border-slate-200/90 bg-white pl-3.5 pr-9 text-xs font-bold text-slate-700 outline-none transition hover:border-sidebar/30 focus:border-sidebar/40 focus:ring-2 focus:ring-sidebar/10"
                        >
                            <option value="All">All Status</option>
                            <option value="Active">Active</option>
                            <option value="Inactive">Inactive</option>
                        </select>
                        <FiChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                    </div>

                    <div className="inline-flex h-10 shrink-0 items-center gap-0.5 rounded-xl border border-slate-200/90 bg-slate-100/80 p-1">
                        <button
                            type="button"
                            onClick={() => handleViewModeChange("table")}
                            disabled={isMobile}
                            aria-label="Table view"
                            aria-pressed={viewMode === "table"}
                            className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition ${
                                viewMode === "table"
                                    ? "bg-sidebar text-sidebar-gold-soft"
                                    : "text-slate-500 hover:bg-white/70 hover:text-slate-800"
                            } ${isMobile ? "cursor-not-allowed opacity-50" : ""}`}
                        >
                            <FiList size={15} />
                        </button>
                        <button
                            type="button"
                            onClick={() => handleViewModeChange("grid")}
                            aria-label="Grid view"
                            aria-pressed={viewMode === "grid"}
                            className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition ${
                                viewMode === "grid"
                                    ? "bg-sidebar text-sidebar-gold-soft"
                                    : "text-slate-500 hover:bg-white/70 hover:text-slate-800"
                            }`}
                        >
                            <FiGrid size={15} />
                        </button>
                    </div>

                    <input
                        ref={importInputRef}
                        type="file"
                        accept=".csv,text/csv"
                        className="hidden"
                        onChange={importCsv}
                    />
                    <button
                        type="button"
                        onClick={() => importInputRef.current?.click()}
                        disabled={importing}
                        className="inline-flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 text-xs font-bold text-sidebar transition hover:border-sidebar/30 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60 lg:flex-none"
                    >
                        <FiUpload size={14} /> {importing ? "Importing..." : "Import CSV"}
                    </button>
                    <button
                        type="button"
                        onClick={exportCsv}
                        title="Exports categories matching the current filters"
                        className="inline-flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200/90 bg-white px-3.5 text-xs font-bold text-slate-700 transition hover:border-sidebar/30 hover:bg-emerald-50/50 hover:text-sidebar lg:flex-none"
                    >
                        <FiDownload size={14} /> Export CSV
                    </button>

                    <button
                        type="button"
                        onClick={openAddModal}
                        className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-sidebar px-4 text-xs font-bold text-sidebar-gold-cream transition hover:bg-[#0f3526] active:scale-[0.98] sm:w-auto"
                        aria-label="Add new category"
                        title="Add new category"
                    >
                        <FiPlus size={16} />
                        Add Category
                    </button>
                </div>
            </div>

            {/* Content Area */}
            {loading ? (
                <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-12 flex flex-col items-center justify-center">
                    <div className="w-10 h-10 border-4 border-purple-100 border-t-purple-600 rounded-full animate-spin mb-4"></div>
                    <p className="text-gray-500 font-bold">Loading Categories...</p>
                </div>
            ) : currentCategories.length === 0 ? (
                <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-16 flex flex-col items-center justify-center">
                    <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center text-gray-300 mb-4">
                        <FiSearch size={32} />
                    </div>
                    <h3 className="text-lg font-bold text-slate-800">No categories found</h3>
                    <p className="text-gray-400 text-sm mt-1">Adjust your search or filter to find what you're looking for.</p>
                </div>
            ) : viewMode === 'table' ? (
                <>
                    <div className="mb-6 hidden overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-[0_2px_14px_-6px_rgba(10,38,27,0.08)] md:block">
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[760px] table-fixed whitespace-nowrap text-left">
                                <thead>
                                    <tr className="border-b border-sidebar-gold/25 bg-sidebar">
                                        <th className="w-[8%] rounded-tl-xl px-4 py-4 text-[10px] font-bold uppercase tracking-[0.14em] text-sidebar-gold-dot">S.NO.</th>
                                        <th className="w-[44%] px-4 py-4 text-[10px] font-bold uppercase tracking-[0.14em] text-sidebar-gold-dot">Category</th>
                                        <th className="w-[16%] px-4 py-4 text-center text-[10px] font-bold uppercase tracking-[0.14em] text-sidebar-gold-dot">Type</th>
                                        <th className="w-[15%] px-4 py-4 text-center text-[10px] font-bold uppercase tracking-[0.14em] text-sidebar-gold-dot">Status</th>
                                        <th className="w-[17%] rounded-tr-xl px-4 py-4 text-center text-[10px] font-bold uppercase tracking-[0.14em] text-sidebar-gold-dot">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {currentCategories.map((cat, ind) => {
                                        const sNo = (currentPage - 1) * itemsPerPage + ind + 1;
                                        const status = cat.status || (ind % 4 === 3 ? 'Inactive' : 'Active');
                                        const typeLabel = getCategoryType(cat);
                                        const typeKey = String(typeLabel || "").toLowerCase().replace(/\s+/g, "");
                                        const typeMeta =
                                            typeKey === "income"
                                                ? { pill: "bg-emerald-50 text-emerald-700 ring-emerald-200/80", dot: "bg-emerald-500", tile: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80" }
                                                : typeKey === "transfer"
                                                    ? { pill: "bg-teal-50 text-teal-700 ring-teal-200/80", dot: "bg-teal-500", tile: "bg-teal-50 text-teal-700 ring-1 ring-teal-200/80" }
                                                    : typeKey === "memories"
                                                        ? { pill: "bg-amber-50 text-amber-800 ring-amber-200/80", dot: "bg-amber-500", tile: "bg-amber-50 text-amber-800 ring-1 ring-amber-200/80" }
                                                        : typeKey === "diary"
                                                            ? { pill: "bg-emerald-900/[0.07] text-sidebar ring-emerald-900/15", dot: "bg-sidebar", tile: "bg-emerald-900/[0.07] text-sidebar ring-1 ring-emerald-900/15" }
                                                            : typeKey === "calendarevent"
                                                                ? { pill: "bg-sky-50 text-sky-700 ring-sky-200/80", dot: "bg-sky-500", tile: "bg-sky-50 text-sky-700 ring-1 ring-sky-200/80" }
                                                                : { pill: "bg-rose-50 text-rose-700 ring-rose-200/80", dot: "bg-rose-500", tile: "bg-rose-50 text-rose-700 ring-1 ring-rose-200/80" };
                                        const rawName = String(cat.name || "").trim();
                                        const emojiMatch = rawName.match(/^(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*)/u);
                                        const badgeSymbol = emojiMatch ? emojiMatch[1] : (rawName.charAt(0).toUpperCase() || "C");
                                        const displayName = emojiMatch ? rawName.slice(emojiMatch[0].length).trim() || rawName : rawName;

                                        return (
                                            <tr key={cat.catId} className="group transition-colors hover:bg-emerald-950/[0.025]">
                                                <td className="px-5 py-4">
                                                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-xs font-black text-slate-600 ring-1 ring-slate-200/80 tabular-nums">
                                                        {sNo}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-4">
                                                    <div className="flex min-w-0 items-center gap-3.5">
                                                        {cat.images && cat.images.length > 0 ? (
                                                            <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-slate-200/80 bg-slate-100 shadow-sm">
                                                                <img src={Array.isArray(cat.images) ? cat.images[0] : cat.images} alt={cat.name} className="h-full w-full object-cover" />
                                                            </div>
                                                        ) : (
                                                            <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl font-black shadow-[0_2px_8px_-4px_rgba(15,23,42,0.12)] ${typeMeta.tile}`}>
                                                                {badgeSymbol}
                                                            </div>
                                                        )}
                                                        <div className="min-w-0">
                                                            <h4 className="truncate text-sm font-bold text-slate-900">{displayName}</h4>
                                                            <span className="mt-1 inline-flex items-center rounded-md border border-slate-200/80 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500">
                                                                ID: {cat.catId || "N/A"}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-3 py-4 text-center">
                                                    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ring-1 ${typeMeta.pill}`}>
                                                        <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${typeMeta.dot}`} />
                                                        {typeLabel}
                                                    </span>
                                                </td>
                                                <td className="px-3 py-4 text-center">
                                                    {status === 'Active' ? (
                                                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200/80">
                                                            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                                            Active
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200/80">
                                                            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                                                            Inactive
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-5 py-4">
                                                    <div className="flex items-center justify-center gap-2">
                                                        <button
                                                            onClick={() => openEditModal(cat)}
                                                            className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-900/[0.06] text-sidebar ring-1 ring-emerald-900/12 transition-all hover:bg-sidebar hover:text-sidebar-gold-soft hover:ring-sidebar"
                                                            title="Edit"
                                                            aria-label={`Edit ${cat.name}`}
                                                        >
                                                            <FiEdit2 size={14} />
                                                        </button>
                                                        <button
                                                            onClick={() => handleDeleteCategory(cat.catId)}
                                                            className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600 ring-1 ring-rose-200/80 transition-all hover:bg-rose-600 hover:text-white hover:ring-rose-600"
                                                            title="Delete"
                                                            aria-label={`Delete ${cat.name}`}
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
                    </div>

                    <div className="space-y-3 md:hidden">
                        {currentCategories.map((cat, ind) => {
                            const sNo = (currentPage - 1) * itemsPerPage + ind + 1;
                            const status = cat.status || (ind % 4 === 3 ? 'Inactive' : 'Active');
                            const totalProds = cat.totalProducts || Math.floor(Math.random() * 20 + 2);
                            const typeLabel = getCategoryType(cat);
                            const typeKey = String(typeLabel || "").toLowerCase().replace(/\s+/g, "");
                            const typeMeta =
                                typeKey === "income"
                                    ? { pill: "bg-emerald-50 text-emerald-700 ring-emerald-200/80", tile: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80" }
                                    : typeKey === "transfer"
                                        ? { pill: "bg-teal-50 text-teal-700 ring-teal-200/80", tile: "bg-teal-50 text-teal-700 ring-1 ring-teal-200/80" }
                                        : typeKey === "memories"
                                            ? { pill: "bg-amber-50 text-amber-800 ring-amber-200/80", tile: "bg-amber-50 text-amber-800 ring-1 ring-amber-200/80" }
                                            : typeKey === "diary"
                                                ? { pill: "bg-emerald-900/[0.07] text-sidebar ring-emerald-900/15", tile: "bg-emerald-900/[0.07] text-sidebar ring-1 ring-emerald-900/15" }
                                                : typeKey === "calendarevent"
                                                    ? { pill: "bg-sky-50 text-sky-700 ring-sky-200/80", tile: "bg-sky-50 text-sky-700 ring-1 ring-sky-200/80" }
                                                    : { pill: "bg-rose-50 text-rose-700 ring-rose-200/80", tile: "bg-rose-50 text-rose-700 ring-1 ring-rose-200/80" };
                            const rawName = String(cat.name || "").trim();
                            const emojiMatch = rawName.match(/^(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*)/u);
                            const badgeSymbol = emojiMatch ? emojiMatch[1] : (rawName.charAt(0).toUpperCase() || "C");

                            return (
                                <div key={cat.catId} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
                                    <div className="mb-3 flex items-center justify-between gap-3">
                                        <div className="flex items-center gap-3">
                                            {cat.images && cat.images.length > 0 ? (
                                                <div className="h-12 w-12 overflow-hidden rounded-xl border border-slate-200/80 bg-slate-100">
                                                    <img src={Array.isArray(cat.images) ? cat.images[0] : cat.images} alt={cat.name} className="h-full w-full object-cover" />
                                                </div>
                                            ) : (
                                                <div className={`flex h-12 w-12 items-center justify-center rounded-xl text-xl font-black shadow-[0_2px_8px_-4px_rgba(15,23,42,0.12)] ${typeMeta.tile}`}>
                                                    {badgeSymbol}
                                                </div>
                                            )}
                                            <div>
                                                <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400">#{sNo}</div>
                                                <div className="text-base font-bold text-slate-900">{cat.name}</div>
                                            </div>
                                        </div>
                                        {status === 'Active' ? (
                                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200/80">
                                                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                                Active
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-bold text-amber-800 ring-1 ring-amber-200/80">
                                                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                                                Inactive
                                            </span>
                                        )}
                                    </div>

                                    <div className="space-y-2 text-sm text-slate-600">
                                        <div className="flex items-center justify-between gap-3">
                                            <span className="font-medium text-slate-400">ID</span>
                                            <span className="font-mono text-xs font-semibold text-slate-700">{cat.catId || "N/A"}</span>
                                        </div>
                                        <div className="flex items-center justify-between gap-3">
                                            <span className="font-medium text-slate-400">Type</span>
                                            <span className={`rounded-full px-2.5 py-1 text-xs font-bold ring-1 ${typeMeta.pill}`}>{typeLabel}</span>
                                        </div>
                                        <div className="flex items-center justify-between gap-3">
                                            <span className="font-medium text-slate-400">Products</span>
                                            <span className="font-semibold text-slate-700">{totalProds}</span>
                                        </div>
                                        <div className="flex items-center justify-between gap-3">
                                            <span className="font-medium text-gray-400">Description</span>
                                            <span className="max-w-[55%] truncate text-right font-semibold text-slate-700">
                                                {cat.description || "No description"}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="mt-4 flex items-center justify-end gap-2">
                                        <button onClick={() => openEditModal(cat)} className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-50 text-blue-500" title="Edit">
                                            <FiEdit2 size={14} />
                                        </button>
                                        <button onClick={() => handleDeleteCategory(cat.catId)} className="flex h-9 w-9 items-center justify-center rounded-full bg-red-50 text-red-500" title="Delete">
                                            <FiTrash2 size={14} />
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 mb-6">
                    {currentCategories.map((cat, ind) => {
                        const status = cat.status || (ind % 4 === 3 ? 'Inactive' : 'Active');
                        const totalProds = cat.totalProducts || Math.floor(Math.random() * 20 + 2);

                        return (
                            <div key={cat.catId} className="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm hover:shadow-md transition-all flex flex-col h-full">
                                <div className="flex items-start justify-between mb-4">
                                    <div className="w-14 h-14 rounded-xl overflow-hidden border border-gray-100 bg-gray-50 flex items-center justify-center shrink-0">
                                        {cat.images && cat.images.length > 0 ? (
                                            <img src={Array.isArray(cat.images) ? cat.images[0] : cat.images} alt={cat.name} className="w-full h-full object-cover" />
                                        ) : (
                                            <FiImage className="text-gray-400 text-xl" />
                                        )}
                                    </div>
                                    <span className="bg-gray-100 text-gray-500 text-[10px] font-bold tracking-wider uppercase px-2 py-1 rounded">
                                        {cat.catId || "N/A"}
                                    </span>
                                </div>

                                <div className="flex-1">
                                    <h3 className="text-sm font-bold text-slate-800 mb-1">{cat.name}</h3>
                                    <p className="text-xs text-gray-500 mb-4 line-clamp-2">
                                        {cat.description || "No description provided."}
                                    </p>
                                    
                                    <div className="flex items-center gap-4 mb-4">
                                        <div>
                                            <p className="text-[10px] text-gray-400 font-medium">Type</p>
                                            <span className={`inline-block px-2 py-0.5 mt-0.5 rounded text-[10px] font-bold uppercase ${getCategoryType(cat).toLowerCase() === "income" ? "bg-emerald-50 text-emerald-700" : getCategoryType(cat).toLowerCase() === "transfer" ? "bg-blue-50 text-blue-700" : "bg-violet-50 text-violet-700"}`}>
                                                {getCategoryType(cat)}
                                            </span>
                                        </div>
                                        <div>
                                            <p className="text-[10px] text-gray-400 font-medium">Products</p>
                                            <p className="text-sm font-bold text-gray-800">{totalProds}</p>
                                        </div>
                                        <div>
                                            <p className="text-[10px] text-gray-400 font-medium">Status</p>
                                            {status === 'Active' ? (
                                                <span className="inline-block px-2 py-0.5 mt-0.5 bg-emerald-50 text-emerald-600 text-[10px] font-bold uppercase rounded">Active</span>
                                            ) : (
                                                <span className="inline-block px-2 py-0.5 mt-0.5 bg-orange-50 text-orange-600 text-[10px] font-bold uppercase rounded">Inactive</span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="mt-auto pt-4 border-t border-gray-50 flex items-center gap-2 shrink-0">
                                    <button onClick={() => openEditModal(cat)} className="flex-1 py-1.5 flex items-center justify-center gap-1.5 rounded-lg border border-gray-200 text-blue-500 text-xs font-bold">
                                        <FiEdit2 size={12} /> Edit
                                    </button>
                                    <button onClick={() => handleDeleteCategory(cat.catId)} className="flex-1 py-1.5 flex items-center justify-center gap-1.5 rounded-lg border border-gray-200 text-red-500 text-xs font-bold">
                                        <FiTrash2 size={12} /> Delete
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Pagination / Footer */}
            {!loading && filteredCategories.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-white px-5 py-4">
                    <p className="text-xs font-semibold text-slate-500 tabular-nums">
                        Showing{" "}
                        <span className="font-bold text-slate-800">
                            {Math.min((currentPage - 1) * itemsPerPage + 1, filteredCategories.length)}
                        </span>{" "}
                        to{" "}
                        <span className="font-bold text-slate-800">
                            {Math.min(currentPage * itemsPerPage, filteredCategories.length)}
                        </span>{" "}
                        of <span className="font-bold text-sidebar">{filteredCategories.length}</span>{" "}
                        {filteredCategories.length === 1 ? "category" : "categories"}
                    </p>

                    <div className="flex flex-wrap items-center gap-3">
                        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500">
                            <span>Per page</span>
                            <select
                                value={itemsPerPage}
                                aria-label="Categories per page"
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
                                onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                                disabled={currentPage === 1}
                                aria-label="Previous page"
                                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-600 transition hover:border-sidebar/30 hover:bg-emerald-50/70 hover:text-sidebar disabled:cursor-not-allowed disabled:opacity-45"
                            >
                                <FiChevronLeft size={15} />
                            </button>

                            {getPaginationItems(currentPage, totalPages).map((item) =>
                                typeof item === "number" ? (
                                    <button
                                        key={item}
                                        type="button"
                                        onClick={() => setCurrentPage(item)}
                                        aria-label={`Go to page ${item}`}
                                        aria-current={item === currentPage ? "page" : undefined}
                                        className={`flex h-8 min-w-[2rem] cursor-pointer items-center justify-center rounded-lg px-2 text-xs font-bold tabular-nums transition ${
                                            item === currentPage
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
                                onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                                disabled={currentPage >= totalPages}
                                aria-label="Next page"
                                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-600 transition hover:border-sidebar/30 hover:bg-emerald-50/70 hover:text-sidebar disabled:cursor-not-allowed disabled:opacity-45"
                            >
                                <FiChevronRight size={15} />
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Add/Edit Category Modal */}
            {isModalOpen && createPortal(
                <div className="fixed inset-0 flex items-center justify-center bg-slate-900/60 backdrop-blur-md p-4" style={{ zIndex: 9999 }}>
                    <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-[2rem] bg-white shadow-2xl animate-in zoom-in-95 duration-200">
                        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-sidebar-gold/25 bg-sidebar px-6 py-5 text-white sm:px-8 sm:py-6">
                            <div>
                                <h2 className="text-2xl font-black tracking-tight text-white">
                                    {isEditing ? 'Edit Category' : 'Add New Category'}
                                </h2>
                                <p className="mt-1 text-[10px] font-black uppercase tracking-[0.2em] text-sidebar-gold-soft">
                                    Category Management{isEditing ? ` · ID: ${formData.catId}` : ''}
                                </p>
                            </div>
                            <button
                                onClick={() => setIsModalOpen(false)}
                                aria-label="Close category modal"
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white/85 transition-all hover:bg-white/20 hover:text-white"
                            >
                                <FiX size={18} />
                            </button>
                        </div>

                        <div className="p-6 overflow-y-auto flex-1">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="space-y-4">
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1.5">Category ID</label>
                                    <input
                                        type="text"
                                        name="catId"
                                        value={formData.catId}
                                        readOnly
                                        placeholder="Enter category ID"
                                        className="w-full bg-gray-50 border border-gray-200 text-gray-500 font-bold rounded-xl px-4 py-2.5 cursor-not-allowed focus:outline-none text-sm"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1.5">Category Type</label>
                                    <select
                                        value={formData.catType || "Expensive"}
                                        onChange={(e) => setFormData(prev => ({ ...prev, catType: e.target.value }))}
                                        className="w-full bg-white border border-gray-200 text-slate-800 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 transition-all font-medium text-sm"
                                    >
                                        <option value="Expensive">Expensive</option>
                                        <option value="Income">Income</option>
                                        <option value="Transfer">Transfer</option>
                                        <option value="Memories">Memories</option>
                                        <option value="Diary">Diary</option>
                                        <option value="CalendarEvent">Calendar Event</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1.5">Category Name</label>
                                    <input
                                        type="text"
                                        name="name"
                                        value={formData.name}
                                        onChange={handleInputChange}
                                        placeholder="Enter category name"
                                        className="w-full bg-white border border-gray-200 text-slate-800 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 transition-all font-medium text-sm"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1.5">Sub Category</label>
                                    <div className="space-y-2">
                                        {subcategories.map((subcategory, index) => (
                                            <div key={index} className="flex items-center gap-2">
                                                <input
                                                    type="text"
                                                    value={subcategory}
                                                    onChange={(e) => updateSubcategory(index, e.target.value)}
                                                    placeholder={`Enter sub category ${index + 1}`}
                                                    className="flex-1 min-w-0 bg-white border border-gray-200 text-slate-800 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 transition-all font-medium text-sm"
                                                />
                                                {subcategories.length > 1 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => removeSubcategory(index)}
                                                        className="p-2.5 text-red-500 hover:bg-red-50 rounded-xl transition-colors"
                                                        title="Remove subcategory"
                                                    >
                                                        <FiX size={16} />
                                                    </button>
                                                )}
                                            </div>
                                        ))}
                                        <button
                                            type="button"
                                            onClick={addSubcategoryField}
                                            className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-600 hover:text-purple-800"
                                        >
                                            <FiPlus size={14} /> Add Sub Category
                                        </button>
                                    </div>
                                </div>
                                </div>

                                <div className="space-y-4">
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1.5">Description</label>
                                    <textarea
                                        name="description"
                                        value={formData.description}
                                        onChange={handleInputChange}
                                        placeholder="Enter description"
                                        rows="4"
                                        className="w-full bg-white border border-gray-200 text-slate-800 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 transition-all resize-none font-medium text-sm"
                                    ></textarea>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1.5">Category Images</label>
                                    {formData.images && formData.images.length > 0 ? (
                                        <div className="grid grid-cols-3 gap-2 mb-2">
                                            {formData.images.map((imgUrl, idx) => (
                                                <div key={idx} className="relative group w-full h-20 rounded-xl overflow-hidden border border-gray-200">
                                                    <img src={imgUrl} alt={`Upload ${idx + 1}`} className="w-full h-full object-cover" />
                                                    <button
                                                        onClick={() => removeImage(idx)}
                                                        className="absolute top-1 right-1 p-1 bg-white/90 hover:bg-red-50 text-red-500 rounded opacity-0 group-hover:opacity-100 transition-all shadow-sm"
                                                    >
                                                        <FiX size={12} />
                                                    </button>
                                                </div>
                                            ))}
                                            <label className="w-full h-20 border-2 border-dashed border-gray-300 hover:border-purple-400 hover:bg-purple-50/50 rounded-xl cursor-pointer flex flex-col items-center justify-center transition-all">
                                                <FiPlus className="text-lg text-purple-500 mb-0.5" />
                                                <span className="text-[10px] font-bold text-gray-500">Add More</span>
                                                <input type="file" accept="image/*" multiple onChange={handleImageUpload} className="hidden" />
                                            </label>
                                        </div>
                                    ) : (
                                        <label className="relative border-2 border-dashed border-gray-300 bg-gray-50 hover:bg-purple-50/50 hover:border-purple-400 rounded-xl overflow-hidden transition-all cursor-pointer flex flex-col items-center justify-center p-6 text-center min-h-[100px]">
                                            <input type="file" accept="image/*" multiple onChange={handleImageUpload} className="hidden" />
                                            <div className="w-8 h-8 bg-white shadow-sm rounded-full flex items-center justify-center mb-2 text-purple-500">
                                                <FiUploadCloud size={16} />
                                            </div>
                                            <p className="text-xs font-bold text-slate-700">Upload Category Images</p>
                                            <p className="text-[10px] text-gray-500 mt-0.5 font-medium">PNG, JPG up to 5MB</p>
                                        </label>
                                    )}
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1.5">Status</label>
                                    <select
                                        name="status"
                                        value={formData.status || "Active"}
                                        onChange={handleInputChange}
                                        className="w-full bg-white border border-gray-200 text-slate-800 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 transition-all font-medium text-sm"
                                    >
                                        <option value="Active">Active</option>
                                        <option value="Inactive">Inactive</option>
                                    </select>
                                </div>
                                </div>
                            </div>
                        </div>

                        <div className="p-5 border-t border-slate-200/80 flex items-center justify-end gap-3 bg-slate-50/80 shrink-0">
                            <button
                                onClick={() => setIsModalOpen(false)}
                                className="px-5 py-2.5 text-sm font-bold text-gray-600 hover:text-slate-800 hover:bg-gray-200 rounded-xl transition-all"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleSaveCategory}
                                disabled={!formData.name}
                                className="px-6 py-2.5 bg-sidebar hover:bg-[#0f3526] disabled:opacity-50 disabled:cursor-not-allowed text-sidebar-gold-cream text-sm font-bold rounded-xl transition-all shadow-md shadow-sidebar/20 active:scale-95 flex items-center gap-2"
                            >
                                {isEditing ? 'Update Category' : 'Save Category'}
                            </button>
                        </div>
                    </div>
                </div>
            , document.body)}
        </div>
    );
};

export default Category;
