import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  CalendarDays,
  ChevronRight,
  Eye,
  EyeOff,
  Info,
  LoaderCircle,
  LockKeyhole,
  LogOut,
  Mail,
  MapPin,
  Phone,
  Save,
  ShieldCheck,
  Trash2,
  UserRound,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AuthContext } from "../../PrivateRouter/AuthContext";
import api from "../../api";
import LogoutConfirmModal from "../../Components/CommenComponents/LogoutConfirmModal";

const EMPTY_PROFILE = {
  id: "",
  user_id: "",
  username: "",
  name: "",
  email: "",
  phone: "",
  role: "admin",
  status: "Active",
  street_address: "",
  city: "",
  district: "",
  state: "",
  country: "India",
  zip_code: "",
  created_at: "",
};

const dateLabel = (value) => {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not recorded"
    : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

const formatRole = (value) => {
  const role = String(value || "admin").toLowerCase().replace(/[\s_-]/g, "");
  if (role === "superadmin") return "Super Admin";
  if (role === "admin") return "Admin";
  return role.replace(/^\w/, (letter) => letter.toUpperCase());
};

const TABS = [
  ["personal-information", UserRound, "Personal Information"],
  ["change-password", LockKeyhole, "Security"],
  ["account-actions", LogOut, "Account Actions"],
];

const TAB_ALIASES = {
  personal: "personal-information",
  security: "change-password",
  account: "account-actions",
};

const inputClass =
  "mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-sm font-medium text-slate-800 placeholder:text-slate-400 outline-none transition hover:border-slate-300 focus:border-sidebar focus:bg-white focus:ring-3 focus:ring-sidebar/10";
const readOnlyInputClass =
  "mt-1.5 h-11 w-full cursor-not-allowed rounded-xl border border-slate-200/80 bg-slate-100/80 px-3.5 text-sm font-semibold text-slate-500 outline-none";
const labelClass =
  "block text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500";

const normalizeProfile = (data = {}, fallback = {}) => ({
  ...EMPTY_PROFILE,
  ...fallback,
  ...data,
  name: data?.name || data?.username || fallback?.name || fallback?.username || "",
  username: data?.username || data?.name || fallback?.username || fallback?.name || "",
  phone: data?.phone ?? fallback?.phone ?? "",
  street_address: data?.street_address ?? fallback?.street_address ?? "",
  city: data?.city ?? fallback?.city ?? "",
  district: data?.district ?? fallback?.district ?? "",
  state: data?.state ?? fallback?.state ?? "",
  country: data?.country || fallback?.country || "India",
  zip_code: data?.zip_code ?? fallback?.zip_code ?? "",
  status: data?.status || fallback?.status || "Active",
});

const Profile = () => {
  const { user, updateUser, logout } = useContext(AuthContext);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const authUserId = user?.id;

  const [profile, setProfile] = useState(() => normalizeProfile(user));
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [showDeactivationDialog, setShowDeactivationDialog] = useState(false);
  const [deactivatePassword, setDeactivatePassword] = useState("");
  const [showDeactivatePassword, setShowDeactivatePassword] = useState(false);
  const [deactivateError, setDeactivateError] = useState("");
  const [deactivating, setDeactivating] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [passwords, setPasswords] = useState({
    current: "",
    next: "",
    confirm: "",
  });
  const [visiblePasswords, setVisiblePasswords] = useState({});

  const requestedTab = searchParams.get("tab");
  const normalizedTab = requestedTab
    ? TAB_ALIASES[requestedTab] || requestedTab
    : "personal-information";
  const activeSection = TABS.some(([id]) => id === normalizedTab)
    ? normalizedTab
    : "personal-information";

  const selectSection = (id) => {
    setSearchParams(id === "personal-information" ? {} : { tab: id }, { replace: true });
  };

  const fetchProfile = useCallback(
    async (signal) => {
      if (!authUserId) {
        return normalizeProfile(user);
      }
      const response = await api.get(
        `/auth/profile/${authUserId}`,
        signal ? { signal } : undefined,
      );
      return normalizeProfile(response.data, user);
    },
    [authUserId, user],
  );

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      setProfile(await fetchProfile());
    } catch (error) {
      setLoadError(error.response?.data?.message || "Unable to load your profile.");
    } finally {
      setLoading(false);
    }
  }, [fetchProfile]);

  useEffect(() => {
    const controller = new AbortController();
    fetchProfile(controller.signal)
      .then((nextProfile) => {
        if (!controller.signal.aborted) {
          setProfile(nextProfile);
          setLoadError("");
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setLoadError(error.response?.data?.message || "Unable to load your profile.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [fetchProfile]);

  const openDeactivationDialog = useCallback(() => {
    setDeactivatePassword("");
    setShowDeactivatePassword(false);
    setDeactivateError("");
    setShowDeactivationDialog(true);
  }, []);

  const closeDeactivationDialog = useCallback(() => {
    setShowDeactivationDialog(false);
    setDeactivatePassword("");
    setShowDeactivatePassword(false);
    setDeactivateError("");
  }, []);

  useEffect(() => {
    if (!showDeactivationDialog) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !deactivating) {
        closeDeactivationDialog();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showDeactivationDialog, deactivating, closeDeactivationDialog]);

  const initials = useMemo(
    () =>
      (profile.name || profile.username || "AD")
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase())
        .join("") || "AD",
    [profile.name, profile.username],
  );

  const updateField = (field, value) => {
    setProfile((current) => ({ ...current, [field]: value }));
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      setShowLogoutModal(false);
      navigate("/login", { replace: true });
    } catch (error) {
      toast.error(error?.response?.data?.message || "Unable to sign out.");
    } finally {
      setLoggingOut(false);
    }
  };

  const deactivateAccount = async (event) => {
    event.preventDefault();
    const targetId = profile.id || authUserId;
    if (!targetId) {
      const message = "Unable to identify your account. Please sign in again.";
      setDeactivateError(message);
      toast.error(message);
      return;
    }
    if (!deactivatePassword) {
      const message = "Enter your password to deactivate your account.";
      setDeactivateError(message);
      toast.error(message);
      return;
    }
    setDeactivateError("");
    setDeactivating(true);
    try {
      await api.post(`/auth/profile/${targetId}/deactivate`, {
        password: deactivatePassword,
      });
      closeDeactivationDialog();
      toast.success("Your account has been deactivated.");
      await logout();
      navigate("/login", { replace: true });
    } catch (error) {
      const message = error.response?.data?.message || "Unable to deactivate your account.";
      setDeactivateError(message);
      toast.error(message);
    } finally {
      setDeactivating(false);
    }
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    const targetId = profile.id || authUserId;
    if (!targetId) {
      toast.error("Unable to identify your account. Please sign in again.");
      return;
    }
    const trimmedName = (profile.name || "").trim();
    const trimmedUsername = (profile.username || trimmedName).trim();
    const trimmedEmail = (profile.email || "").trim();
    if (!trimmedName || !trimmedEmail) {
      toast.error("Name and email address are required.");
      return;
    }
    setSaving(true);
    try {
      const response = await api.put(`/auth/profile/${targetId}`, {
        username: trimmedUsername,
        name: trimmedName,
        email: trimmedEmail,
        phone: profile.phone,
        street_address: profile.street_address,
        city: profile.city,
        district: profile.district,
        state: profile.state,
        country: profile.country || "India",
        zip_code: profile.zip_code,
      });
      const savedUser = response.data?.user;
      if (savedUser) {
        setProfile((current) => normalizeProfile(savedUser, current));
        updateUser({ ...user, ...savedUser });
      }
      toast.success(response.data?.message || "Profile saved.");
    } catch (error) {
      toast.error(error.response?.data?.message || "Unable to save your profile.");
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (event) => {
    event.preventDefault();
    const targetId = profile.id || authUserId;
    if (!targetId) {
      toast.error("Unable to identify your account. Please sign in again.");
      return;
    }
    if (!passwords.current) {
      toast.error("Enter your current password.");
      return;
    }
    if (passwords.next.length < 6) {
      toast.error("New password must be at least 6 characters.");
      return;
    }
    if (passwords.next !== passwords.confirm) {
      toast.error("The new passwords do not match.");
      return;
    }
    setChangingPassword(true);
    try {
      const response = await api.put(`/auth/profile/${targetId}/password`, {
        currentPassword: passwords.current,
        newPassword: passwords.next,
      });
      setPasswords({ current: "", next: "", confirm: "" });
      toast.success(response.data?.message || "Password updated.");
    } catch (error) {
      toast.error(error.response?.data?.message || "Unable to update your password.");
    } finally {
      setChangingPassword(false);
    }
  };

  if (loading) {
    return (
      <div role="status" aria-label="Loading profile" className="mx-auto w-full max-w-[1400px] space-y-5 pb-10">
        <div className="h-44 animate-pulse rounded-3xl bg-slate-200/80" />
        <div className="h-28 animate-pulse rounded-2xl bg-slate-200/70" />
        <div className="grid gap-5 lg:grid-cols-[276px_minmax(0,1fr)]">
          <div className="h-80 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-96 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
        <p className="flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-400">
          <LoaderCircle className="h-4 w-4 animate-spin text-sidebar" />
          Loading your profile...
        </p>
      </div>
    );
  }

  if (loadError) {
    return (
      <section role="alert" className="mx-auto max-w-xl rounded-3xl border border-rose-200 bg-rose-50/80 p-8 text-center shadow-sm">
        <p className="text-sm font-bold text-rose-700">{loadError}</p>
        <button
          type="button"
          onClick={() => void loadProfile()}
          className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-sidebar px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#0f3526]"
        >
          Retry
        </button>
      </section>
    );
  }

  const memberSince = dateLabel(profile.created_at);
  const roleLabel = formatRole(profile.role || user?.role);
  const isAccountActive = !profile.status || profile.status.toLowerCase() === "active";

  const fullAddress = [
    profile.street_address,
    profile.city,
    profile.district,
    profile.state,
    profile.zip_code,
    profile.country,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <main className="mx-auto w-full max-w-[1400px] space-y-5 pb-10">
      {/* Hero Banner */}
      <header className="relative isolate overflow-hidden rounded-3xl border border-sidebar-gold/20 bg-sidebar px-6 py-7 text-white shadow-[0_20px_50px_-24px_rgba(10,38,27,0.45)] sm:px-8">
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
          <div>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Link
                to="/admin/settings"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white/90 backdrop-blur-md transition hover:border-sidebar-gold-light/50 hover:bg-white/18"
              >
                <ArrowLeft size={12} aria-hidden="true" />
                Back to Settings
              </Link>
              <span className="inline-flex items-center gap-2 rounded-full border border-sidebar-gold-light/30 bg-sidebar-gold/12 px-3 py-1 backdrop-blur-sm">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-sidebar-gold-dot shadow-[0_0_8px_rgba(252,211,77,0.9)]" />
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-sidebar-gold-soft">
                  Life Ledger · Account Center
                </span>
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Profile &amp;{" "}
              <span className="bg-gradient-to-r from-sidebar-gold-soft via-sidebar-gold-light to-sidebar-gold bg-clip-text text-transparent">
                Account
              </span>
            </h1>
            <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-white/75 sm:text-sm">
              Manage your personal details, contact address, password security, and account access.
            </p>
          </div>

          <div
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold capitalize backdrop-blur-md ${
              isAccountActive
                ? "border-emerald-300/35 bg-emerald-400/15 text-emerald-100"
                : "border-amber-300/35 bg-amber-400/15 text-amber-100"
            }`}
          >
            <span className="relative flex h-2 w-2">
              {isAccountActive && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-70" />
              )}
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${
                  isAccountActive ? "bg-emerald-300" : "bg-amber-300"
                }`}
              />
            </span>
            <span>{profile.status || "Active"} Account</span>
          </div>
        </div>
      </header>

      {/* Identity Summary Card */}
      <section className="relative grid gap-5 overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] sm:p-6 md:grid-cols-[auto_1fr_auto] md:items-center">
        <div className="flex min-w-0 items-center gap-4">
          <div className="rounded-full bg-gradient-to-br from-sidebar-gold-soft via-sidebar-gold to-sidebar p-[3px] shadow-md">
            <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full bg-sidebar text-2xl font-extrabold text-sidebar-gold-soft">
              {initials}
            </div>
          </div>

          <div className="min-w-0">
            <h2 className="truncate text-xl font-bold tracking-tight text-slate-900">
              {profile.name || profile.username}
            </h2>
            <p className="mt-0.5 text-xs font-medium text-slate-500">
              @{profile.username || "admin"} · {roleLabel} workspace
            </p>
            <span className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-sidebar-gold/30 bg-sidebar-gold/12 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-amber-800">
              <ShieldCheck size={12} />
              {roleLabel}
            </span>
          </div>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          <div className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50/75 px-3.5 py-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-900/[0.08] text-sidebar">
              <Mail size={15} />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xs font-bold text-slate-800">
                {profile.email || "Email not set"}
              </span>
              <span className="mt-0.5 block text-[10px] font-semibold text-slate-400">
                Email address
              </span>
            </span>
          </div>

          <div className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50/75 px-3.5 py-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/12 text-amber-700">
              <Phone size={15} />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xs font-bold text-slate-800">
                {profile.phone || "Phone not set"}
              </span>
              <span className="mt-0.5 block text-[10px] font-semibold text-slate-400">
                Mobile number
              </span>
            </span>
          </div>

          <div className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50/75 px-3.5 py-3 sm:col-span-2 lg:col-span-1">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/10 text-sky-700">
              <CalendarDays size={15} />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xs font-bold text-slate-800">
                {memberSince}
              </span>
              <span className="mt-0.5 block text-[10px] font-semibold text-slate-400">
                Member since
              </span>
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => selectSection("personal-information")}
          className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-sidebar/30 hover:bg-emerald-50/60 hover:text-sidebar"
        >
          <UserRound size={15} />
          <span>Edit Profile</span>
          <ChevronRight size={14} />
        </button>
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-[276px_minmax(0,1fr)]">
        {/* Sidebar Navigation Rail */}
        <aside className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] lg:sticky lg:top-[88px]">
          <h2 className="px-3 pb-3 pt-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">
            Profile Settings
          </h2>
          <nav role="tablist" aria-label="Profile settings" className="flex gap-1.5 overflow-x-auto border-t border-slate-100 pt-2.5 lg:flex-col">
            {TABS.map(([id, Icon, label]) => {
              const active = activeSection === id;
              return (
                <button
                  key={id}
                  id={`profile-tab-${id}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls={`profile-panel-${id}`}
                  onClick={() => selectSection(id)}
                  className={`inline-flex min-w-max cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition-all duration-200 lg:w-full ${
                    active
                      ? "bg-sidebar text-sidebar-gold-cream shadow-sm"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                      active
                        ? "bg-sidebar-gold/20 text-sidebar-gold-soft"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    <Icon size={15} aria-hidden="true" />
                  </span>
                  <span className="flex-1">{label}</span>
                  {active && (
                    <span className="hidden h-1.5 w-1.5 rounded-full bg-sidebar-gold-dot shadow-[0_0_8px_rgba(252,211,77,0.9)] lg:block" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="mt-4 hidden rounded-xl border border-emerald-900/10 bg-emerald-900/[0.04] p-4 lg:block">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sidebar text-sidebar-gold-soft shadow-xs">
              <ShieldCheck size={17} />
            </span>
            <p className="mt-3 text-xs font-bold text-slate-900">Keep your account secure</p>
            <p className="mt-1 text-[11px] leading-5 text-slate-500">
              Use a unique password and keep your contact details up to date.
            </p>
          </div>
        </aside>

        {/* Active Panel Area */}
        <div className="min-w-0 space-y-5">
          {activeSection === "personal-information" && (
            <div className="grid items-start gap-5 xl:grid-cols-[1.35fr_0.65fr]">
              <form
                id="profile-panel-personal-information"
                role="tabpanel"
                aria-labelledby="profile-tab-personal-information"
                onSubmit={saveProfile}
                className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] sm:p-6"
              >
                <div className="mb-5 flex items-center gap-3.5 border-b border-slate-100 pb-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-900/[0.08] text-sidebar ring-1 ring-emerald-900/10">
                    <UserRound size={19} />
                  </span>
                  <div>
                    <h2 className="text-base font-bold tracking-tight text-slate-900">
                      Personal Information
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Update your profile details and contact information.
                    </p>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className={labelClass}>Full Name *</span>
                    <input
                      className={inputClass}
                      value={profile.name}
                      onChange={(event) => updateField("name", event.target.value)}
                      autoComplete="name"
                      required
                    />
                  </label>

                  <label className="block">
                    <span className={labelClass}>Username *</span>
                    <input
                      className={inputClass}
                      value={profile.username}
                      onChange={(event) => updateField("username", event.target.value)}
                      autoComplete="username"
                      required
                    />
                  </label>

                  <label className="block">
                    <span className={labelClass}>Email Address *</span>
                    <input
                      className={inputClass}
                      type="email"
                      value={profile.email}
                      onChange={(event) => updateField("email", event.target.value)}
                      autoComplete="email"
                      required
                    />
                  </label>

                  <label className="block">
                    <span className={labelClass}>Mobile Number</span>
                    <input
                      className={inputClass}
                      type="tel"
                      value={profile.phone || ""}
                      onChange={(event) => updateField("phone", event.target.value)}
                      autoComplete="tel"
                      placeholder="+91 98765 43210"
                    />
                  </label>

                  <label className="block sm:col-span-2">
                    <span className={labelClass}>Street Address</span>
                    <input
                      className={inputClass}
                      value={profile.street_address || ""}
                      onChange={(event) => updateField("street_address", event.target.value)}
                      placeholder="House number, street, area"
                    />
                  </label>

                  <label className="block">
                    <span className={labelClass}>City</span>
                    <input
                      className={inputClass}
                      value={profile.city || ""}
                      onChange={(event) => updateField("city", event.target.value)}
                      placeholder="City"
                    />
                  </label>

                  <label className="block">
                    <span className={labelClass}>District</span>
                    <input
                      className={inputClass}
                      value={profile.district || ""}
                      onChange={(event) => updateField("district", event.target.value)}
                      placeholder="District"
                    />
                  </label>

                  <label className="block">
                    <span className={labelClass}>State</span>
                    <input
                      className={inputClass}
                      value={profile.state || ""}
                      onChange={(event) => updateField("state", event.target.value)}
                      placeholder="State"
                    />
                  </label>

                  <label className="block">
                    <span className={labelClass}>ZIP / PIN Code</span>
                    <input
                      className={inputClass}
                      value={profile.zip_code || ""}
                      onChange={(event) => updateField("zip_code", event.target.value)}
                      placeholder="600001"
                    />
                  </label>

                  <label className="block">
                    <span className={labelClass}>Country</span>
                    <input
                      className={inputClass}
                      value={profile.country || ""}
                      onChange={(event) => updateField("country", event.target.value)}
                      placeholder="India"
                    />
                  </label>

                  <label className="block">
                    <span className={labelClass}>Role</span>
                    <input className={readOnlyInputClass} value={roleLabel} readOnly />
                  </label>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <p className="text-[11px] font-medium text-slate-400">
                    Visible only inside your authenticated Life Ledger account.
                  </p>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-sidebar px-5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#0f3526] disabled:cursor-wait disabled:opacity-60"
                  >
                    {saving ? <LoaderCircle size={15} className="animate-spin text-sidebar-gold-soft" /> : <Save size={15} className="text-sidebar-gold-soft" />}
                    {saving ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </form>

              <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] sm:p-6">
                <div className="mb-4 flex items-center gap-3 border-b border-slate-100 pb-3.5">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                    <Info size={17} />
                  </span>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Account Information</h2>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Your account identifiers and access details.
                    </p>
                  </div>
                </div>

                <dl className="space-y-2.5 text-xs">
                  <div className="flex justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/75 px-4 py-3">
                    <dt className="font-semibold text-slate-500">User ID</dt>
                    <dd className="break-all text-right font-mono font-bold text-slate-800">
                      {profile.user_id || profile.id || "—"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/75 px-4 py-3">
                    <dt className="font-semibold text-slate-500">Role</dt>
                    <dd className="font-bold text-slate-800">{roleLabel}</dd>
                  </div>
                  <div className="flex justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/75 px-4 py-3">
                    <dt className="font-semibold text-slate-500">Status</dt>
                    <dd>
                      <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-700">
                        {profile.status || "Active"}
                      </span>
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/75 px-4 py-3">
                    <dt className="font-semibold text-slate-500">Member since</dt>
                    <dd className="font-bold text-slate-800">{memberSince}</dd>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50/75 px-4 py-3">
                    <dt className="flex items-center gap-1.5 font-semibold text-slate-500">
                      <MapPin size={12} className="text-sidebar/70" />
                      Address
                    </dt>
                    <dd className="mt-1.5 leading-5 font-semibold text-slate-800">
                      {fullAddress || "Not provided"}
                    </dd>
                  </div>
                </dl>
              </section>
            </div>
          )}

          {activeSection === "change-password" && (
            <form
              id="profile-panel-change-password"
              role="tabpanel"
              aria-labelledby="profile-tab-change-password"
              onSubmit={changePassword}
              className="mx-auto max-w-2xl rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] sm:p-6"
            >
              <div className="mb-5 flex items-start gap-3 border-b border-slate-100 pb-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-900/[0.08] text-sidebar ring-1 ring-emerald-900/10">
                  <LockKeyhole size={18} />
                </span>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Change Password</h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Use at least 6 characters to keep your account secure.
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                {[
                  ["current", "Current Password"],
                  ["next", "New Password"],
                  ["confirm", "Confirm New Password"],
                ].map(([key, label]) => (
                  <label key={key} className="block">
                    <span className={labelClass}>{label}</span>
                    <span className="relative block">
                      <input
                        className={`${inputClass} pr-11`}
                        type={visiblePasswords[key] ? "text" : "password"}
                        placeholder={label}
                        value={passwords[key]}
                        onChange={(event) =>
                          setPasswords((current) => ({ ...current, [key]: event.target.value }))
                        }
                        autoComplete={key === "current" ? "current-password" : "new-password"}
                      />
                      <button
                        type="button"
                        aria-label={visiblePasswords[key] ? `Hide ${label}` : `Show ${label}`}
                        onClick={() =>
                          setVisiblePasswords((current) => ({
                            ...current,
                            [key]: !current[key],
                          }))
                        }
                        className="absolute right-2.5 top-1/2 mt-0.5 -translate-y-1/2 cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-sidebar"
                      >
                        {visiblePasswords[key] ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </span>
                  </label>
                ))}
              </div>

              <div className="mt-5 flex justify-end border-t border-slate-100 pt-4">
                <button
                  type="submit"
                  disabled={changingPassword}
                  className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-sidebar px-5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#0f3526] disabled:opacity-60"
                >
                  {changingPassword ? <LoaderCircle size={14} className="animate-spin text-sidebar-gold-soft" /> : <LockKeyhole size={14} className="text-sidebar-gold-soft" />}
                  {changingPassword ? "Updating..." : "Update Password"}
                </button>
              </div>
            </form>
          )}

          {activeSection === "account-actions" && (
            <section
              id="profile-panel-account-actions"
              role="tabpanel"
              aria-labelledby="profile-tab-account-actions"
              className="grid gap-5 md:grid-cols-2"
            >
              <article className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)]">
                <div className="flex items-start gap-3.5">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-900/[0.08] text-sidebar ring-1 ring-emerald-900/10">
                    <LogOut size={18} />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Sign out</h2>
                    <p className="mt-1.5 text-sm leading-5 text-slate-500">
                      End your current admin session on this device.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLogoutModal(true)}
                  className="mt-6 inline-flex h-10 w-fit cursor-pointer items-center justify-center gap-2 rounded-xl bg-sidebar px-5 text-xs font-semibold text-sidebar-gold-cream shadow-sm transition hover:bg-[#0f3526]"
                >
                  <LogOut size={15} />
                  <span>Logout</span>
                </button>
              </article>

              <article className="flex flex-col justify-between rounded-2xl border border-rose-200 bg-rose-50/70 p-6 shadow-xs">
                <div className="flex items-start gap-3.5">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700 ring-1 ring-rose-200">
                    <Trash2 size={18} />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-rose-900">
                      Deactivate account
                    </h2>
                    <p className="mt-1.5 text-sm leading-5 text-rose-800/80">
                      Mark your account inactive and sign out. Your user details will be preserved.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={openDeactivationDialog}
                  className="mt-6 inline-flex h-10 w-fit cursor-pointer items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 text-xs font-semibold text-white shadow-sm transition hover:bg-rose-700"
                >
                  <Trash2 size={15} />
                  <span>Deactivate Account</span>
                </button>
              </article>
            </section>
          )}
        </div>
      </div>

      {/* Logout Modal */}
      <LogoutConfirmModal
        isOpen={showLogoutModal}
        loading={loggingOut}
        onCancel={() => setShowLogoutModal(false)}
        onConfirm={() => void handleLogout()}
      />

      {/* Deactivation Modal */}
      {showDeactivationDialog &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !deactivating) {
                closeDeactivationDialog();
              }
            }}
          >
            <form
              onSubmit={deactivateAccount}
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="deactivate-account-title"
              className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-2xl"
            >
              <div className="bg-gradient-to-r from-rose-800 to-rose-600 px-6 py-5 text-white">
                <span className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-white/10">
                  <Trash2 size={18} />
                </span>
                <h2 id="deactivate-account-title" className="text-lg font-bold">
                  Deactivate your account?
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-rose-50">
                  You will be signed out immediately and your account will be marked inactive. Your user details will be preserved.
                </p>
              </div>
              <div className="px-6 pt-5">
                <label className="block">
                  <span className={labelClass}>Confirm Password *</span>
                  <span className="relative block">
                    <input
                      type={showDeactivatePassword ? "text" : "password"}
                      value={deactivatePassword}
                      onChange={(event) => {
                        setDeactivatePassword(event.target.value);
                        if (deactivateError) setDeactivateError("");
                      }}
                      placeholder="Enter your password"
                      autoComplete="current-password"
                      autoFocus
                      disabled={deactivating}
                      aria-invalid={Boolean(deactivateError)}
                      className={`${inputClass} pr-11 focus:border-rose-500 focus:ring-rose-500/15 disabled:cursor-not-allowed disabled:opacity-60`}
                    />
                    <button
                      type="button"
                      aria-label={showDeactivatePassword ? "Hide password" : "Show password"}
                      onClick={() => setShowDeactivatePassword((current) => !current)}
                      className="absolute right-2.5 top-1/2 mt-0.5 -translate-y-1/2 cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-rose-600"
                    >
                      {showDeactivatePassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </span>
                </label>
                {deactivateError && (
                  <p role="alert" className="mt-2 text-xs font-semibold text-rose-600">
                    {deactivateError}
                  </p>
                )}
              </div>
              <div className="flex justify-end gap-2.5 px-6 py-5">
                <button
                  type="button"
                  disabled={deactivating}
                  onClick={closeDeactivationDialog}
                  className="h-10 cursor-pointer rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={deactivating || !deactivatePassword}
                  className="h-10 cursor-pointer rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {deactivating ? "Deactivating..." : "Confirm Deactivation"}
                </button>
              </div>
            </form>
          </div>,
          document.body,
        )}
    </main>
  );
};

export default Profile;
