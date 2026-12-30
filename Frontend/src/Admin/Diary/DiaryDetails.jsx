import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api from "../../api";
import { toast } from "react-hot-toast";
import { formatDateOnly } from "../../utils/date";
import getMediaUrl from "../../utils/mediaUrl";
import {
  FiArrowLeft,
  FiArrowRight,
  FiBookOpen,
  FiCalendar,
  FiClock,
  FiDownload,
  FiEdit2,
  FiEye,
  FiFileText,
  FiHeart,
  FiImage,
  FiLock,
  FiMapPin,
  FiMusic,
  FiShare2,
  FiTag,
  FiTrash2,
  FiVideo,
} from "react-icons/fi";

const formatDate = (value) => {
  if (!value) return "—";
  return formatDateOnly(value, "en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const formatDateTime = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-IN", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const stripHtml = (value) =>
  String(value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const getMediaFileName = (value, fallback) => {
  try {
    const pathname = new URL(getMediaUrl(value), window.location.origin).pathname;
    const filename = pathname.split("/").pop();
    return filename ? decodeURIComponent(filename) : fallback;
  } catch {
    return fallback;
  }
};

const getAttachmentCategory = (media, fallback) => {
  if (fallback) return fallback;
  const declaredType = String(
    media?.mime_type || media?.media_type || media?.file_type || media?.type || ""
  ).toLowerCase();
  const fileName = String(
    media?.original_name ||
      media?.file_name ||
      media?.name ||
      media?.file_url ||
      media?.url ||
      media?.path ||
      media ||
      ""
  ).toLowerCase();
  if (
    declaredType.startsWith("image/") ||
    declaredType === "image" ||
    /\.(jpe?g|png|webp|gif|bmp|svg)$/i.test(fileName)
  ) {
    return "images";
  }
  if (
    declaredType.startsWith("video/") ||
    declaredType === "video" ||
    /\.(mp4|mov|webm|m4v|mkv|avi)$/i.test(fileName)
  ) {
    return "videos";
  }
  if (
    declaredType.startsWith("audio/") ||
    declaredType === "audio" ||
    /\.(mp3|wav|m4a|aac|ogg)$/i.test(fileName)
  ) {
    return "audio";
  }
  if (declaredType.includes("zip") || /\.(zip|rar|7z)$/i.test(fileName)) {
    return "zip";
  }
  return "files";
};

const DiaryDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [entry, setEntry] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeMediaTab, setActiveMediaTab] = useState("personal");

  useEffect(() => {
    let active = true;
    const fetchEntry = async () => {
      try {
        const response = await api.get(`/diary/${id}`);
        if (active) setEntry(response.data?.data || response.data);
      } catch (error) {
        if (!active) return;
        toast.error(error.response?.data?.message || "Failed to load diary details.");
        navigate("/admin/users/diary");
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchEntry();
    return () => {
      active = false;
    };
  }, [id, navigate]);

  const toggleFavorite = async () => {
    try {
      await api.patch(`/diary/${id}/favorite`);
      setEntry((prev) => (prev ? { ...prev, is_favorite: !prev.is_favorite } : prev));
      toast.success("Favorite updated.");
    } catch (error) {
      toast.error(error.response?.data?.message || "Unable to update favorite.");
    }
  };

  const handleDelete = async () => {
    if (!window.confirm("Delete this diary entry permanently?")) return;

    try {
      await api.delete(`/diary/${id}`);
      toast.success("Diary entry deleted.");
      navigate("/admin/users/diary");
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to delete diary entry.");
    }
  };

  const handleDownload = async (mediaUrl, fileName) => {
    try {
      const response = await api.get(getMediaUrl(mediaUrl), { responseType: "blob" });
      const downloadUrl = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
      toast.success("Download started.");
    } catch (error) {
      console.error("Diary attachment download failed:", error);
      toast.error(
        error.response?.status === 423
          ? "Unlock the app to download this attachment."
          : "Failed to download attachment."
      );
    }
  };

  const handleShare = async (text = entry?.title || "Diary Entry") => {
    const shareData = { title: entry?.title || "Diary Entry", text, url: window.location.href };

    if (navigator.share) {
      try {
        await navigator.share(shareData);
        return;
      } catch (error) {
        if (error.name === "AbortError") return;
        console.error("Diary entry sharing failed:", error);
      }
    }

    try {
      await navigator.clipboard.writeText(shareData.url);
      toast.success("Link copied to clipboard.");
    } catch (error) {
      console.error("Diary entry link copy failed:", error);
      toast.error("Unable to share or copy this link.");
    }
  };

  if (loading) {
    return (
      <main
        role="status"
        aria-label="Loading diary details"
        className="mx-auto max-w-[1400px] space-y-5 pb-12"
      >
        <div className="h-64 animate-pulse rounded-3xl bg-slate-200/80" />
        <div className="grid gap-5 lg:grid-cols-[248px_minmax(0,1fr)]">
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-80 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      </main>
    );
  }

  if (!entry) return null;

  const rawAttachments = [
    ...(Array.isArray(entry.images)
      ? entry.images.map((media) => ({ media, category: "images" }))
      : []),
    ...(Array.isArray(entry.videos)
      ? entry.videos.map((media) => ({ media, category: "videos" }))
      : []),
    ...(Array.isArray(entry.audio)
      ? entry.audio.map((media) => ({ media, category: "audio" }))
      : []),
    ...(Array.isArray(entry.attachments)
      ? entry.attachments.map((media) => ({ media }))
      : []),
    ...(Array.isArray(entry.media_files)
      ? entry.media_files.map((media) => ({ media }))
      : []),
    ...[
      ["image_path", "images"],
      ["video_path", "videos"],
      ["audio_path", "audio"],
      ["file_path", "files"],
    ]
      .filter(([field]) => entry[field])
      .map(([field, category]) => ({ media: entry[field], category })),
  ];

  const seenAttachmentUrls = new Set();
  const attachments = rawAttachments
    .map(({ media, category }, index) => {
      const url =
        typeof media === "string"
          ? media
          : media?.file_url || media?.url || media?.path || media?.src || "";
      if (!url || seenAttachmentUrls.has(url)) return null;
      seenAttachmentUrls.add(url);
      const fileName =
        media?.original_name ||
        media?.file_name ||
        media?.name ||
        getMediaFileName(url, `Attachment ${index + 1}`);
      return { media, category: getAttachmentCategory(media, category), url, fileName };
    })
    .filter(Boolean);

  const mediaTabs = [
    { id: "personal", label: "Overview", icon: FiBookOpen, items: [] },
    ...(attachments.length
      ? [
          { id: "all", label: "All Media", icon: FiFileText, items: attachments },
          ...["images", "videos", "audio", "zip", "files"]
            .map((category) => ({
              id: category,
              label: {
                images: "Images",
                videos: "Videos",
                audio: "Audio",
                zip: "ZIP Archives",
                files: "Files",
              }[category],
              icon: {
                images: FiImage,
                videos: FiVideo,
                audio: FiMusic,
                zip: FiFileText,
                files: FiFileText,
              }[category],
              items: attachments.filter((item) => item.category === category),
            }))
            .filter((tab) => tab.items.length),
        ]
      : []),
  ];

  const activeTab = mediaTabs.find((tab) => tab.id === activeMediaTab) || mediaTabs[0];
  const firstImage = Array.isArray(entry.images) ? entry.images[0] : null;
  const coverImage =
    typeof firstImage === "string"
      ? firstImage
      : firstImage?.file_url ||
        firstImage?.url ||
        firstImage?.path ||
        firstImage?.src ||
        entry.image_path;
  const coverImageUrl = coverImage ? getMediaUrl(coverImage) : "";
  const categoryLabel = entry.category_name || "General";
  const categoryHasEmoji = /^\p{Extended_Pictographic}/u.test(String(categoryLabel).trim());
  const isPublished = String(entry.status || "published").toLowerCase() === "published";
  const entryTags = Array.isArray(entry.tags) ? entry.tags : [];
  const plainExcerpt = stripHtml(entry.content);
  const previewItems = attachments.slice(0, 4);

  return (
    <main className="mx-auto max-w-[1400px] space-y-6 pb-16">
      {/* Editorial Split Showcase Hero */}
      <header
        className={`relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_20px_50px_-24px_rgba(10,38,27,0.3)] ${
          coverImageUrl ? "grid grid-cols-1 lg:grid-cols-[1.08fr_0.92fr]" : ""
        }`}
      >
        {/* Left: Emerald Identity Panel */}
        <div className="relative isolate flex flex-col justify-between overflow-hidden bg-sidebar p-6 text-white sm:p-8 lg:p-9">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 opacity-[0.055]"
            style={{
              backgroundImage:
                "radial-gradient(rgba(253,230,138,0.9) 1px, transparent 1px)",
              backgroundSize: "22px 22px",
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-20 -top-20 -z-10 h-60 w-60 rounded-full bg-sidebar-gold/18 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-20 right-0 -z-10 h-56 w-56 rounded-full bg-emerald-500/18 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sidebar-gold-light/60 to-transparent"
          />

          {/* Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => navigate("/admin/users/diary")}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-white/18 bg-white/[0.08] px-3.5 text-xs font-semibold text-white/95 backdrop-blur-md transition hover:border-sidebar-gold-light/50 hover:bg-white/[0.15]"
            >
              <FiArrowLeft size={13} aria-hidden="true" />
              All Diary Entries
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {(entry.is_private || entry.is_locked) && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.08] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-sidebar-gold-cream backdrop-blur-sm">
                  <FiLock size={10} aria-hidden="true" className="text-sidebar-gold-soft" />
                  {entry.is_locked ? "Locked" : "Private"}
                </span>
              )}
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] backdrop-blur-sm ${
                  isPublished
                    ? "border-emerald-300/35 bg-emerald-400/15 text-emerald-100"
                    : "border-amber-300/35 bg-amber-400/15 text-amber-100"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${
                    isPublished
                      ? "bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.9)]"
                      : "bg-amber-300"
                  }`}
                />
                {entry.status || "published"}
              </span>
            </div>
          </div>

          {/* Center Identity */}
          <div className="my-7 min-w-0 lg:my-8">
            <div className="mb-3.5 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sidebar-gold-light/30 bg-sidebar-gold/12 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-sidebar-gold-cream backdrop-blur-sm">
                {!categoryHasEmoji && (
                  <FiTag size={11} aria-hidden="true" className="text-sidebar-gold-soft" />
                )}
                {categoryLabel}
              </span>
              {entry.mood && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.08] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-white/90 backdrop-blur-sm">
                  {entry.mood}
                </span>
              )}
              {entry.is_favorite && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-300/35 bg-rose-400/20 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-rose-100 backdrop-blur-sm">
                  <FiHeart size={10} className="fill-current" aria-hidden="true" />
                  Favorite
                </span>
              )}
            </div>

            <h1 className="break-words text-3xl font-extrabold leading-[1.12] tracking-tight text-white sm:text-4xl">
              {entry.title}
            </h1>

            {plainExcerpt && (
              <p className="mt-3 line-clamp-2 max-w-xl text-sm leading-relaxed text-white/75">
                {plainExcerpt}
              </p>
            )}

            <div className="mt-5 flex flex-wrap items-center gap-2 text-xs font-medium text-white/85 tabular-nums">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.06] px-2.5 py-1.5">
                <FiCalendar size={13} className="text-sidebar-gold-soft" aria-hidden="true" />
                {formatDate(entry.entry_date)}
              </span>
              {entry.entry_time && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.06] px-2.5 py-1.5">
                  <FiClock size={13} className="text-sidebar-gold-soft" aria-hidden="true" />
                  {String(entry.entry_time).slice(0, 5)}
                </span>
              )}
              {entry.location && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.06] px-2.5 py-1.5">
                  <FiMapPin size={13} className="text-sidebar-gold-soft" aria-hidden="true" />
                  {entry.location}
                </span>
              )}
              {attachments.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveMediaTab("all")}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-sidebar-gold-light/25 bg-sidebar-gold/12 px-2.5 py-1.5 text-sidebar-gold-cream transition hover:bg-sidebar-gold/22"
                >
                  <FiImage size={13} className="text-sidebar-gold-soft" aria-hidden="true" />
                  {attachments.length} {attachments.length === 1 ? "media" : "media items"}
                </button>
              )}
            </div>
          </div>

          {/* Bottom Actions */}
          <div className="flex flex-wrap items-center gap-2.5 border-t border-white/12 pt-5">
            <button
              type="button"
              onClick={() => navigate(`/admin/users/diary?edit=${entry.id}`, { replace: true })}
              className="inline-flex h-10 cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-sidebar-gold-soft via-sidebar-gold-light to-sidebar-gold px-5 text-xs font-bold text-sidebar shadow-lg shadow-black/25 transition hover:brightness-105 active:scale-[0.98]"
            >
              <FiEdit2 size={14} aria-hidden="true" />
              Edit Entry
            </button>

            <button
              type="button"
              onClick={() => handleShare(plainExcerpt || entry.title)}
              className="inline-flex h-10 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/18 bg-white/[0.08] px-3.5 text-xs font-semibold text-white backdrop-blur-md transition hover:border-sidebar-gold-light/45 hover:bg-white/[0.15]"
            >
              <FiShare2 size={13} aria-hidden="true" />
              Share
            </button>

            <button
              type="button"
              onClick={toggleFavorite}
              aria-label={entry.is_favorite ? "Remove from favorites" : "Add to favorites"}
              className={`inline-flex h-10 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border px-3.5 text-xs font-semibold backdrop-blur-md transition ${
                entry.is_favorite
                  ? "border-rose-300/45 bg-rose-500/25 text-rose-100 hover:bg-rose-500/35"
                  : "border-white/18 bg-white/[0.08] text-white hover:border-rose-300/45 hover:bg-rose-500/20"
              }`}
            >
              <FiHeart
                size={13}
                aria-hidden="true"
                className={entry.is_favorite ? "fill-current" : ""}
              />
              {entry.is_favorite ? "Favorited" : "Favorite"}
            </button>

            <button
              type="button"
              onClick={handleDelete}
              aria-label="Delete diary entry"
              title="Delete diary entry"
              className="inline-flex h-10 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-rose-300/30 bg-rose-500/15 px-3.5 text-xs font-semibold text-rose-100 backdrop-blur-md transition hover:border-rose-300/60 hover:bg-rose-500/30 sm:ml-auto"
            >
              <FiTrash2 size={13} aria-hidden="true" />
              Delete
            </button>
          </div>
        </div>

        {/* Right: Ambient Blurred + Uncropped Cover Photo */}
        {coverImageUrl && (
          <div className="relative flex min-h-[260px] items-center justify-center overflow-hidden bg-slate-950 sm:min-h-[320px] lg:min-h-[350px]">
            <a
              href={coverImageUrl}
              target="_blank"
              rel="noreferrer"
              title="Open full image"
              className="group relative flex h-full w-full items-center justify-center p-5 sm:p-6"
            >
              <img
                aria-hidden="true"
                src={coverImageUrl}
                alt=""
                crossOrigin="use-credentials"
                className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-2xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/60 via-slate-950/15 to-slate-950/30"
              />
              <img
                src={coverImageUrl}
                alt={entry.title}
                crossOrigin="use-credentials"
                className="relative z-10 max-h-[340px] w-full rounded-2xl object-contain shadow-[0_24px_50px_-12px_rgba(0,0,0,0.65)] ring-1 ring-white/15 transition-transform duration-300 group-hover:scale-[1.02]"
              />
              <span className="absolute bottom-4 right-4 z-20 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-sidebar/80 px-3 py-1.5 text-[11px] font-bold text-white shadow-lg backdrop-blur-md transition group-hover:bg-sidebar">
                <FiEye size={12} aria-hidden="true" />
                Open Full
              </span>
            </a>
          </div>
        )}
      </header>

      {/* Main Content Split */}
      <section className="grid items-start gap-5 lg:grid-cols-[248px_minmax(0,1fr)]">
        {/* Sticky Sidebar Tabs */}
        <aside className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-[0_2px_12px_-4px_rgba(10,38,27,0.06)] lg:sticky lg:top-[88px]">
          <p className="px-3 pb-3 pt-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">
            Diary &amp; Media
          </p>
          <nav
            role="tablist"
            aria-orientation="vertical"
            aria-label="Diary detail categories"
            className="flex gap-1.5 overflow-x-auto border-t border-slate-100 pt-2.5 lg:flex-col lg:overflow-visible"
          >
            {mediaTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = tab.id === activeTab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveMediaTab(tab.id)}
                  className={`inline-flex min-w-max cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition-all duration-200 lg:w-full ${
                    isActive
                      ? "bg-sidebar text-sidebar-gold-cream shadow-sm"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                      isActive
                        ? "bg-sidebar-gold/20 text-sidebar-gold-soft"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    <Icon size={15} aria-hidden="true" />
                  </span>
                  <span className="flex-1">{tab.label}</span>
                  {tab.id !== "personal" && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                        isActive
                          ? "bg-sidebar-gold/20 text-sidebar-gold-cream"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {tab.items.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Active Panel */}
        <div role="tabpanel" aria-label={activeTab.label} className="min-w-0 space-y-5">
          {activeTab.id === "personal" ? (
            <>
              {/* Quick Highlights */}
              <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
                {[
                  {
                    label: "Entry Date",
                    value: formatDate(entry.entry_date),
                    icon: FiCalendar,
                    iconClass: "bg-emerald-50 text-sidebar ring-1 ring-emerald-200/70",
                  },
                  {
                    label: "Time",
                    value: entry.entry_time ? String(entry.entry_time).slice(0, 5) : "Not set",
                    icon: FiClock,
                    iconClass: "bg-sky-50 text-sky-700 ring-1 ring-sky-200/70",
                  },
                  {
                    label: "Location",
                    value: entry.location || "Not set",
                    icon: FiMapPin,
                    iconClass: "bg-amber-50 text-amber-700 ring-1 ring-amber-200/70",
                  },
                ].map(({ label, value, icon: Icon, iconClass }) => (
                  <div
                    key={label}
                    className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_2px_10px_-4px_rgba(10,38,27,0.06)]"
                  >
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconClass}`}
                    >
                      <Icon size={17} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                        {label}
                      </p>
                      <p className="mt-0.5 truncate text-sm font-bold text-slate-900 tabular-nums">
                        {value}
                      </p>
                    </div>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() => attachments.length > 0 && setActiveMediaTab("all")}
                  disabled={attachments.length === 0}
                  className={`flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-[0_2px_10px_-4px_rgba(10,38,27,0.06)] transition ${
                    attachments.length > 0
                      ? "cursor-pointer hover:border-sidebar-gold/50 hover:bg-emerald-50/30"
                      : "cursor-default"
                  }`}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sidebar text-sidebar-gold-soft shadow-xs">
                    <FiImage size={17} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                      Attachments
                    </p>
                    <p className="mt-0.5 truncate text-sm font-bold text-slate-900 tabular-nums">
                      {attachments.length} {attachments.length === 1 ? "file" : "files"}
                    </p>
                  </div>
                </button>
              </div>

              {/* Entry Content + Sidebar Cards */}
              <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[1.65fr_0.95fr]">
                <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_12px_-4px_rgba(10,38,27,0.06)]">
                  <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sidebar text-sidebar-gold-soft shadow-xs">
                      <FiBookOpen size={17} aria-hidden="true" />
                    </span>
                    <div>
                      <h2 className="text-sm font-black uppercase tracking-[0.14em] text-slate-900">
                        Diary Entry
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Written thoughts and reflections
                      </p>
                    </div>
                  </div>
                  <div className="p-5 sm:p-6">
                    {entry.content ? (
                      <div
                        className="prose max-w-none text-sm leading-7 text-slate-700"
                        dangerouslySetInnerHTML={{ __html: entry.content }}
                      />
                    ) : (
                      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-10 text-center">
                        <p className="text-xs font-semibold text-slate-400">
                          No content provided for this diary entry.
                        </p>
                      </div>
                    )}
                  </div>
                </section>

                <div className="space-y-5">
                  {/* Tags */}
                  <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_12px_-4px_rgba(10,38,27,0.06)]">
                    <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 ring-1 ring-amber-200/80">
                        <FiTag size={16} aria-hidden="true" />
                      </span>
                      <h3 className="text-xs font-black uppercase tracking-[0.16em] text-slate-900">
                        Tags
                      </h3>
                    </div>
                    <div className="p-5">
                      {entryTags.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {entryTags.map((tag, index) => (
                            <span
                              key={`${tag}-${index}`}
                              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-sidebar ring-1 ring-emerald-200/80"
                            >
                              <FiTag size={11} aria-hidden="true" />
                              {tag}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs font-medium text-slate-400">No tags added.</p>
                      )}
                    </div>
                  </section>

                  {/* Privacy & Metadata */}
                  <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_12px_-4px_rgba(10,38,27,0.06)]">
                    <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 ring-1 ring-teal-200/80">
                        <FiLock size={16} aria-hidden="true" />
                      </span>
                      <h3 className="text-xs font-black uppercase tracking-[0.16em] text-slate-900">
                        Details &amp; Privacy
                      </h3>
                    </div>
                    <dl className="divide-y divide-slate-100 px-5 py-1 text-xs">
                      <div className="flex items-center justify-between py-3">
                        <dt className="font-semibold text-slate-500">Private</dt>
                        <dd>
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${
                              entry.is_private
                                ? "bg-amber-50 text-amber-800 ring-amber-200/80"
                                : "bg-slate-100 text-slate-600 ring-slate-200/80"
                            }`}
                          >
                            {entry.is_private ? "Yes" : "No"}
                          </span>
                        </dd>
                      </div>
                      <div className="flex items-center justify-between py-3">
                        <dt className="font-semibold text-slate-500">Locked</dt>
                        <dd>
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${
                              entry.is_locked
                                ? "bg-rose-50 text-rose-700 ring-rose-200/80"
                                : "bg-slate-100 text-slate-600 ring-slate-200/80"
                            }`}
                          >
                            {entry.is_locked ? "Yes" : "No"}
                          </span>
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-3 py-3">
                        <dt className="font-semibold text-slate-500">Favorite</dt>
                        <dd className="font-bold text-slate-800">
                          {entry.is_favorite ? "Yes" : "No"}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-3 py-3">
                        <dt className="shrink-0 font-semibold text-slate-500">Created</dt>
                        <dd className="text-right font-semibold text-slate-700 tabular-nums">
                          {formatDateTime(entry.created_at)}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-3 py-3">
                        <dt className="shrink-0 font-semibold text-slate-500">Updated</dt>
                        <dd className="text-right font-semibold text-slate-700 tabular-nums">
                          {formatDateTime(entry.updated_at)}
                        </dd>
                      </div>
                    </dl>
                  </section>
                </div>
              </div>

              {/* Inline Media Preview Strip */}
              {previewItems.length > 0 && (
                <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_12px_-4px_rgba(10,38,27,0.06)]">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sidebar text-sidebar-gold-soft shadow-xs">
                        <FiImage size={17} aria-hidden="true" />
                      </span>
                      <div>
                        <h2 className="text-sm font-black uppercase tracking-[0.14em] text-slate-900">
                          Media Preview
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                          Showing {previewItems.length} of {attachments.length}{" "}
                          {attachments.length === 1 ? "attachment" : "attachments"}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveMediaTab("all")}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-sidebar transition hover:border-sidebar-gold/50 hover:bg-emerald-50/50"
                    >
                      View All {attachments.length}
                      <FiArrowRight size={12} aria-hidden="true" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3.5 bg-slate-50/60 p-5 sm:grid-cols-4">
                    {previewItems.map(({ url, fileName, category }, idx) => {
                      const resolvedUrl = getMediaUrl(url);
                      const isImg = category === "images";
                      const isVid = category === "videos";
                      const isAud = category === "audio";
                      return (
                        <button
                          key={`${url}-${idx}`}
                          type="button"
                          onClick={() => setActiveMediaTab("all")}
                          title={fileName}
                          className="group relative aspect-[4/3] cursor-pointer overflow-hidden rounded-xl border border-slate-200/80 bg-slate-900 shadow-xs transition hover:-translate-y-0.5 hover:border-sidebar-gold/50 hover:shadow-md"
                        >
                          {isImg ? (
                            <img
                              src={resolvedUrl}
                              alt={fileName}
                              crossOrigin="use-credentials"
                              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                          ) : isVid ? (
                            <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-slate-900 text-white">
                              <FiVideo size={22} className="text-sidebar-gold-soft" />
                              <span className="text-[10px] font-bold uppercase tracking-wider text-white/75">
                                Video
                              </span>
                            </div>
                          ) : isAud ? (
                            <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-sidebar text-white">
                              <FiMusic size={22} className="text-sidebar-gold-soft" />
                              <span className="text-[10px] font-bold uppercase tracking-wider text-white/75">
                                Audio
                              </span>
                            </div>
                          ) : (
                            <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-sidebar text-white">
                              <FiFileText size={22} className="text-sidebar-gold-soft" />
                              <span className="text-[10px] font-bold uppercase tracking-wider text-white/75">
                                File
                              </span>
                            </div>
                          )}
                          {idx === previewItems.length - 1 &&
                            attachments.length > previewItems.length && (
                              <span className="absolute inset-0 flex items-center justify-center bg-sidebar/70 text-lg font-extrabold text-sidebar-gold-cream backdrop-blur-[2px] tabular-nums">
                                +{attachments.length - previewItems.length}
                              </span>
                            )}
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}
            </>
          ) : activeTab.items.length > 0 ? (
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_12px_-4px_rgba(10,38,27,0.06)]">
              <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sidebar text-sidebar-gold-soft shadow-xs">
                  <activeTab.icon size={17} aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-black uppercase tracking-[0.14em] text-slate-900">
                    {activeTab.label}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                    {activeTab.items.length}{" "}
                    {activeTab.items.length === 1 ? "attachment" : "attachments"}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 bg-slate-50/60 p-5 sm:grid-cols-2 xl:grid-cols-3">
                {activeTab.items.map(({ url: mediaUrl, fileName, category }, index) => {
                  const url = getMediaUrl(mediaUrl);
                  const isImage = category === "images";
                  const isVideo = category === "videos";
                  const isAudio = category === "audio";

                  return (
                    <article
                      key={`${mediaUrl}-${index}`}
                      className="group overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_-4px_rgba(10,38,27,0.08)] transition-all hover:-translate-y-0.5 hover:border-sidebar-gold/45 hover:shadow-[0_14px_28px_-14px_rgba(10,38,27,0.2)]"
                    >
                      <div
                        className={
                          isAudio
                            ? "flex h-[210px] flex-col items-center justify-center gap-4 bg-sidebar p-5"
                            : isImage || isVideo
                              ? "flex h-[210px] items-center justify-center overflow-hidden bg-slate-950"
                              : "flex h-[210px] items-center justify-center bg-gradient-to-br from-sidebar via-[#0F3A29] to-[#1A5840] p-5"
                        }
                      >
                        {isImage ? (
                          <img
                            src={url}
                            alt={fileName}
                            crossOrigin="use-credentials"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        ) : isVideo ? (
                          <video
                            src={url}
                            crossOrigin="use-credentials"
                            controls
                            className="h-full w-full object-contain"
                          />
                        ) : isAudio ? (
                          <>
                            <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-sidebar-gold-light/30 bg-sidebar-gold/15 text-sidebar-gold-soft">
                              <FiMusic size={22} aria-hidden="true" />
                            </span>
                            <audio
                              src={url}
                              crossOrigin="use-credentials"
                              controls
                              className="w-full"
                            />
                          </>
                        ) : (
                          <div className="flex flex-col items-center gap-3 text-center text-white">
                            <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-sidebar-gold-light/25 bg-sidebar-gold/15 text-sidebar-gold-soft">
                              <FiFileText size={26} aria-hidden="true" />
                            </span>
                            <span className="text-xs font-bold uppercase tracking-[0.14em] text-sidebar-gold-cream">
                              {category === "zip" ? "ZIP Archive" : "File Attachment"}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2.5 px-3.5 py-3">
                        <span
                          className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-700"
                          title={fileName}
                        >
                          {fileName}
                        </span>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <a
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`Open ${fileName}`}
                            title="Open"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-600 transition hover:border-sidebar/30 hover:bg-emerald-50/70 hover:text-sidebar"
                          >
                            <FiEye size={14} aria-hidden="true" />
                          </a>
                          <button
                            type="button"
                            onClick={() => handleDownload(mediaUrl, fileName)}
                            aria-label={`Download ${fileName}`}
                            title="Download"
                            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-600 transition hover:border-sidebar-gold/50 hover:bg-amber-50/70 hover:text-amber-700"
                          >
                            <FiDownload size={14} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleShare(`${entry.title} - ${fileName}`)}
                            aria-label={`Share ${fileName}`}
                            title="Share diary entry"
                            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-600 transition hover:border-teal-300 hover:bg-teal-50/70 hover:text-teal-700"
                          >
                            <FiShare2 size={14} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm font-medium text-slate-500">
              No media or attachments have been added.
            </div>
          )}
        </div>
      </section>
    </main>
  );
};

export default DiaryDetails;
