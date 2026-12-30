import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  CalendarClock,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock3,
  Download,
  Eye,
  LayoutGrid,
  ListChecks,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "react-hot-toast";
import api from "../../api";
import { formatDateOnly } from "../../utils/date";
import { DATE_FILTER_OPTIONS, matchesDateRange, resolveDateRange } from "../../utils/dateRange";

const createEmptyForm = () => {
  const now = new Date();
  const localDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const localDateTime = `${localDate}T${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  return {
    title: "",
    description: "",
    amount: "",
    priority: "Medium",
    status: "Pending",
    dueDate: localDate,
    reminderAt: localDateTime,
  };
};

const formatAmount = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value));

const STATUS_OPTIONS = ["Pending", "In Progress", "Completed"];
const PRIORITY_OPTIONS = ["High", "Medium", "Low"];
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

const TODO_CSV_COLUMNS = ["title", "description", "amount", "priority", "status", "due_date", "reminder_at"];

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

const formatDate = (value) =>
  value
    ? formatDateOnly(value, "en-IN", { day: "2-digit", month: "short", year: "numeric" })
    : "Not set";

const formatDateTime = (value) => {
  if (!value) return "Not set";
  const normalized = typeof value === "string" ? value.replace(" ", "T") : value;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime())
    ? "Not set"
    : date.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
};

const todayKey = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

const TodoList = () => {
  const [tasks, setTasks] = useState([]);
  const [form, setForm] = useState(createEmptyForm);
  const [editingId, setEditingId] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [viewingTask, setViewingTask] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const saveInFlight = useRef(false);
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState("list");
  const [statusFilter, setStatusFilter] = useState("All");
  const [priorityFilter, setPriorityFilter] = useState("Any priority");
  const [dateFilter, setDateFilter] = useState("This Month");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const importInputRef = useRef(null);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    const fetchTasks = async () => {
      setLoading(true);
      try {
        const response = await api.get("/todos");
        setTasks(Array.isArray(response.data?.data) ? response.data.data : []);
      } catch (error) {
        console.error("Todo list fetch failed:", error);
        toast.error(error?.response?.data?.message || "Unable to load your tasks.");
      } finally {
        setLoading(false);
      }
    };
    fetchTasks();
  }, []);

  useEffect(() => {
    if (!formOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape" && !saving) resetForm();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [formOpen, saving]);

  const completedCount = tasks.filter((task) => task.status === "Completed").length;
  const pendingCount = tasks.filter((task) => task.status === "Pending").length;
  const inProgressCount = tasks.filter((task) => task.status === "In Progress").length;
  const progress = tasks.length ? Math.round((completedCount / tasks.length) * 100) : 0;

  const filteredTasks = useMemo(() => {
    const query = search.trim().toLowerCase();
    const dateRange = resolveDateRange(dateFilter, customStartDate, customEndDate);
    return tasks.filter((task) => {
      const matchesSearch =
        !query ||
        `${task.title || ""} ${task.description || ""}`.toLowerCase().includes(query);
      const matchesStatus = statusFilter === "All" || task.status === statusFilter;
      const matchesPriority =
        priorityFilter === "Any priority" || task.priority === priorityFilter;
      const matchesDate = matchesDateRange(task.dueDate, dateRange);
      return matchesSearch && matchesStatus && matchesPriority && matchesDate;
    });
  }, [tasks, search, statusFilter, priorityFilter, dateFilter, customStartDate, customEndDate]);

  const orderedTasks = useMemo(
    () => [
      ...filteredTasks.filter((task) => task.status !== "Completed"),
      ...filteredTasks.filter((task) => task.status === "Completed"),
    ],
    [filteredTasks],
  );
  const totalPages = Math.max(1, Math.ceil(orderedTasks.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const pageStartIndex = (safeCurrentPage - 1) * pageSize;
  const pageTasks = orderedTasks.slice(pageStartIndex, pageStartIndex + pageSize);
  const pagePendingTasks = pageTasks.filter((task) => task.status !== "Completed");
  const pageCompletedTasks = pageTasks.filter((task) => task.status === "Completed");

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, priorityFilter, dateFilter, customStartDate, customEndDate]);

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);

  useEffect(() => {
    if (!viewingTask) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setViewingTask(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [viewingTask]);

  const resetForm = () => {
    setForm(createEmptyForm());
    setEditingId(null);
    setFormOpen(false);
  };

  const openNewTaskForm = () => {
    setForm(createEmptyForm());
    setEditingId(null);
    setFormOpen(true);
  };

  const submitTask = async (event) => {
    event.preventDefault();
    if (saveInFlight.current) return;
    if (!form.title.trim()) {
      toast.error("Enter a task title before saving.");
      return;
    }

    saveInFlight.current = true;
    setSaving(true);
    try {
      const payload = {
        ...form,
        title: form.title.trim(),
        description: form.description.trim(),
      };
      if (editingId !== null) {
        const response = await api.put(`/todos/${editingId}`, payload);
        const updatedTask = response.data?.data;
        setTasks((current) =>
          current.map((task) => (task.id === editingId ? updatedTask : task)),
        );
        toast.success(response.data?.message || "Task updated.");
      } else {
        const response = await api.post("/todos", payload);
        setTasks((current) => [response.data.data, ...current]);
        setCurrentPage(1);
        toast.success(response.data?.message || "Task added.");
      }
      resetForm();
    } catch (error) {
      console.error("Todo task save failed:", error);
      toast.error(error?.response?.data?.message || "Unable to save this task.");
    } finally {
      saveInFlight.current = false;
      setSaving(false);
    }
  };

  const editTask = (task) => {
    setForm({
      title: task.title || "",
      description: task.description || "",
      amount: task.amount ?? "",
      priority: task.priority || "Medium",
      status: task.status || "Pending",
      dueDate: task.dueDate || "",
      reminderAt: task.reminderAt || "",
    });
    setEditingId(task.id);
    setFormOpen(true);
  };

  const changeTaskStatus = async (task, status) => {
    try {
      const response = await api.put(`/todos/${task.id}`, { ...task, status });
      setTasks((current) =>
        current.map((item) => (item.id === task.id ? response.data.data : item)),
      );
      setViewingTask((current) =>
        current?.id === task.id ? response.data.data : current,
      );
      toast.success(status === "Completed" ? "Task completed." : "Task marked as pending.");
    } catch (error) {
      console.error("Todo task status update failed:", error);
      toast.error(error?.response?.data?.message || "Unable to update task status.");
    }
  };

  const deleteTask = async (task) => {
    if (!window.confirm(`Delete "${task.title}"? This action cannot be undone.`)) return;
    try {
      const response = await api.delete(`/todos/${task.id}`);
      setTasks((current) => current.filter((item) => item.id !== task.id));
      if (editingId === task.id) resetForm();
      setViewingTask((current) => (current?.id === task.id ? null : current));
      toast.success(response.data?.message || "Task deleted.");
    } catch (error) {
      console.error("Todo task delete failed:", error);
      toast.error(error?.response?.data?.message || "Unable to delete this task.");
    }
  };

  const exportCsv = () => {
    const rows = [
      TODO_CSV_COLUMNS,
      ...filteredTasks.map((task) => [
        task.title,
        task.description,
        task.amount,
        task.priority,
        task.status,
        formatCsvDate(task.dueDate),
        task.reminderAt,
      ]),
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `life-ledger-tasks-${todayKey()}.csv`;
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
      if (rows.length < 2) throw new Error("The CSV must include a header and at least one task.");

      const headers = rows[0].map((header) => header.trim().toLowerCase().replace(/\s+/g, "_"));
      const headerIndexes = new Map(headers.map((header, index) => [header, index]));
      const findColumn = (...names) => names.find((name) => headerIndexes.has(name));
      if (!findColumn("title")) throw new Error("The CSV must include a title column.");

      const getValue = (row, ...names) => {
        const column = findColumn(...names);
        return column ? String(row[headerIndexes.get(column)] ?? "").trim() : "";
      };
      const tasksToImport = [];
      const errors = [];

      rows.slice(1).forEach((row, index) => {
        const lineNumber = index + 2;
        const title = getValue(row, "title");
        const amount = getValue(row, "amount");
        const priorityInput = getValue(row, "priority");
        const statusInput = getValue(row, "status");
        const dueDate = normalizeCsvDate(getValue(row, "due_date", "duedate"));
        const reminderAt = getValue(row, "reminder_at", "reminderat", "reminder").replace(" ", "T");
        const priority = PRIORITY_OPTIONS.find((option) => option.toLowerCase() === priorityInput.toLowerCase()) || "";
        const status = STATUS_OPTIONS.find((option) => option.toLowerCase() === statusInput.toLowerCase()) || "";
        const issues = [];

        if (!title) issues.push("title is required");
        if (title.length > 255) issues.push("title must be 255 characters or fewer");
        if (amount && (!/^\d{1,10}(\.\d{1,2})?$/.test(amount) || !Number.isFinite(Number(amount)))) {
          issues.push("amount must be non-negative with up to 2 decimal places");
        }
        if (priorityInput && !priority) issues.push("priority must be High, Medium, or Low");
        if (statusInput && !status) issues.push("status must be Pending, In Progress, or Completed");
        if (dueDate && !isValidDate(dueDate)) issues.push("due_date must be a valid YYYY-MM-DD date");
        if (reminderAt) {
          const reminderMatch = reminderAt.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/);
          if (
            !reminderMatch ||
            !isValidDate(reminderMatch[1]) ||
            Number(reminderMatch?.[2]) > 23 ||
            Number(reminderMatch?.[3]) > 59
          ) {
            issues.push("reminder_at must be a valid YYYY-MM-DDTHH:mm date and time");
          }
        }

        if (issues.length) {
          errors.push(`Row ${lineNumber}: ${issues.join(", ")}.`);
          return;
        }

        tasksToImport.push({
          title,
          description: getValue(row, "description"),
          amount,
          priority: priority || "Medium",
          status: status || "Pending",
          dueDate,
          reminderAt,
        });
      });

      if (errors.length) {
        throw new Error(`Import cancelled. ${errors.slice(0, 3).join(" ")}${errors.length > 3 ? ` Plus ${errors.length - 3} more invalid row(s).` : ""}`);
      }
      if (!tasksToImport.length) throw new Error("The CSV contains no task rows.");
      if (!window.confirm(`Import ${tasksToImport.length} task${tasksToImport.length === 1 ? "" : "s"} from ${file.name}?`)) return;

      setImporting(true);
      let imported = 0;
      const failures = [];
      for (let index = 0; index < tasksToImport.length; index += 1) {
        try {
          await api.post("/todos", tasksToImport[index]);
          imported += 1;
        } catch (error) {
          failures.push(`Row ${index + 2}: ${error.response?.data?.message || "server rejected this task"}`);
        }
      }

      let refreshError = "";
      if (imported) {
        try {
          const response = await api.get("/todos");
          setTasks(Array.isArray(response.data?.data) ? response.data.data : []);
          setCurrentPage(1);
        } catch (error) {
          refreshError = error.response?.data?.message || "Could not refresh the task list.";
        }
      }

      if (failures.length || refreshError) {
        const summary = `${imported} imported, ${failures.length} failed.${failures[0] ? ` ${failures[0]}` : ""}${refreshError ? ` ${refreshError}` : ""}`;
        toast.error(summary);
      } else {
        toast.success(`${imported} task${imported === 1 ? "" : "s"} imported successfully.`);
      }
    } catch (error) {
      toast.error(error.message || "Failed to import tasks.");
    } finally {
      setImporting(false);
    }
  };

  const renderTask = (task, serialNumber) => {
    const isCompleted = task.status === "Completed";
    const isGridView = viewMode === "grid";
    const priorityStyle = {
      High: "bg-rose-50 text-rose-700 ring-rose-200",
      Medium: "bg-amber-50 text-amber-700 ring-amber-200",
      Low: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    }[task.priority] || "bg-slate-50 text-slate-600 ring-slate-200";

    if (isGridView) {
      return (
        <article
          key={task.id}
          className={`flex h-full min-h-[240px] flex-col overflow-hidden rounded-2xl border bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-lg ${
            isCompleted ? "border-emerald-100" : "border-slate-200"
          }`}
        >
          <div className={`h-1 w-full ${isCompleted ? "bg-emerald-400" : task.priority === "High" ? "bg-rose-400" : task.priority === "Low" ? "bg-emerald-400" : "bg-amber-400"}`} />
          <div className="flex flex-1 flex-col p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ${priorityStyle}`}>
                  {task.priority} priority
                </span>
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                  isCompleted
                    ? "bg-emerald-50 text-emerald-700"
                    : task.status === "In Progress"
                      ? "bg-sky-50 text-sky-700"
                      : "bg-slate-100 text-slate-600"
                }`}>
                  {task.status}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => setViewingTask(task)}
                  aria-label={`View ${task.title}`}
                  title="View task"
                  className="cursor-pointer rounded-lg p-2 text-slate-400 transition hover:bg-emerald-50 hover:text-sidebar"
                >
                  <Eye size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => editTask(task)}
                  aria-label={`Edit ${task.title}`}
                  title="Edit task"
                  className="cursor-pointer rounded-lg p-2 text-slate-400 transition hover:bg-amber-50 hover:text-amber-700"
                >
                  <Pencil size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => deleteTask(task)}
                  aria-label={`Delete ${task.title}`}
                  title="Delete task"
                  className="cursor-pointer rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>

            <div className="mt-4 flex items-start gap-3">
              <button
                type="button"
                onClick={() =>
                  changeTaskStatus(task, isCompleted ? "Pending" : "Completed")
                }
                aria-label={isCompleted ? `Reopen ${task.title}` : `Complete ${task.title}`}
                className={`mt-0.5 shrink-0 rounded-full transition ${
                  isCompleted ? "text-emerald-600" : "text-slate-300 hover:text-violet-600"
                }`}
              >
                {isCompleted ? <CheckCircle2 size={22} /> : <Circle size={22} />}
              </button>
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() => setViewingTask(task)}
                  className={`cursor-pointer break-words text-left text-base font-bold leading-6 transition hover:text-sidebar ${
                    isCompleted ? "text-slate-400 line-through" : "text-slate-800"
                  }`}
                >
                  {task.title}
                </button>
                {task.description ? (
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-5 text-slate-500 line-clamp-3">
                    {task.description}
                  </p>
                ) : (
                  <p className="mt-2 text-sm italic text-slate-400">No notes added</p>
                )}
              </div>
            </div>

            <div className="mt-auto pt-5">
              <div className="space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                {task.amount !== null && task.amount !== undefined && task.amount !== "" && (
                  <span className="flex items-center gap-2 font-semibold text-slate-700">
                    <span className="text-violet-500">₹</span>
                    <span>{formatAmount(task.amount)}</span>
                  </span>
                )}
                {task.dueDate && (
                  <span className="flex items-center gap-2">
                    <CalendarDays size={15} className="shrink-0 text-violet-500" />
                    <span>Due {formatDate(task.dueDate)}</span>
                  </span>
                )}
                {task.reminderAt && (
                  <span className="flex items-center gap-2">
                    <CalendarClock size={15} className="shrink-0 text-violet-500" />
                    <span>Reminder {formatDateTime(task.reminderAt)}</span>
                  </span>
                )}
                {!task.dueDate && !task.reminderAt && (
                  <span className="text-slate-400">No dates scheduled</span>
                )}
              </div>
              <div className="mt-3 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                <span>Created {formatDate(task.createdAt)}</span>
                <span>Updated {formatDate(task.updatedAt)}</span>
              </div>
            </div>
          </div>
        </article>
      );
    }

    return (
      <tr key={task.id} className="group transition hover:bg-violet-50/40">
        <td className="whitespace-nowrap px-4 py-4 text-xs font-bold text-slate-400">
          {String(serialNumber).padStart(2, "0")}
        </td>
        <td className="px-4 py-4">
          <div className="flex min-w-[240px] items-start gap-3">
            <button
              type="button"
              onClick={() =>
                changeTaskStatus(task, isCompleted ? "Pending" : "Completed")
              }
              aria-label={isCompleted ? `Reopen ${task.title}` : `Complete ${task.title}`}
              className={`mt-0.5 shrink-0 rounded-full transition ${isCompleted ? "text-emerald-600" : "text-slate-300 hover:text-violet-600"}`}
            >
              {isCompleted ? <CheckCircle2 size={21} /> : <Circle size={21} />}
            </button>
            <div className="min-w-0">
              <button
                type="button"
                onClick={() => setViewingTask(task)}
                className={`cursor-pointer break-words text-left text-sm font-bold transition hover:text-sidebar ${isCompleted ? "text-slate-400 line-through" : "text-slate-800"}`}
              >
                {task.title}
              </button>
              {task.description ? (
                <p className="mt-1 max-w-md whitespace-pre-wrap break-words text-xs leading-5 text-slate-500 line-clamp-2">
                  {task.description}
                </p>
              ) : (
                <p className="mt-1 text-xs text-slate-400">No notes</p>
              )}
            </div>
          </div>
        </td>
        <td className="whitespace-nowrap px-4 py-4 text-xs font-semibold text-slate-700">
          {task.amount !== null && task.amount !== undefined && task.amount !== ""
            ? formatAmount(task.amount)
            : <span className="font-normal text-slate-400">—</span>}
        </td>
        <td className="whitespace-nowrap px-4 py-4">
          <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ${priorityStyle}`}>
            {task.priority}
          </span>
        </td>
        <td className="whitespace-nowrap px-4 py-4">
          <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
            isCompleted
              ? "bg-emerald-50 text-emerald-700"
              : task.status === "In Progress"
                ? "bg-sky-50 text-sky-700"
                : "bg-slate-100 text-slate-600"
          }`}>
            {task.status}
          </span>
        </td>
        <td className="whitespace-nowrap px-4 py-4 text-xs text-slate-600">
          {task.dueDate ? (
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays size={14} className="text-violet-500" />
              {formatDate(task.dueDate)}
            </span>
          ) : <span className="text-slate-400">—</span>}
        </td>
        <td className="whitespace-nowrap px-4 py-4 text-xs text-slate-600">
          {task.reminderAt ? (
            <span className="inline-flex items-center gap-1.5">
              <CalendarClock size={14} className="text-violet-500" />
              {formatDateTime(task.reminderAt)}
            </span>
          ) : <span className="text-slate-400">—</span>}
        </td>
        <td className="whitespace-nowrap px-4 py-4 text-xs text-slate-500">
          {formatDate(task.updatedAt)}
        </td>
        <td className="whitespace-nowrap px-4 py-4 text-right">
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setViewingTask(task)}
              aria-label={`View ${task.title}`}
              title="View task"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-600 transition-colors hover:border-sidebar/30 hover:bg-emerald-50/70 hover:text-sidebar"
            >
              <Eye size={14} />
            </button>
            <button
              type="button"
              onClick={() => editTask(task)}
              aria-label={`Edit ${task.title}`}
              title="Edit task"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-600 transition-colors hover:border-sidebar-gold/50 hover:bg-amber-50/70 hover:text-amber-700"
            >
              <Pencil size={14} />
            </button>
            <button
              type="button"
              onClick={() => deleteTask(task)}
              aria-label={`Delete ${task.title}`}
              title="Delete task"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-rose-200/80 bg-rose-50/50 text-rose-600 transition-colors hover:border-rose-300 hover:bg-rose-100"
            >
              <Trash2 size={14} />
            </button>
          </div>
        </td>
      </tr>
    );
  };

  const renderTaskGroup = (title, items, Icon, emptyMessage, serialOffset = 0, showHeading = true) => (
    <section className="mt-7">
      {showHeading && (
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-800">
            <Icon size={19} className="text-violet-600" />
            {title}
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600">
              {items.length}
            </span>
          </h2>
        </div>
      )}
      {items.length ? (
        viewMode === "grid" ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((task) => renderTask(task))}
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] border-collapse text-left">
                <thead className="border-b border-sidebar-gold/25 bg-sidebar text-xs uppercase tracking-wider text-sidebar-gold-dot">
                  <tr>
                    <th scope="col" className="rounded-tl-xl px-4 py-4 font-bold">S No</th>
                    <th scope="col" className="px-4 py-4 font-bold">Task</th>
                    <th scope="col" className="px-4 py-4 font-bold">Amount</th>
                    <th scope="col" className="px-4 py-4 font-bold">Priority</th>
                    <th scope="col" className="px-4 py-4 font-bold">Status</th>
                    <th scope="col" className="px-4 py-4 font-bold">Due date</th>
                    <th scope="col" className="px-4 py-4 font-bold">Reminder</th>
                    <th scope="col" className="px-4 py-4 font-bold">Updated</th>
                    <th scope="col" className="rounded-tr-xl px-4 py-4 text-right font-bold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((task, index) => renderTask(task, serialOffset + index + 1))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-4 py-8 text-center text-sm text-slate-500">
          {emptyMessage}
        </div>
      )}
    </section>
  );

  return (
    <div className="min-h-full bg-slate-50/70 px-2 py-2 sm:px-1 lg:px-1">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              label: "Total Tasks",
              value: tasks.length,
              detail: "All tasks and statuses",
              badge: "All tasks",
              icon: ListChecks,
              gradient: "from-[#0A261B] via-[#0F3A29] to-[#1A5840]",
              glow: "bg-sidebar-gold/25",
              iconClass: "bg-sidebar-gold/20 text-sidebar-gold-soft ring-sidebar-gold-light/35",
              badgeClass: "bg-sidebar-gold/20 text-sidebar-gold-cream ring-sidebar-gold-light/35",
            },
            {
              label: "Completed",
              value: completedCount,
              detail: `${progress}% of tasks completed`,
              badge: `↗ ${progress}%`,
              icon: CheckCircle2,
              gradient: "from-[#0B3938] via-[#11524F] to-[#19706B]",
              glow: "bg-teal-300/20",
              iconClass: "bg-white/15 text-teal-100 ring-white/25",
              badgeClass: "bg-emerald-400/20 text-emerald-100 ring-emerald-300/35",
            },
            {
              label: "Pending",
              value: pendingCount,
              detail: `${tasks.length ? Math.round((pendingCount / tasks.length) * 100) : 0}% of tasks`,
              badge: `↗ ${tasks.length ? Math.round((pendingCount / tasks.length) * 100) : 0}%`,
              icon: Circle,
              gradient: "from-[#122D42] via-[#1B4260] to-[#24597E]",
              glow: "bg-sky-300/20",
              iconClass: "bg-white/15 text-sky-100 ring-white/25",
              badgeClass: "bg-sky-300/20 text-sky-100 ring-sky-200/35",
            },
            {
              label: "In Progress",
              value: inProgressCount,
              detail: `${tasks.length ? Math.round((inProgressCount / tasks.length) * 100) : 0}% of tasks`,
              badge: `↗ ${tasks.length ? Math.round((inProgressCount / tasks.length) * 100) : 0}%`,
              icon: Clock3,
              gradient: "from-[#6E4909] via-[#916110] to-[#BD8819]",
              glow: "bg-amber-200/25",
              iconClass: "bg-white/15 text-amber-100 ring-white/25",
              badgeClass: "bg-amber-200/20 text-amber-100 ring-amber-200/35",
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <article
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
                      {card.value}
                    </p>
                  </div>
                  <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ring-1 backdrop-blur-sm transition-transform duration-300 group-hover:scale-110 ${card.iconClass}`}>
                    <Icon size={21} strokeWidth={2.2} />
                  </div>
                </div>

                <div className="mt-6 flex items-center gap-2 border-t border-white/12 pt-3.5">
                  <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 backdrop-blur-sm tabular-nums ${card.badgeClass}`}>
                    {card.badge}
                  </span>
                  <span className="truncate text-[11px] font-medium text-white/65">
                    {card.detail}
                  </span>
                </div>
              </article>
            );
          })}
        </div>

        {formOpen && (
          <div
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !saving) resetForm();
            }}
            className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-3 backdrop-blur-sm sm:p-6"
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="todo-form-title"
              className="my-auto flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-[2rem] bg-white shadow-2xl"
            >
              <div className="flex shrink-0 items-center justify-between gap-4 border-b border-sidebar-gold/25 bg-sidebar px-6 py-5 text-white sm:px-8 sm:py-6">
                <div>
                  <h2 id="todo-form-title" className="text-2xl font-black tracking-tight text-white">
                    {editingId !== null ? "Edit task" : "Add a task"}
                  </h2>
                  <p className="mt-1 text-[10px] font-black uppercase tracking-[0.2em] text-sidebar-gold-soft">
                    To-Do List
                  </p>
                </div>
                <button
                  type="button"
                  onClick={resetForm}
                  disabled={saving}
                  aria-label="Close task form"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white/85 transition-all hover:bg-white/20 hover:text-white disabled:opacity-50"
                >
                  <X size={18} />
                </button>
              </div>
              <form onSubmit={submitTask} className="flex-1 overflow-y-auto p-5 sm:p-6">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="sm:col-span-2">
                    <span className="mb-1.5 block text-xs font-bold text-slate-600">Task title <span className="text-rose-500">*</span></span>
                    <input
                      autoFocus
                      required
                      maxLength={255}
                      value={form.title}
                      onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                      placeholder="What needs to get done?"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
                    />
                  </label>
                  <label className="sm:col-span-2">
                    <span className="mb-1.5 block text-xs font-bold text-slate-600">Description or notes</span>
                    <textarea
                      rows={3}
                      value={form.description}
                      onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                      placeholder="Add any helpful details..."
                      className="w-full resize-y rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
                    />
                  </label>
                  <label>
                    <span className="mb-1.5 block text-xs font-bold text-slate-600">Amount (₹)</span>
                    <input
                      type="number"
                      min="0"
                      max="9999999999.99"
                      step="0.01"
                      value={form.amount}
                      onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value }))}
                      placeholder="Enter amount"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
                    />
                  </label>
                  <label>
                    <span className="mb-1.5 block text-xs font-bold text-slate-600">Priority</span>
                    <select value={form.priority} onChange={(event) => setForm((current) => ({ ...current, priority: event.target.value }))} className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100">
                      {PRIORITY_OPTIONS.map((option) => <option key={option}>{option}</option>)}
                    </select>
                  </label>
                  <label>
                    <span className="mb-1.5 block text-xs font-bold text-slate-600">Status</span>
                    <select value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value }))} className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100">
                      {STATUS_OPTIONS.map((option) => <option key={option}>{option}</option>)}
                    </select>
                  </label>
                  <label>
                    <span className="mb-1.5 block text-xs font-bold text-slate-600">Due date</span>
                    <input type="date" value={form.dueDate} onChange={(event) => setForm((current) => ({ ...current, dueDate: event.target.value }))} className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100" />
                  </label>
                  <label>
                    <span className="mb-1.5 block text-xs font-bold text-slate-600">Reminder</span>
                    <input type="datetime-local" value={form.reminderAt} onChange={(event) => setForm((current) => ({ ...current, reminderAt: event.target.value }))} className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100" />
                  </label>
                </div>
                <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={resetForm}
                    disabled={saving}
                    className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button disabled={saving} type="submit" className="inline-flex items-center justify-center gap-2 rounded-xl bg-sidebar px-5 py-3 text-sm font-extrabold text-sidebar-gold-cream shadow-md shadow-sidebar/20 transition hover:bg-[#0f3526] disabled:cursor-not-allowed disabled:opacity-60">
                    {saving ? <Clock3 size={17} className="animate-pulse" /> : editingId !== null ? <Check size={17} /> : <Plus size={18} />}
                    {saving ? "Saving..." : editingId !== null ? "Save changes" : "Add Task"}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}

        <section className="mt-7 rounded-xl border border-slate-200/80 bg-white p-3 sm:p-3.5">
          <div className="flex flex-col gap-2 xl:flex-row xl:flex-nowrap xl:items-center xl:gap-1.5">
            <input
              ref={importInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={importCsv}
            />

            <div className="relative w-full xl:min-w-[165px] xl:max-w-[225px] xl:flex-1">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search tasks..."
                aria-label="Search tasks"
                className="h-10 w-full rounded-xl border border-slate-200/90 bg-slate-50/70 pl-9 pr-3 text-xs font-medium text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-sidebar/40 focus:bg-white focus:ring-2 focus:ring-sidebar/10"
              />
            </div>

            <div className="flex w-full flex-wrap items-center gap-1.5 xl:ml-auto xl:w-auto xl:flex-nowrap">
              <div className="relative min-w-[115px] flex-1 xl:w-[106px] xl:flex-none">
                <select
                  aria-label="Filter by priority"
                  value={priorityFilter}
                  onChange={(event) => setPriorityFilter(event.target.value)}
                  className="h-10 w-full cursor-pointer appearance-none rounded-xl border border-slate-200/90 bg-white pl-2.5 pr-6 text-xs font-bold text-slate-700 outline-none transition hover:border-sidebar/30 focus:border-sidebar/40 focus:ring-2 focus:ring-sidebar/10"
                >
                  <option value="Any priority">All Priorities</option>
                  {PRIORITY_OPTIONS.map((option) => <option key={option}>{option}</option>)}
                </select>
                <ChevronDown
                  size={13}
                  className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-400"
                />
              </div>

              <div className="relative min-w-[95px] flex-1 xl:w-[88px] xl:flex-none">
                <select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                  className="h-10 w-full cursor-pointer appearance-none rounded-xl border border-slate-200/90 bg-white pl-2.5 pr-6 text-xs font-bold text-slate-700 outline-none transition hover:border-sidebar/30 focus:border-sidebar/40 focus:ring-2 focus:ring-sidebar/10"
                >
                  <option value="All">All Status</option>
                  {STATUS_OPTIONS.map((option) => <option key={option}>{option}</option>)}
                </select>
                <ChevronDown
                  size={13}
                  className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-400"
                />
              </div>

              <div className="relative min-w-[115px] flex-1 xl:w-[112px] xl:flex-none">
                <select
                  aria-label="Filter tasks by date range"
                  value={dateFilter}
                  onChange={(event) => setDateFilter(event.target.value)}
                  className="h-10 w-full cursor-pointer appearance-none rounded-xl border border-slate-200/90 bg-white pl-2.5 pr-6 text-xs font-bold text-slate-700 outline-none transition hover:border-sidebar/30 focus:border-sidebar/40 focus:ring-2 focus:ring-sidebar/10"
                >
                  {DATE_FILTER_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
                <ChevronDown
                  size={13}
                  className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-400"
                />
              </div>

              <div className="inline-flex h-10 shrink-0 items-center gap-0.5 rounded-xl border border-slate-200/90 bg-slate-100/80 p-0.5">
                <button
                  type="button"
                  aria-label="List view"
                  aria-pressed={viewMode === "list"}
                  onClick={() => setViewMode("list")}
                  className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition ${
                    viewMode === "list"
                      ? "bg-sidebar text-sidebar-gold-soft"
                      : "text-slate-500 hover:bg-white/70 hover:text-slate-800"
                  }`}
                >
                  <List size={15} />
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
                  <LayoutGrid size={14} />
                </button>
              </div>

              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                disabled={importing}
                title="Import tasks from CSV"
                className="inline-flex h-10 cursor-pointer items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-emerald-200 bg-emerald-50/70 px-2.5 text-xs font-bold text-sidebar transition hover:border-sidebar/30 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Upload size={13} /> {importing ? "Importing..." : "Import"}
              </button>
              <button
                type="button"
                onClick={exportCsv}
                title="Exports tasks matching the current filters"
                className="inline-flex h-10 cursor-pointer items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-slate-200/90 bg-white px-2.5 text-xs font-bold text-slate-700 transition hover:border-sidebar/30 hover:bg-emerald-50/50 hover:text-sidebar"
              >
                <Download size={13} /> Export
              </button>

              <button
                type="button"
                onClick={openNewTaskForm}
                className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1 whitespace-nowrap rounded-xl bg-sidebar px-3 text-xs font-bold text-sidebar-gold-cream transition hover:bg-[#0f3526] active:scale-[0.98] sm:w-auto"
              >
                <Plus size={14} /> Add Task
              </button>
            </div>
          </div>

          {dateFilter === "Custom Date Range" && (
            <div className="mt-2.5 flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-2.5">
              <label className="flex min-w-[180px] flex-1 items-center gap-2 text-xs font-semibold text-slate-500 sm:flex-none">
                <span>From</span>
                <input
                  type="date"
                  aria-label="Task start date"
                  value={customStartDate}
                  onChange={(event) => setCustomStartDate(event.target.value)}
                  className="h-9 min-w-0 flex-1 rounded-xl border border-slate-200/90 bg-slate-50/70 px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-sidebar/40 focus:bg-white focus:ring-2 focus:ring-sidebar/10"
                />
              </label>
              <label className="flex min-w-[180px] flex-1 items-center gap-2 text-xs font-semibold text-slate-500 sm:flex-none">
                <span>To</span>
                <input
                  type="date"
                  aria-label="Task end date"
                  value={customEndDate}
                  onChange={(event) => setCustomEndDate(event.target.value)}
                  className="h-9 min-w-0 flex-1 rounded-xl border border-slate-200/90 bg-slate-50/70 px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-sidebar/40 focus:bg-white focus:ring-2 focus:ring-sidebar/10"
                />
              </label>
            </div>
          )}
        </section>

        {loading ? (
          <div className="py-14 text-center text-sm font-semibold text-slate-500">Loading your tasks...</div>
        ) : tasks.length === 0 ? (
          <div className="mt-7 rounded-2xl border border-dashed border-violet-200 bg-white px-5 py-14 text-center shadow-sm">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-50 text-violet-600">
              <ListChecks size={28} />
            </div>
            <h2 className="mt-4 text-lg font-extrabold text-slate-800">Your list is clear</h2>
            <p className="mt-1 text-sm text-slate-500">Add your first task above to get started.</p>
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="mt-7 rounded-2xl border border-dashed border-slate-200 bg-white px-5 py-12 text-center text-sm text-slate-500">
            No tasks match these search and filter options.
          </div>
        ) : (
          <>
            {viewMode === "grid" ? (
              <>
                {pagePendingTasks.length > 0 &&
                  renderTaskGroup(
                    "Pending & in progress",
                    pagePendingTasks,
                    Circle,
                    "No active tasks match these filters.",
                    pageStartIndex,
                  )}
                {pageCompletedTasks.length > 0 &&
                  renderTaskGroup(
                    "Completed",
                    pageCompletedTasks,
                    CheckCircle2,
                    "No completed tasks match these filters.",
                    pageStartIndex + pagePendingTasks.length,
                  )}
              </>
            ) : (
              renderTaskGroup(
                "All tasks",
                pageTasks,
                ListChecks,
                "No tasks match these filters.",
                pageStartIndex,
                false,
              )
            )}
          </>
        )}

        {!loading && orderedTasks.length > 0 && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-white px-5 py-4">
            <p className="text-xs font-semibold text-slate-500 tabular-nums">
              Showing{" "}
              <span className="font-bold text-slate-800">
                {Math.min(pageStartIndex + 1, orderedTasks.length)}
              </span>{" "}
              to{" "}
              <span className="font-bold text-slate-800">
                {Math.min(pageStartIndex + pageSize, orderedTasks.length)}
              </span>{" "}
              of <span className="font-bold text-sidebar">{orderedTasks.length}</span>{" "}
              {orderedTasks.length === 1 ? "task" : "tasks"}
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500">
                <span>Per page</span>
                <select
                  value={pageSize}
                  aria-label="Tasks per page"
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
                  onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                  disabled={safeCurrentPage === 1}
                  aria-label="Previous page"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-600 transition hover:border-sidebar/30 hover:bg-emerald-50/70 hover:text-sidebar disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <ChevronLeft size={15} />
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
                  onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
                  disabled={safeCurrentPage >= totalPages}
                  aria-label="Next page"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-600 transition hover:border-sidebar/30 hover:bg-emerald-50/70 hover:text-sidebar disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {viewingTask &&
        createPortal(
          <div
            className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
            onClick={() => setViewingTask(null)}
            role="dialog"
            aria-modal="true"
            aria-labelledby="todo-view-modal-title"
          >
            <div
              className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
              onClick={(event) => event.stopPropagation()}
            >
              {/* Header */}
              <div className="flex shrink-0 items-start justify-between gap-4 border-b border-sidebar-gold/25 bg-sidebar px-6 py-5 text-white">
                <div className="flex min-w-0 items-start gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sidebar-gold/20 text-sidebar-gold-soft ring-1 ring-sidebar-gold/35">
                    {viewingTask.status === "Completed" ? (
                      <CheckCircle2 size={20} />
                    ) : (
                      <ListChecks size={20} />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-sidebar-gold-dot">
                      Task Details
                    </p>
                    <h2
                      id="todo-view-modal-title"
                      className={`mt-1 break-words text-lg font-extrabold leading-snug ${
                        viewingTask.status === "Completed"
                          ? "text-white/75 line-through"
                          : "text-white"
                      }`}
                    >
                      {viewingTask.title}
                    </h2>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingTask(null)}
                  aria-label="Close task details"
                  className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-white/10 text-white/85 transition hover:bg-white/20 hover:text-white"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Body */}
              <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider ring-1 ${
                      viewingTask.priority === "High"
                        ? "bg-rose-50 text-rose-700 ring-rose-200"
                        : viewingTask.priority === "Low"
                          ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                          : "bg-amber-50 text-amber-800 ring-amber-200"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${
                        viewingTask.priority === "High"
                          ? "bg-rose-500"
                          : viewingTask.priority === "Low"
                            ? "bg-emerald-500"
                            : "bg-amber-500"
                      }`}
                    />
                    {viewingTask.priority || "Medium"} Priority
                  </span>

                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider ring-1 ${
                      viewingTask.status === "Completed"
                        ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                        : viewingTask.status === "In Progress"
                          ? "bg-sky-50 text-sky-700 ring-sky-200"
                          : "bg-slate-100 text-slate-700 ring-slate-200"
                    }`}
                  >
                    {viewingTask.status || "Pending"}
                  </span>
                </div>

                {/* Notes */}
                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
                    Notes
                  </p>
                  {viewingTask.description ? (
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">
                      {viewingTask.description}
                    </p>
                  ) : (
                    <p className="mt-2 text-sm italic text-slate-400">
                      No notes added for this task.
                    </p>
                  )}
                </div>

                {/* Metadata Grid */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex items-start gap-3 rounded-xl bg-slate-50/80 p-3.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-sidebar ring-1 ring-emerald-200/70">
                      <span className="text-sm font-extrabold">₹</span>
                    </span>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Amount
                      </p>
                      <p className="mt-0.5 truncate text-sm font-bold text-slate-800 tabular-nums">
                        {viewingTask.amount !== null &&
                        viewingTask.amount !== undefined &&
                        viewingTask.amount !== ""
                          ? formatAmount(viewingTask.amount)
                          : "—"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 rounded-xl bg-slate-50/80 p-3.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700 ring-1 ring-amber-200/70">
                      <CalendarDays size={16} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Due Date
                      </p>
                      <p className="mt-0.5 text-sm font-bold text-slate-800 tabular-nums">
                        {formatDate(viewingTask.dueDate)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 rounded-xl bg-slate-50/80 p-3.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700 ring-1 ring-teal-200/70">
                      <CalendarClock size={16} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Reminder
                      </p>
                      <p className="mt-0.5 text-sm font-bold text-slate-800 tabular-nums">
                        {formatDateTime(viewingTask.reminderAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 rounded-xl bg-slate-50/80 p-3.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 ring-1 ring-slate-200/80">
                      <Clock3 size={16} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Updated
                      </p>
                      <p className="mt-0.5 text-sm font-bold text-slate-800 tabular-nums">
                        {formatDateTime(viewingTask.updatedAt)}
                      </p>
                    </div>
                  </div>
                </div>

                {viewingTask.createdAt && (
                  <p className="text-xs font-medium text-slate-400 tabular-nums">
                    Created on {formatDateTime(viewingTask.createdAt)}
                  </p>
                )}
              </div>

              {/* Footer */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/80 px-6 py-4">
                <button
                  type="button"
                  onClick={() =>
                    changeTaskStatus(
                      viewingTask,
                      viewingTask.status === "Completed" ? "Pending" : "Completed",
                    )
                  }
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                    viewingTask.status === "Completed"
                      ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                      : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                  }`}
                >
                  {viewingTask.status === "Completed" ? (
                    <>
                      <Circle size={14} /> Reopen
                    </>
                  ) : (
                    <>
                      <Check size={14} /> Mark Completed
                    </>
                  )}
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => deleteTask(viewingTask)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-200/80 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-600 transition hover:bg-rose-100"
                  >
                    <Trash2 size={14} /> Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const taskToEdit = viewingTask;
                      setViewingTask(null);
                      editTask(taskToEdit);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-sidebar px-4 py-2 text-xs font-bold text-sidebar-gold-cream transition hover:bg-[#0f3526]"
                  >
                    <Pencil size={14} /> Edit Task
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};

export default TodoList;
