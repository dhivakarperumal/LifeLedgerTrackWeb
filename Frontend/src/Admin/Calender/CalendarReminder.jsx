import {
  BellRing,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  MapPin,
  PencilLine,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-hot-toast";
import api from "../../api";
import { formatDateOnly, parseDateOnly, toLocalDateKey } from "../../utils/date";

const VIEW_MODES = ["month", "week", "day", "agenda"];
const HOURS = Array.from({ length: 24 }, (_, idx) => idx);
const CALENDAR_CSV_COLUMNS = [
  "type", "title", "category", "start_date", "start_time", "end_date", "end_time",
  "all_day", "location", "description", "priority", "color", "reminder", "repeat",
  "status", "reminder_date", "reminder_time", "notes", "notification_enabled",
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

const normalizeCsvTime = (value) => {
  if (/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return value;
  const match = value.match(/^(1[0-2]|0?[1-9]):([0-5]\d)\s*(AM|PM)$/i);
  if (!match) return value;
  let hour = Number(match[1]) % 12;
  if (match[3].toUpperCase() === "PM") hour += 12;
  return `${String(hour).padStart(2, "0")}:${match[2]}`;
};

const formatDate = (value, opts = {}) => {
  if (!value) return "-";
  return formatDateOnly(value, "en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...opts,
  });
};

const toDateInput = (date = new Date()) => {
  return toLocalDateKey(date);
};

const toMonthLabel = (date) =>
  new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(
    date,
  );

const startOfMonth = (currentDate) => {
  const date = new Date(currentDate);
  date.setDate(1);
  date.setHours(0, 0, 0, 0);
  return date;
};

const addMonths = (date, months) => {
  const copy = new Date(date);
  copy.setMonth(copy.getMonth() + months);
  return copy;
};

const getDaysInMonthGrid = (monthDate) => {
  const firstDay = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1);
  const startWeekDay = firstDay.getDay();
  const firstGridDay = new Date(firstDay);
  firstGridDay.setDate(firstDay.getDate() - startWeekDay);

  const days = [];
  for (let i = 0; i < 42; i += 1) {
    const date = new Date(firstGridDay);
    date.setDate(firstGridDay.getDate() + i);
    days.push(date);
  }
  return days;
};

const isSameDay = (a, b) => {
  if (!a || !b) return false;

  const format = (val) => {
    if (typeof val === "string" && /^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
    return toDateInput(val);
  };

  return format(a) === format(b);
};

const sortItems = (items, key) =>
  [...items].sort((a, b) => {
    const valA = typeof key === "function" ? key(a) : a[key];
    const valB = typeof key === "function" ? key(b) : b[key];
    return toLocalDateKey(valA).localeCompare(toLocalDateKey(valB));
  });

const defaultEventForm = {
  title: "",
  category: "Personal",
  startDate: toDateInput(),
  startTime: "09:00",
  endTime: "10:00",
  location: "",
  description: "",
  priority: "Medium",
  color: "#0A261B",
  reminder: "15 minutes before",
  repeat: "None",
};

const defaultReminderForm = {
  title: "",
  category: "Personal",
  reminderDate: toDateInput(),
  reminderTime: "09:00",
  priority: "Medium",
  notes: "",
  notificationEnabled: true,
  repeat: "",
};

const CalendarReminder = () => {
  const [viewMode, setViewMode] = useState("month");
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [calendarMonth, setCalendarMonth] = useState(startOfMonth(new Date()));
  const [events, setEvents] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [calendarCategoryOptions, setCalendarCategoryOptions] = useState([]);
  const [summary, setSummary] = useState({
    todayEvents: 0,
    todayReminders: 0,
    upcomingEvents: 0,
    upcomingReminders: 0,
    overdueReminders: 0,
    completedEvents: 0,
  });
  const [loading, setLoading] = useState(true);
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelType, setPanelType] = useState("event");
  const [eventForm, setEventForm] = useState(defaultEventForm);
  const [reminderForm, setReminderForm] = useState(defaultReminderForm);
  const [selectedItem, setSelectedItem] = useState(null);
  const [editingItem, setEditingItem] = useState(null);
  const importInputRef = useRef(null);
  const [importing, setImporting] = useState(false);

  const fetchCalendar = async () => {
    setLoading(true);
    try {
      const [eventsRes, remindersRes, summaryRes, categoriesRes] =
        await Promise.all([
          api.get("/calendar/events").catch(() => ({ data: { data: [] } })),
          api.get("/calendar/reminders").catch(() => ({ data: { data: [] } })),
          api.get("/calendar/summary").catch(() => ({
            data: {
              data: {
                todayEvents: 0,
                todayReminders: 0,
                upcomingEvents: 0,
                overdueReminders: 0,
              },
            },
          })),
          api.get("/categories").catch(() => ({ data: [] })),
        ]);

      const eventList = Array.isArray(eventsRes?.data?.data)
        ? eventsRes.data.data
        : [];
      const reminderList = Array.isArray(remindersRes?.data?.data)
        ? remindersRes.data.data
        : [];
      const summaryData = summaryRes?.data?.data || {};
      const categoryList = Array.isArray(categoriesRes?.data)
        ? categoriesRes.data
        : Array.isArray(categoriesRes?.data?.data)
          ? categoriesRes.data.data
          : [];
      const calendarCategories = categoryList
        .filter(
          (category) =>
            String(category?.catType || "")
              .trim()
              .toLowerCase() === "calendarevent",
        )
        .map((category) => category?.name)
        .filter(Boolean)
        .filter((name, index, names) => names.indexOf(name) === index);
      setEvents(eventList);
      setReminders(reminderList);
      setCalendarCategoryOptions(calendarCategories);
      setSummary({
        todayEvents: Number(summaryData.todayEvents || 0),
        todayReminders: Number(summaryData.todayReminders || 0),
        upcomingEvents: Number(summaryData.upcomingEvents || 0),
        upcomingReminders: Number(summaryData.upcomingReminders || 0),
        overdueReminders: Number(summaryData.overdueReminders || 0),
        completedEvents: Number(summaryData.completedEvents || 0),
      });
    } catch (error) {
      console.error("Calendar fetch failed", error);
      setCalendarCategoryOptions([]);
      setEvents([]);
      setReminders([]);
      setSummary({
        todayEvents: 0,
        todayReminders: 0,
        upcomingEvents: 0,
        upcomingReminders: 0,
        overdueReminders: 0,
        completedEvents: 0,
      });
      toast.error(
        error?.response?.data?.message || "Failed to load calendar data.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCalendar();
  }, []);

  useEffect(() => {
    if (!calendarCategoryOptions.length) return;

    if (!calendarCategoryOptions.includes(eventForm.category)) {
      setEventForm((prev) => ({
        ...prev,
        category: calendarCategoryOptions[0],
      }));
    }

    if (!calendarCategoryOptions.includes(reminderForm.category)) {
      setReminderForm((prev) => ({
        ...prev,
        category: calendarCategoryOptions[0],
      }));
    }
  }, [calendarCategoryOptions]);

  const monthDays = useMemo(
    () => getDaysInMonthGrid(calendarMonth),
    [calendarMonth],
  );

  const onChangeEventForm = (field, value) =>
    setEventForm((prev) => ({ ...prev, [field]: value }));
  const onChangeReminderForm = (field, value) =>
    setReminderForm((prev) => ({ ...prev, [field]: value }));

  const openPanel = (type) => {
    setPanelType(type);
    setEditingItem(null);
    if (type === "event") {
      setEventForm({ ...defaultEventForm, startDate: toDateInput(selectedDate) });
    } else {
      setReminderForm({ ...defaultReminderForm, reminderDate: toDateInput(selectedDate) });
    }
    setPanelOpen(true);
  };

  const openEditItem = (type, item) => {
    setPanelType(type);
    setEditingItem(item);
    if (type === "event") {
      setEventForm({
        ...defaultEventForm,
        ...item,
        title: item.title || "",
        category: item.category || "Personal",
        startDate: item.startDate || toDateInput(),
        startTime: String(item.startTime || "09:00").slice(0, 5),
        endTime: String(item.endTime || "10:00").slice(0, 5),
        location: item.location || "",
        description: item.description || "",
        priority: item.priority || "Medium",
        color: item.color || "#0A261B",
        reminder: item.reminder || "15 minutes before",
        repeat: item.repeat || "None",
      });
    } else {
      setReminderForm({
        ...defaultReminderForm,
        ...item,
        title: item.title || "",
        category: item.category || "Personal",
        reminderDate: item.reminderDate || toDateInput(),
        reminderTime: String(item.reminderTime || "09:00").slice(0, 5),
        priority: item.priority || "Medium",
        notes: item.notes || "",
        notificationEnabled: item.notificationEnabled !== false,
        repeat: item.repeat || "",
      });
    }
    setPanelOpen(true);
  };

  const closePanel = () => {
    setPanelOpen(false);
    setEditingItem(null);
    setEventForm(defaultEventForm);
    setReminderForm(defaultReminderForm);
  };

  const handleCreateEvent = async () => {
    if (
      !eventForm.title.trim() ||
      !eventForm.category.trim() ||
      !eventForm.startDate
    ) {
      toast.error("Title, category and start date are required.");
      return;
    }

    try {
      const payload = {
        ...eventForm,
        title: eventForm.title.trim(),
        category: eventForm.category.trim(),
        description: eventForm.description?.trim() || "",
        allDay: Boolean(eventForm.allDay),
      };

      if (editingItem?.id) {
        await api.put(`/calendar/events/${editingItem.id}`, payload);
        toast.success("Event updated successfully.");
      } else {
        await api.post("/calendar/events", payload);
        toast.success("Event added successfully.");
      }

      closePanel();
      fetchCalendar();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Unable to save event.");
    }
  };

  const handleCreateReminder = async () => {
    if (
      !reminderForm.title.trim() ||
      !reminderForm.category.trim() ||
      !reminderForm.reminderDate
    ) {
      toast.error("Title, category and reminder date are required.");
      return;
    }

    try {
      const payload = {
        ...reminderForm,
        title: reminderForm.title.trim(),
        category: reminderForm.category.trim(),
        notes: reminderForm.notes?.trim() || "",
      };

      if (editingItem?.id) {
        await api.put(`/calendar/reminders/${editingItem.id}`, payload);
        toast.success("Reminder updated successfully.");
      } else {
        await api.post("/calendar/reminders", payload);
        toast.success("Reminder added successfully.");
      }

      closePanel();
      fetchCalendar();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Unable to save reminder.");
    }
  };

  const handleDeleteEvent = async (eventId) => {
    try {
      await api.delete(`/calendar/events/${eventId}`);
      toast.success("Event removed.");
      fetchCalendar();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Unable to delete event.");
    }
  };

  const handleDeleteReminder = async (reminderId) => {
    try {
      await api.delete(`/calendar/reminders/${reminderId}`);
      toast.success("Reminder removed.");
      fetchCalendar();
    } catch (error) {
      toast.error(
        error?.response?.data?.message || "Unable to delete reminder.",
      );
    }
  };

  const exportCsv = () => {
    const eventRows = events.map((event) => [
      "event",
      event.title,
      event.category,
      formatCsvDate(event.startDate),
      String(event.startTime || "").slice(0, 5),
      formatCsvDate(event.endDate || event.startDate),
      String(event.endTime || "").slice(0, 5),
      Boolean(event.allDay),
      event.location,
      event.description,
      event.priority,
      event.color,
      event.reminder,
      event.repeat,
      event.status,
      "",
      "",
      "",
      "",
    ]);
    const reminderRows = reminders.map((reminder) => [
      "reminder",
      reminder.title,
      reminder.category,
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      reminder.priority,
      "",
      "",
      reminder.repeat,
      reminder.status,
      formatCsvDate(reminder.reminderDate),
      String(reminder.reminderTime || "").slice(0, 5),
      reminder.notes,
      reminder.notificationEnabled !== false,
    ]);
    const csv = `\uFEFF${[CALENDAR_CSV_COLUMNS, ...eventRows, ...reminderRows]
      .map((row) => row.map(csvCell).join(","))
      .join("\r\n")}`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `life-ledger-calendar-${toDateInput()}.csv`;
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
      if (rows.length < 2) throw new Error("The CSV must include a header and at least one calendar record.");

      const headers = rows[0].map((header) => header.trim().toLowerCase().replace(/\s+/g, "_"));
      const headerIndexes = new Map(headers.map((header, index) => [header, index]));
      const findColumn = (...names) => names.find((name) => headerIndexes.has(name));
      const missingHeaders = ["type", "title", "category"].filter((name) => !findColumn(name));
      if (missingHeaders.length) throw new Error(`Missing required CSV columns: ${missingHeaders.join(", ")}.`);

      const getValue = (row, ...names) => {
        const column = findColumn(...names);
        return column ? String(row[headerIndexes.get(column)] ?? "").trim() : "";
      };
      const recordsToImport = [];
      const errors = [];
      const priorities = ["High", "Medium", "Low"];
      const repeats = ["Daily", "Weekly", "Monthly", "Yearly", "None"];
      const readBoolean = (value, defaultValue) => {
        if (!value) return defaultValue;
        if (["true", "yes", "1"].includes(value.toLowerCase())) return true;
        if (["false", "no", "0"].includes(value.toLowerCase())) return false;
        return null;
      };

      rows.slice(1).forEach((row, index) => {
        const lineNumber = index + 2;
        const type = getValue(row, "type").toLowerCase();
        const title = getValue(row, "title");
        const category = getValue(row, "category");
        const priorityInput = getValue(row, "priority");
        const priority = priorities.find((option) => option.toLowerCase() === priorityInput.toLowerCase()) || "";
        const repeatInput = getValue(row, "repeat");
        const repeat = repeats.find((option) => option.toLowerCase() === repeatInput.toLowerCase()) || "";
        const status = getValue(row, "status");
        const issues = [];

        if (!["event", "reminder"].includes(type)) issues.push("type must be event or reminder");
        if (!title) issues.push("title is required");
        if (!category) issues.push("category is required");
        if (priorityInput && !priority) issues.push("priority must be High, Medium, or Low");
        if (repeatInput && !repeat) issues.push("repeat must be Daily, Weekly, Monthly, Yearly, or None");

        let payload;
        if (type === "event") {
          const startDate = normalizeCsvDate(getValue(row, "start_date", "startdate"));
          const endDateInput = normalizeCsvDate(getValue(row, "end_date", "enddate"));
          const startTime = normalizeCsvTime(getValue(row, "start_time", "starttime"));
          const endTime = normalizeCsvTime(getValue(row, "end_time", "endtime"));
          const allDay = readBoolean(getValue(row, "all_day", "allday"), false);
          const color = getValue(row, "color") || "#7C3AED";

          if (!isValidDate(startDate)) issues.push("start_date must be a valid YYYY-MM-DD date");
          if (endDateInput && !isValidDate(endDateInput)) issues.push("end_date must be a valid YYYY-MM-DD date");
          if (startTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)) issues.push("start_time must be a valid time");
          if (endTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(endTime)) issues.push("end_time must be a valid time");
          if (allDay === null) issues.push("all_day must be true or false");
          if (!/^#[0-9a-f]{6}$/i.test(color)) issues.push("color must be a six-digit hex color");

          payload = {
            title,
            category,
            startDate,
            startTime,
            endDate: endDateInput || startDate,
            endTime,
            allDay,
            location: getValue(row, "location"),
            description: getValue(row, "description"),
            priority: priority || "Medium",
            color,
            reminder: getValue(row, "reminder") || "15 minutes before",
            repeat: repeat || "None",
            status: status || "Upcoming",
          };
        } else if (type === "reminder") {
          const reminderDate = normalizeCsvDate(getValue(row, "reminder_date", "reminderdate"));
          const reminderTime = normalizeCsvTime(getValue(row, "reminder_time", "remindertime"));
          const notificationEnabled = readBoolean(getValue(row, "notification_enabled", "notificationenabled"), true);

          if (!isValidDate(reminderDate)) issues.push("reminder_date must be a valid YYYY-MM-DD date");
          if (reminderTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(reminderTime)) issues.push("reminder_time must be a valid time");
          if (notificationEnabled === null) issues.push("notification_enabled must be true or false");

          payload = {
            title,
            category,
            reminderDate,
            reminderTime: reminderTime || "09:00",
            priority: priority || "Medium",
            notes: getValue(row, "notes"),
            notificationEnabled,
            repeat: repeat || "None",
            status: status || "Pending",
          };
        }

        if (issues.length) {
          errors.push(`Row ${lineNumber}: ${issues.join(", ")}.`);
        } else {
          recordsToImport.push({ type, payload });
        }
      });

      if (errors.length) {
        throw new Error(`Import cancelled. ${errors.slice(0, 3).join(" ")}${errors.length > 3 ? ` Plus ${errors.length - 3} more invalid row(s).` : ""}`);
      }
      if (!recordsToImport.length) throw new Error("The CSV contains no calendar records.");

      const eventCount = recordsToImport.filter((record) => record.type === "event").length;
      const reminderCount = recordsToImport.length - eventCount;
      if (!window.confirm(`Import ${eventCount} event${eventCount === 1 ? "" : "s"} and ${reminderCount} reminder${reminderCount === 1 ? "" : "s"} from ${file.name}?`)) return;

      setImporting(true);
      let imported = 0;
      const failures = [];
      for (let index = 0; index < recordsToImport.length; index += 1) {
        const record = recordsToImport[index];
        const endpoint = record.type === "event" ? "/calendar/events" : "/calendar/reminders";
        try {
          await api.post(endpoint, record.payload);
          imported += 1;
        } catch (error) {
          failures.push(`Row ${index + 2}: ${error.response?.data?.message || "server rejected this record"}`);
        }
      }

      if (imported) await fetchCalendar();
      if (failures.length) {
        toast.error(`${imported} imported, ${failures.length} failed. ${failures[0]}`);
      } else {
        toast.success(`${imported} calendar record${imported === 1 ? "" : "s"} imported successfully.`);
      }
    } catch (error) {
      toast.error(error.message || "Failed to import calendar records.");
    } finally {
      setImporting(false);
    }
  };

  const handleCompleteReminder = async (reminderId) => {
    try {
      await api.post(`/calendar/reminders/${reminderId}/complete`);
      toast.success("Reminder marked complete.");
      fetchCalendar();
    } catch (error) {
      toast.error(
        error?.response?.data?.message || "Unable to update reminder.",
      );
    }
  };

  const monthEvents = useMemo(() => {
    const list = [];
    events.forEach((event) => {
      const date = parseDateOnly(event.startDate);
      if (
        date.getMonth() === calendarMonth.getMonth() &&
        date.getFullYear() === calendarMonth.getFullYear()
      ) {
        list.push(event);
      }
    });
    return list;
  }, [events, calendarMonth]);

  const agendaItems = useMemo(() => {
    const all = [
      ...events.map((event) => ({ ...event, type: "event" })),
      ...reminders.map((reminder) => ({ ...reminder, type: "reminder" })),
    ];
    return sortItems(
      all,
      viewMode === "agenda"
        ? (item) => item.startDate || item.reminderDate
        : "startDate",
    );
  }, [events, reminders, viewMode]);

  const selectedDayEvents = events.filter((event) =>
    isSameDay(event.startDate, selectedDate),
  );
  const selectedDayReminders = reminders.filter((reminder) =>
    isSameDay(reminder.reminderDate, selectedDate),
  );

  const summaryCards = [
    {
      title: "Today events",
      value: summary.todayEvents || 0,
      icon: CalendarDays,
      badge: "Events",
      caption: "Scheduled for today",
      gradient: "from-[#0A261B] via-[#0F3A29] to-[#1A5840]",
      glow: "bg-sidebar-gold/25",
      iconClass: "bg-sidebar-gold/20 text-sidebar-gold-soft ring-sidebar-gold-light/35",
      badgeClass: "bg-sidebar-gold/20 text-sidebar-gold-cream ring-sidebar-gold-light/35",
    },
    {
      title: "Today reminders",
      value: summary.todayReminders || 0,
      icon: BellRing,
      badge: "Reminders",
      caption: "Reminders due today",
      gradient: "from-[#0B3938] via-[#11524F] to-[#19706B]",
      glow: "bg-teal-300/20",
      iconClass: "bg-white/15 text-teal-100 ring-white/25",
      badgeClass: "bg-emerald-400/20 text-emerald-100 ring-emerald-300/35",
    },
    {
      title: "Upcoming events",
      value: summary.upcomingEvents || 0,
      icon: Sparkles,
      badge: "Upcoming",
      caption: "Coming up next",
      gradient: "from-[#6E4909] via-[#916110] to-[#BD8819]",
      glow: "bg-amber-200/25",
      iconClass: "bg-white/15 text-amber-100 ring-white/25",
      badgeClass: "bg-amber-200/20 text-amber-100 ring-amber-200/35",
    },
    {
      title: "Overdue",
      value: summary.overdueReminders || 0,
      icon: Clock3,
      badge: "Action needed",
      caption: "Past due reminders",
      gradient: "from-[#4A1421] via-[#6B1C2F] to-[#8C273F]",
      glow: "bg-rose-300/20",
      iconClass: "bg-white/15 text-rose-100 ring-white/25",
      badgeClass: "bg-rose-300/20 text-rose-100 ring-rose-200/35",
    },
  ];

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-slate-600">
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-sidebar/15 border-t-sidebar" />
          <p className="text-sm font-semibold">Loading calendar...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-8 sm:space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summaryCards.map(({ title, value, icon: Icon, badge, caption, gradient, glow, iconClass, badgeClass }) => (
          <div
            key={title}
            className={`group relative isolate flex min-h-[172px] flex-col justify-between overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br ${gradient} p-6 text-white shadow-[0_14px_32px_-16px_rgba(10,38,27,0.45)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_22px_40px_-16px_rgba(10,38,27,0.55)]`}
          >
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sidebar-gold-light/55 to-transparent" />
            <div aria-hidden="true" className={`pointer-events-none absolute -right-10 -top-10 -z-10 h-36 w-36 rounded-full blur-2xl ${glow}`} />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-10 -right-8 -z-10 h-32 w-32 rounded-full border border-white/[0.08]" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-16 -right-14 -z-10 h-44 w-44 rounded-full border border-white/[0.05]" />

            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[11px] font-bold uppercase tracking-[0.14em] text-white/75">
                  {title}
                </p>
                <p className="mt-3 text-[30px] font-extrabold leading-none tracking-tight text-white tabular-nums sm:text-[34px]">
                  {value}
                </p>
              </div>
              <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ring-1 backdrop-blur-sm transition-transform duration-300 group-hover:scale-110 ${iconClass}`}>
                <Icon className="h-5 w-5" />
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
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.85fr)_minmax(0,0.75fr)]">
        <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-[0_2px_14px_-6px_rgba(10,38,27,0.08)] sm:p-5">
          <div className="mb-4 flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2">
              <button
                onClick={() => setCalendarMonth((prev) => addMonths(prev, -1))}
                className="rounded-xl border border-slate-200 bg-white p-2 text-slate-700 transition hover:border-sidebar/30 hover:bg-emerald-50/60 hover:text-sidebar"
                aria-label="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="flex-1 sm:flex-none sm:min-w-[180px] text-center text-lg sm:text-xl font-bold text-slate-900">
                {toMonthLabel(calendarMonth)}
              </div>
              <button
                onClick={() => setCalendarMonth((prev) => addMonths(prev, 1))}
                className="rounded-xl border border-slate-200 bg-white p-2 text-slate-700 transition hover:border-sidebar/30 hover:bg-emerald-50/60 hover:text-sidebar"
                aria-label="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                onClick={() => {
                  const today = new Date();
                  setCalendarMonth(startOfMonth(today));
                  setSelectedDate(today);
                }}
                className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-sidebar transition hover:bg-emerald-100"
              >
                Today
              </button>
            </div>

            <div className="flex w-full min-w-0 flex-wrap items-center justify-end gap-2 lg:flex-1">
              <div className="flex shrink-0 flex-nowrap items-center gap-0.5 rounded-xl border border-slate-200/80 bg-slate-100 p-1 sm:gap-1.5">
                {VIEW_MODES.map((mode) => (
                  <button
                    key={mode}
                    onClick={() => setViewMode(mode)}
                    className={`whitespace-nowrap rounded-lg px-1.5 py-1.5 text-[11px] font-semibold capitalize transition sm:px-3 sm:py-2 sm:text-xs ${
                      viewMode === mode
                        ? "bg-sidebar text-sidebar-gold-cream shadow-sm"
                        : "text-slate-600 hover:bg-white hover:text-sidebar"
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-end gap-1 sm:gap-2">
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
                  aria-label={importing ? "Importing calendar CSV" : "Import calendar CSV"}
                  title={importing ? "Importing calendar CSV" : "Import calendar CSV"}
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 transition hover:border-sidebar/30 hover:bg-emerald-50/50 hover:text-sidebar disabled:opacity-60 sm:h-auto sm:gap-2 sm:px-3 sm:py-2.5 sm:text-sm"
                >
                  <Upload className="h-4 w-4" />
                  <span className="hidden sm:inline">{importing ? "Importing..." : "Import CSV"}</span>
                </button>
                <button
                  type="button"
                  onClick={exportCsv}
                  aria-label="Export calendar CSV"
                  title="Export calendar CSV"
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 transition hover:border-sidebar/30 hover:bg-emerald-50/50 hover:text-sidebar sm:h-auto sm:gap-2 sm:px-3 sm:py-2.5 sm:text-sm"
                >
                  <Download className="h-4 w-4" />
                  <span className="hidden sm:inline">Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => openPanel("event")}
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl bg-sidebar px-2 text-xs font-semibold text-sidebar-gold-cream shadow-sm transition hover:bg-[#0f3526] active:scale-95 sm:h-auto sm:gap-2 sm:px-3.5 sm:py-2.5 sm:text-sm"
                >
                  <Plus className="h-4 w-4" />
                  Add Event
                </button>
              </div>
            </div>
          </div>

          {viewMode === "month" && (
            <div className="w-full overflow-x-auto pb-2 -mx-1 px-1 sm:mx-0 sm:px-0">
              <div className="min-w-[620px] sm:min-w-0">
                <div className="grid grid-cols-7 gap-1 sm:gap-2 mb-1 sm:mb-2">
                  {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
                    <div
                      key={day}
                      className="rounded-lg bg-slate-50 px-1 py-2 text-center text-[11px] font-bold uppercase tracking-wider text-slate-500 sm:text-xs"
                    >
                      {day}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1 sm:gap-2">
                  {monthDays.map((date) => {
                    const dayEvents = events.filter((event) =>
                      isSameDay(event.startDate, date),
                    );
                    const isCurrentMonth =
                      date.getMonth() === calendarMonth.getMonth();
                    const isSelected = isSameDay(date, selectedDate);
                    const isToday = isSameDay(date, new Date());

                    return (
                      <button
                        key={toDateInput(date)}
                        onClick={() => setSelectedDate(date)}
                        className={`min-h-[85px] sm:min-h-[110px] md:min-h-[120px] rounded-xl sm:rounded-2xl border p-1.5 sm:p-2 text-left transition ${
                          isSelected
                            ? "border-sidebar bg-emerald-50/70 ring-1 ring-sidebar/20"
                            : "border-slate-200 bg-slate-50/60 hover:border-sidebar/30 hover:bg-white"
                        } ${!isCurrentMonth ? "opacity-40" : ""}`}
                      >
                        <div className="mb-1 sm:mb-2 flex items-center justify-between">
                          <span
                            className={`inline-flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-full text-xs sm:text-sm font-semibold ${
                              isToday ? "bg-sidebar text-sidebar-gold-soft" : "text-slate-700"
                            }`}
                          >
                            {date.getDate()}
                          </span>
                          {dayEvents.length > 0 && (
                            <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] sm:text-[10px] font-bold text-sidebar">
                              {dayEvents.length}
                            </span>
                          )}
                        </div>

                        <div className="space-y-1">
                          {dayEvents.slice(0, 2).map((event) => (
                            <div
                              key={event.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedItem({ type: "event", data: event });
                              }}
                              className="truncate rounded px-1 sm:px-1.5 py-0.5 sm:py-1 text-[9px] sm:text-[10px] font-semibold text-white cursor-pointer hover:opacity-90 transition"
                              style={{ backgroundColor: event.color || "#0A261B" }}
                            >
                              {event.title}
                            </div>
                          ))}
                          {dayEvents.length > 2 && (
                            <div className="text-[9px] sm:text-[10px] font-medium text-slate-500">
                              +{dayEvents.length - 2} more
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {viewMode === "week" && (
            <div className="w-full overflow-x-auto pb-2 -mx-1 px-1 sm:mx-0 sm:px-0">
              <div className="min-w-[620px] sm:min-w-0 grid gap-2 sm:gap-3 grid-cols-7">
                {Array.from({ length: 7 }, (_, idx) => {
                  const current = new Date(selectedDate);
                  current.setDate(
                    selectedDate.getDate() - selectedDate.getDay() + idx,
                  );
                  const dayEvents = events.filter((event) =>
                    isSameDay(event.startDate, current),
                  );
                  return (
                    <div
                      key={idx}
                      className="rounded-2xl border border-slate-200 bg-slate-50/70 p-2 sm:p-3"
                    >
                      <div className="mb-2 sm:mb-3 text-center text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500">
                        {new Intl.DateTimeFormat("en-IN", {
                          weekday: "short",
                        }).format(current)}
                      </div>
                      <div className="space-y-1.5 sm:space-y-2">
                        {dayEvents.length > 0 ? (
                          dayEvents.map((event) => (
                            <div
                              key={event.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedItem({ type: "event", data: event });
                              }}
                              className="rounded-lg sm:rounded-xl px-1.5 sm:px-2 py-1 sm:py-2 text-[10px] sm:text-xs text-white cursor-pointer hover:opacity-90 transition"
                              style={{
                                backgroundColor: event.color || "#0A261B",
                              }}
                            >
                              <div className="font-semibold truncate">{event.title}</div>
                              <div className="mt-0.5 sm:mt-1 opacity-90 text-[9px] sm:text-[11px] tabular-nums">
                                {event.startTime ? String(event.startTime).slice(0, 5) : "All day"}
                              </div>
                            </div>
                          ))
                        ) : (
                          <div className="text-center text-[11px] sm:text-xs text-slate-400">
                            No events
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {viewMode === "day" && (
            <div className="grid gap-2">
              {HOURS.map((hour) => (
                <div
                  key={hour}
                  className="grid grid-cols-[72px_1fr] items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2"
                >
                  <div className="text-xs font-semibold text-slate-500">
                    {String(hour).padStart(2, "0")}:00
                  </div>
                  <div className="min-h-[42px] rounded-lg bg-white p-2">
                    {events
                      .filter((event) => {
                        const sameDay = isSameDay(
                          event.startDate,
                          selectedDate,
                        );
                        const hourValue = Number(
                          (event.startTime || "00:00").split(":")[0],
                        );
                        return sameDay && hourValue === hour;
                      })
                      .map((event) => (
                        <div
                          key={event.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedItem({ type: "event", data: event });
                          }}
                          className="rounded-lg px-2 py-1 text-xs font-medium text-white cursor-pointer hover:opacity-90 transition"
                          style={{ backgroundColor: event.color || "#0A261B" }}
                        >
                          {event.title}
                        </div>
                      ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {viewMode === "agenda" && (
            <div className="space-y-3">
              {agendaItems.map((item) => (
                <div
                  key={`${item.type}-${item.id}`}
                  onClick={() =>
                    setSelectedItem({ type: item.type, data: item })
                  }
                  className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 cursor-pointer hover:border-sidebar/30 hover:bg-white transition"
                >
                  <div
                    className={`mt-0.5 flex h-11 w-11 items-center justify-center rounded-xl ${item.type === "event" ? "bg-emerald-50 text-sidebar" : "bg-teal-50 text-teal-700"}`}
                  >
                    {item.type === "event" ? (
                      <CalendarDays className="h-5 w-5" />
                    ) : (
                      <BellRing className="h-5 w-5" />
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                      <div>
                        <p className="text-base font-bold text-slate-900">
                          {item.title}
                        </p>
                        <p className="mt-1 text-xs uppercase tracking-[0.14em] text-slate-500">
                          {item.type} · {item.category}
                        </p>
                      </div>
                      <div className="inline-flex items-center rounded-full bg-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-600 shadow-sm">
                        {item.priority || "Medium"}
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-4 text-sm text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarDays className="h-4 w-4" />{" "}
                        {formatDate(item.startDate || item.reminderDate)}
                      </span>
                      <span className="inline-flex items-center gap-1.5 tabular-nums">
                        <Clock3 className="h-4 w-4 text-slate-400" />{" "}
                        {item.startTime || item.reminderTime
                          ? String(item.startTime || item.reminderTime).slice(0, 5)
                          : "All day"}
                      </span>
                      {item.location && (
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="h-4 w-4" /> {item.location}
                        </span>
                      )}
                    </div>
                  </div>
                  {item.type === "event" ? (
                    <div className="flex items-center gap-2 z-10 relative">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditItem("event", item);
                        }}
                        className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:border-sidebar/30 hover:bg-emerald-50 hover:text-sidebar"
                      >
                        <PencilLine className="h-4 w-4" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteEvent(item.id);
                        }}
                        className="rounded-xl border border-red-200 bg-red-50 p-2 text-red-600 transition hover:bg-red-100"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 z-10 relative">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditItem("reminder", item);
                        }}
                        className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:border-sidebar/30 hover:bg-emerald-50 hover:text-sidebar"
                      >
                        <PencilLine className="h-4 w-4" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCompleteReminder(item.id);
                        }}
                        className="rounded-xl border border-emerald-200 bg-emerald-50 p-2 text-emerald-700 transition hover:bg-emerald-100"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 text-slate-700 shadow-[0_2px_14px_-6px_rgba(10,38,27,0.08)]">
          <div className="mb-3 flex items-center justify-between">
            <button
              onClick={() => setCalendarMonth((prev) => addMonths(prev, -1))}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-700 transition hover:bg-slate-200"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="text-xl font-bold text-slate-800">
              {toMonthLabel(calendarMonth)}
            </div>
            <button
              onClick={() => setCalendarMonth((prev) => addMonths(prev, 1))}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-700 transition hover:bg-slate-200"
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-2 text-center text-xs font-medium text-slate-600">
            {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((day) => (
              <div key={day} className="py-1">
                {day}
              </div>
            ))}

            {monthDays.map((date) => {
              const isCurrentMonth =
                date.getMonth() === calendarMonth.getMonth();
              const isSelected = isSameDay(date, selectedDate);
              const isToday = isSameDay(date, new Date());

              return (
                <button
                  key={toDateInput(date)}
                  onClick={() => setSelectedDate(date)}
                  className={`flex h-9 items-center justify-center rounded-full text-sm transition ${
                    isSelected
                      ? "bg-sidebar text-sidebar-gold-soft shadow-md shadow-sidebar/20"
                      : isToday
                        ? "bg-emerald-50 text-sidebar ring-1 ring-sidebar/25 font-bold"
                        : isCurrentMonth
                          ? "text-slate-700 hover:bg-emerald-50"
                          : "text-slate-300 hover:bg-slate-100"
                  }`}
                >
                  {date.getDate()}
                </button>
              );
            })}
          </div>

          <div className="mt-6">
            <h3 className="text-2xl font-bold text-slate-900">
              Today's Events
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              {formatDate(selectedDate, {
                weekday: "long",
                month: "long",
                day: "numeric",
                year: "numeric",
              })}
            </p>

            <div className="mt-4 rounded-2xl">
              {selectedDayEvents.length === 0 &&
              selectedDayReminders.length === 0 ? (
                <div className="flex items-center justify-center gap-3 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3 py-6 text-sm font-medium text-slate-500">
                  <CalendarDays className="h-5 w-5 text-sidebar" />
                  No events today
                </div>
              ) : (
                <div className="space-y-2">
                  {[
                    ...selectedDayEvents.map((event) => ({
                      ...event,
                      kind: "event",
                    })),
                    ...selectedDayReminders.map((reminder) => ({
                      ...reminder,
                      kind: "reminder",
                    })),
                  ]
                    .slice(0, 3)
                    .map((item) => (
                      <div
                        key={`${item.kind}-${item.id}`}
                        className="rounded-xl border border-slate-200/80 bg-slate-50/75 p-3 text-sm"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${item.kind === "event" ? "bg-emerald-50 text-sidebar ring-1 ring-emerald-200/80" : "bg-teal-50 text-teal-700 ring-1 ring-teal-200/80"}`}
                          >
                            {item.kind}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-400">
                            {item.priority || "Medium"}
                          </span>
                        </div>
                        <p className="mt-2 font-bold text-slate-900">
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                          {item.startTime || item.reminderTime
                            ? String(item.startTime || item.reminderTime).slice(0, 5)
                            : "All day"}
                        </p>
                      </div>
                    ))}
                </div>
              )}
            </div>

            <button
              onClick={() => setViewMode("agenda")}
              className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-sidebar transition hover:text-[#1A5840]"
            >
              View All Events
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-6">
            <h3 className="text-lg font-bold tracking-tight text-slate-900">Quick Actions</h3>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <button
                onClick={() => openPanel("event")}
                className="group rounded-2xl border border-sidebar-gold/25 bg-sidebar p-4 text-left text-white shadow-sm transition hover:-translate-y-0.5 hover:border-sidebar-gold-light/50 hover:bg-[#0f3526] hover:shadow-md"
              >
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-sidebar-gold/20 text-sidebar-gold-soft ring-1 ring-sidebar-gold/30 transition group-hover:scale-105">
                  <Plus className="h-5 w-5" />
                </div>
                <div className="text-sm font-bold text-sidebar-gold-cream">
                  Add Event
                </div>
                <p className="mt-0.5 text-[11px] text-white/65">Schedule date</p>
              </button>

              <button
                onClick={() => openPanel("reminder")}
                className="group rounded-2xl border border-sidebar-gold/25 bg-sidebar p-4 text-left text-white shadow-sm transition hover:-translate-y-0.5 hover:border-sidebar-gold-light/50 hover:bg-[#0f3526] hover:shadow-md"
              >
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-sidebar-gold/20 text-sidebar-gold-soft ring-1 ring-sidebar-gold/30 transition group-hover:scale-105">
                  <BellRing className="h-5 w-5" />
                </div>
                <div className="text-sm font-bold text-sidebar-gold-cream">
                  Add Reminder
                </div>
                <p className="mt-0.5 text-[11px] text-white/65">Set alert</p>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.4fr_0.9fr]">
        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_14px_-6px_rgba(10,38,27,0.08)] sm:p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sidebar text-sidebar-gold-soft shadow-xs">
                <CalendarDays className="h-5 w-5" />
              </span>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                  Selected Day
                </p>
                <h2 className="mt-0.5 text-lg font-bold tracking-tight text-slate-900">
                  {formatDate(selectedDate, {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={() => openPanel("event")}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-sidebar px-3.5 text-xs font-bold text-sidebar-gold-cream shadow-xs transition hover:bg-[#0f3526]"
            >
              <Plus className="h-3.5 w-3.5" /> New Event
            </button>
          </div>

          <div className="space-y-5">
            <div>
              <p className="mb-3 flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.14em] text-sidebar">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-sidebar" />
                Events
              </p>
              {selectedDayEvents.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-5 text-center text-xs font-semibold text-slate-400">
                  No events on this date.
                </div>
              ) : (
                selectedDayEvents.map((event) => (
                  <div
                    key={event.id}
                    onClick={() =>
                      setSelectedItem({ type: "event", data: event })
                    }
                    className="mb-2.5 flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3.5 transition hover:border-sidebar-gold/45 hover:bg-white hover:shadow-xs"
                  >
                    <div
                      className="mt-1.5 h-3 w-3 shrink-0 rounded-full ring-2 ring-white shadow-xs"
                      style={{ backgroundColor: event.color || "#0A261B" }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {event.title}
                        </p>
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold uppercase text-sidebar ring-1 ring-emerald-200/80">
                          {event.category}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-slate-500 tabular-nums">
                        {event.eventCode && (
                          <span className="rounded-md border border-slate-200/80 bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                            {event.eventCode}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Clock3 className="h-3 w-3 text-slate-400" />
                          {event.startTime ? String(event.startTime).slice(0, 5) : "All day"}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-slate-400" />
                          {event.location || "No location"}
                        </span>
                      </div>
                    </div>
                    <div className="relative z-10 flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`Edit ${event.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditItem("event", event);
                        }}
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:border-sidebar/30 hover:bg-emerald-50 hover:text-sidebar"
                      >
                        <PencilLine className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${event.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteEvent(event.id);
                        }}
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-rose-200/80 bg-rose-50/60 text-rose-600 transition hover:border-rose-300 hover:bg-rose-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div>
              <p className="mb-3 flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.14em] text-teal-700">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-teal-500" />
                Reminders
              </p>
              {selectedDayReminders.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-5 text-center text-xs font-semibold text-slate-400">
                  No reminders on this date.
                </div>
              ) : (
                selectedDayReminders.map((reminder) => (
                  <div
                    key={reminder.id}
                    onClick={() =>
                      setSelectedItem({ type: "reminder", data: reminder })
                    }
                    className="mb-2.5 flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3.5 transition hover:border-teal-300/70 hover:bg-white hover:shadow-xs"
                  >
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700 ring-1 ring-teal-200/80">
                      <BellRing className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {reminder.title}
                        </p>
                        <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[10px] font-bold uppercase text-teal-700 ring-1 ring-teal-200/80">
                          {reminder.status || "Pending"}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-1 text-xs text-slate-500">
                        {reminder.notes || "No notes"}
                      </p>
                    </div>
                    <div className="relative z-10 flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`Edit ${reminder.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditItem("reminder", reminder);
                        }}
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:border-sidebar/30 hover:bg-emerald-50 hover:text-sidebar"
                      >
                        <PencilLine className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${reminder.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteReminder(reminder.id);
                        }}
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-rose-200/80 bg-rose-50/60 text-rose-600 transition hover:border-rose-300 hover:bg-rose-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_14px_-6px_rgba(10,38,27,0.08)] sm:p-6">
          <div className="mb-5 flex items-center gap-3 border-b border-slate-100 pb-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 ring-1 ring-amber-200/80">
              <Sparkles className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                Priority Queue
              </p>
              <h2 className="mt-0.5 text-lg font-bold tracking-tight text-slate-900">
                Upcoming Items
              </h2>
            </div>
          </div>

          <div className="space-y-2.5">
            {sortItems(
              [
                ...events.map((e) => ({ ...e, type: "event" })),
                ...reminders.map((r) => ({ ...r, type: "reminder" })),
              ],
              (item) => item.startDate || item.reminderDate,
            )
              .slice(0, 6)
              .map((item) => (
                <div
                  key={`${item.type}-${item.id}`}
                  onClick={() =>
                    setSelectedItem({ type: item.type, data: item })
                  }
                  className="cursor-pointer rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3.5 transition hover:border-sidebar-gold/45 hover:bg-white hover:shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${item.type === "event" ? "bg-sidebar" : "bg-teal-500"}`}
                      />
                      <p className="truncate text-sm font-bold text-slate-900">
                        {item.title}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ring-1 ${
                        item.type === "event"
                          ? "bg-emerald-50 text-sidebar ring-emerald-200/80"
                          : "bg-teal-50 text-teal-700 ring-teal-200/80"
                      }`}
                    >
                      {item.type}
                    </span>
                  </div>
                  <p className="mt-2 flex items-center gap-2 text-xs font-medium text-slate-500 tabular-nums">
                    <CalendarDays className="h-3 w-3 text-slate-400" />
                    {formatDate(item.startDate || item.reminderDate)} ·{" "}
                    {item.startTime || item.reminderTime
                      ? String(item.startTime || item.reminderTime).slice(0, 5)
                      : "All day"}
                  </p>
                </div>
              ))}
          </div>
        </div>
      </div>

      {panelOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm">
          <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-[2rem] bg-white shadow-2xl">
            <div className="shrink-0 border-b border-sidebar-gold/25 bg-sidebar px-6 py-5 text-white sm:px-8 sm:py-6">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-2xl font-black tracking-tight text-white">
                    {panelType === "event"
                      ? editingItem
                        ? "Update Calendar Event"
                        : "New Calendar Event"
                      : editingItem
                        ? "Update Reminder"
                        : "New Reminder"}
                  </h3>
                  <p className="mt-1 text-[10px] font-black uppercase tracking-[0.2em] text-sidebar-gold-soft">
                    {panelType === "event"
                      ? editingItem
                        ? "Edit Event"
                        : "Add Event"
                      : editingItem
                        ? "Edit Reminder"
                        : "Add Reminder"}
                  </p>
                </div>
                <button
                  onClick={closePanel}
                  aria-label="Close modal"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white/85 transition-all hover:bg-white/20 hover:text-white"
                >
                  <X className="h-[18px] w-[18px]" />
                </button>
              </div>
            </div>

            {panelType === "event" ? (
              <div className="flex-1 overflow-y-auto space-y-4 p-5">
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Title
                  </label>
                  <input
                    value={eventForm.title}
                    onChange={(e) => onChangeEventForm("title", e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none ring-0 transition focus:border-sidebar focus:ring-2 focus:ring-sidebar/10 focus:bg-white"
                    placeholder="Team meeting"
                  />
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Category
                    </label>
                    <select
                      value={eventForm.category}
                      onChange={(e) =>
                        onChangeEventForm("category", e.target.value)
                      }
                      disabled={!calendarCategoryOptions.length}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none transition focus:border-sidebar focus:ring-2 focus:ring-sidebar/10 focus:bg-white disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {calendarCategoryOptions.length ? (
                        calendarCategoryOptions.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))
                      ) : (
                        <option value="">No categories available</option>
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Priority
                    </label>
                    <select
                      value={eventForm.priority}
                      onChange={(e) =>
                        onChangeEventForm("priority", e.target.value)
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none transition focus:border-sidebar focus:ring-2 focus:ring-sidebar/10 focus:bg-white"
                    >
                      <option>Low</option>
                      <option>Medium</option>
                      <option>High</option>
                    </select>
                  </div>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Date
                    </label>
                    <input
                      type="date"
                      value={eventForm.startDate}
                      onChange={(e) =>
                        onChangeEventForm("startDate", e.target.value)
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none transition focus:border-sidebar focus:ring-2 focus:ring-sidebar/10 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Time
                    </label>
                    <input
                      type="time"
                      value={eventForm.startTime}
                      onChange={(e) =>
                        onChangeEventForm("startTime", e.target.value)
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none transition focus:border-sidebar focus:ring-2 focus:ring-sidebar/10 focus:bg-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Location
                  </label>
                  <input
                    value={eventForm.location}
                    onChange={(e) =>
                      onChangeEventForm("location", e.target.value)
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none transition focus:border-sidebar focus:ring-2 focus:ring-sidebar/10 focus:bg-white"
                    placeholder="Office, home, online"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Description
                  </label>
                  <textarea
                    value={eventForm.description}
                    onChange={(e) =>
                      onChangeEventForm("description", e.target.value)
                    }
                    rows={4}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none transition focus:border-sidebar focus:ring-2 focus:ring-sidebar/10 focus:bg-white"
                    placeholder="Add event notes"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Repeat
                  </label>
                  <select
                    value={eventForm.repeat}
                    onChange={(e) =>
                      onChangeEventForm("repeat", e.target.value)
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none transition focus:border-sidebar focus:ring-2 focus:ring-sidebar/10 focus:bg-white"
                  >
                    <option value="">Select Repeat</option>
                    <option value="Daily">Daily</option>
                    <option value="Weekly">Weekly</option>
                    <option value="Monthly">Monthly</option>
                    <option value="Yearly">Yearly</option>
                    <option value="None">None</option>
                  </select>
                </div>
                <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <input
                    id="event-all-day"
                    type="checkbox"
                    checked={eventForm.allDay}
                    onChange={(e) =>
                      onChangeEventForm("allDay", e.target.checked)
                    }
                    className="h-4 w-4"
                  />
                  <label
                    htmlFor="event-all-day"
                    className="text-sm font-semibold text-slate-700"
                  >
                    All Day Event
                  </label>
                </div>
                <div className="sticky bottom-[-10px] w-full mt-10 border-t border-slate-200/80 bg-slate-50/90 py-3.5 backdrop-blur-sm">
                  <div className="flex justify-end gap-3">
                    <button
                      onClick={closePanel}
                      className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleCreateEvent}
                      className="rounded-xl bg-sidebar px-4 py-2.5 text-sm font-semibold text-sidebar-gold-cream shadow-md shadow-sidebar/20 transition hover:bg-[#0f3526]"
                    >
                      {editingItem ? "Update Event" : "Save Event"}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto space-y-4 p-5">
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Title
                  </label>
                  <input
                    value={reminderForm.title}
                    onChange={(e) =>
                      onChangeReminderForm("title", e.target.value)
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none transition focus:border-sidebar focus:ring-2 focus:ring-sidebar/10 focus:bg-white"
                    placeholder="Pay electricity bill"
                  />
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Category
                    </label>
                    <select
                      value={reminderForm.category}
                      onChange={(e) =>
                        onChangeReminderForm("category", e.target.value)
                      }
                      disabled={!calendarCategoryOptions.length}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none transition focus:border-sidebar focus:ring-2 focus:ring-sidebar/10 focus:bg-white disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {calendarCategoryOptions.length ? (
                        calendarCategoryOptions.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))
                      ) : (
                        <option value="">No categories available</option>
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Priority
                    </label>
                    <select
                      value={reminderForm.priority}
                      onChange={(e) =>
                        onChangeReminderForm("priority", e.target.value)
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none transition focus:border-sidebar focus:ring-2 focus:ring-sidebar/10 focus:bg-white"
                    >
                      <option>Low</option>
                      <option>Medium</option>
                      <option>High</option>
                    </select>
                  </div>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Reminder date
                    </label>
                    <input
                      type="date"
                      value={reminderForm.reminderDate}
                      onChange={(e) =>
                        onChangeReminderForm("reminderDate", e.target.value)
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none transition focus:border-sidebar focus:ring-2 focus:ring-sidebar/10 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Reminder time
                    </label>
                    <input
                      type="time"
                      value={reminderForm.reminderTime}
                      onChange={(e) =>
                        onChangeReminderForm("reminderTime", e.target.value)
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none transition focus:border-sidebar focus:ring-2 focus:ring-sidebar/10 focus:bg-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Repeat
                  </label>
                  <select
                    value={reminderForm.repeat}
                    onChange={(e) =>
                      onChangeReminderForm("repeat", e.target.value)
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none transition focus:border-sidebar focus:ring-2 focus:ring-sidebar/10 focus:bg-white"
                  >
                    <option value="">Select Repeat</option>
                    <option value="Daily">Daily</option>
                    <option value="Weekly">Weekly</option>
                    <option value="Monthly">Monthly</option>
                    <option value="Yearly">Yearly</option>
                    <option value="None">None</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Notes
                  </label>
                  <textarea
                    value={reminderForm.notes}
                    onChange={(e) =>
                      onChangeReminderForm("notes", e.target.value)
                    }
                    rows={4}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none transition focus:border-sidebar focus:ring-2 focus:ring-sidebar/10 focus:bg-white"
                    placeholder="Add reminder details"
                  />
                </div>
                <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <input
                    id="notify"
                    type="checkbox"
                    checked={reminderForm.notificationEnabled}
                    onChange={(e) =>
                      onChangeReminderForm(
                        "notificationEnabled",
                        e.target.checked,
                      )
                    }
                    className="h-4 w-4"
                  />
                  <label
                    htmlFor="notify"
                    className="text-sm font-semibold text-slate-700"
                  >
                    Send notification
                  </label>
                </div>
                <div className="sticky bottom-0 mt-4 border-t border-slate-200/80 bg-slate-50/90 py-3.5 backdrop-blur-sm">
                  <div className="flex justify-end gap-3">
                    <button
                      onClick={closePanel}
                      className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleCreateReminder}
                      className="rounded-xl bg-sidebar px-4 py-2.5 text-sm font-semibold text-sidebar-gold-cream shadow-md shadow-sidebar/20 transition hover:bg-[#0f3526]"
                    >
                      {editingItem ? "Update Reminder" : "Save Reminder"}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      {selectedItem && (() => {
        const isEvent = selectedItem.type === "event";
        const itemData = selectedItem.data;
        const priority = String(itemData.priority || "Medium");
        const priorityKey = priority.toLowerCase();
        const priorityStyle =
          priorityKey === "high"
            ? { pill: "bg-rose-50 text-rose-700 ring-rose-200/80", dot: "bg-rose-500" }
            : priorityKey === "low"
              ? { pill: "bg-teal-50 text-teal-700 ring-teal-200/80", dot: "bg-teal-500" }
              : { pill: "bg-amber-50 text-amber-800 ring-amber-200/80", dot: "bg-amber-500" };
        const rawStartTime = itemData.startTime || itemData.reminderTime || "";
        const formatShortTime = (value) => (value ? String(value).slice(0, 5) : "");
        const formattedTime = itemData.allDay
          ? "All day"
          : rawStartTime
            ? `${formatShortTime(rawStartTime)}${itemData.endTime ? ` – ${formatShortTime(itemData.endTime)}` : ""}`
            : "";

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setSelectedItem(null);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="selected-calendar-item-title"
              className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl"
            >
              {/* Emerald & Gold Header */}
              <div className="relative isolate overflow-hidden border-b border-sidebar-gold/25 bg-sidebar px-6 py-5 text-white">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 -z-10 opacity-[0.06]"
                  style={{
                    backgroundImage:
                      "radial-gradient(rgba(253,230,138,0.9) 1px, transparent 1px)",
                    backgroundSize: "20px 20px",
                  }}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-12 -top-12 -z-10 h-36 w-36 rounded-full bg-sidebar-gold/20 blur-3xl"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sidebar-gold-light/60 to-transparent"
                />

                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 items-start gap-3.5">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-sidebar-gold-light/30 bg-sidebar-gold/15 text-sidebar-gold-soft shadow-sm">
                      {isEvent ? (
                        <CalendarDays className="h-5 w-5" />
                      ) : (
                        <BellRing className="h-5 w-5" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-sidebar-gold-soft">
                        <span>{isEvent ? "Calendar Event" : "Reminder"}</span>
                        {itemData.color && (
                          <span
                            aria-hidden="true"
                            className="h-2 w-2 rounded-full ring-1 ring-white/50"
                            style={{ backgroundColor: itemData.color }}
                          />
                        )}
                      </p>
                      <h3
                        id="selected-calendar-item-title"
                        className="mt-1 break-words text-lg font-bold leading-snug text-white"
                      >
                        {itemData.title}
                      </h3>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Close modal"
                    onClick={() => setSelectedItem(null)}
                    className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-white/10 text-white/85 transition hover:bg-white/20 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Body */}
              <div className="space-y-4 p-6">
                {/* Badges Row */}
                <div className="flex flex-wrap items-center gap-2">
                  {itemData.category && (
                    <span className="inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.1em] text-sidebar ring-1 ring-emerald-200/80">
                      {itemData.category}
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.1em] ring-1 ${priorityStyle.pill}`}
                  >
                    <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${priorityStyle.dot}`} />
                    {priority} Priority
                  </span>
                  {isEvent && itemData.eventCode && (
                    <span className="inline-flex items-center rounded-full border border-slate-200/90 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-bold text-slate-600">
                      {itemData.eventCode}
                    </span>
                  )}
                </div>

                {/* Metadata Grid */}
                <div className="space-y-2.5 rounded-2xl border border-slate-100 bg-slate-50/75 p-4 text-sm text-slate-700">
                  <div className="flex items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-900/[0.08] text-sidebar">
                      <CalendarDays className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                        Date
                      </p>
                      <p className="text-xs font-bold text-slate-800 tabular-nums">
                        {formatDate(isEvent ? itemData.startDate : itemData.reminderDate)}
                        {itemData.allDay ? " · All day" : ""}
                      </p>
                    </div>
                  </div>

                  {!itemData.allDay && formattedTime && (
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/10 text-sky-700">
                        <Clock3 className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                          Time
                        </p>
                        <p className="text-xs font-bold text-slate-800 tabular-nums">
                          {formattedTime}
                        </p>
                      </div>
                    </div>
                  )}

                  {itemData.location && (
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/12 text-amber-700">
                        <MapPin className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                          Location
                        </p>
                        <p className="break-words text-xs font-bold text-slate-800">
                          {itemData.location}
                        </p>
                      </div>
                    </div>
                  )}

                  {itemData.repeat && itemData.repeat !== "None" && (
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-500/12 text-teal-700">
                        <Sparkles className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                          Repeat
                        </p>
                        <p className="text-xs font-bold text-slate-800">
                          Repeats {itemData.repeat}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {(itemData.description || itemData.notes) && (
                  <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-xs">
                    <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                      Notes
                    </p>
                    <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                      {itemData.description || itemData.notes}
                    </p>
                  </div>
                )}
              </div>

              {/* Footer Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 bg-slate-50/75 px-6 py-4">
                <button
                  type="button"
                  onClick={() => {
                    if (isEvent) {
                      handleDeleteEvent(itemData.id);
                    } else {
                      handleDeleteReminder(itemData.id);
                    }
                    setSelectedItem(null);
                  }}
                  className="h-9 cursor-pointer rounded-xl border border-rose-200/90 bg-rose-50 px-4 text-xs font-bold text-rose-600 transition hover:border-rose-300 hover:bg-rose-100"
                >
                  Delete
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedItem(null);
                      openEditItem(selectedItem.type, itemData);
                    }}
                    className="h-9 cursor-pointer rounded-xl bg-sidebar px-5 text-xs font-bold text-sidebar-gold-cream shadow-sm transition hover:bg-[#0f3526]"
                  >
                    Edit
                  </button>
                  {!isEvent && itemData.status !== "Completed" && (
                    <button
                      type="button"
                      onClick={() => {
                        handleCompleteReminder(itemData.id);
                        setSelectedItem(null);
                      }}
                      className="h-9 cursor-pointer rounded-xl bg-gradient-to-r from-sidebar-gold-soft via-sidebar-gold-light to-sidebar-gold px-4 text-xs font-bold text-sidebar shadow-sm transition hover:brightness-105"
                    >
                      Mark Complete
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default CalendarReminder;
