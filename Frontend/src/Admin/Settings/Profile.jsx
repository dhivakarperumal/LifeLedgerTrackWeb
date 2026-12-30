import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Building2,
  CalendarDays,
  Camera,
  ChevronRight,
  CreditCard,
  Eye,
  EyeOff,
  Info,
  LoaderCircle,
  LockKeyhole,
  LogOut,
  Mail,
  Phone,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  UserRound,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AuthContext } from "../../PrivateRouter/AuthContext";
import api from "../../api";
import { resolveMediaUrl } from "../../utils/media";

const EMPTY_PROFILE = {
  user_id: "",
  username: "",
  name: "",
  gold_shop_name: "",
  email: "",
  phone: "",
  address: "",
  role: "",
  status: "",
  created_at: "",
  updated_at: "",
};

const dateLabel = (
  value,
  options = { day: "2-digit", month: "short", year: "numeric" },
) => {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not recorded"
    : date.toLocaleDateString("en-IN", options);
};

const dateTimeLabel = (value) => {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not recorded"
    : date.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
};

const currencyLabel = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));

const formatRole = (value) => {
  const role = String(value || "admin").toLowerCase().replace(/[\s_-]/g, "");
  if (role === "superadmin") return "Super Admin";
  if (role === "admin") return "Branch Admin";
  return role.replace(/^\w/, (letter) => letter.toUpperCase());
};

const TABS = [
  ["personal-information", UserRound, "Personal Information"],
  ["shop-information", Building2, "Hospital Info"],
  ["subscription", CreditCard, "Subscription"],
  ["change-password", LockKeyhole, "Security"],
  ["account-actions", LogOut, "Account Actions"],
];

const TAB_ALIASES = {
  personal: "personal-information",
  security: "change-password",
  hospital: "shop-information",
  subscription: "subscription",
  account: "account-actions",
};

const inputClass =
  "superadmin-profile-input mt-2 w-full rounded-xl border px-3.5 py-2.5 text-sm font-medium outline-none transition";
const readOnlyInputClass =
  "superadmin-profile-input-readonly mt-2 w-full cursor-not-allowed rounded-xl border px-3.5 py-2.5 text-sm font-semibold outline-none";
const labelClass =
  "superadmin-profile-label block text-[10px] font-extrabold uppercase tracking-[0.12em]";

const Profile = () => {
  const { user, updateUser, logout } = useContext(AuthContext);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [profile, setProfile] = useState(EMPTY_PROFILE);
  const [hospitalDetails, setHospitalDetails] = useState(null);
  const [branchFallback, setBranchFallback] = useState(null);
  const [hospitalDetailsLoading, setHospitalDetailsLoading] = useState(true);
  const [hospitalDetailsError, setHospitalDetailsError] = useState("");
  const [subscriptionData, setSubscriptionData] = useState(null);
  const [subscriptionLoading, setSubscriptionLoading] = useState(false);
  const [subscriptionError, setSubscriptionError] = useState("");
  const [subscriptionLoaded, setSubscriptionLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [showDeactivationDialog, setShowDeactivationDialog] = useState(false);
  const [deactivationPassword, setDeactivationPassword] = useState("");
  const [showDeactivationPassword, setShowDeactivationPassword] = useState(false);
  const [deactivating, setDeactivating] = useState(false);
  const [passwords, setPasswords] = useState({
    current: "",
    next: "",
    confirm: "",
  });
  const [visiblePasswords, setVisiblePasswords] = useState({});
  const imageInputRef = useRef(null);

  const requestedTab = searchParams.get("tab");
  const normalizedTab = requestedTab
    ? TAB_ALIASES[requestedTab] || requestedTab
    : "personal-information";
  const activeSection = TABS.some(([id]) => id === normalizedTab)
    ? normalizedTab
    : "personal-information";

  const selectSection = (id) => {
    setSearchParams(id === "personal-information" ? {} : { tab: id }, { replace: true });
    if (id === "subscription" && !subscriptionLoaded && !subscriptionLoading) {
      void loadSubscription();
    }
  };

  const fetchProfile = useCallback(async (signal) => {
    const response = await api.get("/users/me", signal ? { signal } : undefined);
    const userData = response.data?.user || response.data;
    return {
      ...EMPTY_PROFILE,
      ...userData,
      name: userData?.name || userData?.username || "",
      username: userData?.username || userData?.name || "",
    };
  }, []);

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
        if (!controller.signal.aborted) setProfile(nextProfile);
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

  const loadSubscription = useCallback(async (signal) => {
    setSubscriptionLoading(true);
    setSubscriptionError("");
    try {
      const response = await api.get("/admin/dashboard", signal ? { signal } : undefined);
      const payload = response.data?.data || response.data;
      if (signal?.aborted) return;
      setSubscriptionData(payload);
      if (payload?.branch) setBranchFallback(payload.branch);
    } catch (error) {
      if (signal?.aborted) return;
      setSubscriptionError(
        error.response?.data?.message || "Unable to load subscription details.",
      );
    } finally {
      if (!signal?.aborted) {
        setSubscriptionLoading(false);
        setSubscriptionLoaded(true);
      }
    }
  }, []);

  const fetchHospitalDetails = useCallback(async (signal) => {
    const config = signal ? { signal } : undefined;
    const [receiptResult, dashboardResult] = await Promise.allSettled([
      api.get("/receipt-settings", config).then((res) => res.data),
      api.get("/admin/dashboard", config),
    ]);

    const receipt = receiptResult.status === "fulfilled" ? receiptResult.value : null;
    const dashboardPayload =
      dashboardResult.status === "fulfilled"
        ? dashboardResult.value?.data?.data || dashboardResult.value?.data
        : null;

    if (!receipt && !dashboardPayload?.branch) {
      const error = receiptResult.reason || dashboardResult.reason;
      throw error || new Error("Unable to load hospital details.");
    }
    return { receipt: receipt || {}, dashboardPayload };
  }, []);

  const retryHospitalDetails = () => {
    setHospitalDetailsLoading(true);
    setHospitalDetailsError("");
    fetchHospitalDetails()
      .then(({ receipt, dashboardPayload }) => {
        setHospitalDetails(receipt);
        if (dashboardPayload?.branch) setBranchFallback(dashboardPayload.branch);
        if (dashboardPayload) {
          setSubscriptionData((prev) => prev || dashboardPayload);
          setSubscriptionLoaded(true);
        }
      })
      .catch((error) =>
        setHospitalDetailsError(
          error?.response?.data?.message || "Unable to load hospital details.",
        ),
      )
      .finally(() => setHospitalDetailsLoading(false));
  };

  useEffect(() => {
    const controller = new AbortController();
    fetchHospitalDetails(controller.signal)
      .then(({ receipt, dashboardPayload }) => {
        if (controller.signal.aborted) return;
        setHospitalDetails(receipt);
        if (dashboardPayload?.branch) setBranchFallback(dashboardPayload.branch);
        if (dashboardPayload) {
          setSubscriptionData((prev) => prev || dashboardPayload);
          setSubscriptionLoaded(true);
        }
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setHospitalDetailsError(
          error?.response?.data?.message || "Unable to load hospital details.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setHospitalDetailsLoading(false);
      });
    return () => controller.abort();
  }, [fetchHospitalDetails]);

  useEffect(() => {
    if (!showDeactivationDialog) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !deactivating) {
        setShowDeactivationDialog(false);
        setDeactivationPassword("");
        setShowDeactivationPassword(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showDeactivationDialog, deactivating]);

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

  const syncAuthUser = (savedUser) => {
    if (savedUser) {
      updateUser({ ...user, ...savedUser });
    }
  };

  const updateField = (field, value) => {
    setProfile((current) => ({ ...current, [field]: value }));
  };

  const handleLogout = () => {
    logout();
    toast.success("Signed out successfully.");
    navigate("/login", { replace: true });
  };

  const closeDeactivationDialog = () => {
    setShowDeactivationDialog(false);
    setDeactivationPassword("");
    setShowDeactivationPassword(false);
  };

  const deactivateAccount = async (event) => {
    event.preventDefault();
    setDeactivating(true);
    try {
      await api.post("/users/me/deactivate", {
        currentPassword: deactivationPassword,
      });
      toast.success("Account deactivated. Contact an administrator if you need it reactivated.");
      logout();
      navigate("/login", { replace: true });
    } catch (error) {
      toast.error(error.response?.data?.message || "Unable to deactivate your account.");
    } finally {
      setDeactivating(false);
    }
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    const trimmedName = (profile.name || profile.username || "").trim();
    const trimmedEmail = (profile.email || "").trim();
    if (!trimmedName || !trimmedEmail) {
      toast.error("Name and email address are required.");
      return;
    }
    setSaving(true);
    try {
      const response = await api.put("/users/me", {
        username: trimmedName,
        name: trimmedName,
        email: trimmedEmail,
        phone: profile.phone,
        address: profile.address,
      });
      const savedUser = response.data?.user || response.data;
      setProfile((current) => ({
        ...current,
        ...savedUser,
        name: savedUser?.name || savedUser?.username || trimmedName,
        username: savedUser?.username || savedUser?.name || trimmedName,
      }));
      syncAuthUser(savedUser);
      toast.success("Profile saved.");
    } catch (error) {
      toast.error(error.response?.data?.message || "Unable to save your profile.");
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (event) => {
    event.preventDefault();
    if (!passwords.current) {
      toast.error("Enter your current password.");
      return;
    }
    if (passwords.next.length < 8) {
      toast.error("New password must be at least 8 characters.");
      return;
    }
    if (passwords.next !== passwords.confirm) {
      toast.error("The new passwords do not match.");
      return;
    }
    setChangingPassword(true);
    try {
      await api.put("/users/me/password", {
        currentPassword: passwords.current,
        newPassword: passwords.next,
      });
      setPasswords({ current: "", next: "", confirm: "" });
      toast.success("Password updated.");
    } catch (error) {
      toast.error(error.response?.data?.message || "Unable to update your password.");
    } finally {
      setChangingPassword(false);
    }
  };

  const uploadProfileImage = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast.error("Choose a JPG, PNG, or WEBP image.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Profile images must be 2 MB or smaller.");
      return;
    }
    const formData = new FormData();
    formData.append("image", file);
    setUploadingImage(true);
    try {
      const response = await api.post("/uploads/profile-image", formData);
      const savedUser = response.data?.user || response.data;
      setProfile((current) => ({ ...current, ...savedUser }));
      syncAuthUser(savedUser);
      toast.success("Profile photo updated.");
    } catch (error) {
      toast.error(error.response?.data?.message || "Unable to upload profile photo.");
    } finally {
      setUploadingImage(false);
    }
  };

  const removeProfileImage = async () => {
    setUploadingImage(true);
    try {
      const response = await api.delete("/users/me/photo");
      const savedUser = response.data?.user || response.data;
      setProfile((current) => ({ ...current, ...savedUser }));
      syncAuthUser(savedUser);
      toast.success("Profile photo removed.");
    } catch (error) {
      toast.error(error.response?.data?.message || "Unable to remove profile photo.");
    } finally {
      setUploadingImage(false);
    }
  };

  if (loading) {
    return (
      <div role="status" aria-label="Loading profile" className="mx-auto w-full max-w-[1400px] space-y-5 pb-10">
        <div className="superadmin-profile-skeleton-hero h-44 animate-pulse rounded-[28px]" />
        <div className="superadmin-profile-skeleton-card h-28 animate-pulse rounded-3xl" />
        <div className="grid gap-5 lg:grid-cols-[276px_minmax(0,1fr)]">
          <div className="superadmin-profile-skeleton-card h-80 animate-pulse rounded-3xl" />
          <div className="superadmin-profile-skeleton-card h-96 animate-pulse rounded-3xl" />
        </div>
        <p className="superadmin-text-muted flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-widest">
          <LoaderCircle className="h-4 w-4 animate-spin" />
          Loading your profile...
        </p>
      </div>
    );
  }

  if (loadError) {
    return (
      <section role="alert" className="superadmin-profile-error-card mx-auto max-w-xl rounded-3xl border p-8 text-center">
        <p className="superadmin-profile-error-text text-sm font-bold">{loadError}</p>
        <button
          type="button"
          onClick={() => void loadProfile()}
          className="superadmin-profile-primary-btn mt-5 inline-flex cursor-pointer items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-extrabold transition hover:-translate-y-0.5"
        >
          Retry
        </button>
      </section>
    );
  }

  const memberSince = dateLabel(profile.created_at);
  const roleLabel = formatRole(profile.role || user?.role);
  const profilePhotoUrl = resolveMediaUrl(profile.profile_image);
  const isAccountActive = !profile.status || profile.status.toLowerCase() === "active";

  const hospitalName =
    hospitalDetails?.businessName ||
    branchFallback?.name ||
    profile.gold_shop_name ||
    "No linked hospital";
  const hospitalLogoUrl = resolveMediaUrl(hospitalDetails?.logoUrl);
  const hospitalAddress = hospitalDetails?.address || branchFallback?.address || "";
  const hospitalCityStatePin = [
    hospitalDetails?.shopLocation?.city || branchFallback?.city,
    hospitalDetails?.shopLocation?.state || branchFallback?.state,
    hospitalDetails?.shopLocation?.pincode || branchFallback?.pincode,
  ]
    .filter(Boolean)
    .join(", ");
  const hospitalGstin = hospitalDetails?.gstin || branchFallback?.gstNumber || "";
  const hospitalPhone = hospitalDetails?.phone || branchFallback?.mobile || "";
  const hospitalEmail = hospitalDetails?.email || branchFallback?.email || "";
  const hospitalFooter = hospitalDetails?.footerNote || "";
  const hospitalCoords =
    hospitalDetails?.shopLocation?.latitude && hospitalDetails?.shopLocation?.longitude
      ? `${hospitalDetails.shopLocation.latitude}, ${hospitalDetails.shopLocation.longitude}`
      : "";

  return (
    <main className="mx-auto w-full max-w-[1400px] space-y-5 pb-10">
      {/* Hero Banner */}
      <header className="superadmin-profile-hero relative isolate overflow-hidden rounded-[28px] border px-6 py-7 sm:px-8 sm:py-8">
        <div aria-hidden="true" className="superadmin-profile-hero-ring absolute -right-20 -top-32 -z-10 h-80 w-80 rounded-full border-[34px]" />
        <div aria-hidden="true" className="superadmin-profile-hero-glow-gold absolute -bottom-28 right-1/3 -z-10 h-56 w-56 rounded-full blur-3xl" />
        <div aria-hidden="true" className="superadmin-profile-hero-glow-primary absolute -left-20 -top-24 -z-10 h-64 w-64 rounded-full blur-3xl" />

        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div>
            <span className="superadmin-profile-role-badge mb-2.5 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.18em]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#5FE3D4]" />
              Q Techx Hospital · Account Center
            </span>
            <h1 className="superadmin-profile-hero-name text-3xl font-black tracking-tight sm:text-4xl">
              Profile &amp; <span className="superadmin-dashboard-accent">Security</span>
            </h1>
            <p className="superadmin-profile-hero-email mt-2 max-w-2xl text-xs leading-relaxed sm:text-sm">
              Manage your personal details, hospital information, subscription, password security, and account access.
            </p>
          </div>

          <div className="superadmin-profile-status-badge inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold capitalize backdrop-blur-md">
            <span className="relative flex h-2 w-2">
              {isAccountActive && (
                <span className="superadmin-profile-status-dot absolute inline-flex h-full w-full animate-ping rounded-full opacity-70" />
              )}
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${
                  isAccountActive ? "superadmin-profile-status-dot" : "bg-amber-300"
                }`}
              />
            </span>
            <span>{profile.status || "Active"} Account</span>
          </div>
        </div>
      </header>

      {/* Identity Summary Card */}
      <section className="superadmin-dashboard-panel relative grid gap-5 overflow-hidden rounded-3xl border p-5 sm:p-6 md:grid-cols-[auto_1fr_auto] md:items-center">
        <input
          ref={imageInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          onChange={uploadProfileImage}
        />

        <div className="flex min-w-0 items-center gap-4">
          <div className="relative shrink-0">
            <div className="superadmin-profile-avatar-frame rounded-full p-[3px]">
              <div className="superadmin-profile-avatar-inner flex h-20 w-20 items-center justify-center overflow-hidden rounded-full text-2xl font-black">
                {profilePhotoUrl ? (
                  <img
                    src={profilePhotoUrl}
                    alt={profile.name || "Profile"}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  initials
                )}
              </div>
            </div>
            <button
              type="button"
              disabled={uploadingImage}
              onClick={() => imageInputRef.current?.click()}
              title="Change profile photo"
              aria-label="Change profile photo"
              className="superadmin-profile-avatar-badge absolute -bottom-0.5 -right-0.5 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 shadow-md transition hover:scale-105 disabled:opacity-60"
            >
              <Camera size={14} />
            </button>
          </div>

          <div className="min-w-0">
            <h2 className="superadmin-heading truncate text-xl font-black tracking-tight">
              {profile.name || profile.username}
            </h2>
            <p className="superadmin-text-muted mt-0.5 text-xs font-medium">
              @{profile.username || "admin"} · {roleLabel} workspace
            </p>
            <span className="superadmin-dashboard-badge-primary mt-2 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.12em]">
              <ShieldCheck size={12} />
              {roleLabel}
            </span>
          </div>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-background)] px-3.5 py-3">
            <span className="superadmin-metric-slate flex h-9 w-9 shrink-0 items-center justify-center rounded-xl">
              <Mail size={15} />
            </span>
            <span className="min-w-0">
              <span className="superadmin-heading block truncate text-xs font-extrabold">
                {profile.email || "Email not set"}
              </span>
              <span className="superadmin-text-subtle mt-0.5 block text-[10px] font-semibold">
                Email address
              </span>
            </span>
          </div>

          <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-background)] px-3.5 py-3">
            <span className="superadmin-metric-gold flex h-9 w-9 shrink-0 items-center justify-center rounded-xl">
              <Phone size={15} />
            </span>
            <span className="min-w-0">
              <span className="superadmin-heading block truncate text-xs font-extrabold">
                {profile.phone || "Phone not set"}
              </span>
              <span className="superadmin-text-subtle mt-0.5 block text-[10px] font-semibold">
                Mobile number
              </span>
            </span>
          </div>

          <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-background)] px-3.5 py-3 sm:col-span-2 lg:col-span-1">
            <span className="superadmin-metric-forest flex h-9 w-9 shrink-0 items-center justify-center rounded-xl">
              <CalendarDays size={15} />
            </span>
            <span className="min-w-0">
              <span className="superadmin-heading block truncate text-xs font-extrabold">
                {memberSince}
              </span>
              <span className="superadmin-text-subtle mt-0.5 block text-[10px] font-semibold">
                Member since
              </span>
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => selectSection("personal-information")}
          className="superadmin-action-pill inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-extrabold transition"
        >
          <UserRound size={15} />
          <span>Edit Profile</span>
          <ChevronRight size={14} />
        </button>
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-[276px_minmax(0,1fr)]">
        {/* Sidebar Navigation Rail */}
        <aside className="superadmin-profile-surface rounded-3xl border p-3.5 lg:sticky lg:top-6">
          <h2 className="superadmin-profile-rail-kicker px-3 pb-3 pt-1.5 text-[10px] font-extrabold uppercase tracking-[0.18em]">
            Profile Settings
          </h2>
          <nav role="tablist" aria-label="Profile settings" className="superadmin-divider flex gap-1.5 overflow-x-auto border-t pt-2.5 lg:flex-col">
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
                  className={`inline-flex min-w-max cursor-pointer items-center gap-3 rounded-2xl px-3 py-3 text-left text-xs font-extrabold transition-all duration-200 lg:w-full ${
                    active ? "superadmin-profile-tab-active" : "superadmin-profile-tab-idle"
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                      active
                        ? "superadmin-profile-tab-icon-active shadow-sm"
                        : "superadmin-profile-tab-icon-idle"
                    }`}
                  >
                    <Icon size={16} aria-hidden="true" />
                  </span>
                  <span className="flex-1">{label}</span>
                  {active && <span className="superadmin-profile-tab-dot hidden h-2 w-2 rounded-full lg:block" />}
                </button>
              );
            })}
          </nav>

          <div className="superadmin-profile-tip-card mt-4 hidden rounded-2xl border p-4 lg:block">
            <span className="superadmin-profile-tip-icon flex h-9 w-9 items-center justify-center rounded-xl shadow-sm">
              <ShieldCheck size={17} />
            </span>
            <p className="superadmin-heading mt-3 text-xs font-extrabold">Keep your account secure</p>
            <p className="superadmin-text-muted mt-1 text-[11px] leading-5">
              Use a unique password and keep your contact details up to date.
            </p>
          </div>
        </aside>

        {/* Active Panel Area */}
        <div className="min-w-0 space-y-5">
          {activeSection === "personal-information" && (
            <div className="grid items-start gap-5 xl:grid-cols-[1.25fr_0.75fr]">
              <form
                id="profile-panel-personal-information"
                role="tabpanel"
                aria-labelledby="profile-tab-personal-information"
                onSubmit={saveProfile}
                className="superadmin-dashboard-panel rounded-3xl border p-5 sm:p-6"
              >
                <div className="superadmin-divider mb-5 flex items-center gap-3.5 border-b pb-4">
                  <span className="superadmin-metric-forest flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
                    <UserRound size={19} />
                  </span>
                  <div>
                    <h2 className="superadmin-heading text-base font-extrabold tracking-tight">
                      Personal Information
                    </h2>
                    <p className="superadmin-text-muted mt-0.5 text-xs">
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

                  <label className="block">
                    <span className={labelClass}>Role</span>
                    <input className={readOnlyInputClass} value={roleLabel} readOnly />
                  </label>

                  <label className="block sm:col-span-2">
                    <span className={labelClass}>Username</span>
                    <input
                      className={readOnlyInputClass}
                      value={profile.username}
                      readOnly
                      autoComplete="username"
                    />
                  </label>

                  <div className="sm:col-span-2">
                    <p className={labelClass}>Profile Image</p>
                    <div className="mt-2 flex min-h-[76px] flex-wrap items-center gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-background)] px-4 py-3">
                      <span className="superadmin-profile-avatar-inner flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full text-base font-black ring-2 ring-[var(--color-primary)]/40 shadow-sm">
                        {profilePhotoUrl ? (
                          <img
                            src={profilePhotoUrl}
                            alt="Profile"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          initials
                        )}
                      </span>
                      <button
                        type="button"
                        disabled={uploadingImage}
                        onClick={() => imageInputRef.current?.click()}
                        className="superadmin-profile-primary-btn inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-[11px] font-extrabold transition hover:brightness-105 disabled:opacity-60"
                      >
                        <Upload size={14} />
                        {uploadingImage ? "Uploading..." : "Change Image"}
                      </button>
                      {profile.profile_image && (
                        <button
                          type="button"
                          disabled={uploadingImage}
                          onClick={() => void removeProfileImage()}
                          className="superadmin-badge-danger inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-2 text-[11px] font-extrabold transition hover:opacity-85 disabled:opacity-60"
                        >
                          <Trash2 size={14} />
                          Remove
                        </button>
                      )}
                      <span className="superadmin-text-subtle text-[11px] font-medium">
                        JPG, PNG or WEBP · max 2 MB
                      </span>
                    </div>
                  </div>

                  <label className="block sm:col-span-2">
                    <span className={labelClass}>Address</span>
                    <textarea
                      className={`${inputClass} min-h-[88px] resize-y`}
                      value={profile.address || ""}
                      onChange={(event) => updateField("address", event.target.value)}
                      placeholder="Enter your address"
                    />
                  </label>
                </div>

                <div className="superadmin-divider mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                  <p className="superadmin-text-subtle text-[11px] font-medium">
                    Visible only to authorized Q Techx Hospital staff.
                  </p>
                  <button
                    type="submit"
                    disabled={saving}
                    className="superadmin-profile-primary-btn inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-extrabold transition hover:-translate-y-0.5 disabled:cursor-wait disabled:opacity-60"
                  >
                    {saving ? <LoaderCircle size={15} className="animate-spin" /> : <Save size={15} />}
                    {saving ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </form>

              <section className="superadmin-dashboard-panel rounded-3xl border p-5 sm:p-6">
                <div className="superadmin-divider mb-4 flex items-center gap-3 border-b pb-3.5">
                  <span className="superadmin-metric-slate flex h-10 w-10 items-center justify-center rounded-xl">
                    <Info size={17} />
                  </span>
                  <div>
                    <h2 className="superadmin-heading text-sm font-extrabold">Account Information</h2>
                    <p className="superadmin-text-muted mt-0.5 text-[11px]">
                      Your account identifiers and access details.
                    </p>
                  </div>
                </div>

                <dl className="space-y-2.5 text-xs">
                  <div className="flex justify-between gap-3 rounded-xl bg-[var(--color-background)] px-4 py-3">
                    <dt className="superadmin-text-subtle font-semibold">User ID</dt>
                    <dd className="superadmin-heading break-all text-right font-mono font-extrabold">
                      {profile.user_id}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3 rounded-xl bg-[var(--color-background)] px-4 py-3">
                    <dt className="superadmin-text-subtle font-semibold">Role</dt>
                    <dd className="superadmin-heading font-extrabold">{roleLabel}</dd>
                  </div>
                  <div className="flex justify-between gap-3 rounded-xl bg-[var(--color-background)] px-4 py-3">
                    <dt className="superadmin-text-subtle font-semibold">Status</dt>
                    <dd>
                      <span className="superadmin-badge-success rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase">
                        {profile.status || "Active"}
                      </span>
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3 rounded-xl bg-[var(--color-background)] px-4 py-3">
                    <dt className="superadmin-text-subtle font-semibold">Member since</dt>
                    <dd className="superadmin-heading font-extrabold">{memberSince}</dd>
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
              className="superadmin-dashboard-panel mx-auto max-w-2xl rounded-3xl border p-5 sm:p-6"
            >
              <div className="superadmin-divider mb-5 flex items-start gap-3 border-b pb-4">
                <span className="superadmin-metric-blue flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
                  <LockKeyhole size={18} />
                </span>
                <div>
                  <h2 className="superadmin-heading text-base font-extrabold">Change Password</h2>
                  <p className="superadmin-text-muted mt-0.5 text-xs">
                    Use at least 8 characters to keep your account secure.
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
                        className="superadmin-profile-eye-btn absolute right-2.5 top-1/2 mt-1 -translate-y-1/2 cursor-pointer rounded-lg p-1.5 transition"
                      >
                        {visiblePasswords[key] ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </span>
                  </label>
                ))}
              </div>

              <div className="superadmin-divider mt-5 flex justify-end border-t pt-4">
                <button
                  type="submit"
                  disabled={changingPassword}
                  className="superadmin-profile-primary-btn inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-extrabold transition hover:-translate-y-0.5 disabled:opacity-60"
                >
                  {changingPassword ? <LoaderCircle size={14} className="animate-spin" /> : <LockKeyhole size={14} />}
                  {changingPassword ? "Updating..." : "Update Password"}
                </button>
              </div>
            </form>
          )}

          {activeSection === "shop-information" && (
            <section
              id="profile-panel-shop-information"
              role="tabpanel"
              aria-labelledby="profile-tab-shop-information"
              className="superadmin-dashboard-panel rounded-3xl border p-5 sm:p-6"
            >
              <div className="superadmin-divider mb-5 flex flex-wrap items-center justify-between gap-3 border-b pb-4">
                <div className="flex items-center gap-3">
                  <span className="superadmin-metric-forest flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
                    <Building2 size={18} />
                  </span>
                  <div>
                    <h2 className="superadmin-heading text-base font-extrabold">
                      Hospital Information
                    </h2>
                    <p className="superadmin-text-muted mt-0.5 text-xs">
                      Branch details linked to your Q Techx Hospital account and receipts.
                    </p>
                  </div>
                </div>
                <Link
                  to="/admin/settings/location"
                  className="superadmin-action-pill inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition"
                >
                  <span>Edit Hospital Location</span>
                  <ChevronRight size={13} />
                </Link>
              </div>

              {hospitalDetailsLoading ? (
                <div className="superadmin-text-muted flex items-center gap-2.5 py-6 text-xs font-semibold" role="status">
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                  Loading hospital details...
                </div>
              ) : hospitalDetailsError ? (
                <div className="py-2" role="alert">
                  <p className="superadmin-profile-error-text text-xs font-semibold">
                    {hospitalDetailsError}
                  </p>
                  <button
                    type="button"
                    onClick={retryHospitalDetails}
                    className="superadmin-dashboard-link mt-2 cursor-pointer text-xs font-extrabold"
                  >
                    Try again
                  </button>
                </div>
              ) : (
                <dl className="grid gap-3.5 text-xs sm:grid-cols-2">
                  <div className="rounded-2xl bg-[var(--color-background)] px-4 py-3.5">
                    <dt className="superadmin-text-subtle text-[10px] font-bold uppercase tracking-[0.12em]">
                      Hospital name
                    </dt>
                    <dd className="superadmin-heading mt-1.5 break-words text-sm font-extrabold">
                      {hospitalName}
                    </dd>
                  </div>
                  <div className="rounded-2xl bg-[var(--color-background)] px-4 py-3.5">
                    <dt className="superadmin-text-subtle text-[10px] font-bold uppercase tracking-[0.12em]">
                      Receipt logo
                    </dt>
                    <dd className="mt-1.5">
                      {hospitalLogoUrl ? (
                        <img
                          src={hospitalLogoUrl}
                          alt={`${hospitalName} receipt logo`}
                          className="h-14 max-w-36 rounded-xl bg-[var(--color-surface)] p-2 object-contain shadow-xs"
                        />
                      ) : (
                        <span className="superadmin-text-muted text-sm font-semibold">Not set</span>
                      )}
                    </dd>
                  </div>
                  <div className="rounded-2xl bg-[var(--color-background)] px-4 py-3.5 sm:col-span-2">
                    <dt className="superadmin-text-subtle text-[10px] font-bold uppercase tracking-[0.12em]">
                      Address
                    </dt>
                    <dd className="superadmin-heading mt-1.5 whitespace-pre-line break-words text-sm font-semibold leading-relaxed">
                      {hospitalAddress || "Not set"}
                    </dd>
                  </div>
                  <div className="rounded-2xl bg-[var(--color-background)] px-4 py-3.5">
                    <dt className="superadmin-text-subtle text-[10px] font-bold uppercase tracking-[0.12em]">
                      City / State / PIN
                    </dt>
                    <dd className="superadmin-heading mt-1.5 break-words text-sm font-semibold leading-5">
                      {hospitalCityStatePin || "Not set"}
                    </dd>
                  </div>
                  <div className="rounded-2xl bg-[var(--color-background)] px-4 py-3.5">
                    <dt className="superadmin-text-subtle text-[10px] font-bold uppercase tracking-[0.12em]">
                      Coordinates
                    </dt>
                    <dd className="superadmin-heading mt-1.5 break-words font-mono text-sm font-semibold leading-5">
                      {hospitalCoords || "Not set"}
                    </dd>
                  </div>
                  <div className="rounded-2xl bg-[var(--color-background)] px-4 py-3.5">
                    <dt className="superadmin-text-subtle text-[10px] font-bold uppercase tracking-[0.12em]">
                      GSTIN
                    </dt>
                    <dd className="superadmin-heading mt-1.5 break-all font-mono text-sm font-bold">
                      {hospitalGstin || "Not set"}
                    </dd>
                  </div>
                  <div className="rounded-2xl bg-[var(--color-background)] px-4 py-3.5">
                    <dt className="superadmin-text-subtle text-[10px] font-bold uppercase tracking-[0.12em]">
                      Phone
                    </dt>
                    <dd className="superadmin-heading mt-1.5 break-all text-sm font-bold">
                      {hospitalPhone || "Not set"}
                    </dd>
                  </div>
                  <div className="rounded-2xl bg-[var(--color-background)] px-4 py-3.5 sm:col-span-2">
                    <dt className="superadmin-text-subtle text-[10px] font-bold uppercase tracking-[0.12em]">
                      Email
                    </dt>
                    <dd className="superadmin-heading mt-1.5 break-all text-sm font-bold">
                      {hospitalEmail || "Not set"}
                    </dd>
                  </div>
                  <div className="rounded-2xl bg-[var(--color-background)] px-4 py-3.5 sm:col-span-2">
                    <dt className="superadmin-text-subtle text-[10px] font-bold uppercase tracking-[0.12em]">
                      Receipt footer
                    </dt>
                    <dd className="superadmin-heading mt-1.5 whitespace-pre-line break-words text-sm font-semibold leading-relaxed">
                      {hospitalFooter || "Not set"}
                    </dd>
                  </div>
                </dl>
              )}
            </section>
          )}

          {activeSection === "subscription" && (
            <section
              id="profile-panel-subscription"
              role="tabpanel"
              aria-labelledby="profile-tab-subscription"
              className="superadmin-dashboard-panel rounded-3xl border p-5 sm:p-6"
            >
              <div className="superadmin-divider mb-5 flex items-center gap-3 border-b pb-4">
                <span className="superadmin-metric-indigo flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
                  <CreditCard size={18} />
                </span>
                <div>
                  <h2 className="superadmin-heading text-base font-extrabold">Subscription</h2>
                  <p className="superadmin-text-muted mt-0.5 text-xs">
                    Review your hospital plan, term, status, and payment history.
                  </p>
                </div>
              </div>

              {subscriptionLoading ? (
                <div className="superadmin-text-muted flex items-center gap-2.5 py-6 text-xs font-semibold" role="status">
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                  Loading subscription details...
                </div>
              ) : subscriptionError ? (
                <div className="py-2" role="alert">
                  <p className="superadmin-profile-error-text text-xs font-semibold">
                    {subscriptionError}
                  </p>
                  <button
                    type="button"
                    onClick={() => void loadSubscription()}
                    className="superadmin-dashboard-link mt-2 cursor-pointer text-xs font-extrabold"
                  >
                    Try again
                  </button>
                </div>
              ) : !subscriptionData?.branch ? (
                <div className="rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-background)] p-8 text-center">
                  <CreditCard className="superadmin-icon-muted mx-auto h-8 w-8" />
                  <p className="superadmin-heading mt-3 text-sm font-extrabold">
                    No hospital subscription is linked to this account
                  </p>
                  <p className="superadmin-text-muted mt-1 text-xs">
                    Contact your Super Admin if this seems incorrect.
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {[
                      ["Hospital", subscriptionData.branch.name || "—"],
                      ["Plan", subscriptionData.plan?.name || "No plan assigned"],
                      ["Status", subscriptionData.subscription?.status || "Unknown"],
                      ["Duration", subscriptionData.subscription?.duration || "—"],
                      ["Starts", dateLabel(subscriptionData.subscription?.startDate)],
                      [
                        "Expires",
                        subscriptionData.subscription?.isLifetime
                          ? "Lifetime"
                          : dateLabel(subscriptionData.subscription?.endDate),
                      ],
                      [
                        "Days remaining",
                        subscriptionData.subscription?.isLifetime
                          ? "Unlimited"
                          : (subscriptionData.subscription?.daysRemaining ?? "—"),
                      ],
                      ["Total paid", currencyLabel(subscriptionData.summary?.totalPaidAmount)],
                    ].map(([label, value]) => (
                      <div
                        key={label}
                        className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-background)] p-4"
                      >
                        <p className="superadmin-text-subtle text-[10px] font-bold uppercase tracking-[0.12em]">
                          {label}
                        </p>
                        <p className="superadmin-heading mt-1.5 break-words text-sm font-extrabold capitalize">
                          {value}
                        </p>
                      </div>
                    ))}
                  </div>

                  {subscriptionData.plan?.features &&
                    Object.entries(subscriptionData.plan.features).some(([, enabled]) => Boolean(enabled)) && (
                      <div>
                        <h3 className="superadmin-profile-label mb-2 text-[10px] font-extrabold uppercase tracking-[0.12em]">
                          Included Features
                        </h3>
                        <div className="flex flex-wrap gap-2">
                          {Object.entries(subscriptionData.plan.features)
                            .filter(([, enabled]) => Boolean(enabled))
                            .map(([feature]) => (
                              <span
                                key={feature}
                                className="superadmin-badge-success rounded-full border px-3 py-1 text-xs font-bold capitalize"
                              >
                                {feature.replace(/[_-]/g, " ")}
                              </span>
                            ))}
                        </div>
                      </div>
                    )}

                  <div>
                    <h3 className="superadmin-profile-label mb-2 text-[10px] font-extrabold uppercase tracking-[0.12em]">
                      Recent Payments
                    </h3>
                    {(subscriptionData.recentPayments || []).length === 0 ? (
                      <p className="superadmin-text-muted rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-4 py-3 text-xs font-medium">
                        No payments recorded.
                      </p>
                    ) : (
                      <div className="superadmin-table-wrapper overflow-x-auto rounded-2xl border">
                        <table className="w-full min-w-[600px] border-separate border-spacing-0 text-left text-xs">
                          <thead className="superadmin-table-header text-[10px] uppercase tracking-wider">
                            <tr>
                              <th className="border-b px-4 py-3">Payment</th>
                              <th className="border-b px-4 py-3">Date</th>
                              <th className="border-b px-4 py-3">Amount</th>
                              <th className="border-b px-4 py-3">Status</th>
                              <th className="border-b px-4 py-3">Transaction</th>
                            </tr>
                          </thead>
                          <tbody>
                            {subscriptionData.recentPayments.map((payment) => (
                              <tr key={payment.id} className="superadmin-table-row">
                                <td className="superadmin-heading px-4 py-3 font-bold">
                                  {payment.planName}
                                </td>
                                <td className="superadmin-text-muted px-4 py-3">
                                  {dateTimeLabel(payment.date)}
                                </td>
                                <td className="superadmin-heading px-4 py-3 font-bold tabular-nums">
                                  {currencyLabel(payment.amount)}
                                </td>
                                <td className="superadmin-text-body px-4 py-3 capitalize">
                                  {payment.status}
                                </td>
                                <td className="superadmin-text-muted px-4 py-3 font-mono">
                                  {payment.transactionId}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>
          )}

          {activeSection === "account-actions" && (
            <section
              id="profile-panel-account-actions"
              role="tabpanel"
              aria-labelledby="profile-tab-account-actions"
              className="grid gap-5 md:grid-cols-2"
            >
              <article className="superadmin-dashboard-panel flex flex-col justify-between rounded-3xl border p-6">
                <div className="flex items-start gap-3.5">
                  <span className="superadmin-metric-forest flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
                    <LogOut size={18} />
                  </span>
                  <div>
                    <h2 className="superadmin-heading text-base font-extrabold">Sign out</h2>
                    <p className="superadmin-text-muted mt-1.5 text-sm leading-5">
                      End your current admin session on this device.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="superadmin-action-pill mt-6 inline-flex min-h-11 w-fit cursor-pointer items-center justify-center gap-2 rounded-xl border px-5 py-2.5 text-xs font-extrabold transition"
                >
                  <LogOut size={15} />
                  <span>Logout</span>
                </button>
              </article>

              <article className="flex flex-col justify-between rounded-3xl border border-rose-200 bg-rose-50/70 p-6 shadow-sm">
                <div className="flex items-start gap-3.5">
                  <span className="superadmin-metric-rust flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
                    <Trash2 size={18} />
                  </span>
                  <div>
                    <h2 className="text-base font-extrabold text-rose-900">
                      Deactivate account
                    </h2>
                    <p className="mt-1.5 text-sm leading-5 text-rose-800/80">
                      You will be signed out and unable to sign in. Your account and hospital data will be retained; a Super Admin can reactivate it later.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDeactivationDialog(true)}
                  className="mt-6 inline-flex min-h-11 w-fit cursor-pointer items-center justify-center gap-2 rounded-xl bg-rose-700 px-5 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-rose-800"
                >
                  <Trash2 size={15} />
                  <span>Deactivate Account</span>
                </button>
              </article>
            </section>
          )}
        </div>
      </div>

      {/* Deactivation Modal */}
      {showDeactivationDialog &&
        createPortal(
          <div
            className="superadmin-modal-backdrop fixed inset-0 z-[120] flex items-center justify-center p-4 backdrop-blur-sm"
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
              className="superadmin-modal-shell w-full max-w-md overflow-hidden rounded-3xl border"
            >
              <div className="bg-gradient-to-r from-rose-800 to-rose-600 px-6 py-5 text-white">
                <span className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-white/10">
                  <Trash2 size={18} />
                </span>
                <h2 id="deactivate-account-title" className="text-lg font-black">
                  Deactivate your account?
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-rose-50">
                  You will be signed out immediately. Your account and hospital data will be retained, and a Super Admin can reactivate your account later.
                </p>
              </div>
              <div className="space-y-4 p-6">
                <label className="block">
                  <span className={labelClass}>Current Password</span>
                  <span className="relative block">
                    <input
                      className={`${inputClass} pr-11`}
                      type={showDeactivationPassword ? "text" : "password"}
                      value={deactivationPassword}
                      onChange={(event) => setDeactivationPassword(event.target.value)}
                      autoComplete="current-password"
                      placeholder="Enter your current password"
                      required
                    />
                    <button
                      type="button"
                      aria-label={
                        showDeactivationPassword ? "Hide current password" : "Show current password"
                      }
                      onClick={() => setShowDeactivationPassword((visible) => !visible)}
                      className="superadmin-profile-eye-btn absolute right-2.5 top-1/2 mt-1 -translate-y-1/2 cursor-pointer rounded-lg p-1.5 transition"
                    >
                      {showDeactivationPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </span>
                </label>

                <div className="superadmin-modal-footer flex justify-end gap-2.5 border-t pt-4">
                  <button
                    type="button"
                    disabled={deactivating}
                    onClick={closeDeactivationDialog}
                    className="superadmin-action-pill min-h-10 cursor-pointer rounded-xl border px-4 py-2 text-xs font-extrabold transition disabled:opacity-60"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={deactivating}
                    className="min-h-10 cursor-pointer rounded-xl bg-rose-700 px-4 py-2 text-xs font-extrabold text-white transition hover:bg-rose-800 disabled:cursor-wait disabled:opacity-60"
                  >
                    {deactivating ? "Deactivating..." : "Confirm Deactivation"}
                  </button>
                </div>
              </div>
            </form>
          </div>,
          document.body,
        )}
    </main>
  );
};

export default Profile;
