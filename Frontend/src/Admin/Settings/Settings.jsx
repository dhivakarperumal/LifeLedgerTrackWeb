import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  Bell,
  Building2,
  CalendarDays,
  CircleAlert,
  CreditCard,
  FileText,
  Hash,
  LoaderCircle,
  Mail,
  MapPin,
  Percent,
  Phone,
  Printer,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Tag,
  Truck,
  UserRound,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { Link } from "react-router-dom";
import { useAuth } from "../../PrivateRouter/AuthContext";
import api from "../../api";
import { resolveMediaUrl } from "../../utils/media";

const EMPTY_PREFERENCES = { email: true, orders: true };

function formatRole(value) {
  const role = String(value || "admin").toLowerCase().replace(/[\s_-]/g, "");
  if (role === "superadmin") return "Super Admin";
  if (role === "admin") return "Branch Admin";
  return role.replace(/^\w/, (letter) => letter.toUpperCase());
}

function formatDate(value) {
  if (!value) return "Not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not available"
    : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export default function Settings() {
  const { user } = useAuth();
  const [account, setAccount] = useState(null);
  const [branch, setBranch] = useState(null);
  const [plan, setPlan] = useState(null);
  const [receiptSettings, setReceiptSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [savingPreference, setSavingPreference] = useState("");

  const fetchSettingsData = useCallback(async (signal) => {
    const config = signal ? { signal } : undefined;
    const [profileRes, dashboardRes, receiptRes] = await Promise.all([
      api.get("/users/me", config),
      api.get("/admin/dashboard", config).catch((err) => {
        if (signal?.aborted) throw err;
        return null;
      }),
      api.get("/receipt-settings", config).catch((err) => {
        if (signal?.aborted) throw err;
        return null;
      }),
    ]);

    const userData = profileRes.data?.user || profileRes.data;
    if (!userData?.user_id && !userData?.id) {
      throw new Error("Account details could not be loaded.");
    }

    return {
      account: {
        ...userData,
        notification_preferences: {
          ...EMPTY_PREFERENCES,
          ...(userData.notification_preferences || {}),
        },
      },
      branch: dashboardRes?.data?.data?.branch || null,
      plan: dashboardRes?.data?.data?.plan || null,
      receiptSettings: receiptRes?.data || null,
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchSettingsData(controller.signal)
      .then((result) => {
        setAccount(result.account);
        setBranch(result.branch);
        setPlan(result.plan);
        setReceiptSettings(result.receiptSettings);
        setLoadError("");
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        console.error("Failed to load admin settings:", error);
        setLoadError(error.response?.data?.message || "Unable to load admin settings.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [fetchSettingsData]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setLoadError("");
    try {
      const result = await fetchSettingsData();
      setAccount(result.account);
      setBranch(result.branch);
      setPlan(result.plan);
      setReceiptSettings(result.receiptSettings);
      toast.success("Settings synced.");
    } catch (error) {
      console.error("Failed to refresh admin settings:", error);
      const message = error.response?.data?.message || "Unable to refresh admin settings.";
      setLoadError(message);
      toast.error(message);
    } finally {
      setRefreshing(false);
      setLoading(false);
    }
  };

  const togglePreference = async (key) => {
    if (!account || savingPreference) return;
    const previous = account.notification_preferences || EMPTY_PREFERENCES;
    const next = { ...previous, [key]: !previous[key] };
    setAccount((current) => ({ ...current, notification_preferences: next }));
    setSavingPreference(key);
    try {
      const { data } = await api.put("/users/me/notifications", next);
      setAccount((current) => ({
        ...current,
        notification_preferences: {
          ...EMPTY_PREFERENCES,
          ...(data?.user?.notification_preferences || next),
        },
      }));
      toast.success("Notification preference saved.");
    } catch (error) {
      setAccount((current) => ({ ...current, notification_preferences: previous }));
      toast.error(error.response?.data?.message || "Unable to update notification preference.");
    } finally {
      setSavingPreference("");
    }
  };

  const activeUser = account || user || {};
  const displayName = activeUser.name || activeUser.username || "Branch Admin";
  const roleLabel = formatRole(activeUser.role);
  const statusLabel = activeUser.status || "active";
  const preferences = account?.notification_preferences || EMPTY_PREFERENCES;
  const enabledAlertsCount = Number(Boolean(preferences.email)) + Number(Boolean(preferences.orders));
  const avatarUrl = resolveMediaUrl(activeUser.profile_image);
  const initials = displayName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "AD";

  const liveAddress = [
    receiptSettings?.address || branch?.address,
    receiptSettings?.shopLocation?.city || branch?.city,
    receiptSettings?.shopLocation?.state || branch?.state,
    receiptSettings?.shopLocation?.pincode || branch?.pincode,
  ]
    .filter(Boolean)
    .join(", ");

  const settingsModules = [
    {
      title: "App Lock & Security",
      description: "Configure PIN, pattern, password, biometric login, and automatic app locking.",
      badge: "Security",
      actionLabel: "Manage security",
      to: "/admin/security",
      icon: ShieldCheck,
      tone: "superadmin-metric-forest",
      hoverClass: "superadmin-metric-card-forest",
    },
    {
      title: "Code Generation",
      description: "Customize hospital prefixes, record type codes, separators, and sequence digit lengths.",
      badge: "System",
      actionLabel: "Configure codes",
      to: "/admin/code-settings",
      icon: Hash,
      tone: "superadmin-metric-indigo",
      hoverClass: "superadmin-metric-card-indigo",
    },
    {
      title: "Profile & Security",
      description: "Update your name, contact details, profile photo, and branch administrator password.",
      badge: "Account",
      actionLabel: "Open profile",
      to: "/admin/settings/profile",
      icon: UserRound,
      tone: "superadmin-metric-forest",
      hoverClass: "superadmin-metric-card-forest",
    },
  ];

  if (loading) {
    return (
      <div className="space-y-5 pb-8" aria-label="Loading settings" role="status">
        <div className="superadmin-skeleton h-44 animate-pulse rounded-3xl" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((item) => (
            <div key={item} className="superadmin-skeleton h-28 animate-pulse rounded-2xl" />
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((item) => (
            <div key={item} className="superadmin-skeleton h-44 animate-pulse rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      <section className="superadmin-dashboard-hero relative overflow-hidden rounded-3xl border px-6 py-7 text-white sm:px-8">
        <img
          src="/images/Welcome%20Banner.png"
          alt="Q Techx Hospital settings banner"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right"
        />
        <div aria-hidden="true" className="superadmin-hero-overlay-x pointer-events-none absolute inset-0" />
        <div aria-hidden="true" className="superadmin-hero-overlay-y pointer-events-none absolute inset-0" />

        <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-[#27D7C7] via-[#00A99D] to-[#087EBD] text-xl font-black text-white shadow-lg ring-4 ring-white/20">
              {avatarUrl ? (
                <img src={avatarUrl} alt={displayName} className="h-full w-full object-cover" />
              ) : (
                initials
              )}
            </div>
            <div className="min-w-0">
              <p className="superadmin-dashboard-accent inline-flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.2em]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#5FE3D4]" />
                Q Techx Hospital · {roleLabel}
              </p>
              <h1 className="superadmin-dashboard-hero-title mt-1 truncate text-2xl font-black tracking-tight sm:text-3xl">
                Admin <span>Settings</span>
              </h1>
              <p className="superadmin-hero-subtitle mt-1 max-w-xl text-xs leading-5 sm:text-sm">
                Manage location, service rates, billing methods, receipts, GST, ID prefixes, promotions, and account security from one workspace.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={refreshing}
            onClick={() => void handleRefresh()}
            className="superadmin-hero-secondary-button inline-flex cursor-pointer items-center justify-center gap-2 self-start rounded-xl border px-4 py-2.5 text-xs font-extrabold backdrop-blur-md transition active:scale-95 disabled:opacity-60 sm:self-auto"
          >
            <RefreshCw className={`h-4 w-4 text-[#5FE3D4] ${refreshing ? "animate-spin" : ""}`} />
            {refreshing ? "Syncing..." : "Refresh"}
          </button>
        </div>
      </section>

      {loadError && (
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800 sm:flex-row sm:items-center"
        >
          <span className="flex items-center gap-2.5 font-semibold">
            <CircleAlert className="h-5 w-5 shrink-0 text-[var(--color-danger)]" />
            {loadError}
          </span>
          <button
            type="button"
            onClick={() => void handleRefresh()}
            className="superadmin-profile-primary-btn shrink-0 cursor-pointer rounded-xl px-4 py-2 text-xs font-bold"
          >
            Try again
          </button>
        </div>
      )}

      <section aria-label="Settings summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article className="superadmin-dashboard-card superadmin-metric-card-forest rounded-2xl border p-4">
          <div className="flex items-center gap-3.5">
            <span className="superadmin-metric-forest flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
              <ShieldCheck size={20} />
            </span>
            <div className="min-w-0">
              <p className="superadmin-text-subtle text-[10px] font-extrabold uppercase tracking-[0.12em]">Account Status</p>
              <p className="superadmin-heading mt-1 truncate text-lg font-black capitalize">{statusLabel}</p>
            </div>
          </div>
        </article>
        <article className="superadmin-dashboard-card superadmin-metric-card-slate rounded-2xl border p-4">
          <div className="flex items-center gap-3.5">
            <span className="superadmin-metric-slate flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
              <Building2 size={20} />
            </span>
            <div className="min-w-0">
              <p className="superadmin-text-subtle text-[10px] font-extrabold uppercase tracking-[0.12em]">Branch Code</p>
              <p className="superadmin-heading mt-1 truncate font-mono text-lg font-black">{branch?.code || "Pending"}</p>
            </div>
          </div>
        </article>
        <article className="superadmin-dashboard-card superadmin-metric-card-blue rounded-2xl border p-4">
          <div className="flex items-center gap-3.5">
            <span className="superadmin-metric-blue flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
              <Bell size={20} />
            </span>
            <div className="min-w-0">
              <p className="superadmin-text-subtle text-[10px] font-extrabold uppercase tracking-[0.12em]">Active Alerts</p>
              <p className="superadmin-heading mt-1 truncate text-lg font-black">{enabledAlertsCount} of 2</p>
            </div>
          </div>
        </article>
        <article className="superadmin-dashboard-card superadmin-metric-card-burgundy rounded-2xl border p-4">
          <div className="flex items-center gap-3.5">
            <span className="superadmin-metric-burgundy flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
              <FileText size={20} />
            </span>
            <div className="min-w-0">
              <p className="superadmin-text-subtle text-[10px] font-extrabold uppercase tracking-[0.12em]">Active Plan</p>
              <p className="superadmin-heading mt-1 truncate text-lg font-black">{plan?.name || "Unassigned"}</p>
            </div>
          </div>
        </article>
      </section>

      <section aria-label="Settings modules" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {settingsModules.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.title}
              to={item.to}
              className={`superadmin-dashboard-card ${item.hoverClass} group flex flex-col justify-between rounded-2xl border p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <span className={`flex h-11 w-11 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105 ${item.tone}`}>
                    <Icon size={20} />
                  </span>
                  <span className="superadmin-dashboard-badge-primary rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                    {item.badge}
                  </span>
                </div>
                <h2 className="superadmin-heading mt-4 text-base font-extrabold tracking-tight">
                  {item.title}
                </h2>
                <p className="superadmin-text-muted mt-1.5 line-clamp-2 text-xs leading-5">
                  {item.description}
                </p>
              </div>
              <div className="superadmin-divider superadmin-header-accent-text mt-5 flex items-center justify-between border-t pt-3.5 text-xs font-extrabold uppercase tracking-wider">
                <span>{item.actionLabel}</span>
                <ArrowRight size={15} className="transition-transform duration-200 group-hover:translate-x-1" />
              </div>
            </Link>
          );
        })}
      </section>

      <section className="grid gap-5 lg:grid-cols-12">
        <div className="superadmin-dashboard-panel rounded-3xl border p-5 lg:col-span-6">
          <div className="mb-4 flex items-center gap-3 border-b border-[var(--color-border)]/70 pb-3.5">
            <span className="superadmin-metric-forest flex h-10 w-10 items-center justify-center rounded-xl">
              <Bell size={18} />
            </span>
            <div>
              <h3 className="superadmin-heading text-base font-black tracking-tight">Notification Preferences</h3>
              <p className="superadmin-text-muted text-xs">Choose which updates are enabled for your account</p>
            </div>
          </div>

          <div className="space-y-3">
            {[
              {
                key: "email",
                title: "Email Alerts",
                description: "Receive subscription reminders, approvals, and account security emails.",
              },
              {
                key: "orders",
                title: "Operational Alerts",
                description: "Get notified about hospital branch status updates and billing changes.",
              },
            ].map((pref) => {
              const enabled = Boolean(preferences[pref.key]);
              const isSaving = savingPreference === pref.key;
              return (
                <div
                  key={pref.key}
                  className="flex items-center justify-between gap-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-background)] p-4"
                >
                  <div className="min-w-0">
                    <p className="superadmin-heading text-sm font-bold">{pref.title}</p>
                    <p className="superadmin-text-muted mt-0.5 text-xs leading-5">{pref.description}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    aria-label={`Toggle ${pref.title}`}
                    disabled={Boolean(savingPreference)}
                    onClick={() => void togglePreference(pref.key)}
                    className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-60 ${
                      enabled ? "bg-[var(--color-primary)]" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`inline-flex h-5 w-5 transform items-center justify-center rounded-full bg-white shadow transition-transform ${
                        enabled ? "translate-x-6" : "translate-x-1"
                      }`}
                    >
                      {isSaving && <LoaderCircle size={12} className="animate-spin text-[var(--color-primary)]" />}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="superadmin-dashboard-panel rounded-3xl border p-5 lg:col-span-6">
          <div className="mb-4 flex items-center gap-3 border-b border-[var(--color-border)]/70 pb-3.5">
            <span className="superadmin-metric-slate flex h-10 w-10 items-center justify-center rounded-xl">
              <Building2 size={18} />
            </span>
            <div>
              <h3 className="superadmin-heading text-base font-black tracking-tight">Hospital &amp; Account Details</h3>
              <p className="superadmin-text-muted text-xs">{branch?.name || receiptSettings?.businessName || displayName}</p>
            </div>
          </div>

          <dl className="grid gap-3 text-xs sm:grid-cols-2">
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-3.5">
              <dt className="superadmin-text-subtle flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider">
                <Mail size={12} /> Email
              </dt>
              <dd className="superadmin-heading mt-1 truncate font-bold">{activeUser.email || "—"}</dd>
            </div>
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-3.5">
              <dt className="superadmin-text-subtle flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider">
                <Phone size={12} /> Mobile
              </dt>
              <dd className="superadmin-heading mt-1 font-bold">{activeUser.phone || branch?.mobile || receiptSettings?.phone || "—"}</dd>
            </div>
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-3.5">
              <dt className="superadmin-text-subtle flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider">
                <CalendarDays size={12} /> Joined
              </dt>
              <dd className="superadmin-heading mt-1 font-bold">{formatDate(activeUser.created_at)}</dd>
            </div>
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-3.5">
              <dt className="superadmin-text-subtle flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider">
                <Building2 size={12} /> Branch Status
              </dt>
              <dd className="superadmin-heading mt-1 font-bold capitalize">{branch?.status || "Not linked"}</dd>
            </div>
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-3.5 sm:col-span-2">
              <dt className="superadmin-text-subtle flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider">
                <MapPin size={12} /> Branch Address
              </dt>
              <dd className="superadmin-heading mt-1 font-bold leading-5">
                {liveAddress || activeUser.address || "—"}
              </dd>
            </div>
          </dl>
        </div>
      </section>
    </div>
  );
}
