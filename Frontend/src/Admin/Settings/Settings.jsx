import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  Bell,
  CalendarDays,
  CircleAlert,
  Hash,
  LoaderCircle,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserRound,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { Link } from "react-router-dom";
import { useAuth } from "../../PrivateRouter/AuthContext";
import { resolveMediaUrl } from "../../utils/media";

const EMPTY_PREFERENCES = { email: true, orders: true };

function formatRole(value) {
  const role = String(value || "admin").toLowerCase().replace(/[\s_-]/g, "");
  if (role === "superadmin") return "Super Admin";
  if (role === "admin") return "Admin";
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

  const fetchSettingsData = useCallback(async () => {
    return {
      account: {
        ...(user || {}),
        notification_preferences: {
          ...EMPTY_PREFERENCES,
          ...(user?.notification_preferences || {}),
        },
      },
      branch: null,
      plan: null,
      receiptSettings: null,
    };
  }, [user]);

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
    setSavingPreference("");
    toast.success("Notification preference updated.");
  };

  const activeUser = account || user || {};
  const displayName = activeUser.name || activeUser.username || "Admin";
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
    },
    {
      title: "Code Generation",
      description: "Customize record prefixes, type codes, separators, and sequence digit lengths.",
      badge: "System",
      actionLabel: "Configure codes",
      to: "/admin/code-settings",
      icon: Hash,
    },
    {
      title: "Profile & Account",
      description: "Update your name, contact details, profile photo, and account password.",
      badge: "Account",
      actionLabel: "Open profile",
      to: "/admin/profile",
      icon: UserRound,
    },
  ];

  const summaryItems = [
    {
      label: "Account Status",
      value: statusLabel,
      icon: ShieldCheck,
      iconClass: "bg-emerald-900/[0.08] text-sidebar ring-emerald-900/10",
      capitalize: true,
    },
    {
      label: "Workspace",
      value: branch?.code || "Life Ledger",
      icon: Sparkles,
      iconClass: "bg-amber-500/12 text-amber-700 ring-amber-500/20",
    },
    {
      label: "Active Alerts",
      value: `${enabledAlertsCount} of 2`,
      icon: Bell,
      iconClass: "bg-sky-500/10 text-sky-700 ring-sky-500/20",
    },
    {
      label: "Access Role",
      value: plan?.name || roleLabel,
      icon: UserRound,
      iconClass: "bg-slate-100 text-slate-700 ring-slate-200/80",
    },
  ];

  if (loading) {
    return (
      <div className="space-y-5 pb-8" aria-label="Loading settings" role="status">
        <div className="h-40 animate-pulse rounded-3xl bg-slate-200/80" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((item) => (
            <div key={item} className="h-24 animate-pulse rounded-2xl bg-slate-200/70" />
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {[1, 2, 3].map((item) => (
            <div key={item} className="h-44 animate-pulse rounded-2xl bg-slate-200/70" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-10">
      {/* Hero Banner */}
      <section className="relative isolate overflow-hidden rounded-3xl border border-sidebar-gold/20 bg-sidebar px-6 py-6 text-white shadow-[0_20px_50px_-24px_rgba(10,38,27,0.45)] sm:px-8 sm:py-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage: "radial-gradient(rgba(253,230,138,0.9) 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-14 -top-16 h-56 w-56 rounded-full bg-sidebar-gold/18 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 left-10 h-48 w-48 rounded-full bg-emerald-500/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sidebar-gold-light/60 to-transparent"
        />

        <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-sidebar-gold-soft via-sidebar-gold-light to-sidebar-gold text-xl font-extrabold text-sidebar shadow-[0_0_24px_-4px_rgba(245,196,81,0.5)] ring-2 ring-white/20">
              {avatarUrl ? (
                <img src={avatarUrl} alt={displayName} className="h-full w-full object-cover" />
              ) : (
                initials
              )}
            </div>
            <div className="min-w-0">
              <div className="inline-flex items-center gap-2 rounded-full border border-sidebar-gold-light/30 bg-sidebar-gold/12 px-3 py-1 backdrop-blur-sm">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-sidebar-gold-dot shadow-[0_0_8px_rgba(252,211,77,0.9)]"
                />
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-sidebar-gold-soft">
                  Life Ledger · {roleLabel}
                </span>
              </div>
              <h1 className="mt-2.5 truncate text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Admin{" "}
                <span className="bg-gradient-to-r from-sidebar-gold-soft via-sidebar-gold-light to-sidebar-gold bg-clip-text text-transparent">
                  Settings
                </span>
              </h1>
              <p className="mt-1 max-w-xl text-xs leading-5 text-white/75 sm:text-sm">
                Manage app lock security, record numbering, notification preferences, and account details from one workspace.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={refreshing}
            onClick={() => void handleRefresh()}
            className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-2 self-start rounded-xl border border-white/20 bg-white/10 px-4 text-xs font-semibold text-white backdrop-blur-md transition hover:border-sidebar-gold-light/50 hover:bg-white/18 active:scale-95 disabled:opacity-60 sm:self-auto"
          >
            <RefreshCw className={`h-4 w-4 text-sidebar-gold-soft ${refreshing ? "animate-spin" : ""}`} />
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
            <CircleAlert className="h-5 w-5 shrink-0 text-rose-600" />
            {loadError}
          </span>
          <button
            type="button"
            onClick={() => void handleRefresh()}
            className="shrink-0 cursor-pointer rounded-xl bg-sidebar px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#0f3526]"
          >
            Try again
          </button>
        </div>
      )}

      {/* Summary KPI Row */}
      <section aria-label="Settings summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summaryItems.map(({ label, value, icon: Icon, iconClass, capitalize }) => (
          <article
            key={label}
            className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] transition hover:border-slate-300"
          >
            <div className="flex items-center gap-3.5">
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1 ${iconClass}`}>
                <Icon size={20} />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {label}
                </p>
                <p className={`mt-0.5 truncate text-lg font-bold text-slate-900 ${capitalize ? "capitalize" : ""}`}>
                  {value}
                </p>
              </div>
            </div>
          </article>
        ))}
      </section>

      {/* Settings Modules */}
      <section aria-label="Settings modules" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {settingsModules.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.title}
              to={item.to}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:border-sidebar/30 hover:shadow-[0_14px_30px_-14px_rgba(10,38,27,0.18)]"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-900/[0.07] text-sidebar ring-1 ring-emerald-900/10 transition-all duration-200 group-hover:bg-sidebar group-hover:text-sidebar-gold-soft group-hover:ring-sidebar">
                    <Icon size={20} />
                  </span>
                  <span className="rounded-full border border-sidebar-gold/30 bg-sidebar-gold/12 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800">
                    {item.badge}
                  </span>
                </div>
                <h2 className="mt-4 text-base font-bold tracking-tight text-slate-900 group-hover:text-sidebar">
                  {item.title}
                </h2>
                <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-slate-500">
                  {item.description}
                </p>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5 text-xs font-bold uppercase tracking-wider text-sidebar">
                <span>{item.actionLabel}</span>
                <ArrowRight size={15} className="transition-transform duration-200 group-hover:translate-x-1" />
              </div>
            </Link>
          );
        })}
      </section>

      {/* Bottom Panels */}
      <section className="grid gap-5 lg:grid-cols-12">
        {/* Notification Preferences */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] sm:p-6 lg:col-span-6">
          <div className="mb-4 flex items-center gap-3.5 border-b border-slate-100 pb-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-900/[0.07] text-sidebar ring-1 ring-emerald-900/10">
              <Bell size={18} />
            </span>
            <div>
              <h3 className="text-base font-bold tracking-tight text-slate-900">
                Notification Preferences
              </h3>
              <p className="text-xs text-slate-500">
                Choose which updates are enabled for your account.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {[
              {
                key: "email",
                title: "Email Alerts",
                description: "Receive reminders, account updates, and security alert emails.",
              },
              {
                key: "orders",
                title: "Activity Alerts",
                description: "Get notified about daily reminders, tasks, and important updates.",
              },
            ].map((pref) => {
              const isEnabled = Boolean(preferences[pref.key]);
              const isSaving = savingPreference === pref.key;
              return (
                <div
                  key={pref.key}
                  className="flex items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 transition hover:border-slate-300"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{pref.title}</p>
                    <p className="mt-0.5 text-xs leading-5 text-slate-500">{pref.description}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isEnabled}
                    aria-label={`Toggle ${pref.title}`}
                    disabled={Boolean(savingPreference)}
                    onClick={() => void togglePreference(pref.key)}
                    className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-60 ${
                      isEnabled ? "bg-sidebar" : "bg-slate-200"
                    }`}
                  >
                    <span
                      className={`inline-flex h-5 w-5 transform items-center justify-center rounded-full bg-white shadow-sm transition-transform ${
                        isEnabled ? "translate-x-6" : "translate-x-1"
                      }`}
                    >
                      {isSaving && <LoaderCircle size={12} className="animate-spin text-sidebar" />}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Account Details */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] sm:p-6 lg:col-span-6">
          <div className="mb-4 flex items-center gap-3.5 border-b border-slate-100 pb-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-900/[0.07] text-sidebar ring-1 ring-emerald-900/10">
              <UserRound size={18} />
            </span>
            <div className="min-w-0">
              <h3 className="text-base font-bold tracking-tight text-slate-900">
                Account Details
              </h3>
              <p className="truncate text-xs text-slate-500">
                {branch?.name || receiptSettings?.businessName || displayName}
              </p>
            </div>
          </div>

          <dl className="grid gap-3 text-xs sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <dt className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <Mail size={12} className="text-sidebar/70" /> Email
              </dt>
              <dd className="mt-1 truncate text-sm font-semibold text-slate-800">
                {activeUser.email || "—"}
              </dd>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <dt className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <Phone size={12} className="text-sidebar/70" /> Mobile
              </dt>
              <dd className="mt-1 text-sm font-semibold text-slate-800">
                {activeUser.phone || branch?.mobile || receiptSettings?.phone || "—"}
              </dd>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <dt className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <CalendarDays size={12} className="text-sidebar/70" /> Joined
              </dt>
              <dd className="mt-1 text-sm font-semibold text-slate-800">
                {formatDate(activeUser.created_at)}
              </dd>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <dt className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <ShieldCheck size={12} className="text-sidebar/70" /> Role
              </dt>
              <dd className="mt-1 text-sm font-semibold capitalize text-slate-800">
                {roleLabel}
              </dd>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 sm:col-span-2">
              <dt className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <MapPin size={12} className="text-sidebar/70" /> Address
              </dt>
              <dd className="mt-1 text-sm font-semibold leading-5 text-slate-800">
                {liveAddress || activeUser.address || "—"}
              </dd>
            </div>
          </dl>
        </div>
      </section>
    </div>
  );
}
