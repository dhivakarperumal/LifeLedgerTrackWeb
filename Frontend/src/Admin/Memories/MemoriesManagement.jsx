import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import api from "../../api";
import Loader from "../../Components/CommenComponents/Loader";
import { toast } from "react-hot-toast";
import { DATE_FILTER_OPTIONS, matchesDateRange, resolveDateRange } from "../../utils/dateRange";
import { formatDateOnly, parseDateOnly, toLocalDateKey } from "../../utils/date";
import getMediaUrl from "../../utils/mediaUrl";
import {
  FiImage,
  FiVideo,
  FiMusic,
  FiSearch,
  FiPlus,
  FiHeart,
  FiEdit2,
  FiTrash2,
  FiCalendar,
  FiMapPin,
  FiGrid,
  FiList,
  FiFolder,
  FiBookOpen,
  FiSave,
  FiX,
  FiEye,
  FiTag,
  FiClock,
  FiDownload,
  FiUpload,
  FiChevronLeft,
  FiChevronRight,
  FiChevronDown,
} from "react-icons/fi";

const getPaginationItems = (currentPage, totalPages) => {
  const pages = Array.from(
    new Set(
      [1, totalPages, currentPage - 1, currentPage, currentPage + 1].filter(
        (page) => page >= 1 && page <= totalPages
      )
    )
  ).sort((a, b) => a - b);

  return pages.flatMap((page, index) => {
    const previousPage = pages[index - 1];
    if (previousPage && page - previousPage > 1) {
      return [`ellipsis-${previousPage}-${page}`, page];
    }
    return [page];
  });
};

const MAX_MEDIA_FILES = 10;
const MAX_MEDIA_FILE_SIZE = 100 * 1024 * 1024;
const MEMORY_CSV_COLUMNS = [
  "title", "description", "category", "memory_date", "location", "mood",
  "tags", "status", "is_favorite", "voice_note",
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

const formatDate = (value) => {
  if (!value) return "No date";
  return formatDateOnly(value, "en-US", { month: "short", day: "numeric", year: "numeric" });
};

const normalizeDateInput = (value) => {
  return toLocalDateKey(value) || toLocalDateKey();
};

const getMemoryPreview = (memory) => {
  const getUrl = (item) => typeof item === "string"
    ? item
    : item?.file_url || item?.url || item?.path || item?.src || "";
  const getType = (item) => {
    const type = String(item?.media_type || item?.file_type || item?.mime_type || "").toLowerCase();
    if (type.startsWith("image/") || type.includes("image")) return "image";
    if (type.startsWith("video/") || type.includes("video")) return "video";
    return "";
  };
  const mediaFiles = Array.isArray(memory?.media_files) ? memory.media_files : [];
  const image = (Array.isArray(memory?.images) ? memory.images : []).find(getUrl)
    || mediaFiles.find((item) => getType(item) === "image" && getUrl(item));
  if (image) return { url: getUrl(image), type: "image" };

  const video = (Array.isArray(memory?.videos) ? memory.videos : []).find(getUrl)
    || mediaFiles.find((item) => getType(item) === "video" && getUrl(item));
  if (video) return { url: getUrl(video), type: "video" };

  const legacyType = String(memory?.media_type || "").toLowerCase();
  if (memory?.media_url && (legacyType === "image" || legacyType === "video")) {
    return { url: memory.media_url, type: legacyType };
  }
  return null;
};

const getFileTypeFromName = (fileName = "", fallbackType = "application/octet-stream") => {
  const name = String(fileName || "").toLowerCase();
  const extension = name.split(".").pop();

  if (["jpg", "jpeg", "png", "gif", "webp", "bmp", "svg"].includes(extension)) {
    return `image/${extension === "jpg" ? "jpeg" : extension}`;
  }

  if (["mp4", "webm", "ogg", "mov", "m4v", "mkv", "avi", "mpeg", "mpg", "3gp", "3g2", "wmv", "flv"].includes(extension)) {
    if (["mkv", "avi", "mpeg", "mpg", "3gp", "3g2", "wmv", "flv"].includes(extension)) return "video/mp4";
    return `video/${extension === "m4v" ? "mp4" : extension}`;
  }

  if (["mp3", "wav", "m4a", "aac", "ogg"].includes(extension)) {
    return `audio/${extension === "m4a" ? "mp4" : extension}`;
  }

  if (name.endsWith(".pdf")) return "application/pdf";
  if (name.endsWith(".doc") || name.endsWith(".docx")) return "application/msword";
  if (name.endsWith(".xls") || name.endsWith(".xlsx")) return "application/vnd.ms-excel";
  if (name.endsWith(".zip")) return "application/zip";
  if (name.endsWith(".rar")) return "application/x-rar-compressed";

  return fallbackType || "application/octet-stream";
};

const getUploadMediaCategory = (file) => {
  const mimeType = String(file?.type || "").toLowerCase();
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType.startsWith("video/")) return "video";
  if (mimeType.startsWith("audio/")) return "audio";

  const inferredType = getFileTypeFromName(file?.name);
  if (inferredType.startsWith("image/")) return "image";
  if (inferredType.startsWith("video/")) return "video";
  if (inferredType.startsWith("audio/")) return "audio";
  return "";
};

const initialForm = {
  title: "",
  description: "",
  category_id: "",
  memory_date: toLocalDateKey(),
  location: "",
  mood: "Happy",
  tags: "",
  status: "published",
  is_favorite: false,
  voice_note: "",
};

const MemoriesManagement = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [memories, setMemories] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [dateFilter, setDateFilter] = useState("All");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [viewMode, setViewMode] = useState("table");
  const [currentPage, setCurrentPage] = useState(1);
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(true);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [isUploadFinalizing, setIsUploadFinalizing] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [selectedMemory, setSelectedMemory] = useState(null);
  const [form, setForm] = useState(initialForm);
  const [existingImages, setExistingImages] = useState([]);
  const [existingVideos, setExistingVideos] = useState([]);
  const [existingAudios, setExistingAudios] = useState([]);
  const [existingZips, setExistingZips] = useState([]);
  const [newImages, setNewImages] = useState([]);
  const [newVideos, setNewVideos] = useState([]);
  const [newAudios, setNewAudios] = useState([]);
  const [newZips, setNewZips] = useState([]);
  const [removedImageIds, setRemovedImageIds] = useState([]);
  const [removedVideoIds, setRemovedVideoIds] = useState([]);
  const [removedAudioIds, setRemovedAudioIds] = useState([]);
  const [removedZipIds, setRemovedZipIds] = useState([]);
  const [isRecording, setIsRecording] = useState(false);
  const [recordedVoiceName, setRecordedVoiceName] = useState("");
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const importInputRef = useRef(null);
  const [isImporting, setIsImporting] = useState(false);

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
    };

    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const handleViewModeChange = (nextMode) => {
    setViewMode(nextMode);
  };

  const mergeUniqueFiles = (existingFiles, incomingFiles) => {
    const seen = new Set(existingFiles.map((file) => `${file.name}-${file.size}-${file.lastModified}`));
    const uniqueFiles = incomingFiles.filter((file) => !seen.has(`${file.name}-${file.size}-${file.lastModified}`));
    return [...existingFiles, ...uniqueFiles];
  };

  const getFilePreviewUrl = (file) => {
    if (!file) return "";
    if (typeof file === "string") return getMediaUrl(file);
    return URL.createObjectURL(file);
  };

  const getAllNewFiles = () => [...newImages, ...newVideos, ...newAudios, ...newZips];

  const normalizeExistingMedia = (memoryItem) => {
    const gallery = Array.isArray(memoryItem?.media_files) && memoryItem.media_files.length
      ? memoryItem.media_files
      : Array.isArray(memoryItem?.media_gallery) && memoryItem.media_gallery.length
        ? memoryItem.media_gallery
      : memoryItem?.media_url
        ? [memoryItem.media_url]
        : [];

    return gallery
      .filter(Boolean)
      .map((item, index) => {
        const value = typeof item === "string" ? item : item?.file_url || item?.url || item?.path || item?.src || "";
        const fileName = String(item?.file_name || item?.name || value.split("/").pop() || `media-${index + 1}`);
        const declaredType = item?.mime_type || item?.file_type || item?.type;
        const type = declaredType && String(declaredType).includes("/")
          ? declaredType
          : declaredType === "audio"
            ? "audio/webm"
            : declaredType === "video"
              ? "video/mp4"
              : declaredType === "image"
                ? getFileTypeFromName(fileName)
                : getFileTypeFromName(fileName, "application/octet-stream");
        const id = typeof item === "string" ? `existing-${index}-${fileName}` : (item?.id || `existing-${index}-${fileName}`);

        return {
          id,
          name: fileName,
          type,
          previewUrl: getMediaUrl(value),
          isExisting: true,
        };
      });
  };

  const splitExistingMedia = (mediaList = []) => {
    const images = [];
    const videos = [];
    const audios = [];
    const zips = [];

    mediaList.forEach((item) => {
      const lowerType = String(item?.type || item?.file_type || "").toLowerCase();
      const fileName = String(item?.name || item?.file_name || "").toLowerCase();
      const isImage = lowerType.startsWith("image/") || lowerType.includes("image") || /\.(png|jpg|jpeg|gif|webp|bmp|svg)$/i.test(fileName);
      const isAudio = lowerType.startsWith("audio/") || lowerType.includes("audio") || /\.(mp3|wav|m4a|aac)$/i.test(fileName);
      const isVideo = lowerType.startsWith("video/") || lowerType.includes("video") || (!lowerType.startsWith("audio/") && /\.(mp4|webm|mov|m4v|ogg)$/i.test(fileName));
      const isZip = lowerType.includes("zip") || lowerType.includes("compressed") || /\.(zip|rar|7z)$/i.test(fileName);

      if (isImage) images.push(item);
      else if (isVideo) videos.push(item);
      else if (isAudio) audios.push(item);
      else zips.push(item);
    });

    return { images, videos, audios, zips };
  };

  const fetchData = async () => {
    try {
      setLoading(true);
      const [memoriesResult, categoriesResult] = await Promise.allSettled([
        api.get("/memories"),
        api.get("/categories"),
      ]);

      if (memoriesResult.status === "rejected") throw memoriesResult.reason;

      const rawCategories = categoriesResult.status === "fulfilled"
        ? (categoriesResult.value?.data?.data || categoriesResult.value?.data || [])
        : [];
      const sharedCategories = Array.isArray(rawCategories) ? rawCategories : [];
      const memoryOnlyCategories = sharedCategories.filter((category) => {
        const typeValue = String(category?.catType || category?.type || category?.category_type || "").trim().toLowerCase();
        return !typeValue || typeValue === "memory" || typeValue === "memories";
      });

      const rawMemories = memoriesResult.value?.data;
      const memoriesList = Array.isArray(rawMemories?.data)
        ? rawMemories.data
        : (Array.isArray(rawMemories) ? rawMemories : []);

      setMemories(memoriesList);
      setCategories(memoryOnlyCategories);
      if (categoriesResult.status === "rejected") {
        console.error("Failed to load memory categories:", categoriesResult.reason);
        toast.error("Memories loaded, but categories could not be loaded.");
      }
    } catch (error) {
      console.error("Failed to load memories:", error);
      toast.error(error.response?.data?.message || `Failed to load memories: ${error.message || "server error"}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, selectedCategory, favoriteOnly, dateFilter, customStartDate, customEndDate]);

  const memoryCategories = useMemo(() => {
    return categories.filter((category) => {
      const typeValue = String(category?.type || category?.catType || category?.category_type || "").toLowerCase();
      return !typeValue || ["memory", "memories"].includes(typeValue);
    });
  }, [categories]);

  const stats = useMemo(() => ({
    total: memories.length,
    favorites: memories.filter((item) => item.is_favorite).length,
    thisYear: memories.filter((item) => parseDateOnly(item.memory_date).getFullYear() === new Date().getFullYear()).length,
    albums: 0,
  }), [memories]);

  const filteredMemories = useMemo(() => {
    const dateRange = resolveDateRange(dateFilter, customStartDate, customEndDate);
    return memories.filter((item) => {
      const haystack = [
        item.title,
        item.description,
        item.location,
        item.mood,
        item.category_name,
        (item.tags || []).join(" "),
      ]
        .join(" ")
        .toLowerCase();

      const matchesSearch = !search || haystack.includes(search.toLowerCase());
      const matchesCategory = selectedCategory === "all" || String(item.category_id) === String(selectedCategory);
      const matchesFavorite = !favoriteOnly || item.is_favorite;
      const matchesDate = matchesDateRange(item.memory_date, dateRange);
      return matchesSearch && matchesCategory && matchesFavorite && matchesDate;
    });
  }, [memories, search, selectedCategory, favoriteOnly, dateFilter, customStartDate, customEndDate]);

  const exportCsv = () => {
    const rows = [
      MEMORY_CSV_COLUMNS,
      ...filteredMemories.map((memory) => [
        memory.title,
        memory.description,
        memory.category_name || memory.category,
        formatCsvDate(memory.memory_date),
        memory.location,
        memory.mood,
        JSON.stringify(Array.isArray(memory.tags) ? memory.tags : String(memory.tags || "").split(",").map((tag) => tag.trim()).filter(Boolean)),
        memory.status || "published",
        Boolean(memory.is_favorite),
        memory.voice_note,
      ]),
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `life-ledger-memories-${toLocalDateKey()}.csv`;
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
      if (rows.length < 2) throw new Error("The CSV must include a header and at least one memory.");

      const headers = rows[0].map((header) => header.trim().toLowerCase().replace(/\s+/g, "_"));
      const headerIndexes = new Map(headers.map((header, index) => [header, index]));
      const findColumn = (...names) => names.find((name) => headerIndexes.has(name));
      if (!findColumn("title")) throw new Error("The CSV must include a title column.");

      const getValue = (row, ...names) => {
        const column = findColumn(...names);
        return column ? String(row[headerIndexes.get(column)] ?? "").trim() : "";
      };
      const readFavorite = (value) => {
        if (!value) return false;
        if (["true", "yes", "1"].includes(value.toLowerCase())) return true;
        if (["false", "no", "0"].includes(value.toLowerCase())) return false;
        return null;
      };
      const memoriesToImport = [];
      const errors = [];

      rows.slice(1).forEach((row, index) => {
        const lineNumber = index + 2;
        const title = getValue(row, "title");
        const categoryName = getValue(row, "category", "category_name") || "General";
        const memoryDate = normalizeCsvDate(getValue(row, "memory_date", "date"));
        const statusInput = getValue(row, "status").toLowerCase();
        const status = statusInput || "published";
        const favorite = readFavorite(getValue(row, "is_favorite", "favorite"));
        const tagsInput = getValue(row, "tags");
        const issues = [];
        let tags = [];

        if (!title) issues.push("title is required");
        if (memoryDate && !isValidDate(memoryDate)) issues.push("memory_date must be a valid YYYY-MM-DD date");
        if (!["published", "draft"].includes(status)) issues.push("status must be published or draft");
        if (favorite === null) issues.push("is_favorite must be true or false");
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

        const matchedCategory = memoryCategories.find(
          (category) => category.name.trim().toLowerCase() === categoryName.toLowerCase()
        );
        memoriesToImport.push({
          title,
          description: getValue(row, "description"),
          category: categoryName,
          ...(matchedCategory ? { category_id: matchedCategory.id } : {}),
          ...(memoryDate ? { memory_date: memoryDate } : {}),
          location: getValue(row, "location"),
          mood: getValue(row, "mood") || "Happy",
          tags,
          status,
          is_favorite: favorite,
          voice_note: getValue(row, "voice_note"),
        });
      });

      if (errors.length) {
        throw new Error(`Import cancelled. ${errors.slice(0, 3).join(" ")}${errors.length > 3 ? ` Plus ${errors.length - 3} more invalid row(s).` : ""}`);
      }
      if (!memoriesToImport.length) throw new Error("The CSV contains no memory rows.");
      if (!window.confirm(`Import ${memoriesToImport.length} memory${memoriesToImport.length === 1 ? "" : "ies"} from ${file.name}? Media files are not included.`)) return;

      setIsImporting(true);
      let imported = 0;
      const failures = [];
      const createdMemories = [];
      for (let index = 0; index < memoriesToImport.length; index += 1) {
        try {
          const response = await api.post("/memories", memoriesToImport[index]);
          const memory = response.data?.data || response.data;
          if (!memory?.id) throw new Error("The server did not return the created memory.");
          imported += 1;
          createdMemories.push(memory);
        } catch (error) {
          failures.push(`Row ${index + 2}: ${error.response?.data?.message || error.message || "server rejected this memory"}`);
        }
      }

      if (createdMemories.length) {
        setMemories((current) => [...createdMemories, ...current]);
        setCurrentPage(1);
        await fetchData();
      }
      if (failures.length) {
        toast.error(`${imported} imported, ${failures.length} failed. ${failures[0]}`);
      } else {
        toast.success(`${imported} memor${imported === 1 ? "y" : "ies"} imported successfully.`);
      }
    } catch (error) {
      toast.error(error.message || "Failed to import memories.");
    } finally {
      setIsImporting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(filteredMemories.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedMemories = filteredMemories.slice(
    (safeCurrentPage - 1) * pageSize,
    safeCurrentPage * pageSize,
  );

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const openNewMemory = () => {
    setEditingId(null);
    setSelectedMemory(null);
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
    setRecordedVoiceName("");
    setForm({
      ...initialForm,
      category_id: memoryCategories[0]?.id || "",
    });
    setIsEditorOpen(true);
  };

  const openEditMemory = (memory) => {
    setEditingId(memory.id);
    setSelectedMemory(memory);
    const normalized = normalizeExistingMedia(memory);
    const { images, videos, audios, zips } = splitExistingMedia(normalized);

    setExistingImages(images);
    setExistingVideos(videos);
    setExistingAudios(audios);
    setExistingZips(zips);
    setNewImages([]);
    setNewVideos([]);
    setNewAudios([]);
    setNewZips([]);
    setRemovedImageIds([]);
    setRemovedVideoIds([]);
    setRemovedAudioIds([]);
    setRemovedZipIds([]);
    setRecordedVoiceName("");
    setForm({
      title: memory.title || "",
      description: memory.description || "",
      category_id: memory.category_id || "",
      memory_date: normalizeDateInput(memory.memory_date),
      location: memory.location || "",
      mood: memory.mood || "Happy",
      tags: Array.isArray(memory.tags) ? memory.tags.join(", ") : memory.tags || "",
      status: memory.status || "published",
      is_favorite: Boolean(memory.is_favorite),
      voice_note: memory.voice_note || "",
    });
    setIsEditorOpen(true);
  };

  useEffect(() => {
    const editMemoryId = location.state?.editMemoryId;
    if (loading || !editMemoryId) return;

    const memoryToEdit = memories.find((item) => String(item.id) === String(editMemoryId));
    if (memoryToEdit) {
      openEditMemory(memoryToEdit);
    } else {
      toast.error("Could not find that memory to edit.");
    }

    navigate(location.pathname, { replace: true, state: null });
  }, [loading, memories, location.pathname, location.state, navigate]);

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error("Memory title is required.");
      return;
    }

    const filesToUpload = getAllNewFiles();
    if (filesToUpload.length > MAX_MEDIA_FILES) {
      toast.error(`Choose no more than ${MAX_MEDIA_FILES} new media files.`);
      return;
    }
    const oversizedFile = filesToUpload.find((file) => file.size > MAX_MEDIA_FILE_SIZE);
    if (oversizedFile) {
      toast.error(`${oversizedFile.name} exceeds the 100 MB per-file limit.`);
      return;
    }

    let memorySaved = false;
    try {
      setIsSubmitting(true);
      setUploadProgress(filesToUpload.length ? 0 : null);
      setIsUploadFinalizing(false);
      const isEditing = Boolean(editingId);
      const formData = new FormData();

      Object.entries(form).forEach(([key, value]) => {
        if (value === null || value === undefined) return;
        if (key === "is_favorite") {
          formData.append(key, value ? "1" : "0");
          return;
        }
        if (key === "category_id") {
          if (value) formData.append(key, value);
          return;
        }
        formData.append(key, value);
      });

      if (removedImageIds.length) formData.append("removed_image_ids", JSON.stringify(removedImageIds));
      if (removedVideoIds.length) formData.append("removed_video_ids", JSON.stringify(removedVideoIds));
      if (removedAudioIds.length) formData.append("removed_audio_ids", JSON.stringify(removedAudioIds));
      if (removedZipIds.length) formData.append("removed_zip_ids", JSON.stringify(removedZipIds));

      let response;
      if (editingId) {
        response = await api.put(`/memories/${editingId}`, formData);
      } else {
        response = await api.post("/memories", formData);
      }

      const savedMemory = response.data?.data || response.data;
      if (!savedMemory?.id) {
        throw new Error("The server did not return the saved memory.");
      }
      memorySaved = true;
      setMemories((previous) => isEditing
        ? previous.map((memory) => memory.id === savedMemory.id ? savedMemory : memory)
        : [savedMemory, ...previous]);

      if (filesToUpload.length) {
        setEditingId(savedMemory.id);
        setSelectedMemory(savedMemory);
        const uploadToastId = `memory-upload-${savedMemory.id}`;
        toast.loading("Memory saved. Please wait while media uploads: 0%", { id: uploadToastId });
        const mediaFormData = new FormData();
        filesToUpload.forEach((file) => mediaFormData.append("media", file));

        const uploadResponse = await api.post(`/memories/${savedMemory.id}/media`, mediaFormData, {
          onUploadProgress: (event) => {
            if (!event.total) return;
            const percent = Math.round((event.loaded * 100) / event.total);
            setUploadProgress(percent);
            setIsUploadFinalizing(percent >= 100);
            toast.loading(
              percent >= 100
                ? "Upload sent. Please wait while media is finalized..."
                : `Memory saved. Please wait while media uploads: ${percent}%`,
              { id: uploadToastId }
            );
          },
        });
        const uploadedMemory = uploadResponse.data?.data || uploadResponse.data;
        if (!uploadedMemory?.id) {
          throw new Error("The server did not return the updated memory after media upload.");
        }
        setMemories((previous) => previous.map((memory) => memory.id === uploadedMemory.id ? uploadedMemory : memory));
        toast.success("Memory and media saved.", { id: uploadToastId });
        if (isEditing) {
          openEditMemory(uploadedMemory);
        } else {
          navigate(`/admin/users/memories/${uploadedMemory.id}`);
        }
      } else {
        toast.success(isEditing ? "Memory updated successfully." : "Memory created successfully.");
        setIsEditorOpen(false);
        setForm(initialForm);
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
        setRecordedVoiceName("");
        if (!isEditing) {
          navigate(`/admin/users/memories/${savedMemory.id}`);
        }
      }
    } catch (error) {
      console.error("Memory save/upload failed:", error);
      const message = error.response?.data?.message || error.message || "Unexpected error.";
      toast.error(memorySaved ? `Memory saved, but media upload failed: ${message}` : message);
    } finally {
      setIsSubmitting(false);
      setUploadProgress(null);
      setIsUploadFinalizing(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this memory?")) return;
    try {
      await api.delete(`/memories/${id}`);
      toast.success("Memory deleted successfully.");
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to delete memory.");
    }
  };

  const toggleFavorite = async (id) => {
    try {
      await api.patch(`/memories/${id}/favorite`);
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || "Unable to toggle favorite.");
    }
  };

  const addSampleCategory = async () => {
    const name = window.prompt("Category name");
    if (!name) return;
    try {
      await api.post("/memories/categories", { name, description: "Life memory category" });
      toast.success("Category created.");
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to create category.");
    }
  };

  const startVoiceRecording = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      toast.error("Microphone is not supported in this browser.");
      return;
    }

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
        setNewAudios((prevFiles) => mergeUniqueFiles(prevFiles, [file]));
        setRecordedVoiceName((prevName) => (prevName ? `${prevName}, ${file.name}` : file.name));
        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      toast.success("Voice recording started.");
    } catch (error) {
      console.error("Microphone error:", error);
      toast.error("Microphone access is required to record a voice note.");
    }
  };

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      toast.success("Voice note captured.");
    }
  };

  const renderMediaPreviewCard = (item, index, onRemove) => {
    const fileType = item?.type || item?.mimeType || "application/octet-stream";
    const previewUrl = item?.previewUrl || getFilePreviewUrl(item);
    const isImage = fileType.startsWith("image/");
    const isVideo = fileType.startsWith("video/");
    const isAudio = fileType.startsWith("audio/");
    const isPdf = fileType === "application/pdf" || String(item?.name || "").toLowerCase().endsWith(".pdf");
    const isZip = fileType.includes("zip") || fileType.includes("compressed") || String(item?.name || "").match(/\.(zip|rar|7z)$/i);

    return (
      <div key={item?.id || `${item?.name || "media"}-${index}`} className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
        <div className="max-h-44 overflow-hidden bg-slate-100">
          {isImage ? (
            <img src={previewUrl} alt={item?.name || "Preview"} className="h-44 w-full object-cover" />
          ) : isVideo ? (
            <video src={previewUrl} className="h-44 w-full object-cover" controls />
          ) : isAudio ? (
            <div className="flex h-44 items-center justify-center bg-gradient-to-br from-violet-500 to-pink-500 p-3 text-white">
              <audio src={previewUrl} controls className="w-full" />
            </div>
          ) : isPdf ? (
            <iframe src={previewUrl} title={item?.name || "PDF preview"} className="h-44 w-full border-0 bg-white" />
          ) : isZip ? (
            <div className="flex h-44 flex-col items-center justify-center bg-slate-200 px-3 text-center text-sm font-medium text-slate-700">
              <span className="mb-1 text-3xl">🗜️</span>
              <span className="line-clamp-2">{item?.name || "Archive file"}</span>
            </div>
          ) : (
            <div className="flex h-44 flex-col items-center justify-center bg-slate-200 px-3 text-center text-sm font-medium text-slate-700">
              <span className="mb-1 text-xl">📄</span>
              <span className="line-clamp-2">{item?.name || "Document file"}</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 px-3 py-2">
          <span className="truncate text-xs text-slate-600">{item?.name || "Media file"}</span>
          {onRemove && (
            <button
              type="button"
              onClick={onRemove}
              className="rounded-lg bg-rose-100 px-2 py-1 text-[11px] font-semibold text-rose-600"
            >
              Remove
            </button>
          )}
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <Loader
        title="LIFE LEDGER"
        subtitle="Loading memories..."
        fullScreen={false}
      />
    );
  }

  return (
    <div className="min-h-screen space-y-5  p-1 pb-20 md:p-2">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Total Memories",
            value: stats.total,
            sub: "All records",
            badge: "Memories",
            icon: <FiImage size={20} />,
            gradient: "from-[#0A261B] via-[#0F3A29] to-[#1A5840]",
            glow: "bg-sidebar-gold/25",
            iconClass: "bg-sidebar-gold/20 text-sidebar-gold-soft ring-sidebar-gold-light/35",
            badgeClass: "bg-sidebar-gold/20 text-sidebar-gold-cream ring-sidebar-gold-light/35",
          },
          {
            label: "Favorites",
            value: stats.favorites,
            sub: "Saved moments",
            badge: "Favorites",
            icon: <FiHeart size={19} />,
            gradient: "from-[#4A1421] via-[#6B1C2F] to-[#8C273F]",
            glow: "bg-rose-300/20",
            iconClass: "bg-white/15 text-rose-100 ring-white/25",
            badgeClass: "bg-rose-300/20 text-rose-100 ring-rose-200/35",
          },
          {
            label: "This Year",
            value: stats.thisYear,
            sub: "Recent memories",
            badge: "Yearly",
            icon: <FiCalendar size={19} />,
            gradient: "from-[#6E4909] via-[#916110] to-[#BD8819]",
            glow: "bg-amber-200/25",
            iconClass: "bg-white/15 text-amber-100 ring-white/25",
            badgeClass: "bg-amber-200/20 text-amber-100 ring-amber-200/35",
          },
          {
            label: "Albums",
            value: stats.albums,
            sub: "Collections",
            badge: "Albums",
            icon: <FiFolder size={20} />,
            gradient: "from-[#0B3938] via-[#11524F] to-[#19706B]",
            glow: "bg-teal-300/20",
            iconClass: "bg-white/15 text-teal-100 ring-white/25",
            badgeClass: "bg-emerald-400/20 text-emerald-100 ring-emerald-300/35",
          },
        ].map((card, index) => (
          <div
            key={index}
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

      <div className="flex flex-col gap-2.5 rounded-xl border border-slate-200/80 bg-white p-3 sm:p-3.5 xl:flex-row xl:flex-nowrap xl:items-center">
        <input
          ref={importInputRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={importCsv}
        />

        <div className="relative w-full xl:w-[300px] xl:flex-none">
          <FiSearch
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            size={15}
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search memories..."
            aria-label="Search memories"
            className="h-10 w-full rounded-xl border border-slate-200/90 bg-slate-50/70 pl-9 pr-3 text-xs font-medium text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-sidebar/40 focus:bg-white focus:ring-2 focus:ring-sidebar/10"
          />
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 xl:ml-auto xl:w-auto xl:flex-nowrap">
          <div className="relative min-w-[130px] flex-1 xl:w-[140px] xl:flex-none">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              aria-label="Filter memories by category"
              className="h-10 w-full cursor-pointer appearance-none rounded-xl border border-slate-200/90 bg-white pl-3 pr-8 text-xs font-bold text-slate-700 outline-none transition hover:border-sidebar/30 focus:border-sidebar/40 focus:ring-2 focus:ring-sidebar/10"
            >
              <option value="all">All Categories</option>
              {memoryCategories.map((category) => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </select>
            <FiChevronDown
              className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
              size={14}
            />
          </div>

          <div className="relative min-w-[125px] flex-1 xl:w-[132px] xl:flex-none">
            <select
              value={dateFilter}
              onChange={(event) => setDateFilter(event.target.value)}
              aria-label="Filter memories by date"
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
              onClick={() => handleViewModeChange("table")}
              aria-label="Table view"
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

          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            disabled={isImporting}
            className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 text-xs font-bold text-sidebar transition hover:border-sidebar/30 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60"
            title="Imports memory details only; media files are not included"
          >
            <FiUpload size={14} /> {isImporting ? "Importing..." : "Import"}
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200/90 bg-white px-3 text-xs font-bold text-slate-700 transition hover:border-sidebar/30 hover:bg-emerald-50/50 hover:text-sidebar"
            title="Exports currently filtered memory details only; media files are not included"
          >
            <FiDownload size={14} /> Export
          </button>

          <button
            type="button"
            onClick={openNewMemory}
            className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-sidebar px-3.5 text-xs font-bold text-sidebar-gold-cream transition hover:bg-[#0f3526] active:scale-[0.98] sm:w-auto"
          >
            <FiPlus size={15} /> Add Memory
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
              aria-label="Memory start date"
              className="h-9 min-w-0 flex-1 rounded-xl border border-slate-200/90 bg-slate-50/70 px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-sidebar/40 focus:bg-white focus:ring-2 focus:ring-sidebar/10"
            />
          </label>
          <label className="flex min-w-[180px] flex-1 items-center gap-2 text-xs font-semibold text-slate-500 sm:flex-none">
            <span>To</span>
            <input
              type="date"
              value={customEndDate}
              onChange={(event) => setCustomEndDate(event.target.value)}
              aria-label="Memory end date"
              className="h-9 min-w-0 flex-1 rounded-xl border border-slate-200/90 bg-slate-50/70 px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-sidebar/40 focus:bg-white focus:ring-2 focus:ring-sidebar/10"
            />
          </label>
        </div>
      )}

      {viewMode === "table" ? (
        <div className="w-full overflow-x-auto overscroll-x-contain rounded-xl border border-slate-200/80 bg-white">
          <table className="w-full min-w-[960px] table-fixed text-left text-sm">
                <colgroup>
                  <col className="w-[7%]" />
                  <col className="w-[31%]" />
                  <col className="w-[15%]" />
                  <col className="w-[14%]" />
                  <col className="w-[16%]" />
                  <col className="w-[17%]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-sidebar-gold/25 bg-sidebar text-[11px] font-bold uppercase tracking-[0.12em] text-sidebar-gold-dot">
                    {["S No", "Title", "Category", "Date", "Location", "Action"].map((header, idx, arr) => (
                      <th
                        key={header}
                        className={`whitespace-nowrap px-4 py-4 ${
                          idx === 0 ? "rounded-tl-xl" : ""
                        } ${idx === arr.length - 1 ? "rounded-tr-xl text-center" : ""}`}
                      >
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedMemories.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-14 text-center">
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-sidebar ring-1 ring-emerald-200/70">
                          <FiImage size={20} />
                        </div>
                        <p className="mt-3 text-sm font-bold text-slate-700">No memories found</p>
                        <p className="mt-1 text-xs text-slate-400">Try adjusting your search or filters.</p>
                      </td>
                    </tr>
                  ) : (
                    paginatedMemories.map((memory, index) => {
                      const preview = getMemoryPreview(memory);
                      const isPublished = String(memory.status || "published").toLowerCase() === "published";
                      const serial = (safeCurrentPage - 1) * pageSize + index + 1;

                      return (
                        <tr key={memory.id} className="group bg-white transition-colors hover:bg-emerald-950/[0.025]">
                          <td className="whitespace-nowrap px-4 py-3.5">
                            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-600 ring-1 ring-slate-200/80 tabular-nums">
                              {serial}
                            </span>
                          </td>
                          <td className="min-w-0 px-4 py-3.5">
                            <div className="flex min-w-0 items-center gap-3.5">
                              <div className="flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50 shadow-xs">
                                {preview?.type === "image" ? (
                                  <img
                                    src={getMediaUrl(preview.url)}
                                    alt={memory.title}
                                    crossOrigin="use-credentials"
                                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                                  />
                                ) : preview?.type === "video" ? (
                                  <video
                                    src={getMediaUrl(preview.url)}
                                    crossOrigin="use-credentials"
                                    className="h-full w-full object-cover"
                                    controls
                                    playsInline
                                    muted
                                    preload="metadata"
                                  />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-emerald-50 to-amber-50/70 text-sidebar">
                                    {memory.media_type === "audio" ? <FiMusic size={17} /> : <FiImage size={17} />}
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-[13px] font-bold text-slate-900" title={memory.title}>
                                  {memory.title}
                                </p>
                                <span
                                  className={`mt-1 inline-flex items-center gap-1.5 text-[11px] font-semibold capitalize ${
                                    isPublished ? "text-emerald-700" : "text-amber-700"
                                  }`}
                                >
                                  <span
                                    aria-hidden="true"
                                    className={`h-1.5 w-1.5 rounded-full ${
                                      isPublished ? "bg-emerald-500" : "bg-amber-500"
                                    }`}
                                  />
                                  {memory.status || "published"}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="min-w-0 px-4 py-3.5">
                            <span className="inline-flex max-w-full items-center truncate rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-sidebar ring-1 ring-emerald-200/80">
                              {memory.category_name || "General"}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 tabular-nums">
                              <FiCalendar size={12} className="shrink-0 text-slate-400" />
                              {formatDate(memory.memory_date)}
                            </span>
                          </td>
                          <td className="px-4 py-3.5">
                            {memory.location ? (
                              <span
                                className="inline-flex max-w-full items-center gap-1.5 text-xs font-medium text-slate-600"
                                title={memory.location}
                              >
                                <FiMapPin size={12} className="shrink-0 text-amber-600" />
                                <span className="truncate">{memory.location}</span>
                              </span>
                            ) : (
                              <span className="text-xs text-slate-300">—</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => toggleFavorite(memory.id)}
                                aria-label={memory.is_favorite ? "Remove from favorites" : "Add to favorites"}
                                title={memory.is_favorite ? "Remove from favorites" : "Add to favorites"}
                                className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border transition-colors ${
                                  memory.is_favorite
                                    ? "border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100"
                                    : "border-slate-200/90 bg-white text-slate-500 hover:border-rose-200 hover:bg-rose-50/70 hover:text-rose-600"
                                }`}
                              >
                                <FiHeart className={memory.is_favorite ? "fill-current" : ""} size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => navigate(`/admin/users/memories/${memory.id}`)}
                                aria-label={`View ${memory.title}`}
                                title="View memory details"
                                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-600 transition-colors hover:border-sidebar/30 hover:bg-emerald-50/70 hover:text-sidebar"
                              >
                                <FiEye size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditMemory(memory)}
                                aria-label={`Edit ${memory.title}`}
                                title="Edit memory"
                                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-600 transition-colors hover:border-sidebar-gold/50 hover:bg-amber-50/70 hover:text-amber-700"
                              >
                                <FiEdit2 size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(memory.id)}
                                aria-label={`Delete ${memory.title}`}
                                title="Delete memory"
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
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {paginatedMemories.map((memory) => (
            <div key={memory.id} className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
              <div className="relative h-52 overflow-hidden bg-slate-100">
                {memory.media_url ? (
                  memory.media_type === "video" ? (
                    <video src={getMediaUrl(memory.media_url)} crossOrigin="use-credentials" className="h-full w-full object-cover" controls />
                  ) : memory.media_type === "audio" ? (
                    <div className="relative flex flex-col h-full items-center justify-center bg-gradient-to-br from-violet-500 to-pink-500 text-4xl text-white">
                      <FiMusic className="mb-4 text-white/60 drop-shadow-md" />
                      <audio src={getMediaUrl(memory.media_url)} crossOrigin="use-credentials" controls className="absolute bottom-2 w-11/12 max-w-[200px] h-8 opacity-90 shadow-sm" />
                    </div>
                  ) : (
                    <img src={getMediaUrl(memory.media_url)} alt={memory.title} crossOrigin="use-credentials" className="h-full w-full object-cover" />
                  )
                ) : (
                  <div className="flex h-full items-center justify-center bg-gradient-to-br from-violet-500/90 to-pink-500/90 text-4xl text-white">
                    <FiBookOpen />
                  </div>
                )}

                <button onClick={() => toggleFavorite(memory.id)} className="absolute right-3 top-3 rounded-full bg-slate-950/70 p-2 text-white">
                  <FiHeart className={memory.is_favorite ? "fill-pink-500 text-pink-500" : ""} />
                </button>
              </div>

              <div className="p-4">
                <div className="mb-2 flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-slate-800">{memory.title}</h3>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-violet-600">{memory.category_name || "General"}</p>
                  </div>
                  <span className="rounded-full bg-violet-100 px-2 py-1 text-[10px] font-semibold text-violet-700">{memory.status || "published"}</span>
                </div>

                <p className="mb-3 text-sm text-slate-600">{memory.description || "No description added yet."}</p>

                <div className="mb-3 flex flex-wrap gap-2 text-[11px] text-slate-500">
                  {memory.location && <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1"><FiMapPin size={11} /> {memory.location}</span>}
                  {memory.memory_date && <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1"><FiCalendar size={11} /> {formatDate(memory.memory_date)}</span>}
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex gap-2">
                    <button onClick={() => navigate(`/admin/users/memories/${memory.id}`)} className="rounded-lg bg-slate-100 p-2 text-slate-700"><FiEye size={15} /></button>
                    <button onClick={() => openEditMemory(memory)} className="rounded-lg bg-violet-100 p-2 text-violet-700"><FiEdit2 size={15} /></button>
                    <button onClick={() => handleDelete(memory.id)} className="rounded-lg bg-rose-100 p-2 text-rose-600"><FiTrash2 size={15} /></button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {filteredMemories.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-slate-200/80 bg-white px-5 py-4">
          <p className="text-xs font-semibold text-slate-500 tabular-nums">
            Showing{" "}
            <span className="font-bold text-slate-800">
              {Math.min((safeCurrentPage - 1) * pageSize + 1, filteredMemories.length)}
            </span>{" "}
            to{" "}
            <span className="font-bold text-slate-800">
              {Math.min(safeCurrentPage * pageSize, filteredMemories.length)}
            </span>{" "}
            of <span className="font-bold text-sidebar">{filteredMemories.length}</span>{" "}
            {filteredMemories.length === 1 ? "memory" : "memories"}
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500">
              <span>Per page</span>
              <select
                value={pageSize}
                aria-label="Memories per page"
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
                        ? "border border-sidebar bg-sidebar text-sidebar-gold-soft shadow-sm"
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
                )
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

      {isEditorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-[2rem] bg-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between gap-4 border-b border-sidebar-gold/25 bg-sidebar px-6 py-5 text-white sm:px-8 sm:py-6">
              <div>
                <h2 className="text-2xl font-black tracking-tight text-white">{editingId ? "Edit Memory" : "Create Memory"}</h2>
                <p className="mt-1 text-[10px] font-black uppercase tracking-[0.2em] text-sidebar-gold-soft">
                  Memories Vault
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                disabled={isSubmitting}
                aria-label="Close memory modal"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white/85 transition-all hover:bg-white/20 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FiX size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 text-slate-800">

            <form onSubmit={handleSubmit} className="space-y-5">
              <fieldset disabled={isSubmitting} className="contents">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="md:col-span-2">
                  <label className="mb-2 block text-sm font-medium text-slate-700">Title</label>
                  <input name="title" value={form.title} onChange={handleInputChange} placeholder="Enter memory title..." className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-800 outline-none focus:border-violet-500" required />
                </div>

                <div className="md:col-span-2">
                  <label className="mb-2 block text-sm font-medium text-slate-700">Description</label>
                  <textarea name="description" value={form.description} onChange={handleInputChange} placeholder="Write about this memory..." rows={4} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-800 outline-none focus:border-violet-500" />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">Category</label>
                  <select name="category_id" value={form.category_id} onChange={handleInputChange} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-800 outline-none focus:border-violet-500">
                    <option value="">Select category</option>
                    {memoryCategories.map((category) => (
                      <option key={category.id} value={category.id}>{category.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">Memory Date</label>
                  <input type="date" name="memory_date" value={form.memory_date} onChange={handleInputChange} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-800 outline-none focus:border-violet-500" />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">Mood</label>
                  <input name="mood" value={form.mood} onChange={handleInputChange} placeholder="e.g. Happy, Nostalgic..." className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-800 outline-none focus:border-violet-500" />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">Location</label>
                  <input name="location" value={form.location} onChange={handleInputChange} placeholder="e.g. Paris, France" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-800 outline-none focus:border-violet-500" />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">Tags</label>
                  <input name="tags" value={form.tags} onChange={handleInputChange} placeholder="family, travel, wedding" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-800 outline-none focus:border-violet-500" />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">Status</label>
                  <select name="status" value={form.status} onChange={handleInputChange} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-800 outline-none focus:border-violet-500">
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="mb-2 block text-sm font-medium text-slate-700">Voice note</label>
                  <div className="flex flex-col gap-2">
                    <textarea name="voice_note" value={form.voice_note} onChange={handleInputChange} rows={3} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-800 outline-none focus:border-violet-500" placeholder="Add a short memory note or voice summary" />
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                      <button
                        type="button"
                        onClick={isRecording ? stopVoiceRecording : startVoiceRecording}
                        className={`rounded-xl px-3 py-2 text-sm font-semibold ${isRecording ? "bg-red-500 text-white hover:bg-red-600" : "bg-violet-500 text-white hover:bg-violet-600"}`}
                      >
                        {isRecording ? "Stop Recording" : "Record Voice"}
                      </button>
                      <span className="text-xs text-slate-500">
                        {recordedVoiceName ? recordedVoiceName : "No voice note recorded"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="md:col-span-2">
                  <label className="mb-2 block text-sm font-medium text-slate-700">Upload media</label>
                  <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-3">
                    <label className="cursor-pointer rounded-xl bg-violet-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-violet-600">
                      Choose Files
                      <input
                        type="file"
                        multiple
                        onChange={(e) => {
                          const files = Array.from(e.target.files || []);
                          const mediaFiles = files.filter((file) => getUploadMediaCategory(file));
                          const oversizedFile = mediaFiles.find((file) => file.size > MAX_MEDIA_FILE_SIZE);
                          if (oversizedFile) {
                            toast.error(`${oversizedFile.name} exceeds the 100 MB per-file limit.`);
                            e.target.value = "";
                            return;
                          }
                          if (mergeUniqueFiles(getAllNewFiles(), mediaFiles).length > MAX_MEDIA_FILES) {
                            toast.error(`Choose no more than ${MAX_MEDIA_FILES} new media files.`);
                            e.target.value = "";
                            return;
                          }
                          const imageFiles = files.filter((file) => getUploadMediaCategory(file) === "image");
                          const videoFiles = files.filter((file) => getUploadMediaCategory(file) === "video");
                          const audioFiles = files.filter((file) => getUploadMediaCategory(file) === "audio");

                          setNewImages((prevFiles) => mergeUniqueFiles(prevFiles, imageFiles));
                          setNewVideos((prevFiles) => mergeUniqueFiles(prevFiles, videoFiles));
                          setNewAudios((prevFiles) => mergeUniqueFiles(prevFiles, audioFiles));

                          if (files.length) {
                            setRecordedVoiceName((prevName) => {
                              const nextNames = files.map((file) => file.name);
                              return prevName ? `${prevName}, ${nextNames.join(", ")}` : nextNames.join(", ");
                            });
                          }
                        }}
                        className="hidden"
                      />
                    </label>
                    <span className="text-sm text-slate-500">
                      {(newImages.length + newVideos.length + newAudios.length) ? `${newImages.length + newVideos.length + newAudios.length} new file(s) selected` : "No file chosen"} (max 10 files, 100 MB each)
                    </span>
                  </div>

                  {((existingImages.length > 0 || existingVideos.length > 0 || existingAudios.length > 0 || existingZips.length > 0 || newImages.length > 0 || newVideos.length > 0 || newAudios.length > 0 || newZips.length > 0) && (
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      {existingImages.map((item, index) => renderMediaPreviewCard(item, index, () => {
                        setRemovedImageIds((prev) => [...new Set([...prev, item.id])]);
                        setExistingImages((prev) => prev.filter((image) => image.id !== item.id));
                      }))}
                      {existingVideos.map((item, index) => renderMediaPreviewCard(item, index, () => {
                        setRemovedVideoIds((prev) => [...new Set([...prev, item.id])]);
                        setExistingVideos((prev) => prev.filter((video) => video.id !== item.id));
                      }))}
                      {existingAudios.map((item, index) => renderMediaPreviewCard(item, index, () => {
                        setRemovedAudioIds((prev) => [...new Set([...prev, item.id])]);
                        setExistingAudios((prev) => prev.filter((audio) => audio.id !== item.id));
                      }))}
                      {existingZips.map((item, index) => renderMediaPreviewCard(item, index, () => {
                        setRemovedZipIds((prev) => [...new Set([...prev, item.id])]);
                        setExistingZips((prev) => prev.filter((zip) => zip.id !== item.id));
                      }))}
                      {newImages.map((file, index) => renderMediaPreviewCard(file, index, () => setNewImages((prevFiles) => prevFiles.filter((_, itemIndex) => itemIndex !== index))))}
                      {newVideos.map((file, index) => renderMediaPreviewCard(file, index, () => setNewVideos((prevFiles) => prevFiles.filter((_, itemIndex) => itemIndex !== index))))}
                      {newAudios.map((file, index) => renderMediaPreviewCard(file, index, () => setNewAudios((prevFiles) => prevFiles.filter((_, itemIndex) => itemIndex !== index))))}
                      {newZips.map((file, index) => renderMediaPreviewCard(file, index, () => setNewZips((prevFiles) => prevFiles.filter((_, itemIndex) => itemIndex !== index))))}
                    </div>
                  ))}
                </div>

                <div className="md:col-span-2">
                  <label className="mb-2 block text-sm font-medium text-slate-700">Upload ZIP files</label>
                  <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-3">
                    <label className="cursor-pointer rounded-xl bg-slate-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800">
                      Choose ZIPs
                      <input
                        type="file"
                        accept=".zip,.rar,.7z"
                        multiple
                        onChange={(e) => {
                          const files = Array.from(e.target.files || []);
                          const zipFiles = files.filter((file) => 
                            file.name.endsWith('.zip') || 
                            file.name.endsWith('.rar') || 
                            file.name.endsWith('.7z') ||
                            file.type === 'application/zip' ||
                            file.type === 'application/x-zip-compressed'
                          );
                          const oversizedFile = zipFiles.find((file) => file.size > MAX_MEDIA_FILE_SIZE);
                          if (oversizedFile) {
                            toast.error(`${oversizedFile.name} exceeds the 100 MB per-file limit.`);
                            e.target.value = "";
                            return;
                          }
                          if (mergeUniqueFiles(getAllNewFiles(), zipFiles).length > MAX_MEDIA_FILES) {
                            toast.error(`Choose no more than ${MAX_MEDIA_FILES} total files.`);
                            e.target.value = "";
                            return;
                          }
                          
                          setNewZips((prevFiles) => mergeUniqueFiles(prevFiles, zipFiles));
                          e.target.value = "";
                        }}
                        className="hidden"
                      />
                    </label>
                    <span className="text-sm text-slate-500">
                      {newZips.length ? `${newZips.length} new zip(s) selected` : "No zip chosen"} (max 10 total files, 100 MB each)
                    </span>
                  </div>
                </div>
              </div>

              <div className="-mx-6 -mb-6 flex items-center justify-between border-t border-slate-200/80 bg-slate-50/80 px-6 py-4">
                <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                  <input type="checkbox" name="is_favorite" checked={form.is_favorite} onChange={handleInputChange} />
                  Mark as favorite
                </label>
                <div className="flex gap-3">
                  <button type="button" onClick={() => setIsEditorOpen(false)} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100">Cancel</button>
                  <button type="submit" disabled={isSubmitting} className="inline-flex items-center gap-2 rounded-xl bg-sidebar px-5 py-2.5 text-sm font-semibold text-sidebar-gold-cream shadow-md shadow-sidebar/20 transition hover:bg-[#0f3526] disabled:opacity-70">
                    <FiSave /> {isSubmitting
                      ? uploadProgress === null
                        ? "Saving..."
                        : isUploadFinalizing
                          ? "Finishing upload..."
                          : `Uploading ${uploadProgress}%`
                      : editingId ? "Update" : "Create"}
                  </button>
                </div>
              </div>
              </fieldset>
            </form>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default MemoriesManagement;
