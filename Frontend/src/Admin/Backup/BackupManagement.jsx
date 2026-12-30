import React, { useMemo, useRef, useState } from "react";
import ExcelJS from "exceljs";
import { FiAlertCircle, FiCheckCircle, FiDownload, FiFileText, FiHardDrive, FiUpload } from "react-icons/fi";
import { toast } from "react-hot-toast";
import api from "../../api";
import { toLocalDateKey } from "../../utils/date";
import { IMPORT_MODULES } from "./importModules";

const PAYMENT_METHODS = ["Cash", "Bank Transfer", "UPI", "Card", "Other"];
const CATEGORY_TYPES = ["Expensive", "Income", "Transfer", "Memories", "Diary", "CalendarEvent"];
const PRIORITIES = ["High", "Medium", "Low"];
const REPEATS = ["Daily", "Weekly", "Monthly", "Yearly", "None"];
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_IMPORT_ROWS = 2000;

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
      if (row.some((value) => String(value).trim() !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += character;
    }
  }

  if (quoted) throw new Error("The CSV contains an unclosed quoted field.");
  row.push(cell);
  if (row.some((value) => String(value).trim() !== "")) rows.push(row);
  return rows;
};

const excelCellText = (value) => {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return toLocalDateKey(value);
  if (typeof value === "object") {
    if (Array.isArray(value.richText)) return value.richText.map((item) => item.text || "").join("");
    if (value.text !== undefined) return String(value.text);
    if (value.result !== undefined) return excelCellText(value.result);
    return "";
  }
  return String(value);
};

const readSpreadsheet = async (file) => {
  const extension = file.name.toLowerCase().split(".").pop();
  if (extension === "csv") return parseCsv((await file.text()).replace(/^\uFEFF/, ""));
  if (extension !== "xlsx") throw new Error("Choose a .csv or .xlsx file.");

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await file.arrayBuffer());
  const sheet = workbook.getWorksheet("Import Template") || workbook.worksheets[0];
  if (!sheet) throw new Error("The workbook does not contain a worksheet.");
  const rows = [];
  sheet.eachRow({ includeEmpty: false }, (row) => {
    rows.push(row.values.slice(1).map(excelCellText));
  });
  return rows;
};

const isValidDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};

const normalizeDate = (value) => {
  if (value instanceof Date) return toLocalDateKey(value);
  const text = String(value || "").trim();
  if (isValidDate(text)) return text;
  const match = text.match(/^(\d{1,2})-([a-z]{3})-(\d{2})$/i);
  if (!match) return text;
  const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const month = months.indexOf(match[2].toLowerCase()) + 1;
  if (!month) return text;
  const shortYear = Number(match[3]);
  const year = shortYear >= 70 ? 1900 + shortYear : 2000 + shortYear;
  return `${year}-${String(month).padStart(2, "0")}-${String(Number(match[1])).padStart(2, "0")}`;
};

const normalizeTime = (value) => {
  const text = String(value || "").trim();
  if (!text) return "";
  const match = text.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  return match ? `${String(Number(match[1])).padStart(2, "0")}:${match[2]}` : text;
};

const parseBoolean = (value, defaultValue = false) => {
  const text = String(value ?? "").trim().toLowerCase();
  if (!text) return defaultValue;
  if (["true", "yes", "1"].includes(text)) return true;
  if (["false", "no", "0"].includes(text)) return false;
  return null;
};

const normalizeTags = (value) => {
  const text = String(value || "").trim();
  if (!text) return [];
  try {
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed) && parsed.every((tag) => typeof tag === "string")) {
      return parsed.map((tag) => tag.trim()).filter(Boolean);
    }
  } catch {
    return text.split(",").map((tag) => tag.trim()).filter(Boolean);
  }
  return null;
};

const sanitizeHtml = (html) => {
  const parsed = new DOMParser().parseFromString(String(html || ""), "text/html");
  const allowed = new Set(["A", "B", "BLOCKQUOTE", "BR", "DIV", "EM", "H1", "H2", "H3", "I", "LI", "OL", "P", "STRONG", "U", "UL"]);
  const blocked = new Set(["IFRAME", "OBJECT", "SCRIPT", "STYLE", "SVG"]);
  const cleanChildren = (parent) => {
    Array.from(parent.children).forEach((element) => {
      if (blocked.has(element.tagName)) {
        element.remove();
      } else if (!allowed.has(element.tagName)) {
        element.replaceWith(parsed.createTextNode(element.textContent || ""));
      } else {
        Array.from(element.attributes).forEach((attribute) => {
          const safeLink = element.tagName === "A" && attribute.name === "href" && /^(https?:|mailto:)/i.test(attribute.value.trim());
          if (!safeLink) element.removeAttribute(attribute.name);
        });
        cleanChildren(element);
      }
    });
  };
  cleanChildren(parsed.body);
  return parsed.body.innerHTML;
};

const unwrapRows = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.data?.items)) return data.data.items;
  if (Array.isArray(data?.items)) return data.items;
  return [];
};

const createDownload = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const moduleFields = (module) => module.fields.map(([key]) => key);

const makeWorkbook = async (module, rows = []) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Life Ledger";
  workbook.created = new Date();

  const template = workbook.addWorksheet("Import Template");
  template.addRow(moduleFields(module));
  template.views = [{ state: "frozen", ySplit: 1 }];
  template.autoFilter = { from: "A1", to: `${String.fromCharCode(64 + module.fields.length)}1` };
  template.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  template.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF4B0B78" } };
  module.fields.forEach((field, index) => {
    template.getColumn(index + 1).width = Math.min(Math.max(field[0].length + 4, 18), 30);
  });

  const guide = workbook.addWorksheet("Field Guide");
  guide.addRow(["Column", "Required", "Type", "Validation / notes"]);
  module.fields.forEach(([key, label, required, type, , notes]) => guide.addRow([key, required ? "Required" : "Optional", type, notes || label]));
  guide.getRow(1).font = { bold: true };
  guide.columns = [{ width: 24 }, { width: 14 }, { width: 16 }, { width: 74 }];
  guide.views = [{ state: "frozen", ySplit: 1 }];

  const examples = workbook.addWorksheet("Example Data");
  examples.addRow(moduleFields(module));
  examples.addRow(module.fields.map(([key]) => module.sample[key] ?? ""));
  examples.getRow(1).font = { bold: true };
  examples.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF4B0B78" } };
  examples.columns = template.columns.map((column) => ({ width: column.width }));

  if (rows.length) {
    const failed = workbook.addWorksheet("Failed Rows");
    const failedFields = moduleFields(module).filter((key) => key !== "initial_password");
    failed.addRow(["source_row", "status", "errors", ...failedFields]);
    rows.forEach((entry) => failed.addRow([
      entry.rowNumber,
      entry.status,
      entry.errors.join("; "),
      ...failedFields.map((key) => entry.input[key] ?? ""),
    ]));
    failed.getRow(1).font = { bold: true };
  }
  return workbook;
};

const sameText = (left, right) => String(left || "").trim().toLowerCase() === String(right || "").trim().toLowerCase();
const enumValue = (value, options) => options.find((option) => option.toLowerCase() === String(value || "").trim().toLowerCase()) || "";
const amountValue = (value) => {
  const text = String(value ?? "").replace(/[₹$,\s]/g, "");
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(text)) return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
};

const existingKey = (moduleId, item) => {
  const value = (...fields) => fields.map((field) => String(field ?? "").trim().toLowerCase());
  switch (moduleId) {
    case "customers": return JSON.stringify(value(item.email));
    case "categories": return JSON.stringify(value(item.name, item.catType || item.type));
    case "income": return JSON.stringify(value(item.title, item.category, item.amount, normalizeDate(item.income_date)));
    case "transfers": return JSON.stringify(value(item.title, item.category, item.amount, normalizeDate(item.transfer_date)));
    case "expenses": return JSON.stringify(value(item.title, item.category, item.expense_amount, normalizeDate(item.expense_date)));
    case "todos": return JSON.stringify(value(item.title, normalizeDate(item.dueDate || item.due_date)));
    case "events": return JSON.stringify(value(item.title, normalizeDate(item.startDate || item.start_date), normalizeTime(item.startTime || item.start_time)));
    case "reminders": return JSON.stringify(value(item.title, normalizeDate(item.reminderDate || item.reminder_date), normalizeTime(item.reminderTime || item.reminder_time)));
    case "memories": return JSON.stringify(value(item.title, normalizeDate(item.memory_date)));
    case "diary": return JSON.stringify(value(item.title, normalizeDate(item.entry_date)));
    default: return "";
  }
};

const rowKey = (moduleId, data) => {
  const value = (...fields) => fields.map((field) => String(field ?? "").trim().toLowerCase());
  switch (moduleId) {
    case "customers": return JSON.stringify(value(data.email));
    case "categories": return JSON.stringify(value(data.name, data.catType));
    case "income": return JSON.stringify(value(data.title, data.category, data.amount, data.income_date));
    case "transfers": return JSON.stringify(value(data.title, data.category, data.amount, data.transfer_date));
    case "expenses": return JSON.stringify(value(data.title, data.category, data.expense_amount, data.expense_date));
    case "todos": return JSON.stringify(value(data.title, data.due_date));
    case "events": return JSON.stringify(value(data.title, data.start_date, data.start_time));
    case "reminders": return JSON.stringify(value(data.title, data.reminder_date, data.reminder_time));
    case "memories": return JSON.stringify(value(data.title, data.memory_date));
    case "diary": return JSON.stringify(value(data.title, data.entry_date));
    default: return "";
  }
};

const resolveUniqueTitle = (records, title) => {
  if (!title) return { value: null };
  const matches = records.filter((record) => sameText(record.title, title));
  if (!matches.length) return { error: `No record matches "${title}".` };
  if (matches.length > 1) return { error: `More than one record matches "${title}"; use a unique title.` };
  return { value: matches[0] };
};

const validateRow = (module, input, related) => {
  const errors = [];
  const data = Object.fromEntries(Object.entries(input).map(([key, value]) => [key, String(value ?? "").trim()]));
  const title = data.title || "";
  if (title.length > 255) errors.push("title must be 255 characters or fewer");

  switch (module.id) {
    case "customers":
      if (!data.username) errors.push("username is required");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email || "")) errors.push("email must be valid");
      if ((data.initial_password || "").length < 8 || data.initial_password.length > 72) errors.push("initial_password must be 8–72 characters");
      if (data.role && !sameText(data.role, "Customer")) errors.push("role can only be Customer");
      if (data.status && !enumValue(data.status, ["Active", "Inactive"])) errors.push("status must be Active or Inactive");
      break;
    case "categories": {
      if (!data.name) errors.push("name is required");
      const catType = enumValue(data.catType, CATEGORY_TYPES) || "Expensive";
      const status = enumValue(data.status, ["Active", "Inactive"]) || "Active";
      let subcategory = [];
      if (data.subcategory) {
        try {
          subcategory = JSON.parse(data.subcategory);
          if (!Array.isArray(subcategory) || subcategory.some((item) => typeof item !== "string")) throw new Error();
        } catch {
          errors.push("subcategory must be a JSON array of strings");
        }
      }
      if (data.catType && !enumValue(data.catType, CATEGORY_TYPES)) errors.push("catType is not supported");
      if (data.status && !enumValue(data.status, ["Active", "Inactive"])) errors.push("status must be Active or Inactive");
      data.catType = catType;
      data.status = status;
      data.subcategory = Array.isArray(subcategory) ? subcategory : [];
      break;
    }
    case "income": {
      data.income_date = normalizeDate(data.income_date || data.date);
      data.amount = amountValue(data.amount);
      data.recurring = enumValue(data.recurring, ["Yes", "No"]) || "No";
      if (!title) errors.push("title is required");
      if (data.amount === null) errors.push("amount must be non-negative with up to 2 decimals");
      if (!data.category) errors.push("category is required");
      if (!isValidDate(data.income_date)) errors.push("income_date must be a valid date");
      if (input.recurring && !enumValue(input.recurring, ["Yes", "No"])) errors.push("recurring must be Yes or No");
      break;
    }
    case "transfers": {
      data.transfer_date = normalizeDate(data.transfer_date || data.date);
      data.amount = amountValue(data.amount);
      data.payment_method = enumValue(data.payment_method, PAYMENT_METHODS) || "Cash";
      data.sourceIncomeId = null;
      if (!title) errors.push("title is required");
      if (data.amount === null || data.amount <= 0) errors.push("amount must be greater than zero");
      if (!data.category) errors.push("category is required");
      if (!isValidDate(data.transfer_date)) errors.push("transfer_date must be a valid date");
      if (input.payment_method && !enumValue(input.payment_method, PAYMENT_METHODS)) errors.push("payment_method is invalid");
      if (data.source_income_title) {
        const match = resolveUniqueTitle(related.incomes || [], data.source_income_title);
        if (match.error) errors.push(`source_income_title: ${match.error}`);
        else data.sourceIncomeId = match.value.id;
      }
      break;
    }
    case "expenses": {
      data.expense_date = normalizeDate(data.expense_date || data.date);
      data.expense_time = normalizeTime(data.expense_time || data.time);
      data.expense_amount = amountValue(data.expense_amount || data.amount);
      data.payment_method = enumValue(data.payment_method, PAYMENT_METHODS);
      data.recurring = enumValue(data.recurring, ["Yes", "No"]) || "No";
      data.transfer_id = null;
      if (!title) errors.push("title is required");
      if (data.expense_amount === null || data.expense_amount <= 0) errors.push("expense_amount must be greater than zero");
      if (!data.category) errors.push("category is required");
      if (!isValidDate(data.expense_date)) errors.push("expense_date must be a valid date");
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(data.expense_time)) errors.push("expense_time must use HH:mm");
      if (!data.payment_method) errors.push("payment_method is invalid");
      const isTravel = /travel/i.test(data.category);
      if (isTravel ? (!data.from || !data.to) : !data.location) errors.push(isTravel ? "travel expenses require from and to" : "location is required");
      if (data.recurring === "" && input.recurring) errors.push("recurring must be Yes or No");
      if (data.transfer_title) {
        const match = resolveUniqueTitle(related.transfers || [], data.transfer_title);
        if (match.error) errors.push(`transfer_title: ${match.error}`);
        else data.transfer_id = match.value.id;
      }
      break;
    }
    case "todos": {
      data.amount = data.amount ? amountValue(data.amount) : null;
      data.due_date = normalizeDate(data.due_date);
      data.reminder_at = String(data.reminder_at || "").trim().replace("T", " ");
      data.priority = enumValue(data.priority, PRIORITIES) || "Medium";
      data.status = enumValue(data.status, ["Pending", "In Progress", "Completed"]) || "Pending";
      if (!title) errors.push("title is required");
      if (input.amount && data.amount === null) errors.push("amount must be non-negative with up to 2 decimals");
      if (input.due_date && !isValidDate(data.due_date)) errors.push("due_date must be a valid date");
      if (input.priority && !enumValue(input.priority, PRIORITIES)) errors.push("priority must be High, Medium, or Low");
      if (input.status && !enumValue(input.status, ["Pending", "In Progress", "Completed"])) errors.push("status is invalid");
      if (data.reminder_at && !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(data.reminder_at)) errors.push("reminder_at must use YYYY-MM-DD HH:mm");
      break;
    }
    case "events": {
      data.start_date = normalizeDate(data.start_date);
      data.start_time = normalizeTime(data.start_time);
      data.end_date = normalizeDate(data.end_date);
      data.end_time = normalizeTime(data.end_time);
      data.all_day = parseBoolean(data.all_day);
      data.priority = enumValue(data.priority, PRIORITIES) || "Medium";
      data.repeat = enumValue(data.repeat, REPEATS) || "None";
      data.color = data.color || "#7C3AED";
      if (!title) errors.push("title is required");
      if (!data.category) errors.push("category is required");
      if (!isValidDate(data.start_date)) errors.push("start_date must be a valid date");
      if (data.end_date && !isValidDate(data.end_date)) errors.push("end_date must be a valid date");
      if (data.start_time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(data.start_time)) errors.push("start_time must use HH:mm");
      if (data.end_time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(data.end_time)) errors.push("end_time must use HH:mm");
      if (data.all_day === null) errors.push("all_day must be true or false");
      if (!/^#[0-9a-f]{6}$/i.test(data.color)) errors.push("color must be a six-digit hex color");
      if (input.priority && !enumValue(input.priority, PRIORITIES)) errors.push("priority must be High, Medium, or Low");
      if (input.repeat && !enumValue(input.repeat, REPEATS)) errors.push("repeat is invalid");
      data.end_date = data.end_date || data.start_date;
      break;
    }
    case "reminders": {
      data.reminder_date = normalizeDate(data.reminder_date);
      data.reminder_time = normalizeTime(data.reminder_time) || "09:00";
      data.priority = enumValue(data.priority, PRIORITIES) || "Medium";
      data.repeat = enumValue(data.repeat, REPEATS) || "None";
      data.notification_enabled = parseBoolean(data.notification_enabled, true);
      data.relatedEvent = null;
      if (!title) errors.push("title is required");
      if (!data.category) errors.push("category is required");
      if (!isValidDate(data.reminder_date)) errors.push("reminder_date must be a valid date");
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(data.reminder_time)) errors.push("reminder_time must use HH:mm");
      if (data.notification_enabled === null) errors.push("notification_enabled must be true or false");
      if (input.priority && !enumValue(input.priority, PRIORITIES)) errors.push("priority must be High, Medium, or Low");
      if (input.repeat && !enumValue(input.repeat, REPEATS)) errors.push("repeat is invalid");
      if (data.related_event_title) {
        const match = resolveUniqueTitle(related.events || [], data.related_event_title);
        if (match.error) errors.push(`related_event_title: ${match.error}`);
        else data.relatedEvent = match.value.id;
      }
      break;
    }
    case "memories": {
      data.memory_date = normalizeDate(data.memory_date || data.date);
      data.tags = normalizeTags(data.tags);
      data.status = enumValue(data.status, ["published", "draft"]) || "published";
      data.is_favorite = parseBoolean(data.is_favorite);
      if (!title) errors.push("title is required");
      if (!isValidDate(data.memory_date)) errors.push("memory_date must be a valid date");
      if (data.tags === null) errors.push("tags must be a JSON array or comma-separated values");
      if (data.is_favorite === null) errors.push("is_favorite must be true or false");
      if (input.status && !enumValue(input.status, ["published", "draft"])) errors.push("status must be published or draft");
      break;
    }
    case "diary": {
      data.entry_date = normalizeDate(data.entry_date || data.date);
      data.entry_time = normalizeTime(data.entry_time);
      data.tags = normalizeTags(data.tags);
      data.status = enumValue(data.status, ["published", "draft"]) || "published";
      data.is_favorite = parseBoolean(data.is_favorite);
      data.is_private = parseBoolean(data.is_private);
      data.is_locked = parseBoolean(data.is_locked);
      if (!title) errors.push("title is required");
      if (!data.content) errors.push("content is required");
      if (!isValidDate(data.entry_date)) errors.push("entry_date must be a valid date");
      if (data.entry_time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(data.entry_time)) errors.push("entry_time must use HH:mm");
      if (data.tags === null) errors.push("tags must be a JSON array or comma-separated values");
      if (data.is_favorite === null || data.is_private === null || data.is_locked === null) errors.push("boolean flags must be true or false");
      if (input.status && !enumValue(input.status, ["published", "draft"])) errors.push("status must be published or draft");
      data.content = sanitizeHtml(data.content);
      break;
    }
    default:
      errors.push("Unsupported import module");
  }

  return { data, errors };
};

const fetchModuleData = async (moduleId) => {
  const module = IMPORT_MODULES.find((item) => item.id === moduleId);
  const endpoints = [module.endpoint];
  if (moduleId === "transfers") endpoints.push("/incomes");
  if (moduleId === "expenses") endpoints.push("/transfers");
  if (moduleId === "reminders") endpoints.push("/calendar/events");
  if (moduleId === "memories" || moduleId === "diary") endpoints.push("/categories");

  const responses = await Promise.all(endpoints.map((endpoint) => api.get(endpoint, {
    params: ["memories", "diary"].includes(moduleId) ? { limit: "all" } : undefined,
  })));
  const result = { records: unwrapRows(responses[0].data) };
  if (moduleId === "transfers") result.incomes = unwrapRows(responses[1].data);
  if (moduleId === "expenses") result.transfers = unwrapRows(responses[1].data);
  if (moduleId === "reminders") result.events = unwrapRows(responses[1].data);
  if (moduleId === "memories" || moduleId === "diary") result.categories = unwrapRows(responses[1].data);
  return result;
};

const matchExistingKey = (moduleId, item) => existingKey(moduleId, item);

const BackupManagement = () => {
  const [moduleId, setModuleId] = useState(IMPORT_MODULES[0].id);
  const [previewRows, setPreviewRows] = useState([]);
  const [isReading, setIsReading] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [progress, setProgress] = useState("");
  const [report, setReport] = useState(null);
  const fileInputRef = useRef(null);
  const module = IMPORT_MODULES.find((item) => item.id === moduleId) || IMPORT_MODULES[0];

  const summary = useMemo(() => {
    const rows = report || previewRows;
    return rows.reduce((counts, row) => {
      counts.total += 1;
      if (row.status === "imported") counts.imported += 1;
      else if (row.status === "duplicate") counts.duplicates += 1;
      else if (row.status === "invalid") counts.invalid += 1;
      else if (row.status === "failed") counts.failed += 1;
      else if (row.status === "ready") counts.ready += 1;
      return counts;
    }, { total: 0, imported: 0, failed: 0, duplicates: 0, invalid: 0, ready: 0 });
  }, [previewRows, report]);

  const downloadCsv = (withExample = false) => {
    const rows = [moduleFields(module)];
    if (withExample) rows.push(module.fields.map(([key]) => module.sample[key] ?? ""));
    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
    createDownload(new Blob([csv], { type: "text/csv;charset=utf-8" }), `life-ledger-${module.id}${withExample ? "-sample" : "-template"}.csv`);
  };

  const downloadExcelTemplate = async () => {
    try {
      const workbook = await makeWorkbook(module);
      const bytes = await workbook.xlsx.writeBuffer();
      createDownload(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `life-ledger-${module.id}-template.xlsx`);
    } catch (error) {
      toast.error(error.message || "Unable to generate the Excel template.");
    }
  };

  const preparePreview = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setIsReading(true);
    setPreviewRows([]);
    setReport(null);
    try {
      if (file.size > MAX_FILE_SIZE) throw new Error("Files must be 10 MB or smaller.");
      const rawRows = await readSpreadsheet(file);
      if (rawRows.length < 2) throw new Error("The file must include a header and at least one data row.");
      if (rawRows.length - 1 > MAX_IMPORT_ROWS) throw new Error(`Import up to ${MAX_IMPORT_ROWS.toLocaleString()} rows at a time.`);

      const headers = rawRows[0].map((header) => String(header || "").trim().toLowerCase().replace(/\s+/g, "_").replace(/-/g, "_"));
      const headerIndexes = new Map(headers.map((header, index) => [header, index]));
      const missing = module.fields.filter(([, , required]) => required).map(([key]) => key).filter((key) => !headerIndexes.has(key));
      if (missing.length) throw new Error(`Missing required columns: ${missing.join(", ")}.`);
      const inputRows = rawRows.slice(1).map((cells) => Object.fromEntries(
        module.fields.map(([key]) => [key, String(cells[headerIndexes.get(key)] ?? "").trim()])
      ));

      const existing = await fetchModuleData(moduleId);
      const existingKeys = new Set(existing.records.map((item) => matchExistingKey(moduleId, item)).filter(Boolean));
      const importedKeys = new Set();
      const preview = inputRows.map((input, index) => {
        const { data, errors } = validateRow(module, input, existing);
        const key = rowKey(moduleId, data);
        let status = errors.length ? "invalid" : "ready";
        const rowErrors = [...errors];
        if (status === "ready" && existingKeys.has(key)) {
          status = "duplicate";
          rowErrors.push("A matching record already exists.");
        } else if (status === "ready" && importedKeys.has(key)) {
          status = "duplicate";
          rowErrors.push("This row duplicates another row in the uploaded file.");
        }
        if (status === "ready") importedKeys.add(key);
        return { rowNumber: index + 2, input, data, status, errors: rowErrors };
      });
      setPreviewRows(preview);
      toast.success(`${preview.length} row${preview.length === 1 ? "" : "s"} ready for review.`);
    } catch (error) {
      toast.error(error.message || "Unable to preview this file.");
    } finally {
      setIsReading(false);
    }
  };

  const commitRecord = async (record) => {
    const data = record.data;
    switch (moduleId) {
      case "customers":
        return api.post("/import/customers", { rows: [{ ...data, source_row: record.rowNumber }] });
      case "categories":
        return api.post("/categories", {
          name: data.name,
          description: data.description,
          status: data.status,
          catType: data.catType,
          subcategory: data.subcategory,
          images: [],
        });
      case "income": {
        const formData = new FormData();
        formData.append("title", data.title);
        formData.append("amount", String(data.amount));
        formData.append("category", data.category);
        formData.append("date", data.income_date);
        formData.append("paymentMethod", data.payment_method || "");
        formData.append("notes", data.notes || "");
        formData.append("recurring", data.recurring);
        return api.post("/incomes", formData);
      }
      case "transfers":
        return api.post("/transfers", {
          title: data.title,
          amount: data.amount,
          category: data.category,
          date: data.transfer_date,
          paymentMethod: data.payment_method,
          notes: data.notes,
          sourceIncomeId: data.sourceIncomeId,
        });
      case "expenses": {
        const formData = new FormData();
        formData.append("title", data.title);
        formData.append("expense_amount", String(data.expense_amount));
        formData.append("category", data.category);
        formData.append("date", data.expense_date);
        formData.append("time", data.expense_time);
        formData.append("payment_method", data.payment_method);
        formData.append("location", data.location || "");
        formData.append("from", data.from || "");
        formData.append("to", data.to || "");
        formData.append("transfer_id", data.transfer_id || "");
        formData.append("notes", data.notes || "");
        formData.append("recurring", data.recurring);
        return api.post("/expenses", formData);
      }
      case "todos":
        return api.post("/todos", {
          title: data.title,
          description: data.description,
          amount: data.amount,
          priority: data.priority,
          status: data.status,
          dueDate: data.due_date,
          reminderAt: data.reminder_at,
        });
      case "events":
        return api.post("/calendar/events", {
          title: data.title,
          category: data.category,
          startDate: data.start_date,
          startTime: data.start_time,
          endDate: data.end_date,
          endTime: data.end_time,
          allDay: data.all_day,
          location: data.location,
          description: data.description,
          priority: data.priority,
          color: data.color,
          reminder: data.reminder,
          repeat: data.repeat,
          status: data.status,
        });
      case "reminders":
        return api.post("/calendar/reminders", {
          title: data.title,
          category: data.category,
          reminderDate: data.reminder_date,
          reminderTime: data.reminder_time,
          priority: data.priority,
          notes: data.notes,
          relatedEvent: data.relatedEvent,
          notificationEnabled: data.notification_enabled,
          repeat: data.repeat,
          status: data.status,
        });
      case "memories":
        return api.post("/memories", {
          title: data.title,
          description: data.description,
          category: data.category,
          memory_date: data.memory_date,
          location: data.location,
          mood: data.mood,
          tags: data.tags,
          status: data.status,
          is_favorite: data.is_favorite,
          voice_note: data.voice_note,
        });
      case "diary":
        return api.post("/diary", {
          title: data.title,
          content: data.content,
          category: data.category,
          mood: data.mood,
          tags: data.tags,
          location: data.location,
          entry_date: data.entry_date,
          entry_time: data.entry_time,
          status: data.status,
          is_favorite: data.is_favorite,
          is_private: data.is_private,
          is_locked: data.is_locked,
        });
      default:
        throw new Error("Unsupported import module.");
    }
  };

  const importReadyRows = async () => {
    const ready = previewRows.filter((row) => row.status === "ready");
    if (!ready.length) {
      toast.error("There are no valid, non-duplicate rows to import.");
      return;
    }
    const warning = moduleId === "customers"
      ? "Customer roles will be restricted to Customer. Initial passwords are required and will be securely hashed."
      : "Imports only add records; existing records are never deleted or overwritten.";
    if (!window.confirm(`Import ${ready.length} ${module.label.toLowerCase()} record${ready.length === 1 ? "" : "s"}? ${warning}`)) return;

    setIsImporting(true);
    setProgress(`0 of ${ready.length}`);
    const completed = new Map();
    for (let index = 0; index < ready.length; index += 1) {
      const record = ready[index];
      setProgress(`${index + 1} of ${ready.length}`);
      try {
        const response = await commitRecord(record);
        if (moduleId === "customers") {
          const result = response.data?.results?.[0];
          if (!result || result.status !== "imported") {
            const status = result?.status === "duplicate" ? "duplicate" : "failed";
            completed.set(record.rowNumber, { ...record, status, errors: [result?.message || "Customer import failed."] });
            continue;
          }
        }
        completed.set(record.rowNumber, { ...record, status: "imported", errors: [] });
      } catch (error) {
        completed.set(record.rowNumber, {
          ...record,
          status: "failed",
          errors: [error.response?.data?.message || error.message || "Server rejected this row."],
        });
      }
    }

    const nextReport = previewRows.map((row) => completed.get(row.rowNumber) || row);
    setReport(nextReport);
    setIsImporting(false);
    setProgress("");
    const importedCount = nextReport.filter((row) => row.status === "imported").length;
    const failedCount = nextReport.filter((row) => row.status === "failed" || row.status === "invalid").length;
    const duplicateCount = nextReport.filter((row) => row.status === "duplicate").length;
    if (failedCount || duplicateCount) {
      toast.error(`${importedCount} imported, ${failedCount} failed/invalid, ${duplicateCount} duplicate.`);
    } else {
      toast.success(`${importedCount} ${module.label.toLowerCase()} record${importedCount === 1 ? "" : "s"} imported.`);
    }
  };

  const downloadFailedRows = async (format) => {
    const failed = (report || previewRows).filter((row) => ["failed", "invalid", "duplicate"].includes(row.status));
    if (!failed.length) return;
    if (format === "csv") {
      const fields = moduleFields(module).filter((key) => key !== "initial_password");
      const rows = [["source_row", "status", "errors", ...fields], ...failed.map((row) => [
        row.rowNumber,
        row.status,
        row.errors.join("; "),
        ...fields.map((key) => row.input[key] ?? ""),
      ])];
      const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
      createDownload(new Blob([csv], { type: "text/csv;charset=utf-8" }), `life-ledger-${moduleId}-failed.csv`);
      return;
    }
    try {
      const workbook = await makeWorkbook(module, failed);
      const bytes = await workbook.xlsx.writeBuffer();
      createDownload(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `life-ledger-${moduleId}-failed.xlsx`);
    } catch (error) {
      toast.error(error.message || "Unable to create the failed-row report.");
    }
  };

  const shownRows = report || previewRows;
  const failedRowsExist = shownRows.some((row) => ["failed", "invalid", "duplicate"].includes(row.status));

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-12">
      <header className="relative isolate overflow-hidden rounded-3xl border border-sidebar-gold/20 bg-sidebar p-6 text-white shadow-[0_20px_50px_-24px_rgba(10,38,27,0.45)] sm:p-8">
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

        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div className="flex min-w-0 items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-sidebar-gold-light/25 bg-sidebar-gold/12 text-sidebar-gold-soft backdrop-blur-sm">
              <FiHardDrive size={22} />
            </div>
            <div className="min-w-0">
              <span className="mb-2.5 inline-flex items-center gap-2 rounded-full border border-sidebar-gold-light/30 bg-sidebar-gold/12 px-3 py-1 text-[10px] font-bold uppercase leading-4 tracking-[0.2em] text-sidebar-gold-soft backdrop-blur-sm">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-sidebar-gold-dot shadow-[0_0_8px_rgba(252,211,77,0.9)]" />
                Data Management
              </span>
              <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Backup &amp;{" "}
                <span className="bg-gradient-to-r from-sidebar-gold-soft via-sidebar-gold-light to-sidebar-gold bg-clip-text text-transparent">
                  Import Center
                </span>
              </h1>
              <p className="mt-1.5 max-w-3xl text-xs leading-relaxed text-white/75 sm:text-sm">
                Choose a module, download its CSV or Excel template, preview and validate your file, then import only the ready rows.
                Imports are additive; passwords and media attachments are excluded from exports.
              </p>
            </div>
          </div>

          <div className="inline-flex shrink-0 items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] px-4 py-2 text-xs font-semibold text-sidebar-gold-cream backdrop-blur-md">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.9)]" />
            <span>{IMPORT_MODULES.length} Modules · {module.label}</span>
          </div>
        </div>
      </header>

      <section className="grid gap-5 xl:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.2fr)]">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <label htmlFor="import-module" className="mb-2 block text-sm font-bold text-slate-700">Import module</label>
          <select
            id="import-module"
            value={moduleId}
            onChange={(event) => {
              setModuleId(event.target.value);
              setPreviewRows([]);
              setReport(null);
            }}
            disabled={isReading || isImporting}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-semibold text-slate-700 outline-none focus:border-violet-500"
          >
            {IMPORT_MODULES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
          <p className="mt-3 text-sm leading-6 text-slate-500">{module.description}</p>
          <div className="mt-5 grid gap-2 sm:grid-cols-2">
            <button type="button" onClick={() => downloadCsv(false)} className="inline-flex items-center justify-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2.5 text-sm font-semibold text-violet-700 hover:bg-violet-100">
              <FiDownload /> CSV template
            </button>
            <button type="button" onClick={() => downloadCsv(true)} className="inline-flex items-center justify-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2.5 text-sm font-semibold text-violet-700 hover:bg-violet-100">
              <FiFileText /> CSV example
            </button>
            <button type="button" onClick={downloadExcelTemplate} className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm font-semibold text-emerald-700 hover:bg-emerald-100 sm:col-span-2">
              <FiDownload /> Excel template with field guide &amp; sample
            </button>
          </div>
          <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
            Passwords are never exported. Customer imports require an initial password and create Customer-role accounts only.
            CSV/XLSX imports do not include receipts or memory/diary media.
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden"
            onChange={preparePreview}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isReading || isImporting}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sidebar px-4 py-3 text-sm font-bold text-sidebar-gold-cream shadow-lg shadow-sidebar/20 transition hover:bg-[#0f3526] active:scale-[0.99] disabled:cursor-wait disabled:opacity-60"
          >
            <FiUpload />
            {isReading ? "Reading and validating..." : "Choose CSV or Excel file"}
          </button>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-black text-slate-900">Field guide</h2>
              <p className="mt-1 text-xs text-slate-500">Database-backed fields; required fields are marked.</p>
            </div>
            {shownRows.length > 0 && (
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => downloadFailedRows("csv")} disabled={!failedRowsExist} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 disabled:opacity-40">Failed CSV</button>
                <button type="button" onClick={() => downloadFailedRows("xlsx")} disabled={!failedRowsExist} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 disabled:opacity-40">Failed Excel</button>
              </div>
            )}
          </div>
          <div className="mt-4 max-h-80 overflow-auto rounded-xl border border-slate-100">
            <table className="w-full min-w-[620px] text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-sidebar-gold/25 bg-sidebar text-sidebar-gold-dot">
                <tr><th className="rounded-tl-xl px-4 py-4">Column</th><th className="px-4 py-4">Required</th><th className="px-4 py-4">Type</th><th className="rounded-tr-xl px-4 py-4">Validation / relationship</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {module.fields.map(([key, label, required, type, , notes]) => (
                  <tr key={key}>
                    <td className="px-3 py-2.5 font-semibold text-slate-800">{key}<span className="ml-1 text-slate-400">({label})</span></td>
                    <td className={`px-3 py-2.5 font-bold ${required ? "text-rose-600" : "text-slate-400"}`}>{required ? "Required" : "Optional"}</td>
                    <td className="px-3 py-2.5 text-slate-600">{type}</td>
                    <td className="px-3 py-2.5 text-slate-600">{notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {shownRows.length > 0 && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-black text-slate-900">{report ? "Import report" : "Preview & validation"}</h2>
              <p className="mt-1 text-xs text-slate-500">Review row-level validation and duplicate checks before importing.</p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs font-bold">
              <span className="rounded-lg bg-slate-100 px-2.5 py-2 text-slate-700">Total {summary.total}</span>
              <span className="rounded-lg bg-emerald-50 px-2.5 py-2 text-emerald-700">Imported {summary.imported}</span>
              <span className="rounded-lg bg-blue-50 px-2.5 py-2 text-blue-700">Ready {summary.ready}</span>
              <span className="rounded-lg bg-amber-50 px-2.5 py-2 text-amber-800">Duplicates {summary.duplicates}</span>
              <span className="rounded-lg bg-rose-50 px-2.5 py-2 text-rose-700">Invalid/failed {summary.invalid + summary.failed}</span>
            </div>
          </div>

          <div className="max-h-[28rem] overflow-auto rounded-xl border border-slate-100">
            <table className="w-full min-w-[740px] text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-sidebar-gold/25 bg-sidebar text-sidebar-gold-dot">
                <tr><th className="rounded-tl-xl px-4 py-4">Row</th><th className="px-4 py-4">Record</th><th className="px-4 py-4">Status</th><th className="rounded-tr-xl px-4 py-4">Validation / result</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shownRows.map((row) => {
                  const recordTitle = row.data.title || row.data.name || row.data.username || row.data.email || "(blank record)";
                  const statusStyle = row.status === "ready" || row.status === "imported"
                    ? "bg-emerald-50 text-emerald-700"
                    : row.status === "duplicate" ? "bg-amber-50 text-amber-800" : "bg-rose-50 text-rose-700";
                  return (
                    <tr key={row.rowNumber}>
                      <td className="px-3 py-3 font-bold text-slate-600">{row.rowNumber}</td>
                      <td className="max-w-[260px] truncate px-3 py-3 font-semibold text-slate-800">{recordTitle}</td>
                      <td className="px-3 py-3"><span className={`rounded-md px-2 py-1 font-bold uppercase ${statusStyle}`}>{row.status}</span></td>
                      <td className="px-3 py-3 text-slate-600">{row.errors.join(" ") || "Valid; ready to import."}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {!report && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="flex items-center gap-2 text-xs text-slate-500">
                <FiAlertCircle className="shrink-0 text-amber-500" />
                Duplicate candidates are skipped; current user data is not overwritten or deleted.
              </p>
              <button
                type="button"
                onClick={importReadyRows}
                disabled={!summary.ready || isImporting}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FiCheckCircle />
                {isImporting ? `Importing ${progress}...` : `Confirm import (${summary.ready})`}
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
};

export default BackupManagement;
