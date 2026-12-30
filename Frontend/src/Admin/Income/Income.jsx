import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  FiPlus,
  FiX,
  FiUpload,
  FiSearch,
  FiGrid,
  FiList,
  FiEye,
  FiEdit2,
  FiTrash2,
  FiFileText,
  FiDownload,
  FiChevronLeft,
  FiChevronRight,
  FiChevronDown,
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
import api from "../../api";
import { StoreContext } from "../../PrivateRouter/StoreContext";
import { toLocalDateKey } from "../../utils/date";
import { DATE_FILTER_OPTIONS, matchesDateRange, resolveDateRange } from "../../utils/dateRange";

const initialForm = {
  title: "",
  amount: "",
  category: "",
  date: toLocalDateKey(),
  paymentMethod: "Cash",
  notes: "",
  recurring: "No",
  attachment: null,
};

const initialTransferForm = () => ({
  incomeId: "",
  amount: "",
  purpose: "",
  customPurpose: "",
  reason: "",
  date: toLocalDateKey(),
});

const INCOME_CSV_COLUMNS = ["title", "amount", "category", "date", "payment_method", "notes", "recurring"];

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
  const date = toLocalDateKey(value);
  const match = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return "";
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${Number(match[3])}-${months[Number(match[2]) - 1]}-${match[1].slice(-2)}`;
};

const formatDateOnly = (date) => (date ? String(date).split("T")[0] : "-");
const formatMoney = (value) => `₹${Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const formatDateTime = (value) => value ? new Date(value).toLocaleString("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
}) : "-";

const Income = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { monthlyBudget, setMonthlyBudget } = useContext(StoreContext);
  const isIncomePage =
    location.pathname.replace(/\/$/, "") === "/admin/more/income";
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState(false);
  const [form, setForm] = useState(initialForm);
  const [budgetDraft, setBudgetDraft] = useState("0");
  const [incomes, setIncomes] = useState([]);
  const [incomeCategoryOptions, setIncomeCategoryOptions] = useState([]);
  const [editingIncomeId, setEditingIncomeId] = useState(null);
  const [existingAttachment, setExistingAttachment] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [isTransferLoading, setIsTransferLoading] = useState(false);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [isTransferSaving, setIsTransferSaving] = useState(false);
  const [transferRecords, setTransferRecords] = useState([]);
  const [transferHistory, setTransferHistory] = useState([]);
  const [transferIncomeFilter, setTransferIncomeFilter] = useState("all");
  const [selectedTransferId, setSelectedTransferId] = useState("");
  const [transferForm, setTransferForm] = useState(initialTransferForm);
  const [transferValidation, setTransferValidation] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [incomeFilter, setIncomeFilter] = useState("All Income");
  const [dateFilter, setDateFilter] = useState("This Month");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");
  const [viewMode, setViewMode] = useState("table");
  const [currentPage, setCurrentPage] = useState(1);
  const importInputRef = useRef(null);
  const [isImporting, setIsImporting] = useState(false);
  const [pageSize, setPageSize] = useState(10);

  const selectedTransferRecord = transferRecords.find(
    (transfer) => String(transfer.id) === String(selectedTransferId),
  ) || null;
  const currentTransferRemaining = Number(
    selectedTransferRecord?.remaining_amount ?? selectedTransferRecord?.amount ?? 0,
  );
  const selectedFundingIncome = incomes.find(
    (income) => String(income.id) === String(transferForm.incomeId),
  ) || null;
  const fundingIncomeAvailable = Number(
    selectedFundingIncome?.remaining_amount ?? selectedFundingIncome?.amount ?? 0,
  );
  const newTransferAmount = Number(transferForm.amount || 0);
  const completedTransferAmount = Number(
    selectedTransferRecord?.group_total_transferred ?? selectedTransferRecord?.amount ?? 0,
  );
  const newTransferRemaining = completedTransferAmount + newTransferAmount;
  const filteredTransferRecords = transferRecords.filter((transfer) => (
    !transfer.parent_transfer_id
      && (transferIncomeFilter === "all"
        || String(transfer.source_income_id || "") === String(transferIncomeFilter))
  ));

  useEffect(() => {
    setBudgetDraft(String(monthlyBudget));
  }, [monthlyBudget]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, incomeFilter, dateFilter, customStartDate, customEndDate]);

  useEffect(() => {
    if (!isIncomePage) return;

    if (location.state?.openAddIncome) {
      setIsModalOpen(true);
    }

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

    const loadIncome = async () => {
      try {
        const [incomeResponse, categoryResponse] = await Promise.all([
          api.get("/incomes"),
          api.get("/categories"),
        ]);

        const incomeData = incomeResponse.data || [];
        const categories = Array.isArray(categoryResponse.data) ? categoryResponse.data : [];
        const incomeKeywords = ["income", "incomes", "earning", "earnings", "revenue", "salary", "business", "freelance"];

        const filteredIncomeCategories = categories
          .filter((category) => {
            const typeValue = String(category?.catType || category?.type || category?.category_type || "")
              .trim()
              .toLowerCase();
            const nameValue = String(category?.name || "").trim().toLowerCase();

            return (
              typeValue === "income"
              || typeValue.includes("income")
              || typeValue.includes("earning")
              || typeValue.includes("revenue")
              || incomeKeywords.some((keyword) => nameValue.includes(keyword))
            );
          })
          .map((category) => category.name)
          .filter(Boolean);

        setIncomes(incomeData);
        setIncomeCategoryOptions([...new Set(filteredIncomeCategories)]);
      } catch (error) {
        console.error("Fetch Income Error:", error);
        toast.error("Failed to load income records");
      }
    };

    loadMonthlyBudget();
    loadIncome();
  }, [isIncomePage]);

  const updateField = (event) => {
    const { name, value, files } = event.target;
    setForm((current) => ({ ...current, [name]: files ? files[0] : value }));
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingIncomeId(null);
    setExistingAttachment(null);
    setForm(initialForm);
  };

  const openAddIncome = () => {
    setEditingIncomeId(null);
    setExistingAttachment(null);
    setForm(initialForm);
    setIsModalOpen(true);
  };

  const closeTransferModal = () => {
    setIsTransferModalOpen(false);
    setSelectedTransferId("");
    setTransferForm(initialTransferForm());
    setTransferValidation("");
  };

  const openTransferModal = async () => {
    setTransferRecords([]);
    setTransferIncomeFilter("all");
    setSelectedTransferId("");
    setTransferHistory([]);
    setTransferForm(initialTransferForm());
    setTransferValidation("");
    setIsTransferModalOpen(true);
    setIsTransferLoading(true);
    try {
      const response = await api.get("/transfers");
      setTransferRecords(response.data || []);
    } catch (error) {
      console.error("Fetch Transfer List Error:", error);
      toast.error(error.response?.data?.message || "Failed to load transfers.");
    } finally {
      setIsTransferLoading(false);
    }
  };

  const selectTransferRecord = async (transfer) => {
    setSelectedTransferId(String(transfer.id));
    setTransferHistory([]);
    setTransferForm({ ...initialTransferForm(), incomeId: String(transfer.source_income_id || "") });
    setTransferValidation("");
    setIsHistoryLoading(true);
    try {
      const response = await api.get(`/transfers/${transfer.id}/history`);
      setTransferHistory(response.data || []);
    } catch (error) {
      console.error("Fetch Transfer History Error:", error);
      toast.error(error.response?.data?.message || "Failed to load transfer history.");
    } finally {
      setIsHistoryLoading(false);
    }
  };

  const submitTransferHistory = async (event) => {
    event.preventDefault();
    if (!selectedTransferRecord) return;

    if (!newTransferAmount || newTransferAmount <= 0) {
      setTransferValidation("Enter a transfer amount greater than zero.");
      return;
    }
    if (!transferForm.incomeId || !selectedFundingIncome) {
      setTransferValidation("Select an income to fund this extra transfer.");
      return;
    }
    if (newTransferAmount > fundingIncomeAvailable) {
      setTransferValidation(`Amount cannot exceed the selected income balance of ${formatMoney(fundingIncomeAvailable)}.`);
      return;
    }

    const purpose = transferForm.purpose === "Other"
      ? transferForm.customPurpose.trim()
      : transferForm.purpose;
    if (!purpose) {
      setTransferValidation("Select a purpose or enter a custom purpose.");
      return;
    }

    setIsTransferSaving(true);
    setTransferValidation("");
    try {
      const response = await api.post(`/transfers/${selectedTransferRecord.id}/fund-from-income`, {
        amount: newTransferAmount,
        incomeId: Number(transferForm.incomeId),
        purpose,
        reason: transferForm.reason.trim(),
        date: transferForm.date,
      });
      const savedTransfer = response.data.transfer;
      const savedAdjustment = response.data.adjustment;
      setTransferRecords((current) => current.map((transfer) => (
        String(transfer.id) === String(selectedTransferRecord.id)
          ? {
            ...transfer,
            ...savedTransfer,
            group_total_transferred: response.data.total_transferred,
          }
          : transfer
      )));
      setIncomes((current) => current.map((income) => (
        String(income.id) === String(transferForm.incomeId)
          ? { ...income, remaining_amount: response.data.income_remaining_amount }
          : income
      )));
      const refreshedIncomes = await api.get("/incomes");
      setIncomes(refreshedIncomes.data || []);
      setTransferHistory((current) => [{
        ...savedAdjustment,
        id: selectedTransferRecord.id,
        history_key: `adjustment-${savedAdjustment.id}`,
        event_type: "Extra Amount Added",
        remaining_amount: response.data.total_transferred,
      }, ...current]);
      toast.success("Transfer amount updated successfully.");
      closeTransferModal();
    } catch (error) {
      const message = error.response?.data?.message || "Failed to save transfer.";
      setTransferValidation(message);
      toast.error(message);
    } finally {
      setIsTransferSaving(false);
    }
  };

  const openEditIncome = (income) => {
    setEditingIncomeId(income.id);
    setExistingAttachment(income.attachment || null);
    setForm({
      title: income.title || "",
      amount: income.amount ?? "",
      category: income.category || "",
      date: toLocalDateKey(income.income_date) || toLocalDateKey(),
      paymentMethod: income.payment_method || "Cash",
      notes: income.notes || "",
      recurring: income.recurring || "No",
      attachment: null,
    });
    setIsModalOpen(true);
  };

  const openViewIncome = (income) => navigate(`/admin/more/income/${income.id}`);

  const handleDeleteIncome = async (id) => {
    if (!window.confirm("Delete this income record?")) return;

    try {
      await api.delete(`/incomes/${id}`);
      setIncomes((current) => current.filter((item) => item.id !== id));
      toast.success("Income deleted successfully!");
    } catch (error) {
      console.error("Delete Income Error:", error);
      toast.error(error.response?.data?.message || "Failed to delete income");
    }
  };

  const submitIncome = async (event) => {
    event.preventDefault();
    setIsSaving(true);
    try {
      const payload = new FormData();
      payload.append("title", form.title);
      payload.append("amount", form.amount);
      payload.append("category", form.category);
      payload.append("date", form.date);
      payload.append("paymentMethod", form.paymentMethod);
      payload.append("notes", form.notes);
      payload.append("recurring", form.recurring);
      if (form.attachment) payload.append("attachment", form.attachment);

      let response;
      if (editingIncomeId) {
        response = await api.put(`/incomes/${editingIncomeId}`, payload, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        setIncomes((current) => current.map((item) => item.id === editingIncomeId ? response.data.income : item));
        toast.success("Income updated successfully!");
      } else {
        response = await api.post("/incomes", payload, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        setIncomes((current) => [response.data.income, ...current]);
        toast.success("Income added successfully!");
      }
      closeModal();
    } catch (error) {
      console.error("Create/Update Income Error:", error);
      toast.error(error.response?.data?.message || "Failed to save income");
    } finally {
      setIsSaving(false);
    }
  };

  const filteredIncomes = useMemo(() => {
    const dateRange = resolveDateRange(dateFilter, customStartDate, customEndDate);

    return incomes.filter((income) => {
      const searchValue =
        `${income.title || ""} ${income.category || ""} ${income.payment_method || ""}`.toLowerCase();
      const matchesSearch = searchValue.includes(searchTerm.toLowerCase());
      const matchesFilter =
        incomeFilter === "All Income" ||
        (incomeFilter === "Recurring" && income.recurring === "Yes") ||
        (incomeFilter === "One-time" && income.recurring !== "Yes");
      const matchesDate = matchesDateRange(income.income_date, dateRange);
      return matchesSearch && matchesFilter && matchesDate;
    });
  }, [incomes, searchTerm, incomeFilter, dateFilter, customStartDate, customEndDate]);

  const exportCsv = () => {
    const rows = [
      INCOME_CSV_COLUMNS,
      ...filteredIncomes.map((income) => [
        income.title,
        income.amount,
        income.category,
        formatCsvDate(income.income_date),
        income.payment_method,
        income.notes,
        income.recurring === "Yes" ? "Yes" : "No",
      ]),
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `life-ledger-income-${toLocalDateKey()}.csv`;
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
      if (rows.length < 2) throw new Error("The CSV must include a header and at least one income record.");

      const headers = rows[0].map((header) => header.trim().toLowerCase().replace(/\s+/g, "_"));
      const headerIndexes = new Map(headers.map((header, index) => [header, index]));
      const findColumn = (...names) => names.find((name) => headerIndexes.has(name));
      const missingHeaders = [
        ["title"],
        ["amount"],
        ["category"],
        ["date", "income_date"],
      ].filter((names) => !findColumn(...names)).map((names) => names[0]);
      if (missingHeaders.length) throw new Error(`Missing required CSV columns: ${missingHeaders.join(", ")}.`);

      const getValue = (row, ...names) => {
        const column = findColumn(...names);
        return column ? String(row[headerIndexes.get(column)] ?? "").trim() : "";
      };
      const recordsToImport = [];
      const errors = [];

      rows.slice(1).forEach((row, index) => {
        const lineNumber = index + 2;
        const title = getValue(row, "title");
        const amountInput = getValue(row, "amount");
        const amountText = amountInput.replace(/[₹$,\s]/g, "");
        const amount = Number(amountText);
        const category = getValue(row, "category");
        const date = normalizeCsvDate(getValue(row, "date", "income_date"));
        const paymentMethod = getValue(row, "payment_method", "paymentmethod");
        const notes = getValue(row, "notes");
        const recurringInput = getValue(row, "recurring").toLowerCase();
        const recurring = recurringInput === "yes" ? "Yes" : recurringInput === "no" || !recurringInput ? "No" : recurringInput;
        const issues = [];

        if (!title) issues.push("title is required");
        if (!amountText || !Number.isFinite(amount) || amount < 0) issues.push("amount must be a valid non-negative number");
        if (!category) issues.push("category is required");
        if (!isValidDate(date)) issues.push("date must be a valid YYYY-MM-DD date");
        if (!["Yes", "No"].includes(recurring)) issues.push("recurring must be Yes or No");

        if (issues.length) {
          errors.push(`Row ${lineNumber}: ${issues.join(", ")}.`);
          return;
        }

        recordsToImport.push({ title, amount, category, date, paymentMethod, notes, recurring });
      });

      if (errors.length) {
        throw new Error(`Import cancelled. ${errors.slice(0, 3).join(" ")}${errors.length > 3 ? ` Plus ${errors.length - 3} more invalid row(s).` : ""}`);
      }
      if (!recordsToImport.length) throw new Error("The CSV contains no income records.");
      if (!window.confirm(`Import ${recordsToImport.length} income record${recordsToImport.length === 1 ? "" : "s"} from ${file.name}? Receipts and existing transfer links aren't included; imported records are new and start with their full amount remaining.`)) return;

      setIsImporting(true);
      const importedRecords = [];
      const failures = [];
      for (let index = 0; index < recordsToImport.length; index += 1) {
        const record = recordsToImport[index];
        const payload = new FormData();
        payload.append("title", record.title);
        payload.append("amount", String(record.amount));
        payload.append("category", record.category);
        payload.append("date", record.date);
        payload.append("paymentMethod", record.paymentMethod);
        payload.append("notes", record.notes);
        payload.append("recurring", record.recurring);

        try {
          const response = await api.post("/incomes", payload);
          if (!response.data?.income) throw new Error("The server did not return the created income record.");
          importedRecords.push(response.data.income);
        } catch (error) {
          failures.push(`Row ${index + 2}: ${error.response?.data?.message || error.message || "server rejected this income record"}`);
        }
      }

      if (importedRecords.length) {
        setIncomes((current) => [...importedRecords, ...current]);
        setCurrentPage(1);
      }
      if (failures.length) {
        toast.error(`${importedRecords.length} imported, ${failures.length} failed. ${failures[0]}`);
      } else {
        toast.success(`${importedRecords.length} income record${importedRecords.length === 1 ? "" : "s"} imported successfully.`);
      }
    } catch (error) {
      toast.error(error.message || "Failed to import income records.");
    } finally {
      setIsImporting(false);
    }
  };

  const totalIncome = filteredIncomes.reduce(
    (total, income) => total + Number(income.amount || 0),
    0,
  );
  const remainingIncome = filteredIncomes.reduce(
    (total, income) => total + Number(income.remaining_amount ?? income.amount ?? 0),
    0,
  );
  const recurringIncome = filteredIncomes
    .filter((income) => income.recurring === "Yes")
    .reduce((total, income) => total + Number(income.amount || 0), 0);

  const totalPages = Math.max(1, Math.ceil(filteredIncomes.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedIncomes = filteredIncomes.slice(
    (safeCurrentPage - 1) * pageSize,
    safeCurrentPage * pageSize,
  );

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  return (
    <div className="space-y-6 pb-20">
      {isIncomePage ? (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
            <IncomeStatCard
              label="Total Income"
              value={totalIncome}
              caption="Income matching filters"
              badge="Filtered"
              color="from-[#0A261B] via-[#0F3A29] to-[#1A5840]"
              glow="bg-sidebar-gold/25"
              iconClass="bg-sidebar-gold/20 text-sidebar-gold-soft ring-sidebar-gold-light/35"
              badgeClass="bg-sidebar-gold/20 text-sidebar-gold-cream ring-sidebar-gold-light/35"
              icon="₹"
              iconStyle="text-2xl"
            />
            <IncomeStatCard
              label="Recurring Income"
              value={recurringIncome}
              caption="Recurring income matching filters"
              badge="Recurring"
              color="from-[#0B3938] via-[#11524F] to-[#19706B]"
              glow="bg-teal-300/20"
              iconClass="bg-white/15 text-teal-100 ring-white/25"
              badgeClass="bg-emerald-400/20 text-emerald-100 ring-emerald-300/35"
              icon="↗"
              iconStyle="text-2xl"
            />
            <IncomeStatCard
              label="Remaining Income"
              value={remainingIncome}
              caption="Available in filtered records"
              badge="Available"
              color="from-[#122D42] via-[#1B4260] to-[#24597E]"
              glow="bg-sky-300/20"
              iconClass="bg-white/15 text-sky-100 ring-white/25"
              badgeClass="bg-sky-300/20 text-sky-100 ring-sky-200/35"
              icon="₹"
              iconStyle="text-2xl"
            />
            <IncomeStatCard
              label="Income Records"
              value={filteredIncomes.length}
              caption="Records matching filters"
              badge="Records"
              color="from-[#4A1421] via-[#6B1C2F] to-[#8C273F]"
              glow="bg-rose-300/20"
              iconClass="bg-white/15 text-rose-100 ring-white/25"
              badgeClass="bg-rose-300/20 text-rose-100 ring-rose-200/35"
              icon="#"
              isCount
              iconStyle="text-2xl"
            />
            <IncomeStatCard
              label="Monthly Budget"
              value={monthlyBudget}
              caption="Your monthly spending limit"
              badge="Budget"
              color="from-[#6E4909] via-[#916110] to-[#BD8819]"
              glow="bg-amber-200/25"
              iconClass="bg-white/15 text-amber-100 ring-white/25"
              badgeClass="bg-amber-200/20 text-amber-100 ring-amber-200/35"
              icon="₹"
              iconStyle="text-2xl"
            />
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-slate-200/80 bg-white p-3.5 sm:p-4">
            <input
              ref={importInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={importCsv}
              aria-label="Import income records from CSV"
            />

            {/* Row 1: Search, Filters & View Toggle */}
            <div className="flex w-full flex-col gap-2.5 lg:flex-row lg:items-center">
              <div className="relative w-full lg:min-w-[240px] lg:flex-1">
                <FiSearch
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  size={16}
                />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder="Search income by title, category..."
                  aria-label="Search income"
                  className="h-10 w-full rounded-xl border border-slate-200/90 bg-slate-50/70 pl-10 pr-4 text-sm font-medium text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-sidebar/40 focus:bg-white focus:ring-2 focus:ring-sidebar/10"
                />
              </div>

              <div className="flex w-full flex-wrap items-center gap-2.5 lg:w-auto lg:flex-nowrap">
                <div className="relative min-w-[135px] flex-1 lg:w-[148px] lg:flex-none">
                  <select
                    value={incomeFilter}
                    onChange={(event) => setIncomeFilter(event.target.value)}
                    aria-label="Filter by income type"
                    className="h-10 w-full cursor-pointer appearance-none rounded-xl border border-slate-200/90 bg-white pl-3.5 pr-9 text-xs font-bold text-slate-700 outline-none transition hover:border-sidebar/30 focus:border-sidebar/40 focus:ring-2 focus:ring-sidebar/10"
                  >
                    <option>All Income</option>
                    <option>Recurring</option>
                    <option>One-time</option>
                  </select>
                  <FiChevronDown
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                    size={15}
                  />
                </div>

                <div className="relative min-w-[140px] flex-1 lg:w-[158px] lg:flex-none">
                  <select
                    value={dateFilter}
                    onChange={(event) => setDateFilter(event.target.value)}
                    aria-label="Filter income by date"
                    className="h-10 w-full cursor-pointer appearance-none rounded-xl border border-slate-200/90 bg-white pl-3.5 pr-9 text-xs font-bold text-slate-700 outline-none transition hover:border-sidebar/30 focus:border-sidebar/40 focus:ring-2 focus:ring-sidebar/10"
                  >
                    {DATE_FILTER_OPTIONS.map((option) => (
                      <option key={option} value={option}>{option}</option>
                    ))}
                  </select>
                  <FiChevronDown
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                    size={15}
                  />
                </div>

                <div className="inline-flex h-10 shrink-0 items-center gap-0.5 rounded-xl border border-slate-200/90 bg-slate-100/80 p-1">
                  <button
                    type="button"
                    aria-label="List view"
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
              </div>
            </div>

            {dateFilter === "Custom Date Range" && (
              <div className="grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2 lg:max-w-lg">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                  <span className="w-9 shrink-0">From</span>
                  <input
                    type="date"
                    value={customStartDate}
                    onChange={(event) => setCustomStartDate(event.target.value)}
                    aria-label="Income start date"
                    className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200/90 bg-slate-50/70 px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-sidebar/40 focus:bg-white focus:ring-2 focus:ring-sidebar/10"
                  />
                </label>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                  <span className="w-9 shrink-0">To</span>
                  <input
                    type="date"
                    value={customEndDate}
                    onChange={(event) => setCustomEndDate(event.target.value)}
                    aria-label="Income end date"
                    className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200/90 bg-slate-50/70 px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-sidebar/40 focus:bg-white focus:ring-2 focus:ring-sidebar/10"
                  />
                </label>
              </div>
            )}

            {/* Row 2: Data Tools (Left) & Primary Actions (Right) */}
            <div className="flex flex-col gap-2.5 border-t border-slate-100 pt-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  disabled={isImporting}
                  title="Import income records from CSV"
                  className="inline-flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 text-xs font-bold text-sidebar transition hover:border-sidebar/30 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none"
                >
                  <FiUpload size={14} />
                  {isImporting ? "Importing..." : "Import CSV"}
                </button>
                <button
                  type="button"
                  onClick={exportCsv}
                  disabled={filteredIncomes.length === 0}
                  title={`Export ${filteredIncomes.length} filtered income records to CSV`}
                  className="inline-flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200/90 bg-white px-3.5 text-xs font-bold text-slate-700 transition hover:border-sidebar/30 hover:bg-emerald-50/50 hover:text-sidebar disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none"
                >
                  <FiDownload size={14} /> Export CSV
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setBudgetDraft(String(monthlyBudget));
                    setIsBudgetModalOpen(true);
                  }}
                  className="inline-flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-sidebar-gold/50 bg-amber-50/70 px-3.5 text-xs font-bold text-amber-900 transition hover:border-sidebar-gold hover:bg-amber-100/80 active:scale-[0.98] sm:flex-none"
                >
                  <FiPlus size={14} /> Set Monthly Budget
                </button>
                <button
                  type="button"
                  onClick={openTransferModal}
                  className="inline-flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#0f5c57] px-4 text-xs font-bold text-white transition hover:bg-[#0d4d49] active:scale-[0.98] sm:flex-none"
                >
                  <FiPlus size={14} /> Add Transfer
                </button>
                <button
                  type="button"
                  onClick={openAddIncome}
                  className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-sidebar px-4 text-xs font-bold text-sidebar-gold-cream transition hover:bg-[#0f3526] active:scale-[0.98] sm:w-auto"
                >
                  <FiPlus size={15} /> Add New Income
                </button>
              </div>
            </div>
          </div>
          <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
            {viewMode === "table" ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-sidebar-gold/25 bg-sidebar text-xs uppercase tracking-wider text-sidebar-gold-dot">
                    <tr>
                      <th className="rounded-tl-xl px-4 py-4">S No</th>
                      <th className="px-4 py-4">Title</th>
                      <th className="px-4 py-4">Category</th>
                      <th className="px-4 py-4">Amount</th>
                      <th className="px-4 py-4">Remaining</th>
                      <th className="px-4 py-4">Date</th>
                      <th className="px-4 py-4">Payment</th>
                      <th className="rounded-tr-xl px-4 py-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedIncomes.map((income, index) => (
                      <tr key={income.id} className="text-slate-700">
                        <td className="px-4 py-4 font-bold text-slate-500">
                          {(safeCurrentPage - 1) * pageSize + index + 1}
                        </td>
                        <td className="px-6 py-4 font-bold">{income.title}</td>
                        <td className="px-6 py-4">{income.category}</td>
                        <td className="px-6 py-4 font-bold">
                          ₹
                          {Number(income.amount).toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                          })}
                        </td>
                        <td className="px-6 py-4 font-black text-[#00bfa5]">
                          ₹
                          {Number(
                            income.remaining_amount ?? income.amount,
                          ).toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                          })}
                        </td>
                        <td className="px-6 py-4">{formatDateOnly(income.income_date)}</td>
                        <td className="px-6 py-4">
                          {income.payment_method || "-"}
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => openViewIncome(income)}
                              className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 transition-all hover:bg-blue-500 hover:text-white"
                              title="View income"
                            >
                              <FiEye size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditIncome(income)}
                              className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-600 transition-all hover:bg-violet-500 hover:text-white"
                              title="Edit income"
                            >
                              <FiEdit2 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteIncome(income.id)}
                              className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-50 text-red-600 transition-all hover:bg-red-500 hover:text-white"
                              title="Delete income"
                            >
                              <FiTrash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2 xl:grid-cols-3">
                {paginatedIncomes.map((income) => (
                  <div
                    key={income.id}
                    className="rounded-xl border border-slate-100 bg-slate-50 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-slate-800">
                          {income.title}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {income.category || "Uncategorized"}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[11px] text-slate-400 line-through">
                          ₹
                          {Number(income.amount).toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                          })}
                        </p>
                        <p className="text-sm font-black text-[#00bfa5]">
                          ₹
                          {Number(
                            income.remaining_amount ?? income.amount,
                          ).toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                          })}
                        </p>
                      </div>
                    </div>
                    <p className="mt-4 text-[11px] text-slate-500">
                      {formatDateOnly(income.income_date)} · {income.payment_method || "-"}
                    </p>
                    <div className="mt-4 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => openViewIncome(income)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 transition-all hover:bg-blue-500 hover:text-white"
                        title="View income"
                      >
                        <FiEye size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditIncome(income)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-600 transition-all hover:bg-violet-500 hover:text-white"
                        title="Edit income"
                      >
                        <FiEdit2 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteIncome(income.id)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-50 text-red-600 transition-all hover:bg-red-500 hover:text-white"
                        title="Delete income"
                      >
                        <FiTrash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {filteredIncomes.length === 0 && (
              <p className="p-8 text-center text-sm font-semibold text-slate-400">
                No income records found.
              </p>
            )}
          </div>

          {filteredIncomes.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-white px-5 py-4">
              <p className="text-xs font-semibold text-slate-500 tabular-nums">
                Showing{" "}
                <span className="font-bold text-slate-800">
                  {Math.min((safeCurrentPage - 1) * pageSize + 1, filteredIncomes.length)}
                </span>{" "}
                to{" "}
                <span className="font-bold text-slate-800">
                  {Math.min(safeCurrentPage * pageSize, filteredIncomes.length)}
                </span>{" "}
                of <span className="font-bold text-sidebar">{filteredIncomes.length}</span>{" "}
                {filteredIncomes.length === 1 ? "income" : "incomes"}
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500">
                  <span>Per page</span>
                  <select
                    value={pageSize}
                    aria-label="Incomes per page"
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
        </>
      ) : (
        <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm">
          <p className="text-sm font-semibold text-slate-400">
            No billing records found.
          </p>
        </div>
      )}

      {isBudgetModalOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-[2rem] bg-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between gap-4 border-b border-sidebar-gold/25 bg-sidebar px-6 py-5 text-white sm:px-8 sm:py-6">
              <div>
                <h2 className="text-2xl font-black tracking-tight text-white">
                  Set Budget
                </h2>
                <p className="mt-1 text-[10px] font-black uppercase tracking-[0.2em] text-sidebar-gold-soft">
                  Monthly Budget
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsBudgetModalOpen(false)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white/85 transition-all hover:bg-white/20 hover:text-white"
                aria-label="Close monthly budget form"
              >
                <FiX size={18} />
              </button>
            </div>

            <form
              onSubmit={async (event) => {
                event.preventDefault();
                const value = Number(budgetDraft || 0);
                if (!Number.isFinite(value) || value < 0) {
                  toast.error("Please enter a valid monthly budget amount.");
                  return;
                }

                try {
                  await api.put("/incomes/monthly-budget", { monthly_budget: value });
                  setMonthlyBudget(value);
                  setIsBudgetModalOpen(false);
                  toast.success("Monthly budget updated successfully!");
                } catch (error) {
                  console.error("Save Monthly Budget Error:", error);
                  toast.error(error.response?.data?.message || "Failed to save monthly budget.");
                }
              }}
              className="space-y-5 px-6 py-6"
            >
              <label>
                <span className="mb-2 block text-sm font-bold text-slate-700">
                  Monthly Budget Amount
                </span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={budgetDraft}
                  onChange={(event) => setBudgetDraft(event.target.value)}
                  placeholder="Enter amount"
                  className="w-full rounded-lg border border-slate-200 px-4 py-3 outline-none focus:border-blue-500"
                  required
                />
              </label>

              <div className="-mx-6 -mb-6 mt-2 flex items-center justify-end gap-3 border-t border-slate-200/80 bg-slate-50/80 px-6 py-4">
                <button
                  type="button"
                  onClick={() => setIsBudgetModalOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-600 transition-all hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-sidebar px-4 py-2.5 text-sm font-bold text-sidebar-gold-cream shadow-md shadow-sidebar/20 transition-all hover:bg-[#0f3526]"
                >
                  Save Budget
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isTransferModalOpen && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-5" onMouseDown={(event) => { if (event.target === event.currentTarget) closeTransferModal(); }}>
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="income-transfer-title"
            className="relative flex max-h-[94vh] w-full max-w-7xl flex-col overflow-hidden rounded-[2rem] bg-white shadow-2xl"
          >
            <header className="flex shrink-0 items-center justify-between gap-4 border-b border-sidebar-gold/25 bg-sidebar px-6 py-5 text-white sm:px-8 sm:py-6">
              <div>
                <h2 id="income-transfer-title" className="text-2xl font-black tracking-tight text-white">Add Transfer</h2>
                <p className="mt-1 text-[10px] font-black uppercase tracking-[0.2em] text-sidebar-gold-soft">Income Management</p>
              </div>
              <button type="button" onClick={closeTransferModal} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white/85 transition-all hover:bg-white/20 hover:text-white" aria-label="Close transfer dialog">
                <FiX size={18} />
              </button>
            </header>

            <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[minmax(0,1.15fr)_minmax(340px,0.85fr)]">
              <section className="min-w-0 border-b border-slate-200 p-4 sm:p-6 lg:border-b-0 lg:border-r" aria-label="Transfer list">
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="font-bold text-slate-900">Transfer List</h3>
                    <p className="mt-1 text-xs text-slate-500">Select a transfer to use its remaining amount.</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">{filteredTransferRecords.length} records</span>
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                      Income
                      <select
                        value={transferIncomeFilter}
                        onChange={(event) => setTransferIncomeFilter(event.target.value)}
                        className="max-w-56 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 outline-none focus:border-teal-600"
                      >
                        <option value="all">All Income</option>
                        {incomes.map((income) => (
                          <option key={income.id} value={income.id}>{income.title} · {income.category}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="min-w-[1120px] w-full text-left text-xs">
                    <thead className="border-b border-sidebar-gold/25 bg-sidebar text-[10px] uppercase tracking-wide text-sidebar-gold-dot">
                      <tr>
                        <th className="rounded-tl-xl px-4 py-4">Transfer ID / Date</th>
                        <th className="px-4 py-4">Income Title</th>
                        <th className="px-4 py-4">Transfer Title</th>
                        <th className="px-4 py-4 text-right">Previous</th>
                        <th className="px-4 py-4 text-right">Transfer</th>
                        <th className="px-4 py-4 text-right">Remaining</th>
                        <th className="px-4 py-4">Notes</th>
                        <th className="rounded-tr-xl px-4 py-4">Created by / at</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredTransferRecords.map((transfer) => {
                        const isSelected = String(transfer.id) === String(selectedTransferId);
                        return (
                          <tr
                            key={transfer.id}
                            onClick={() => selectTransferRecord(transfer)}
                            onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") selectTransferRecord(transfer); }}
                            role="button"
                            tabIndex={0}
                            aria-pressed={isSelected}
                            className={`cursor-pointer align-top transition-colors focus:outline-none focus:ring-2 focus:ring-inset focus:ring-teal-600 ${isSelected ? "bg-teal-50" : "hover:bg-slate-50"}`}
                          >
                            <td className="whitespace-nowrap px-3 py-3">
                              <span className="block font-bold text-slate-800">TR{String(transfer.id).padStart(3, "0")}</span>
                              <span className="mt-1 block text-slate-500">{formatDateOnly(transfer.transfer_date)}</span>
                            </td>
                            <td className="max-w-36 px-3 py-3 font-medium text-slate-700">{transfer.source_income_title || transfer.source_income_category || transfer.transfer_from || "Account"}</td>
                            <td className="max-w-36 px-3 py-3 font-medium text-slate-700">{transfer.title || transfer.category || transfer.transfer_to || "Account"}</td>
                            <td className="whitespace-nowrap px-3 py-3 text-right font-semibold text-slate-700">{formatMoney(transfer.amount)}</td>
                            <td className="whitespace-nowrap px-3 py-3 text-right font-semibold text-slate-700">{formatMoney(transfer.amount)}</td>
                            <td className="whitespace-nowrap px-3 py-3 text-right font-bold text-teal-700">{formatMoney(transfer.remaining_amount ?? transfer.amount)}</td>
                            <td className="max-w-44 px-3 py-3">
                              <span className="block line-clamp-2 text-slate-600">{transfer.notes || "-"}</span>
                            </td>
                            <td className="max-w-40 px-3 py-3">
                              <span className="block text-slate-700">{transfer.created_by_name || transfer.created_by || "-"}</span>
                              <span className="mt-1 block text-slate-500">{formatDateTime(transfer.created_at)}</span>
                            </td>
                          </tr>
                        );
                      })}
                      {!isTransferLoading && filteredTransferRecords.length === 0 && (
                        <tr><td colSpan="8" className="px-4 py-10 text-center text-sm text-slate-500">No transfer records are available.</td></tr>
                      )}
                      {isTransferLoading && (
                        <tr><td colSpan="8" className="px-4 py-10 text-center text-sm text-slate-500">Loading transfers...</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="min-w-0 p-4 sm:p-6">
                {selectedTransferRecord ? (
                  <>
                    <div className="mb-5">
                      <p className="text-xs font-bold uppercase tracking-wider text-teal-700">Selected transfer</p>
                      <h3 className="mt-1 text-lg font-bold text-slate-900">TR{String(selectedTransferRecord.id).padStart(3, "0")} · {selectedTransferRecord.title || selectedTransferRecord.category}</h3>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <div className="rounded-lg border border-slate-200 p-3">
                        <p className="text-[10px] font-bold uppercase text-slate-500">Previous Amount</p>
                        <p className="mt-1 font-bold text-slate-900">{formatMoney(selectedTransferRecord.amount)}</p>
                      </div>
                      <div className="rounded-lg border border-slate-200 p-3">
                        <p className="text-[10px] font-bold uppercase text-slate-500">Completed Amount</p>
                        <p className="mt-1 font-bold text-slate-900">{formatMoney(completedTransferAmount)}</p>
                      </div>
                      <div className="rounded-lg border border-teal-200 bg-teal-50 p-3">
                        <p className="text-[10px] font-bold uppercase text-teal-800">Current Remaining</p>
                        <p className="mt-1 font-bold text-teal-900">{formatMoney(currentTransferRemaining)}</p>
                      </div>
                    </div>

                    <form id="add-transfer-form" onSubmit={submitTransferHistory} className="mt-5 space-y-4">
                      <label className="block">
                        <span className="mb-1.5 block text-sm font-semibold text-slate-700">Income to Add</span>
                        <select
                          value={transferForm.incomeId}
                          onChange={(event) => {
                            setTransferForm((current) => ({ ...current, incomeId: event.target.value, amount: "" }));
                            setTransferValidation("");
                          }}
                          required
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                        >
                          <option value="">Select income</option>
                          {incomes.map((income) => (
                            <option key={income.id} value={income.id}>
                              {income.title} · {formatMoney(income.remaining_amount ?? income.amount)} available
                            </option>
                          ))}
                        </select>
                      </label>
                      {selectedFundingIncome && (
                        <p className="-mt-2 text-xs text-slate-500">Available from {selectedFundingIncome.title}: {formatMoney(fundingIncomeAvailable)}</p>
                      )}

                      <label className="block">
                        <span className="mb-1.5 block text-sm font-semibold text-slate-700">New Extra Amount</span>
                        <input
                          type="number"
                          min="0.01"
                          max={fundingIncomeAvailable}
                          step="0.01"
                          value={transferForm.amount}
                          onChange={(event) => {
                            const value = event.target.value;
                            setTransferForm((current) => ({ ...current, amount: value }));
                            setTransferValidation(Number(value) > fundingIncomeAvailable ? "Extra amount cannot exceed the selected income balance." : "");
                          }}
                          disabled={!transferForm.incomeId || fundingIncomeAvailable <= 0}
                          required
                          className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100 disabled:bg-slate-100"
                        />
                      </label>

                      <label className="block">
                        <span className="mb-1.5 block text-sm font-semibold text-slate-700">Purpose</span>
                        <select
                          value={transferForm.purpose}
                          onChange={(event) => setTransferForm((current) => ({ ...current, purpose: event.target.value, customPurpose: "" }))}
                          disabled={!transferForm.incomeId || fundingIncomeAvailable <= 0}
                          required
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100 disabled:bg-slate-100"
                        >
                          <option value="">Select purpose</option>
                          {["Expense", "Budget", "Purchase", "Salary", "Maintenance", "Marketing", "Other"].map((purpose) => <option key={purpose}>{purpose}</option>)}
                        </select>
                      </label>
                      {transferForm.purpose === "Other" && (
                        <label className="block">
                          <span className="mb-1.5 block text-sm font-semibold text-slate-700">Custom Purpose</span>
                          <input
                            value={transferForm.customPurpose}
                            onChange={(event) => setTransferForm((current) => ({ ...current, customPurpose: event.target.value }))}
                            disabled={!transferForm.incomeId || fundingIncomeAvailable <= 0}
                            required
                            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100 disabled:bg-slate-100"
                          />
                        </label>
                      )}
                      <label className="block">
                        <span className="mb-1.5 block text-sm font-semibold text-slate-700">Reason</span>
                        <textarea
                          rows="3"
                          value={transferForm.reason}
                          onChange={(event) => setTransferForm((current) => ({ ...current, reason: event.target.value }))}
                          disabled={!transferForm.incomeId || fundingIncomeAvailable <= 0}
                          placeholder="Add a note about this transfer"
                          className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100 disabled:bg-slate-100"
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1.5 block text-sm font-semibold text-slate-700">Transfer Date</span>
                        <input
                          type="date"
                          value={transferForm.date}
                          onChange={(event) => setTransferForm((current) => ({ ...current, date: event.target.value }))}
                          disabled={!transferForm.incomeId || fundingIncomeAvailable <= 0}
                          required
                          className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100 disabled:bg-slate-100"
                        />
                      </label>

                      <div className="rounded-xl border border-teal-200 bg-teal-50 p-4" aria-live="polite">
                        <div className="flex items-center justify-between gap-3 text-sm">
                          <span className="font-medium text-slate-600">Current remaining</span>
                          <span className="font-semibold text-slate-900">{formatMoney(currentTransferRemaining)}</span>
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-3 text-sm">
                          <span className="font-medium text-slate-600">New extra amount</span>
                          <span className="font-semibold text-slate-900">{formatMoney(newTransferAmount)}</span>
                        </div>
                        <div className="mt-3 flex items-center justify-between gap-3 border-t border-teal-200 pt-3">
                          <span className="font-bold text-teal-900">Total transfer</span>
                          <span className="text-lg font-black text-teal-900">{formatMoney(newTransferRemaining)}</span>
                        </div>
                      </div>
                      {transferValidation && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{transferValidation}</p>}
                    </form>

                    <div className="mt-6 border-t border-slate-200 pt-5">
                      <div className="mb-3 flex items-center justify-between">
                        <h4 className="font-bold text-slate-900">Transfer History</h4>
                        <span className="text-xs text-slate-500">{transferHistory.length} entries</span>
                      </div>
                      {isHistoryLoading ? (
                        <p className="py-5 text-center text-sm text-slate-500">Loading history...</p>
                      ) : transferHistory.length ? (
                        <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                          {transferHistory.map((entry) => (
                            <article key={entry.history_key || entry.id} className="rounded-lg border border-slate-200 p-3">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                  <p className="text-xs font-bold text-slate-900">TR{String(entry.id).padStart(3, "0")} · {entry.event_type || entry.purpose}</p>
                                  <p className="mt-1 text-xs text-slate-500">{formatDateOnly(entry.transfer_date)} · {entry.created_by_name || entry.created_by || "-"} · {formatDateTime(entry.created_at)}</p>
                                </div>
                                <div className="text-right">
                                  <p className="font-bold text-teal-700">{formatMoney(entry.amount)}</p>
                                  <span className="text-[10px] font-bold uppercase text-emerald-700">Completed</span>
                                </div>
                              </div>
                              <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                                <p><span className="block text-slate-500">Previous</span><b>{formatMoney(entry.previous_amount)}</b></p>
                                <p><span className="block text-slate-500">Transfer</span><b>{formatMoney(entry.amount)}</b></p>
                                <p><span className="block text-slate-500">Remaining</span><b>{formatMoney(entry.remaining_amount)}</b></p>
                              </div>
                              {entry.reason && <p className="mt-2 border-t border-slate-100 pt-2 text-xs leading-5 text-slate-600">{entry.reason}</p>}
                            </article>
                          ))}
                        </div>
                      ) : (
                        <p className="rounded-lg bg-slate-50 px-3 py-5 text-center text-sm text-slate-500">No additional transfers recorded.</p>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="flex min-h-64 flex-col items-center justify-center text-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-50 text-teal-700"><FiPlus size={21} /></div>
                    <h3 className="mt-4 font-bold text-slate-900">Choose a transfer</h3>
                    <p className="mt-1 max-w-xs text-sm leading-6 text-slate-500">Select a record from the list to review its available amount and add to its transfer history.</p>
                  </div>
                )}
              </section>
            </div>

            <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-slate-200/80 bg-slate-50/80 px-4 py-3 sm:px-6">
              <button type="button" onClick={closeTransferModal} className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">Cancel</button>
              <button
                type="button"
                disabled={!selectedTransferRecord || isTransferSaving}
                onClick={() => { setTransferForm(initialTransferForm()); setTransferValidation(""); }}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >Reset</button>
              <button
                type="submit"
                form="add-transfer-form"
                disabled={!selectedTransferRecord || isTransferSaving || !transferForm.incomeId || fundingIncomeAvailable <= 0}
                className="rounded-lg bg-sidebar px-5 py-2.5 text-sm font-bold text-sidebar-gold-cream shadow-md shadow-sidebar/20 transition hover:bg-[#0f3526] disabled:cursor-not-allowed disabled:opacity-50"
              >{isTransferSaving ? "Saving..." : "Save Transfer"}</button>
            </footer>
          </section>
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 z-100 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-[2rem] bg-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between gap-4 border-b border-sidebar-gold/25 bg-sidebar px-6 py-5 text-white sm:px-8 sm:py-6">
              <div>
                <h2 className="text-2xl font-black tracking-tight text-white">
                  {editingIncomeId ? "Edit Income" : "Add Income"}
                </h2>
                <p className="mt-1 text-[10px] font-black uppercase tracking-[0.2em] text-sidebar-gold-soft">
                  Income Management
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white/85 transition-all hover:bg-white/20 hover:text-white"
                aria-label="Close add income form"
              >
                <FiX size={18} />
              </button>
            </div>

            <form
              onSubmit={submitIncome}
              className="flex-1 overflow-y-auto space-y-5 px-6 py-6 sm:px-8"
            >
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <label className="sm:col-span-2">
                  <span className="mb-2 block text-sm font-bold text-slate-700">
                    Income Title <b className="text-red-500">*</b>
                  </span>
                  <input
                    name="title"
                    value={form.title}
                    onChange={updateField}
                    required
                    placeholder="e.g. Freelance payment"
                    className="w-full rounded-lg border border-slate-200 px-4 py-3 outline-none focus:border-purple-500"
                  />
                </label>
                <label>
                  <span className="mb-2 block text-sm font-bold text-slate-700">
                    Amount <b className="text-red-500">*</b>
                  </span>
                  <input
                    name="amount"
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.amount}
                    onChange={updateField}
                    required
                    placeholder="0.00"
                    className="w-full rounded-lg border border-slate-200 px-4 py-3 outline-none focus:border-purple-500"
                  />
                </label>
                <label>
                  <span className="mb-2 block text-sm font-bold text-slate-700">
                    Income Category <b className="text-red-500">*</b>
                  </span>
                  <select
                    name="category"
                    value={form.category}
                    onChange={updateField}
                    required
                    className="w-full rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:border-purple-500"
                  >
                    <option value="">{incomeCategoryOptions.length ? "Select category" : "No income categories available"}</option>
                    {incomeCategoryOptions.map((category) => (
                      <option key={category} value={category}>{category}</option>
                    ))}
                  </select>
                </label>
                <label>
                  <span className="mb-2 block text-sm font-bold text-slate-700">
                    Date <b className="text-red-500">*</b>
                  </span>
                  <input
                    name="date"
                    type="date"
                    value={form.date}
                    onChange={updateField}
                    required
                    className="w-full rounded-lg border border-slate-200 px-4 py-3 outline-none focus:border-purple-500"
                  />
                </label>
                <label>
                  <span className="mb-2 block text-sm font-bold text-slate-700">
                    Payment Method
                  </span>
                  <select
                    name="paymentMethod"
                    value={form.paymentMethod}
                    onChange={updateField}
                    className="w-full rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:border-purple-500"
                  >
                    <option>Cash</option>
                    <option>Bank Transfer</option>
                    <option>UPI</option>
                    <option>Card</option>
                    <option>Other</option>
                  </select>
                </label>
                <label className="sm:col-span-2">
                  <span className="mb-2 block text-sm font-bold text-slate-700">
                    Description / Notes
                  </span>
                  <textarea
                    name="notes"
                    value={form.notes}
                    onChange={updateField}
                    rows="3"
                    placeholder="Add any useful details..."
                    className="w-full resize-none rounded-lg border border-slate-200 px-4 py-3 outline-none focus:border-purple-500"
                  />
                </label>
                <fieldset>
                  <legend className="mb-2 text-sm font-bold text-slate-700">
                    Recurring Income
                  </legend>
                  <div className="flex gap-5 pt-1">
                    {["Yes", "No"].map((option) => (
                      <label
                        key={option}
                        className="flex items-center gap-2 text-sm font-semibold text-slate-600"
                      >
                        <input
                          type="radio"
                          name="recurring"
                          value={option}
                          checked={form.recurring === option}
                          onChange={updateField}
                          className="accent-purple-700"
                        />{" "}
                        {option}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div>
                  <span className="mb-2 block text-sm font-bold text-slate-700">
                    Attachment / Receipt{" "}
                    <small className="font-normal text-slate-400">
                      (Optional)
                    </small>
                  </span>

                  {/* ── Existing receipt preview (edit mode only) ── */}
                  {existingAttachment && !form.attachment && (
                    <div className="mb-3 flex items-start gap-3 rounded-xl border border-purple-200 bg-purple-50 p-3">
                      <div className="shrink-0">
                        {/\.(jpg|jpeg|png|gif|webp|svg)$/i.test(existingAttachment) ? (
                          <a
                            href={`${import.meta.env.VITE_API_URL.replace("/api", "")}${existingAttachment}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <img
                              src={`${import.meta.env.VITE_API_URL.replace("/api", "")}${existingAttachment}`}
                              alt="Current receipt"
                              className="h-20 w-20 rounded-lg border border-purple-200 object-cover shadow-sm hover:opacity-90 transition-opacity"
                            />
                          </a>
                        ) : (
                          <a
                            href={`${import.meta.env.VITE_API_URL.replace("/api", "")}${existingAttachment}`}
                            target="_blank"
                            rel="noreferrer"
                            className="flex h-20 w-20 items-center justify-center rounded-lg border border-purple-200 bg-white text-purple-600 shadow-sm hover:bg-purple-100 transition-colors"
                          >
                            <FiFileText size={24} />
                          </a>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-black uppercase tracking-widest text-purple-600">Current Receipt</p>
                        <a
                          href={`${import.meta.env.VITE_API_URL.replace("/api", "")}${existingAttachment}`}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 block truncate text-xs font-semibold text-slate-600 hover:text-purple-700 hover:underline"
                        >
                          {existingAttachment.split("/").pop()}
                        </a>
                        <p className="mt-1 text-[10px] text-slate-400">Upload a new file below to replace it</p>
                      </div>
                    </div>
                  )}

                  {/* ── File picker ── */}
                  <label className="flex items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-500 cursor-pointer hover:border-purple-400 hover:bg-purple-50 transition-all">
                    <FiUpload />
                    <input
                      name="attachment"
                      type="file"
                      accept="image/*,.pdf"
                      onChange={(e) => {
                        updateField(e);
                      }}
                      className="min-w-0 text-xs"
                    />
                  </label>
                </div>
              </div>
              <div className="-mx-6 -mb-6 flex justify-end gap-3 border-t border-slate-200/80 bg-slate-50/80 px-6 py-4 sm:-mx-8 sm:px-8">
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-xl bg-sidebar px-5 py-2.5 text-sm font-bold text-sidebar-gold-cream shadow-md shadow-sidebar/20 transition hover:bg-[#0f3526] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSaving ? "Saving..." : editingIncomeId ? "Update Income" : "Save Income"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

const IncomeStatCard = ({
  label,
  value,
  caption,
  badge,
  color,
  glow = "bg-white/15",
  iconClass = "bg-white/15 text-white ring-white/25",
  badgeClass = "bg-white/15 text-white ring-white/25",
  icon,
  isCount = false,
  iconStyle = "text-2xl",
}) => (
  <div
    className={`group relative isolate flex min-h-[172px] flex-col justify-between overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br ${color} p-5 text-white shadow-[0_14px_32px_-16px_rgba(10,38,27,0.45)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_22px_40px_-16px_rgba(10,38,27,0.55)]`}
  >
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sidebar-gold-light/55 to-transparent" />
    <div aria-hidden="true" className={`pointer-events-none absolute -right-10 -top-10 -z-10 h-36 w-36 rounded-full blur-2xl ${glow}`} />
    <div aria-hidden="true" className="pointer-events-none absolute -bottom-10 -right-8 -z-10 h-32 w-32 rounded-full border border-white/[0.08]" />
    <div aria-hidden="true" className="pointer-events-none absolute -bottom-16 -right-14 -z-10 h-44 w-44 rounded-full border border-white/[0.05]" />

    <div className="flex items-start justify-between gap-2.5">
      <div className="min-w-0">
        <p className="truncate text-[10.5px] font-bold uppercase tracking-[0.13em] text-white/75">
          {label}
        </p>
        <h2 className="mt-3 text-[1.6rem] font-extrabold leading-none tracking-tight text-white tabular-nums xl:text-[1.75rem]">
          {isCount
            ? value
            : `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`}
        </h2>
      </div>
      <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl font-black ring-1 backdrop-blur-sm transition-transform duration-300 group-hover:scale-110 ${iconClass} ${iconStyle}`}>
        {icon}
      </div>
    </div>

    <div className="mt-6 flex items-center gap-2 border-t border-white/12 pt-3.5">
      <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold ring-1 backdrop-blur-sm ${badgeClass}`}>
        {badge}
      </span>
      <span className="truncate text-[11px] font-medium text-white/65">
        {caption}
      </span>
    </div>
  </div>
);

export default Income;
