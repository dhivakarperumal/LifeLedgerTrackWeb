import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import api from "../../api";
import { useAuth } from "../../PrivateRouter/AuthContext";
import { toast } from "react-hot-toast";
import { DATE_FILTER_OPTIONS, matchesDateRange, resolveDateRange } from "../../utils/dateRange";
import { formatDateOnly, parseDateOnly, toLocalDateKey } from "../../utils/date";
import getMediaUrl from "../../utils/mediaUrl";
import {
  FiPlus, FiSearch, FiCalendar, FiHeart, FiEdit2, FiTrash2, FiStar, FiClock,
  FiFileText, FiImage, FiVideo, FiPaperclip, FiBookmark, FiCheck, FiX,
  FiArrowLeft, FiArrowRight, FiChevronLeft, FiChevronRight, FiChevronDown, FiFilter, FiTag, FiMapPin, FiSmile, FiEye,
  FiSave, FiPenTool, FiUploadCloud, FiDownload, FiLock, FiUnlock, FiUsers,
  FiGrid, FiList,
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

const DiaryTableThumbnail = ({ src, alt, onClick }) => {
  const [hasError, setHasError] = useState(false);

  if (!src || hasError) {
    return (
      <div className="flex h-11 w-14 items-center justify-center rounded-xl border border-slate-200/80 bg-gradient-to-br from-emerald-50 to-amber-50/70 text-sidebar">
        <FiImage size={16} />
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      title={`View ${alt || "diary image"}`}
      aria-label={`View image for ${alt || "diary entry"}`}
      className="group/thumb flex h-11 w-14 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50 transition hover:border-sidebar/40"
    >
      <img
        src={src}
        alt={alt || "Diary image"}
        crossOrigin="use-credentials"
        loading="lazy"
        decoding="async"
        onError={() => setHasError(true)}
        className="h-full w-full object-cover transition-transform duration-300 group-hover/thumb:scale-105"
      />
    </button>
  );
};

const MAX_ATTACHMENT_FILE_SIZE = 100 * 1024 * 1024;
const MAX_ATTACHMENT_FILES = 20;
const DIARY_CSV_COLUMNS = [
  "title", "content", "category", "mood", "tags", "location",
  "entry_date", "entry_time", "status", "is_favorite", "is_private", "is_locked",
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
  const date = toLocalDateKey(value);
  const match = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return "";
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${Number(match[3])}-${months[Number(match[2]) - 1]}-${match[1].slice(-2)}`;
};

const sanitizeImportedHtml = (html) => {
  const parsed = new DOMParser().parseFromString(String(html || ""), "text/html");
  const allowedTags = new Set(["A", "B", "BLOCKQUOTE", "BR", "DIV", "EM", "H1", "H2", "H3", "I", "LI", "OL", "P", "STRONG", "U", "UL"]);
  const blockedTags = new Set(["IFRAME", "OBJECT", "SCRIPT", "STYLE", "SVG"]);
  const cleanChildren = (parent) => {
    Array.from(parent.children).forEach((element) => {
      if (blockedTags.has(element.tagName)) {
        element.remove();
        return;
      }
      if (!allowedTags.has(element.tagName)) {
        element.replaceWith(parsed.createTextNode(element.textContent || ""));
        return;
      }

      Array.from(element.attributes).forEach((attribute) => {
        const isSafeLink = element.tagName === "A"
          && attribute.name === "href"
          && /^(https?:|mailto:)/i.test(attribute.value.trim());
        if (!isSafeLink) element.removeAttribute(attribute.name);
      });
      cleanChildren(element);
    });
  };
  cleanChildren(parsed.body);
  return parsed.body.innerHTML;
};

const defaultMoodOptions = [
  { value: "Happy", emoji: "😊" },
  { value: "Excited", emoji: "😍" },
  { value: "Calm", emoji: "😌" },
  { value: "Normal", emoji: "😐" },
  { value: "Sad", emoji: "😔" },
  { value: "Angry", emoji: "😡" },
  { value: "Tired", emoji: "😴" },
  { value: "Thoughtful", emoji: "🤔" },
  { value: "Confident", emoji: "😎" },
  { value: "Loved", emoji: "❤️" },
];



const formatDate = (value) => {
  if (!value) return "—";
  return formatDateOnly(value, "en-US", { month: "short", day: "numeric", year: "numeric" });
};

const normalizeDateInput = (value) => {
  return toLocalDateKey(value) || toLocalDateKey();
};

const normalizeTimeInput = (value) => {
  if (!value) return "";

  const trimmed = String(value).trim();
  if (/^\d{2}:\d{2}$/.test(trimmed)) return trimmed;
  if (/^\d{2}:\d{2}:\d{2}$/.test(trimmed)) return trimmed.slice(0, 5);

  const match = trimmed.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (match) {
    let [, hour, minute, meridiem] = match;
    let hours = Number(hour);

    if (meridiem) {
      const period = meridiem.toUpperCase();
      if (period === "PM" && hours < 12) hours += 12;
      if (period === "AM" && hours === 12) hours = 0;
    }

    return `${String(hours).padStart(2, "0")}:${minute}`;
  }

  return trimmed;
};

const moodMap = Object.fromEntries(defaultMoodOptions.map((m) => [m.value, m.emoji]));

const isDiaryCategory = (category) => {
  const typeValue = String(category?.catType || category?.type || category?.category_type || "").trim().toLowerCase();
  const nameValue = String(category?.name || "").trim().toLowerCase();
  const diaryAliases = ["diary", "journal", "daily", "journal entry", "diary entry", "dairy"];

  return (
    diaryAliases.includes(typeValue) ||
    diaryAliases.some((keyword) => typeValue.includes(keyword)) ||
    diaryAliases.some((keyword) => nameValue.includes(keyword))
  );
};

const DiaryManagement = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [entries, setEntries] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [dateRangeFilter, setDateRangeFilter] = useState("All");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [viewMode, setViewMode] = useState("list");
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [isUploadFinalizing, setIsUploadFinalizing] = useState(false);
  const [isFetching, setIsFetching] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [draftSaved, setDraftSaved] = useState(true);
  const [autoSaveTimer, setAutoSaveTimer] = useState(null);
  const [selectedEntry, setSelectedEntry] = useState(null);
  const [files, setFiles] = useState([]);
  const [existingFiles, setExistingFiles] = useState([]);
  const [existingImages, setExistingImages] = useState([]);
  const [existingVideos, setExistingVideos] = useState([]);
  const [existingAudios, setExistingAudios] = useState([]);
  const [newImages, setNewImages] = useState([]);
  const [newVideos, setNewVideos] = useState([]);
  const [newAudios, setNewAudios] = useState([]);
  const [removedImageIds, setRemovedImageIds] = useState([]);
  const [removedVideoIds, setRemovedVideoIds] = useState([]);
  const [removedAudioIds, setRemovedAudioIds] = useState([]);
  const [existingZips, setExistingZips] = useState([]);
  const [newZips, setNewZips] = useState([]);
  const [removedZipIds, setRemovedZipIds] = useState([]);
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const importInputRef = useRef(null);
  const [isImporting, setIsImporting] = useState(false);

  const mergeUniqueFiles = (existingFiles, incomingFiles) => {
    const seen = new Set(existingFiles.map((file) => `${file.name}-${file.size}-${file.lastModified}`));
    const uniqueFiles = incomingFiles.filter((file) => {
      const key = `${file.name}-${file.size}-${file.lastModified}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    return [...existingFiles, ...uniqueFiles];
  };

  const getFilePreviewUrl = (file) => {
    if (!file) return "";
    if (typeof file === "string") return getMediaUrl(file);
    const mediaUrl = file.previewUrl || file.file_url || file.url || file.src || file.path;
    if (mediaUrl) {
      return getMediaUrl(mediaUrl);
    }
    if (file instanceof Blob || file instanceof File) {
      return URL.createObjectURL(file);
    }
    return "";
  };

  const resetDiaryMediaState = () => {
    setFiles([]);
    setExistingFiles([]);
    setExistingImages([]);
    setExistingVideos([]);
    setExistingAudios([]);
    setExistingZips([]);
    setNewImages([]);
    setNewVideos([]);
    setNewAudios([]);
    setNewZips([]);
    setRemovedImageIds([]);
    setRemovedVideoIds([]);
    setRemovedAudioIds([]);
    setRemovedZipIds([]);
  };

  const normalizeExistingDiaryMedia = (entry) => {
    if (!entry) return [];

    const sources = [];
    if (Array.isArray(entry.media_files) && entry.media_files.length) sources.push(...entry.media_files);
    if (Array.isArray(entry.attachments) && entry.attachments.length) sources.push(...entry.attachments);

    const fallbackEntries = [];
    ["image_path", "video_path", "audio_path", "file_path"].forEach((key) => {
      if (entry?.[key]) {
        fallbackEntries.push({
          id: `${key}-${entry.id || Date.now()}`,
          file_name: entry[key].split("/").pop() || key,
          file_url: entry[key],
          file_type: key.includes("image") ? "image" : key.includes("video") ? "video" : key.includes("audio") ? "audio" : "file",
        });
      }
    });

    const combined = [...fallbackEntries, ...sources].filter(Boolean);
    const uniqueByKey = new Map();

    combined.forEach((item, index) => {
      const fileUrl = item?.file_url || item?.url || item?.src || item?.path || item || "";
      const fileName = item?.file_name || item?.name || item?.filename || `attachment-${index + 1}`;
      const type = String(item?.file_type || item?.type || "application/octet-stream");
      const key = `${fileName}-${type}-${String(fileUrl)}`;

      if (!uniqueByKey.has(key)) {
        uniqueByKey.set(key, {
          id: String(item?.id || `${fileName}-${index}`),
          name: fileName,
          type,
          previewUrl: fileUrl,
        });
      }
    });

    return Array.from(uniqueByKey.values());
  };

  const splitExistingDiaryMedia = (mediaList = []) => {
    const images = [];
    const videos = [];
    const audios = [];
    const zips = [];

    mediaList.forEach((item) => {
      const type = String(item?.type || item?.file_type || "").toLowerCase();
      const name = String(item?.name || item?.file_name || "").toLowerCase();

      const isImage = type.startsWith("image/") || type === "image" || /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(name);
      const isAudio = type.startsWith("audio/") || type === "audio" || /\.(mp3|wav|m4a|aac)$/i.test(name);
      const isVideo = type.startsWith("video/") || type === "video" || (!type.startsWith("audio/") && type !== "audio" && /\.(mp4|webm|mov|m4v|ogg)$/i.test(name));
      const isZip = type.includes("zip") || type.includes("compressed") || /\.(zip|rar|7z)$/i.test(name);

      if (isImage) images.push(item);
      else if (isVideo) videos.push(item);
      else if (isAudio) audios.push(item);
      else if (isZip) zips.push(item);
    });

    return { images, videos, audios, zips };
  };

  const [formState, setFormState] = useState({
    title: "",
    content: "",
    category_id: "",
    mood: "Happy",
    tags: "",
    location: "",
    entry_date: toLocalDateKey(),
    entry_time: "",
    status: "published",
    is_favorite: false,
    is_private: false,
    is_locked: false,
  });
  const editorRef = useRef(null);

  const fetchData = async () => {
    try {
      setIsFetching(true);
      const [entriesRes, categoriesRes] = await Promise.all([
        api.get("/diary"),
        api.get("/categories"),
      ]);
      const rawCategories = categoriesRes.data?.data || categoriesRes.data || [];
      const categoryList = Array.isArray(rawCategories) ? rawCategories : [];
      const diaryCategories = categoryList.filter(isDiaryCategory);

      const rawEntries = entriesRes.data?.data || entriesRes.data || [];
      const entriesList = Array.isArray(rawEntries) ? rawEntries : [];

      setEntries(entriesList);
      setCategories(diaryCategories);
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to load diary data.");
    } finally {
      setIsFetching(false);
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    const editId = searchParams.get("edit");
    if (!editId || !entries.length) return;

    const matchingEntry = entries.find((entry) => String(entry.id) === String(editId));
    if (matchingEntry) {
      openEditEntry(matchingEntry);
    }
  }, [entries, searchParams]);

  useEffect(() => {
    if (!isEditorOpen || !formState.title && !formState.content) return;
    if (autoSaveTimer) clearTimeout(autoSaveTimer);
    setDraftSaved(false);
    const timer = setTimeout(() => {
      if (editingId) {
        // live draft autosave via localStorage only when editing
        localStorage.setItem(`diary-draft-${editingId}`, JSON.stringify(formState));
      } else {
        localStorage.setItem("diary-draft-temp", JSON.stringify(formState));
      }
      setDraftSaved(true);
    }, 800);
    setAutoSaveTimer(timer);
    return () => clearTimeout(timer);
  }, [formState, editingId, isEditorOpen]);

  useEffect(() => {
    const savedDraft = localStorage.getItem("diary-draft-temp");
    if (savedDraft && !editingId) {
      try {
        const draft = JSON.parse(savedDraft);
        if (draft.title || draft.content) {
          setFormState((prev) => ({ ...prev, ...draft }));
        }
      } catch (error) {
        // ignore invalid draft
      }
    }
  }, [editingId]);

  const stats = useMemo(() => {
    const totalEntries = entries.length;
    const month = new Date().getMonth();
    const year = new Date().getFullYear();
    const thisMonth = entries.filter((entry) => {
      const date = parseDateOnly(entry.entry_date);
      return date.getMonth() === month && date.getFullYear() === year;
    }).length;
    const thisYear = entries.filter((entry) => {
      const date = parseDateOnly(entry.entry_date);
      return date.getFullYear() === year;
    }).length;
    const favorites = entries.filter((entry) => entry.is_favorite).length;
    const drafts = entries.filter((entry) => entry.status === "draft").length;
    return { totalEntries, thisMonth, thisYear, favorites, drafts };
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const term = search.toLowerCase();
    const dateRange = resolveDateRange(dateRangeFilter, customStartDate, customEndDate);
    const matchingEntries = entries.filter((entry) => {
      const categoryMatch = selectedCategory === "all" || String(entry.category_id) === String(selectedCategory) || (entry.category_name || "") === selectedCategory;
      const dateRangeMatch = matchesDateRange(entry.entry_date, dateRange);
      const searchMatch = !term || [
        entry.title,
        entry.content,
        entry.location,
        entry.mood,
        entry.category_name,
        (entry.tags || []).join(" "),
      ].join(" ").toLowerCase().includes(term);
      return categoryMatch && dateRangeMatch && searchMatch;
    });

    return matchingEntries.sort((first, second) => {
      const dateOrder = toLocalDateKey(second.entry_date).localeCompare(toLocalDateKey(first.entry_date));
      if (dateOrder !== 0) return dateOrder;
      const timeOrder = String(second.entry_time || "").localeCompare(String(first.entry_time || ""));
      if (timeOrder !== 0) return timeOrder;
      return String(second.created_at || "").localeCompare(String(first.created_at || ""));
    });
  }, [entries, search, selectedCategory, dateRangeFilter, customStartDate, customEndDate]);

  const exportCsv = () => {
    const rows = [
      DIARY_CSV_COLUMNS,
      ...filteredEntries.map((entry) => [
        entry.title,
        entry.content,
        entry.category_name || entry.category,
        entry.mood,
        JSON.stringify(Array.isArray(entry.tags) ? entry.tags : []),
        entry.location,
        formatCsvDate(entry.entry_date),
        String(entry.entry_time || "").slice(0, 5),
        entry.status || "published",
        Boolean(entry.is_favorite),
        Boolean(entry.is_private),
        Boolean(entry.is_locked),
      ]),
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `life-ledger-diary-${toLocalDateKey()}.csv`;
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
      if (rows.length < 2) throw new Error("The CSV must include a header and at least one diary entry.");

      const headers = rows[0].map((header) => header.trim().toLowerCase().replace(/\s+/g, "_"));
      const headerIndexes = new Map(headers.map((header, index) => [header, index]));
      const findColumn = (...names) => names.find((name) => headerIndexes.has(name));
      const missingHeaders = ["title", "content", "entry_date"].filter((name) => !findColumn(name, name === "entry_date" ? "date" : name));
      if (missingHeaders.length) throw new Error(`Missing required CSV columns: ${missingHeaders.join(", ")}.`);

      const getValue = (row, ...names) => {
        const column = findColumn(...names);
        return column ? String(row[headerIndexes.get(column)] ?? "").trim() : "";
      };
      const readBoolean = (value) => {
        if (!value) return false;
        if (["true", "yes", "1"].includes(value.toLowerCase())) return true;
        if (["false", "no", "0"].includes(value.toLowerCase())) return false;
        return null;
      };
      const entriesToImport = [];
      const errors = [];

      rows.slice(1).forEach((row, index) => {
        const lineNumber = index + 2;
        const title = getValue(row, "title");
        const content = getValue(row, "content");
        const categoryName = getValue(row, "category", "category_name") || "General";
        const entryDate = normalizeCsvDate(getValue(row, "entry_date", "date"));
        const entryTime = normalizeTimeInput(getValue(row, "entry_time", "time"));
        const statusInput = getValue(row, "status").toLowerCase();
        const status = statusInput || "published";
        const favorite = readBoolean(getValue(row, "is_favorite", "favorite"));
        const isPrivate = readBoolean(getValue(row, "is_private", "private"));
        const isLocked = readBoolean(getValue(row, "is_locked", "locked"));
        const issues = [];

        if (!title) issues.push("title is required");
        if (!content) issues.push("content is required");
        if (!isValidDate(entryDate)) issues.push("entry_date must be a valid YYYY-MM-DD date");
        if (entryTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(entryTime)) issues.push("entry_time must be a valid time");
        if (!["published", "draft"].includes(status)) issues.push("status must be published or draft");
        if (favorite === null) issues.push("is_favorite must be true or false");
        if (isPrivate === null) issues.push("is_private must be true or false");
        if (isLocked === null) issues.push("is_locked must be true or false");

        let tags = [];
        const tagsInput = getValue(row, "tags");
        if (tagsInput) {
          try {
            const parsedTags = JSON.parse(tagsInput);
            if (!Array.isArray(parsedTags) || parsedTags.some((tag) => typeof tag !== "string")) {
              issues.push("tags must be a JSON array of strings");
            } else {
              tags = parsedTags.map((tag) => tag.trim()).filter(Boolean);
            }
          } catch {
            tags = tagsInput.split(",").map((tag) => tag.trim()).filter(Boolean);
          }
        }

        if (issues.length) {
          errors.push(`Row ${lineNumber}: ${issues.join(", ")}.`);
          return;
        }

        const matchedCategory = categories.find(
          (category) => category.name.trim().toLowerCase() === categoryName.toLowerCase()
        );
        entriesToImport.push({
          title,
          content: sanitizeImportedHtml(content),
          category: categoryName,
          category_id: matchedCategory?.id || null,
          mood: getValue(row, "mood") || "Normal",
          tags,
          location: getValue(row, "location"),
          entry_date: entryDate,
          entry_time: entryTime,
          status,
          is_favorite: favorite,
          is_private: isPrivate,
          is_locked: isLocked,
        });
      });

      if (errors.length) {
        throw new Error(`Import cancelled. ${errors.slice(0, 3).join(" ")}${errors.length > 3 ? ` Plus ${errors.length - 3} more invalid row(s).` : ""}`);
      }
      if (!entriesToImport.length) throw new Error("The CSV contains no diary entries.");
      if (!window.confirm(`Import ${entriesToImport.length} diary entr${entriesToImport.length === 1 ? "y" : "ies"} from ${file.name}? Attachments are not included.`)) return;

      setIsImporting(true);
      let imported = 0;
      const failures = [];
      for (let index = 0; index < entriesToImport.length; index += 1) {
        try {
          await api.post("/diary", entriesToImport[index], {
            headers: { "Content-Type": "application/json" },
          });
          imported += 1;
        } catch (error) {
          failures.push(`Row ${index + 2}: ${error.response?.data?.message || "server rejected this diary entry"}`);
        }
      }

      if (imported) {
        await fetchData();
        setCurrentPage(1);
      }
      if (failures.length) {
        toast.error(`${imported} imported, ${failures.length} failed. ${failures[0]}`);
      } else {
        toast.success(`${imported} diary entr${imported === 1 ? "y" : "ies"} imported successfully.`);
      }
    } catch (error) {
      toast.error(error.message || "Failed to import diary entries.");
    } finally {
      setIsImporting(false);
    }
  };

  useEffect(() => {
    setCurrentPage(1);
  }, [search, selectedCategory, dateRangeFilter, customStartDate, customEndDate]);

  const [pageSize, setPageSize] = useState(10);
  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedEntries = filteredEntries.slice(
    (safeCurrentPage - 1) * pageSize,
    safeCurrentPage * pageSize,
  );

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const applyFormat = (command, value = null) => {
    document.execCommand(command, false, value);
  };

  const openNewEntry = () => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("edit");
    setSearchParams(nextParams, { replace: true });

    setEditingId(null);
    setSelectedEntry(null);
    resetDiaryMediaState();
    setFormState({
      title: "",
      content: "",
      category_id: categories[0]?.id || "",
      mood: "Happy",
      tags: "",
      location: "",
      entry_date: toLocalDateKey(),
      entry_time: "",
      status: "published",
      is_favorite: false,
      is_private: false,
      is_locked: false,
    });
    setTimeout(() => {
      if (editorRef.current) {
        editorRef.current.innerHTML = "";
      }
    }, 10);
    setIsEditorOpen(true);
  };

  const openEditEntry = (entry) => {
    const normalizedMedia = normalizeExistingDiaryMedia(entry);
    const { images, videos, audios, zips } = splitExistingDiaryMedia(normalizedMedia);

    resetDiaryMediaState();
    setEditingId(entry.id);
    setSelectedEntry(entry);
    setExistingFiles(normalizedMedia);
    setExistingImages(images);
    setExistingVideos(videos);
    setExistingAudios(audios);
    setExistingZips(zips);
    setFormState({
      title: entry.title || "",
      content: entry.content || "",
      category_id: entry.category_id || "",
      mood: entry.mood || "Happy",
      tags: (entry.tags || []).join(", "),
      location: entry.location || "",
      entry_date: normalizeDateInput(entry.entry_date),
      entry_time: normalizeTimeInput(entry.entry_time),
      status: entry.status || "published",
      is_favorite: Boolean(entry.is_favorite),
      is_private: Boolean(entry.is_private),
      is_locked: Boolean(entry.is_locked),
    });

    setTimeout(() => {
      if (editorRef.current) {
        editorRef.current.innerHTML = entry.content || "";
      }
    }, 50);

    setIsEditorOpen(true);
  };

  const closeEditor = () => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("edit");
    setSearchParams(nextParams, { replace: true });

    setIsEditorOpen(false);
    setEditingId(null);
    resetDiaryMediaState();
    setSelectedEntry(null);
    setDraftSaved(true);
    localStorage.removeItem("diary-draft-temp");
  };

  const handleEditorInput = () => {
    setFormState((prev) => ({ ...prev, content: editorRef.current?.innerHTML || "" }));
  };

  const uploadAttachmentFiles = async (entryId, pendingFiles = [], toastId) => {
    const validFiles = (pendingFiles || []).filter((file) => file instanceof File || file instanceof Blob);
    if (!entryId || !validFiles.length) return;

    const totalBytes = validFiles.reduce((total, file) => total + (file.size || 0), 0);
    const formData = new FormData();
    validFiles.forEach((file) => formData.append("media", file));
    await api.post(`/diary/${entryId}/media`, formData, {
      onUploadProgress: (event) => {
        if (!toastId || !event.total) return;
        const percent = Math.min(99, Math.round((event.loaded * 100) / Math.max(event.total, totalBytes, 1)));
        setUploadProgress(percent);
        toast.loading(`Diary saved. Uploading ${validFiles.length} attachment(s): ${percent}%`, { id: toastId });
      },
    });
    setFiles((previous) => previous.filter((pendingFile) => !validFiles.includes(pendingFile)));
    setNewImages((previous) => previous.filter((pendingFile) => !validFiles.includes(pendingFile)));
    setNewVideos((previous) => previous.filter((pendingFile) => !validFiles.includes(pendingFile)));
    setNewAudios((previous) => previous.filter((pendingFile) => !validFiles.includes(pendingFile)));
    setUploadProgress(100);
    setIsUploadFinalizing(true);
  };

  const handleSubmit = async (saveStatus = "published") => {
    if (isSubmitting) return;
    if (!formState.title.trim() || !formState.content.trim()) {
      toast.error("Title and diary content are required.");
      return;
    }

    const newUploadFiles = mergeUniqueFiles([], [
      ...newImages,
      ...newVideos,
      ...newAudios,
      ...newZips,
      ...files.filter((file) => file instanceof File || file instanceof Blob),
    ]);
    if (newUploadFiles.length > MAX_ATTACHMENT_FILES) {
      toast.error(`Choose no more than ${MAX_ATTACHMENT_FILES} attachments at a time.`);
      return;
    }
    const oversizedFile = newUploadFiles.find((file) => file.size > MAX_ATTACHMENT_FILE_SIZE);
    if (oversizedFile) {
      toast.error(`${oversizedFile.name || "Attachment"} exceeds the 100 MB per-file limit.`);
      return;
    }

    const payload = {
      ...formState,
      content: formState.content,
      status: saveStatus,
      tags: formState.tags ? formState.tags.split(",").map((tag) => tag.trim()).filter(Boolean) : [],
      category_id: formState.category_id || null,
      mood: formState.mood || "Happy",
      removed_image_ids: removedImageIds,
      removed_video_ids: removedVideoIds,
      removed_audio_ids: removedAudioIds,
      removed_zip_ids: removedZipIds,
    };

    if (!removedImageIds.length) delete payload.removed_image_ids;
    if (!removedVideoIds.length) delete payload.removed_video_ids;
    if (!removedAudioIds.length) delete payload.removed_audio_ids;
    if (!removedZipIds.length) delete payload.removed_zip_ids;

    let savedEntryId = editingId;
    let entrySaved = false;
    try {
      setIsSubmitting(true);
      setUploadProgress(newUploadFiles.length ? 0 : null);
      setIsUploadFinalizing(false);
      const config = { headers: { "Content-Type": "application/json" } };
      let response;
      if (editingId) {
        response = await api.put(`/diary/${editingId}`, payload, config);
      } else {
        response = await api.post("/diary", payload, config);
      }

      const resData = response?.data?.data || response?.data;
      savedEntryId = resData?.id || editingId;
      if (!savedEntryId) {
        throw new Error("The server did not return the saved diary entry.");
      }
      entrySaved = true;
      localStorage.removeItem("diary-draft-temp");
      setEditingId(savedEntryId);
      setSelectedEntry(resData || selectedEntry);
      setDraftSaved(true);

      if (newUploadFiles.length) {
        const uploadToastId = `diary-upload-${savedEntryId}`;
        toast.loading("Diary saved. Please wait while attachments upload: 0%", { id: uploadToastId });
        await uploadAttachmentFiles(savedEntryId, newUploadFiles, uploadToastId);
        const entryResponse = await api.get(`/diary/${savedEntryId}`);
        const savedData = entryResponse.data?.data || entryResponse.data;
        setEntries((previous) => editingId
          ? previous.map((entry) => String(entry.id) === String(savedEntryId) ? savedData : entry)
          : [savedData, ...previous]);
        toast.success("Diary and attachments saved.", { id: uploadToastId });
        if (editingId) {
          openEditEntry(savedData);
        } else {
          navigate(`/admin/users/diary/${savedEntryId}`);
        }
      } else {
        await fetchData();
        closeEditor();
        toast.success(editingId ? "Diary updated successfully." : "Diary saved successfully.");
        if (!editingId) {
          navigate(`/admin/users/diary/${savedEntryId}`);
        }
      }
    } catch (error) {
      console.error("Diary save/upload failed:", error);
      const message = error.response?.data?.message || error.message || "Unexpected error.";
      toast.error(entrySaved ? `Diary saved, but an attachment upload failed: ${message}` : message);
    } finally {
      setIsSubmitting(false);
      setUploadProgress(null);
      setIsUploadFinalizing(false);
    }
  };

  const deleteEntry = async (id) => {
    if (!window.confirm("Delete this diary entry permanently?")) return;
    try {
      await api.delete(`/diary/${id}`);
      toast.success("Diary deleted.");
      await fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || "Delete failed");
    }
  };

  const favoriteEntry = async (id) => {
    try {
      await api.patch(`/diary/${id}/favorite`);
      await fetchData();
      toast.success("Favorite updated.");
    } catch (error) {
      toast.error(error.response?.data?.message || "Favorite update failed.");
    }
  };

  const handleFiles = (e) => {
    const selectedFiles = Array.from(e.target.files || []);
    const oversizedFile = selectedFiles.find((file) => file.size > MAX_ATTACHMENT_FILE_SIZE);
    if (oversizedFile) {
      toast.error(`${oversizedFile.name} exceeds the 100 MB per-file limit.`);
      e.target.value = "";
      return;
    }
    const imageFiles = selectedFiles.filter((file) => file.type.startsWith("image/"));
    const videoFiles = selectedFiles.filter((file) => file.type.startsWith("video/"));
    const audioFiles = selectedFiles.filter((file) => file.type.startsWith("audio/"));

    setFiles((prevFiles) => mergeUniqueFiles(prevFiles, selectedFiles));
    setNewImages((prevFiles) => mergeUniqueFiles(prevFiles, imageFiles));
    setNewVideos((prevFiles) => mergeUniqueFiles(prevFiles, videoFiles));
    setNewAudios((prevFiles) => mergeUniqueFiles(prevFiles, audioFiles));
  };

  const startVoiceRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const supportedMimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"]
        .find((mimeType) => MediaRecorder.isTypeSupported?.(mimeType));
      const recorder = new MediaRecorder(stream, supportedMimeType ? { mimeType: supportedMimeType } : undefined);
      audioChunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };

      recorder.onstop = () => {
        const mimeType = recorder.mimeType || audioChunksRef.current[0]?.type || "audio/webm";
        const extension = mimeType.startsWith("audio/mp4") ? "m4a" : "webm";
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        const file = new File([blob], `voice-note-${Date.now()}.${extension}`, { type: mimeType });
        setFiles((prevFiles) => mergeUniqueFiles(prevFiles, [file]));
        setNewAudios((prevFiles) => mergeUniqueFiles(prevFiles, [file]));
        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      toast.success("Voice recording started.");
    } catch (error) {
      console.error("Microphone error:", error);
      toast.error("Microphone access is required for voice notes.");
    }
  };

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      toast.success("Voice note captured.");
    }
  };

  const uploadAttachment = async (entryId, pendingFiles = files) => {
    if (!entryId || !pendingFiles.length) return;

    try {
      await Promise.all(
        pendingFiles.map(async (file) => {
          const formData = new FormData();
          formData.append("media", file);
          await api.post(`/diary/${entryId}/media`, formData);
        })
      );
      toast.success("Attachment uploaded.");
      setFiles([]);
      await fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || "Upload failed.");
    }
  };

  const recentEntries = [...entries].sort((a, b) => toLocalDateKey(b.entry_date).localeCompare(toLocalDateKey(a.entry_date))).slice(0, 5);

  return (
    <div className="min-h-screen space-y-5 p-1 pb-20 md:p-2">

        
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Total Diary Entries",
            value: stats.totalEntries,
            badge: "Entries",
            sub: "All diary records",
            icon: <FiFileText size={20} />,
            gradient: "from-[#0A261B] via-[#0F3A29] to-[#1A5840]",
            glow: "bg-sidebar-gold/25",
            iconClass: "bg-sidebar-gold/20 text-sidebar-gold-soft ring-sidebar-gold-light/35",
            badgeClass: "bg-sidebar-gold/20 text-sidebar-gold-cream ring-sidebar-gold-light/35",
          },
          {
            label: "This Month",
            value: stats.thisMonth,
            badge: "Monthly",
            sub: "Entries this month",
            icon: <FiCalendar size={19} />,
            gradient: "from-[#4A1421] via-[#6B1C2F] to-[#8C273F]",
            glow: "bg-rose-300/20",
            iconClass: "bg-white/15 text-rose-100 ring-white/25",
            badgeClass: "bg-rose-300/20 text-rose-100 ring-rose-200/35",
          },
          {
            label: "This Year",
            value: stats.thisYear,
            badge: "Yearly",
            sub: "Entries this year",
            icon: <FiHeart size={19} />,
            gradient: "from-[#6E4909] via-[#916110] to-[#BD8819]",
            glow: "bg-amber-200/25",
            iconClass: "bg-white/15 text-amber-100 ring-white/25",
            badgeClass: "bg-amber-200/20 text-amber-100 ring-amber-200/35",
          },
          {
            label: "Favorites",
            value: stats.favorites,
            badge: "Saved",
            sub: "Favorite entries",
            icon: <FiStar size={19} />,
            gradient: "from-[#0B3938] via-[#11524F] to-[#19706B]",
            glow: "bg-teal-300/20",
            iconClass: "bg-white/15 text-teal-100 ring-white/25",
            badgeClass: "bg-emerald-400/20 text-emerald-100 ring-emerald-300/35",
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className={`group relative isolate flex min-h-[172px] flex-col justify-between overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br ${stat.gradient} p-6 text-white shadow-[0_14px_32px_-16px_rgba(10,38,27,0.45)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_22px_40px_-16px_rgba(10,38,27,0.55)]`}
          >
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sidebar-gold-light/55 to-transparent" />
            <div aria-hidden="true" className={`pointer-events-none absolute -right-10 -top-10 -z-10 h-36 w-36 rounded-full blur-2xl ${stat.glow}`} />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-10 -right-8 -z-10 h-32 w-32 rounded-full border border-white/[0.08]" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-16 -right-14 -z-10 h-44 w-44 rounded-full border border-white/[0.05]" />

            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[11px] font-bold uppercase tracking-[0.14em] text-white/75">
                  {stat.label}
                </p>
                <p className="mt-3 text-[30px] font-extrabold leading-none tracking-tight text-white tabular-nums sm:text-[34px]">
                  {stat.value}
                </p>
              </div>
              <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ring-1 backdrop-blur-sm transition-transform duration-300 group-hover:scale-110 ${stat.iconClass}`}>
                {stat.icon}
              </div>
            </div>

            <div className="mt-6 flex items-center gap-2 border-t border-white/12 pt-3.5">
              <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 backdrop-blur-sm ${stat.badgeClass}`}>
                {stat.badge}
              </span>
              <span className="truncate text-[11px] font-medium text-white/65">
                {stat.sub}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200/80 bg-white p-3 sm:p-3.5">
        <input
          ref={importInputRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={importCsv}
          aria-label="Import diary entries from CSV"
        />
        <div className="flex flex-col gap-2.5 xl:flex-row xl:flex-nowrap xl:items-center">
          <div className="relative w-full xl:w-[195px] xl:flex-none">
            <FiSearch
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              size={15}
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search diary entries"
              className="h-10 w-full rounded-xl border border-slate-200/90 bg-slate-50/70 pl-9 pr-3 text-xs font-medium text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-sidebar/40 focus:bg-white focus:ring-2 focus:ring-sidebar/10"
              placeholder="Search diary..."
            />
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 xl:ml-auto xl:w-auto xl:flex-nowrap">
            <div className="relative min-w-[130px] flex-1 xl:w-[144px] xl:flex-none">
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                aria-label="Filter diary entries by category"
                className="h-10 w-full cursor-pointer appearance-none rounded-xl border border-slate-200/90 bg-white pl-3 pr-8 text-xs font-bold text-slate-700 outline-none transition hover:border-sidebar/30 focus:border-sidebar/40 focus:ring-2 focus:ring-sidebar/10"
              >
                <option value="all">All Categories</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name} {category.catType ? `(${category.catType})` : ""}
                  </option>
                ))}
              </select>
              <FiChevronDown
                className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                size={14}
              />
            </div>

            <div className="relative min-w-[125px] flex-1 xl:w-[132px] xl:flex-none">
              <select
                value={dateRangeFilter}
                onChange={(event) => setDateRangeFilter(event.target.value)}
                aria-label="Filter diary entries by date range"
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
                onClick={() => setViewMode("list")}
                aria-label="List view"
                aria-pressed={viewMode === "list"}
                className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition ${
                  viewMode === "list"
                    ? "bg-sidebar text-sidebar-gold-soft"
                    : "text-slate-500 hover:bg-white/70 hover:text-slate-800"
                }`}
              >
                <FiList size={15} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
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

            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              disabled={isImporting}
              className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 text-xs font-bold text-sidebar transition hover:border-sidebar/30 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
              title="Import diary entries from CSV"
            >
              <FiUploadCloud size={14} />
              <span>{isImporting ? "Importing..." : "Import"}</span>
            </button>
            <button
              type="button"
              onClick={exportCsv}
              disabled={filteredEntries.length === 0}
              className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200/90 bg-white px-3 text-xs font-bold text-slate-700 transition hover:border-sidebar/30 hover:bg-emerald-50/50 hover:text-sidebar disabled:cursor-not-allowed disabled:opacity-50"
              title={`Export ${filteredEntries.length} filtered diary entr${filteredEntries.length === 1 ? "y" : "ies"} to CSV`}
            >
              <FiDownload size={14} />
              <span>Export</span>
            </button>

            <button
              type="button"
              onClick={openNewEntry}
              className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-sidebar px-3.5 text-xs font-bold text-sidebar-gold-cream transition hover:bg-[#0f3526] active:scale-[0.98] sm:w-auto"
            >
              <FiPlus size={15} className="shrink-0" />
              Add Diary
            </button>
          </div>
        </div>

        {dateRangeFilter === "Custom Date Range" && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-2.5">
            <label className="flex min-w-[180px] flex-1 items-center gap-2 text-xs font-semibold text-slate-500 sm:flex-none">
              <span>From</span>
              <input
                type="date"
                value={customStartDate}
                onChange={(event) => setCustomStartDate(event.target.value)}
                aria-label="Diary start date"
                className="h-9 min-w-0 flex-1 rounded-xl border border-slate-200/90 bg-slate-50/70 px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-sidebar/40 focus:bg-white focus:ring-2 focus:ring-sidebar/10"
              />
            </label>
            <label className="flex min-w-[180px] flex-1 items-center gap-2 text-xs font-semibold text-slate-500 sm:flex-none">
              <span>To</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(event) => setCustomEndDate(event.target.value)}
                aria-label="Diary end date"
                className="h-9 min-w-0 flex-1 rounded-xl border border-slate-200/90 bg-slate-50/70 px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-sidebar/40 focus:bg-white focus:ring-2 focus:ring-sidebar/10"
              />
            </label>
          </div>
        )}
      </div>

      <div className="w-full">
        <div className="space-y-4">
          {loading ? (
            <div className="rounded-2xl border border-gray-100 bg-white p-8 text-center text-slate-500 shadow-sm">Loading diary entries...</div>
          ) : viewMode === "list" ? (
            <div className="w-full overflow-x-auto overscroll-x-contain rounded-xl border border-slate-200/80 bg-white">
              <table className="w-full min-w-[920px] table-fixed text-left text-sm">
                <colgroup>
                  <col className="w-[7%]" />
                  <col className="w-[10%]" />
                  <col className="w-[27%]" />
                  <col className="w-[13%]" />
                  <col className="w-[13%]" />
                  <col className="w-[13%]" />
                  <col className="w-[17%]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-sidebar-gold/25 bg-sidebar text-[11px] font-bold uppercase tracking-[0.12em] text-sidebar-gold-dot">
                    {["S No", "Images", "Title", "Category", "Date", "Location", "Action"].map((header, idx, arr) => (
                      <th
                        key={header}
                        className={`whitespace-nowrap px-4 py-4 ${
                          idx === 0 ? "rounded-tl-xl text-center" : ""
                        } ${idx === arr.length - 1 ? "rounded-tr-xl text-center" : ""}`}
                      >
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedEntries.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-14 text-center">
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-sidebar ring-1 ring-emerald-200/70">
                          <FiFileText size={20} />
                        </div>
                        <p className="mt-3 text-sm font-bold text-slate-700">No diary entries found</p>
                        <p className="mt-1 text-xs text-slate-400">Start writing about your day, thoughts and special moments.</p>
                        <button
                          type="button"
                          onClick={openNewEntry}
                          className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-sidebar px-4 py-2 text-xs font-bold text-sidebar-gold-cream transition hover:bg-[#0f3526]"
                        >
                          <FiPlus size={14} /> Add Diary Entry
                        </button>
                      </td>
                    </tr>
                  ) : paginatedEntries.map((entry, index) => {
                    const imageAttachments = normalizeExistingDiaryMedia(entry).filter((media) => {
                      const mediaType = String(media.type || "").toLowerCase();
                      const mediaName = String(media.name || media.previewUrl || "");
                      return mediaType === "image" || mediaType.startsWith("image/") || /\.(png|jpe?g|gif|webp|bmp|svg)(?:$|\?)/i.test(mediaName);
                    });
                    const firstImage = imageAttachments[0];
                    const serial = (safeCurrentPage - 1) * pageSize + index + 1;
                    const plainExcerpt = String(entry.content || "").replace(/<[^>]+>/g, "").trim();

                    return (
                      <tr key={entry.id} className="group bg-white transition-colors hover:bg-emerald-950/[0.025]">
                        <td className="whitespace-nowrap px-4 py-3.5 text-center">
                          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-600 ring-1 ring-slate-200/80 tabular-nums">
                            {serial}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <DiaryTableThumbnail
                            key={firstImage?.previewUrl || `empty-${entry.id}`}
                            src={firstImage?.previewUrl}
                            alt={firstImage?.name || entry.title}
                            onClick={() => navigate(`/admin/users/diary/${entry.id}`)}
                          />
                        </td>
                        <td className="min-w-0 px-4 py-3.5">
                          <p className="truncate text-[13px] font-bold text-slate-900" title={entry.title}>
                            {entry.title}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-slate-500" title={plainExcerpt}>
                            {plainExcerpt || "No description"}
                          </p>
                        </td>
                        <td className="min-w-0 px-4 py-3.5">
                          <span className="inline-flex max-w-full items-center truncate rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-sidebar ring-1 ring-emerald-200/80">
                            {entry.category_name || "General"}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 tabular-nums">
                            <FiCalendar size={12} className="shrink-0 text-slate-400" />
                            {formatDate(entry.entry_date)}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          {entry.location ? (
                            <span
                              className="inline-flex max-w-full items-center gap-1.5 text-xs font-medium text-slate-600"
                              title={entry.location}
                            >
                              <FiMapPin size={12} className="shrink-0 text-amber-600" />
                              <span className="truncate">{entry.location}</span>
                            </span>
                          ) : (
                            <span className="text-xs text-slate-300">—</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => favoriteEntry(entry.id)}
                              aria-label={entry.is_favorite ? "Remove from favorites" : "Add to favorites"}
                              title={entry.is_favorite ? "Remove from favorites" : "Add to favorites"}
                              className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border transition-colors ${
                                entry.is_favorite
                                  ? "border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100"
                                  : "border-slate-200/90 bg-white text-slate-500 hover:border-rose-200 hover:bg-rose-50/70 hover:text-rose-600"
                              }`}
                            >
                              <FiHeart size={14} className={entry.is_favorite ? "fill-current" : ""} />
                            </button>
                            <button
                              type="button"
                              onClick={() => navigate(`/admin/users/diary/${entry.id}`)}
                              aria-label={`View ${entry.title}`}
                              title="View diary entry"
                              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-600 transition-colors hover:border-sidebar/30 hover:bg-emerald-50/70 hover:text-sidebar"
                            >
                              <FiEye size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditEntry(entry)}
                              aria-label={`Edit ${entry.title}`}
                              title="Edit diary entry"
                              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-600 transition-colors hover:border-sidebar-gold/50 hover:bg-amber-50/70 hover:text-amber-700"
                            >
                              <FiEdit2 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteEntry(entry.id)}
                              aria-label={`Delete ${entry.title}`}
                              title="Delete diary entry"
                              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-rose-200/80 bg-rose-50/50 text-rose-600 transition-colors hover:border-rose-300 hover:bg-rose-100"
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
          ) : filteredEntries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center shadow-sm">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-violet-100 text-3xl text-violet-600">📖</div>
              <h3 className="mt-5 text-2xl font-bold text-slate-900">Your Diary Is Empty</h3>
              <p className="mt-2 text-slate-500">Start writing about your day, thoughts and special moments.</p>
              <button onClick={openNewEntry} className="mt-6 inline-flex items-center gap-2 rounded-xl bg-sidebar px-5 py-3 text-sm font-bold text-sidebar-gold-cream shadow-lg shadow-sidebar/20 transition hover:bg-[#0f3526]"> <FiPlus /> Add Diary Entry </button>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {paginatedEntries.map((entry) => (
                <div key={entry.id} className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2 text-sm text-slate-600">
                      <span>{moodMap[entry.mood] || "😊"}</span>
                      <span>{formatDate(entry.entry_date)}</span>
                    </div>
                    <button onClick={() => favoriteEntry(entry.id)} className={`rounded-full p-2 ${entry.is_favorite ? "bg-rose-100 text-rose-600" : "bg-slate-100 text-slate-500"}`}>
                      <FiHeart className={entry.is_favorite ? "fill-current" : ""} />
                    </button>
                  </div>

                  <div className="mt-4 space-y-2">
                    <h3 className="text-xl font-bold text-slate-900">{entry.title}</h3>
                    <p className="line-clamp-3 text-sm leading-6 text-slate-600">{entry.content.replace(/<[^>]+>/g, "")}</p>
                    <div className="flex flex-wrap gap-2 text-xs text-violet-700">
                      <span className="rounded-full bg-violet-100 px-2.5 py-1">{entry.category_name || "General"}</span>
                      <span className="rounded-full bg-amber-100 px-2.5 py-1">{entry.mood}</span>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs text-slate-500">
                      {(entry.tags || []).slice(0, 3).map((tag) => (
                        <span key={tag}>#{tag}</span>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
                    <div className="flex items-center gap-3 text-xs text-slate-500">
                      {entry.attachment_count > 0 && <span className="inline-flex items-center gap-1"><FiPaperclip /> {entry.attachment_count}</span>}
                      {entry.status === "draft" && <span className="inline-flex items-center gap-1 text-amber-600"><FiBookmark /> Draft</span>}
                    </div>

                    <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
                      <button onClick={() => navigate(`/admin/users/diary/${entry.id}`)} className="rounded-lg bg-slate-100 px-2 py-1.5 hover:bg-slate-200">View</button>
                      <button onClick={() => openEditEntry(entry)} className="rounded-lg bg-slate-100 px-2 py-1.5 hover:bg-slate-200">Edit</button>
                      <button onClick={() => deleteEntry(entry.id)} className="rounded-lg bg-rose-100 px-2 py-1.5 text-rose-600 hover:bg-rose-200">Delete</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {filteredEntries.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-slate-200/80 bg-white px-5 py-4">
              <p className="text-xs font-semibold text-slate-500 tabular-nums">
                Showing{" "}
                <span className="font-bold text-slate-800">
                  {Math.min((safeCurrentPage - 1) * pageSize + 1, filteredEntries.length)}
                </span>{" "}
                to{" "}
                <span className="font-bold text-slate-800">
                  {Math.min(safeCurrentPage * pageSize, filteredEntries.length)}
                </span>{" "}
                of <span className="font-bold text-sidebar">{filteredEntries.length}</span>{" "}
                {filteredEntries.length === 1 ? "entry" : "entries"}
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500">
                  <span>Per page</span>
                  <select
                    value={pageSize}
                    aria-label="Diary entries per page"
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
        </div>

      </div>


      {isEditorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[2rem] bg-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between gap-4 border-b border-sidebar-gold/25 bg-sidebar px-6 py-5 text-white sm:px-8 sm:py-6">
              <div>
                <h2 className="text-2xl font-black tracking-tight text-white">{editingId ? "Edit Diary" : "Add Diary Entry"}</h2>
                <p className="mt-1 text-[10px] font-black uppercase tracking-[0.2em] text-sidebar-gold-soft">
                  Diary Management
                </p>
              </div>
              <button
                type="button"
                onClick={closeEditor}
                disabled={isSubmitting}
                aria-label="Close diary modal"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white/85 transition-all hover:bg-white/20 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FiX size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 md:p-6">
              <fieldset disabled={isSubmitting} className="contents">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="md:col-span-2">
                  <label className="mb-1 block text-sm font-medium text-slate-700">Diary Title *</label>
                  <input value={formState.title} onChange={(e) => setFormState({ ...formState, title: e.target.value })} className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 outline-none focus:border-violet-500" placeholder="Enter diary title" />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Date *</label>
                  <input type="date" value={formState.entry_date} onChange={(e) => setFormState({ ...formState, entry_date: e.target.value })} className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none focus:border-violet-500" />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Time</label>
                  <input type="time" value={formState.entry_time} onChange={(e) => setFormState({ ...formState, entry_time: e.target.value })} className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none focus:border-violet-500" />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Category</label>
                  <div className="relative">
                    <select value={formState.category_id} onChange={(e) => setFormState({ ...formState, category_id: e.target.value })} className="w-full appearance-none rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 pr-10 outline-none transition-all focus:border-violet-500">
                      <option value="">Select category</option>
                      {categories.map((category) => (
                        <option key={category.id} value={category.id}>{category.name} {category.catType ? `(${category.catType})` : ""}</option>
                      ))}
                    </select>
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500">▾</span>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Mood</label>
                  <div className="relative">
                    <select value={formState.mood} onChange={(e) => setFormState({ ...formState, mood: e.target.value })} className="w-full appearance-none rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 pr-10 outline-none transition-all focus:border-violet-500">
                      {defaultMoodOptions.map((mood) => (
                        <option key={mood.value} value={mood.value}>{mood.emoji} {mood.value}</option>
                      ))}
                    </select>
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500">▾</span>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Tags</label>
                  <input value={formState.tags} onChange={(e) => setFormState({ ...formState, tags: e.target.value })} className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none focus:border-violet-500" placeholder="e.g. Family, Travel, Daily" />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Location</label>
                  <input value={formState.location} onChange={(e) => setFormState({ ...formState, location: e.target.value })} className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none focus:border-violet-500" placeholder="Add a location or place name" />
                </div>

                <div className="md:col-span-2 flex flex-wrap gap-3">
                  <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700"><input type="checkbox" checked={formState.is_favorite} onChange={(e) => setFormState({ ...formState, is_favorite: e.target.checked })} /> Favorite</label>
                  <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700"><input type="checkbox" checked={formState.is_private} onChange={(e) => setFormState({ ...formState, is_private: e.target.checked })} /> Private</label>
                  <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700"><input type="checkbox" checked={formState.is_locked} onChange={(e) => setFormState({ ...formState, is_locked: e.target.checked })} /> Locked</label>
                </div>

                <div className="md:col-span-2">
                  <div className="mb-2 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-2 text-sm">
                    <button type="button" onClick={() => applyFormat("bold")} className="rounded-lg bg-white px-2 py-1.5 font-bold">B</button>
                    <button type="button" onClick={() => applyFormat("italic")} className="rounded-lg bg-white px-2 py-1.5 italic">I</button>
                    <button type="button" onClick={() => applyFormat("underline")} className="rounded-lg bg-white px-2 py-1.5 underline">U</button>
                    <button type="button" onClick={() => applyFormat("formatBlock", "h2")} className="rounded-lg bg-white px-2 py-1.5">H</button>
                    <button type="button" onClick={() => applyFormat("insertUnorderedList")} className="rounded-lg bg-white px-2 py-1.5">• List</button>
                    <button type="button" onClick={() => applyFormat("insertOrderedList")} className="rounded-lg bg-white px-2 py-1.5">1. List</button>
                    <button type="button" onClick={() => applyFormat("justifyLeft")} className="rounded-lg bg-white px-2 py-1.5">Align Left</button>
                    <button type="button" onClick={() => applyFormat("justifyCenter")} className="rounded-lg bg-white px-2 py-1.5">Center</button>
                    <button type="button" onClick={() => applyFormat("formatBlock", "blockquote")} className="rounded-lg bg-white px-2 py-1.5">Quote</button>
                    <button type="button" onClick={() => applyFormat("undo")} className="rounded-lg bg-white px-2 py-1.5">Undo</button>
                    <button type="button" onClick={() => applyFormat("redo")} className="rounded-lg bg-white px-2 py-1.5">Redo</button>
                  </div>

                  <div
                    ref={editorRef}
                    contentEditable
                    className="min-h-[220px] rounded-2xl border border-slate-200 bg-slate-50 p-4 text-slate-800 outline-none focus:border-violet-500"
                    onInput={handleEditorInput}
                    dangerouslySetInnerHTML={{ __html: formState.content }}
                  />

                  <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                    <span>{(formState.content || "").replace(/<[^>]+>/g, "").trim().split(/\s+/).filter(Boolean).length} words</span>
                    <span>{draftSaved ? "Saved just now" : "Saving..."}</span>
                  </div>
                </div>

                <div className="md:col-span-2 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-slate-700">Attach media</p>
                      <p className="text-xs text-slate-500">Images, videos and files | Up to 100 MB each</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={isRecording ? stopVoiceRecording : startVoiceRecording}
                        className={`rounded-xl px-3 py-2 text-sm font-medium ${isRecording ? "bg-rose-500 text-white hover:bg-rose-600" : "bg-amber-500 text-white hover:bg-amber-600"}`}
                      >
                        {isRecording ? "Stop Recording" : "Record Voice"}
                      </button>
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-violet-600 px-3 py-2 text-sm font-medium text-white hover:bg-violet-700">
                        <FiUploadCloud /> Upload
                        <input type="file" className="hidden" multiple accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.zip" onChange={handleFiles} />
                      </label>
                    </div>
                  </div>
                  {(existingImages.length > 0 || existingVideos.length > 0 || existingAudios.length > 0 || existingZips.length > 0 || newImages.length > 0 || newVideos.length > 0 || newAudios.length > 0 || newZips.length > 0) && (
                    <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {existingImages.map((file, index) => (
                        <div key={`${file.id || file.name}-${index}`} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                          <div className="max-h-40 overflow-hidden bg-slate-100">
                            <img src={getFilePreviewUrl(file)} alt={file.name} className="h-40 w-full object-cover" />
                          </div>
                          <div className="flex items-center justify-between gap-2 px-3 py-2">
                            <span className="truncate text-[11px] text-slate-600">{file.name}</span>
                            <button
                              type="button"
                              onClick={() => {
                                setRemovedImageIds((prev) => [...new Set([...prev, String(file.id)])]);
                                setExistingImages((prev) => prev.filter((item) => String(item.id) !== String(file.id)));
                              }}
                              className="rounded-lg bg-rose-100 px-2 py-1 text-[10px] font-semibold text-rose-600"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      ))}

                      {existingVideos.map((file, index) => (
                        <div key={`${file.id || file.name}-${index}`} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                          <div className="max-h-40 overflow-hidden bg-slate-100">
                            <video src={getFilePreviewUrl(file)} className="h-40 w-full object-cover" controls />
                          </div>
                          <div className="flex items-center justify-between gap-2 px-3 py-2">
                            <span className="truncate text-[11px] text-slate-600">{file.name}</span>
                            <button
                              type="button"
                              onClick={() => {
                                setRemovedVideoIds((prev) => [...new Set([...prev, String(file.id)])]);
                                setExistingVideos((prev) => prev.filter((item) => String(item.id) !== String(file.id)));
                              }}
                              className="rounded-lg bg-rose-100 px-2 py-1 text-[10px] font-semibold text-rose-600"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      ))}

                      {existingAudios.map((file, index) => (
                        <div key={`${file.id || file.name}-${index}`} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                          <div className="max-h-40 overflow-hidden bg-gradient-to-br from-violet-500 to-pink-500">
                            <audio src={getFilePreviewUrl(file)} controls className="w-full p-2" />
                          </div>
                          <div className="flex items-center justify-between gap-2 px-3 py-2">
                            <span className="truncate text-[11px] text-slate-600">{file.name}</span>
                            <button
                              type="button"
                              onClick={() => {
                                setRemovedAudioIds((prev) => [...new Set([...prev, String(file.id)])]);
                                setExistingAudios((prev) => prev.filter((item) => String(item.id) !== String(file.id)));
                              }}
                              className="rounded-lg bg-rose-100 px-2 py-1 text-[10px] font-semibold text-rose-600"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      ))}

                      {existingZips.map((file, index) => (
                        <div key={`${file.id || file.name}-${index}`} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                          <div className="flex h-40 flex-col items-center justify-center bg-slate-100">
                            <span className="text-3xl">🗜️</span>
                            <span className="mt-2 truncate px-2 text-xs font-medium text-slate-600">{file.name}</span>
                          </div>
                          <div className="flex items-center justify-between gap-2 px-3 py-2">
                            <span className="truncate text-[11px] text-slate-600">{file.name}</span>
                            <button
                              type="button"
                              onClick={() => {
                                setRemovedZipIds((prev) => [...new Set([...prev, String(file.id)])]);
                                setExistingZips((prev) => prev.filter((item) => String(item.id) !== String(file.id)));
                              }}
                              className="rounded-lg bg-rose-100 px-2 py-1 text-[10px] font-semibold text-rose-600"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      ))}

                      {newImages.map((file, index) => (
                        <div key={`${file.name}-${file.size}-${index}`} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                          <div className="max-h-40 overflow-hidden bg-slate-100">
                            <img src={getFilePreviewUrl(file)} alt={file.name} className="h-40 w-full object-cover" />
                          </div>
                          <div className="flex items-center justify-between gap-2 px-3 py-2">
                            <span className="truncate text-[11px] text-slate-600">{file.name}</span>
                            <button type="button" onClick={() => setNewImages((prev) => prev.filter((_, itemIndex) => itemIndex !== index))} className="rounded-lg bg-rose-100 px-2 py-1 text-[10px] font-semibold text-rose-600">Remove</button>
                          </div>
                        </div>
                      ))}

                      {newVideos.map((file, index) => (
                        <div key={`${file.name}-${file.size}-${index}`} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                          <div className="max-h-40 overflow-hidden bg-slate-100">
                            <video src={getFilePreviewUrl(file)} className="h-40 w-full object-cover" controls />
                          </div>
                          <div className="flex items-center justify-between gap-2 px-3 py-2">
                            <span className="truncate text-[11px] text-slate-600">{file.name}</span>
                            <button type="button" onClick={() => setNewVideos((prev) => prev.filter((_, itemIndex) => itemIndex !== index))} className="rounded-lg bg-rose-100 px-2 py-1 text-[10px] font-semibold text-rose-600">Remove</button>
                          </div>
                        </div>
                      ))}

                      {newAudios.map((file, index) => (
                        <div key={`${file.name}-${file.size}-${index}`} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                          <div className="max-h-40 overflow-hidden bg-gradient-to-br from-violet-500 to-pink-500">
                            <audio src={getFilePreviewUrl(file)} controls className="w-full p-2" />
                          </div>
                          <div className="flex items-center justify-between gap-2 px-3 py-2">
                            <span className="truncate text-[11px] text-slate-600">{file.name}</span>
                            <button type="button" onClick={() => setNewAudios((prev) => prev.filter((_, itemIndex) => itemIndex !== index))} className="rounded-lg bg-rose-100 px-2 py-1 text-[10px] font-semibold text-rose-600">Remove</button>
                          </div>
                        </div>
                      ))}

                      {newZips.map((file, index) => (
                        <div key={`${file.name}-${file.size}-${index}`} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                          <div className="flex h-40 flex-col items-center justify-center bg-slate-100">
                            <span className="text-3xl">🗜️</span>
                            <span className="mt-2 truncate px-2 text-xs font-medium text-slate-600">{file.name}</span>
                          </div>
                          <div className="flex items-center justify-between gap-2 px-3 py-2">
                            <span className="truncate text-[11px] text-slate-600">{file.name}</span>
                            <button type="button" onClick={() => { setNewZips((prev) => prev.filter((_, itemIndex) => itemIndex !== index)); setFiles((prev) => prev.filter((f) => f.name !== file.name)); }} className="rounded-lg bg-rose-100 px-2 py-1 text-[10px] font-semibold text-rose-600">Remove</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="md:col-span-2 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-slate-700">Upload ZIP / Archive files</p>
                      <p className="text-xs text-slate-500">.zip, .rar, .7z | Up to 100 MB each</p>
                    </div>
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-slate-700 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800">
                      🗜️ Choose ZIPs
                      <input
                        type="file"
                        className="hidden"
                        multiple
                        accept=".zip,.rar,.7z"
                        onChange={(e) => {
                          const selectedFiles = Array.from(e.target.files || []);
                          const zipFiles = selectedFiles.filter((file) =>
                            file.name.endsWith(".zip") ||
                            file.name.endsWith(".rar") ||
                            file.name.endsWith(".7z") ||
                            file.type === "application/zip" ||
                            file.type === "application/x-zip-compressed"
                          );
                          const oversizedFile = zipFiles.find((file) => file.size > MAX_ATTACHMENT_FILE_SIZE);
                          if (oversizedFile) {
                            toast.error(`${oversizedFile.name} exceeds the 100 MB per-file limit.`);
                            e.target.value = "";
                            return;
                          }
                          setNewZips((prev) => mergeUniqueFiles(prev, zipFiles));
                          setFiles((prev) => mergeUniqueFiles(prev, zipFiles));
                          e.target.value = "";
                        }}
                      />
                    </label>
                  </div>
                  {newZips.length > 0 && (
                    <p className="mt-2 text-xs text-slate-500">{newZips.length} zip file(s) selected</p>
                  )}
                </div>
              </div>

              <div className="mt-6 -mx-4 -mb-4 flex items-center justify-end gap-3 border-t border-slate-200/80 bg-slate-50/80 px-4 py-4 md:-mx-6 md:-mb-6 md:px-6">
                <button type="button" onClick={() => handleSubmit("draft")} disabled={isSubmitting} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60">
                  {isSubmitting
                    ? uploadProgress === null ? "Saving..." : isUploadFinalizing ? "Finishing upload..." : `Uploading ${uploadProgress}%`
                    : "Save Draft"}
                </button>
                <button type="button" onClick={() => handleSubmit("published")} disabled={isSubmitting} className="rounded-xl bg-sidebar px-5 py-2.5 text-sm font-semibold text-sidebar-gold-cream shadow-md shadow-sidebar/20 transition hover:bg-[#0f3526] disabled:cursor-not-allowed disabled:opacity-60">
                  {isSubmitting
                    ? uploadProgress === null ? "Saving..." : isUploadFinalizing ? "Finishing upload..." : `Uploading ${uploadProgress}%`
                    : "Save Entry"}
                </button>
              </div>
              </fieldset>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DiaryManagement;
