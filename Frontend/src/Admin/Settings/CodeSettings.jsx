import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  Building2,
  CreditCard,
  Hash,
  Layers,
  LoaderCircle,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "react-hot-toast";
import api from "../../api";

const ADMIN_CODE_TYPES = [
  { key: "vehicle", label: "Resource / Equipment", hint: "Hospital equipment & supplies", icon: Layers, tone: "superadmin-metric-forest" },
  { key: "booking", label: "Appointment", hint: "Patient appointments & visits", icon: CreditCard, tone: "superadmin-metric-burgundy" },
  { key: "customer", label: "Patient", hint: "Registered patient records", icon: Users, tone: "superadmin-metric-slate" },
  { key: "category", label: "Department", hint: "Medical departments & wards", icon: Layers, tone: "superadmin-metric-indigo" },
  { key: "driver", label: "Doctor / Staff", hint: "Doctors & hospital staff", icon: Users, tone: "superadmin-metric-gold" },
  { key: "expense", label: "Billing / Expense", hint: "Hospital invoices & expenses", icon: CreditCard, tone: "superadmin-metric-teal" },
  { key: "banner", label: "Banner", hint: "Hospital announcement banners", icon: Sparkles, tone: "superadmin-metric-blue" },
  { key: "video", label: "Media", hint: "Hospital & care videos", icon: Sparkles, tone: "superadmin-metric-rust" },
  { key: "review", label: "Feedback", hint: "Patient reviews & feedback", icon: ShieldCheck, tone: "superadmin-metric-forest" },
];

const SUPERADMIN_CODE_TYPES = [
  { key: "branch", label: "Hospital Branch", hint: "Hospital campuses & clinics", icon: Building2, tone: "superadmin-metric-forest" },
  { key: "customer", label: "User / Admin Account", hint: "Registered Q Techx Hospital users", icon: Users, tone: "superadmin-metric-slate" },
  { key: "material", label: "Medical Supply / Stock", hint: "Medicines, equipment & inventory", icon: ShieldCheck, tone: "superadmin-metric-indigo" },
  { key: "sale", label: "Payment / Transaction", hint: "Subscription & billing records", icon: CreditCard, tone: "superadmin-metric-burgundy" },
];

function formatPreview(shopPrefix, separator, config) {
  const safePrefix = (shopPrefix || "QT").trim().toUpperCase() || "QT";
  const safeCode = (config?.prefix || "HP").trim().toUpperCase() || "HP";
  const safeDigits = Math.min(8, Math.max(1, Number(config?.digits) || 3));
  return [safePrefix, safeCode, "1".padStart(safeDigits, "0")].join(separator || "-");
}

function getSettingsPayload(settings, codeTypes) {
  return {
    shopPrefix: String(settings.shopPrefix || "").trim().toUpperCase(),
    separator: settings.separator || "-",
    codes: Object.fromEntries(
      codeTypes.map(({ key }) => [
        key,
        {
          prefix: String(settings.codes?.[key]?.prefix || "").trim().toUpperCase(),
          digits: Number(settings.codes?.[key]?.digits) || 3,
        },
      ]),
    ),
  };
}

const CodeSettings = ({ backTo = "/admin/settings", scope = "admin" }) => {
  const codeTypes = scope === "superadmin" ? SUPERADMIN_CODE_TYPES : ADMIN_CODE_TYPES;
  const [settings, setSettings] = useState(null);
  const [savedSettings, setSavedSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadedScope, setLoadedScope] = useState(null);

  const loadSettings = useCallback(async (signal) => {
    const { data } = await api.get("/code-settings", {
      params: { scope },
      ...(signal ? { signal } : {}),
    });
    return data;
  }, [scope]);

  useEffect(() => {
    const controller = new AbortController();
    loadSettings(controller.signal)
      .then((data) => {
        setSettings(data);
        setSavedSettings(data);
        setLoadedScope(scope);
        setLoadError("");
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        console.error("Failed to load code settings:", error);
        const message = error.response?.data?.message || "Could not load code settings.";
        setSettings(null);
        setSavedSettings(null);
        setLoadedScope(scope);
        setLoadError(message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [loadSettings, scope]);

  const retryLoad = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const data = await loadSettings();
      setSettings(data);
      setSavedSettings(data);
      setLoadedScope(scope);
    } catch (error) {
      console.error("Failed to load code settings:", error);
      const message = error.response?.data?.message || "Could not load code settings.";
      setLoadError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const updateSetting = (field, value) => {
    setSettings((current) => ({ ...current, [field]: value }));
  };

  const updateCode = (key, field, value) => {
    setSettings((current) => ({
      ...current,
      codes: {
        ...current.codes,
        [key]: { ...current.codes?.[key], [field]: value },
      },
    }));
  };

  const hasChanges =
    loadedScope === scope && settings && savedSettings
      ? JSON.stringify(getSettingsPayload(settings, codeTypes)) !==
        JSON.stringify(getSettingsPayload(savedSettings, codeTypes))
      : false;

  const handleReset = () => {
    if (savedSettings) {
      setSettings(savedSettings);
    }
  };

  const saveSettings = async (event) => {
    event.preventDefault();
    if (!settings || saving || !hasChanges) return;
    setSaving(true);
    try {
      const payload = getSettingsPayload(settings, codeTypes);
      const { data } = await api.put("/code-settings", payload, { params: { scope } });
      setSettings(data);
      setSavedSettings(data);
      toast.success("Code settings updated successfully.");
    } catch (error) {
      console.error("Failed to save code settings:", error);
      toast.error(error.response?.data?.message || "Could not save code settings.");
    } finally {
      setSaving(false);
    }
  };

  const firstType = codeTypes[0];
  const samplePreview = settings
    ? formatPreview(settings.shopPrefix, settings.separator, settings.codes?.[firstType?.key])
    : "QT-HP-001";

  return (
    <main className="mx-auto w-full max-w-[1400px] space-y-6 pb-10">
      {/* HERO BANNER */}
      <section className="superadmin-profile-hero relative isolate overflow-hidden rounded-[28px] border p-6 sm:p-8">
        <div aria-hidden="true" className="superadmin-profile-hero-ring absolute -right-20 -top-32 -z-10 h-80 w-80 rounded-full border-[34px]" />
        <div aria-hidden="true" className="superadmin-profile-hero-glow-gold absolute -bottom-28 right-1/3 -z-10 h-56 w-56 rounded-full blur-3xl" />
        <div aria-hidden="true" className="superadmin-profile-hero-glow-primary absolute -left-20 -top-24 -z-10 h-64 w-64 rounded-full blur-3xl" />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={backTo}
                className="superadmin-hero-secondary-button inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-wider backdrop-blur-md transition"
              >
                <ArrowLeft size={12} />
                Back to Settings
              </Link>
              <span className="superadmin-profile-role-badge rounded-full border px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.16em]">
                Record Identifiers
              </span>
              {settings && (
                <span className={hasChanges ? "superadmin-code-status-dirty inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold" : "superadmin-profile-status-badge inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold"}>
                  <span aria-hidden="true" className={hasChanges ? "superadmin-code-dot-dirty h-1.5 w-1.5 rounded-full" : "superadmin-profile-status-dot h-1.5 w-1.5 animate-pulse rounded-full"} />
                  {hasChanges ? "Unsaved changes" : "Synced"}
                </span>
              )}
            </div>

            <h2 className="superadmin-profile-hero-name text-2xl font-black tracking-tight sm:text-4xl">
              Code <span className="superadmin-dashboard-accent">Generation</span>
            </h2>
            <p className="superadmin-profile-hero-email text-xs leading-relaxed sm:text-sm">
              {scope === "superadmin"
                ? "Customize hospital prefixes, separators, type codes, and sequence lengths for Q Techx Hospital branches, users, medical supplies, and payments."
                : "Customize the hospital prefix, record type codes, separators, and sequence padding for newly generated hospital records."}
            </p>
          </div>

          <div className="superadmin-settings-hero-pill flex min-w-[230px] items-center gap-3.5 rounded-2xl border px-4 py-3.5 backdrop-blur-md">
            <span className="superadmin-profile-code-icon flex h-12 w-12 shrink-0 items-center justify-center rounded-xl">
              <Hash size={22} />
            </span>
            <div>
              <p className="superadmin-profile-hero-meta text-[10px] font-bold uppercase tracking-[0.14em]">
                Sample Format
              </p>
              <p className="superadmin-profile-hero-name mt-0.5 font-mono text-lg font-black tracking-wide">
                {samplePreview}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FORM CARD */}
      <form onSubmit={saveSettings} className="space-y-6">
        {loading || loadedScope !== scope ? (
          <div role="status" aria-label="Loading code settings" className="superadmin-dashboard-panel space-y-5 rounded-3xl border p-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="superadmin-skeleton h-16 animate-pulse rounded-2xl" />
              <div className="superadmin-skeleton h-16 animate-pulse rounded-2xl" />
            </div>
            <div className="superadmin-skeleton h-64 animate-pulse rounded-2xl" />
            <p className="superadmin-text-muted flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-widest">
              <LoaderCircle size={15} className="animate-spin" />
              Loading Code Settings...
            </p>
          </div>
        ) : settings ? (
          <>
            {/* Prefix & Separator Panel */}
            <section className="superadmin-dashboard-panel rounded-3xl border p-5 sm:p-6">
              <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span aria-hidden="true" className="superadmin-panel-bar mt-0.5 h-9 w-1.5 shrink-0 rounded-full" />
                  <div>
                    <h3 className="superadmin-heading text-base font-extrabold tracking-tight">Global Format Rules</h3>
                    <p className="superadmin-text-muted mt-0.5 text-xs">Applies across every generated identifier in this scope</p>
                  </div>
                </div>
                <span className="superadmin-dashboard-badge-accent rounded-full border px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider">
                  {codeTypes.length} Record Types
                </span>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <label className="superadmin-profile-label block text-[10px] font-extrabold uppercase tracking-[0.12em]">
                  Hospital Prefix
                  <input
                    value={settings.shopPrefix || ""}
                    onChange={(event) =>
                      updateSetting(
                        "shopPrefix",
                        event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10),
                      )
                    }
                    maxLength={10}
                    required
                    placeholder="QT"
                    className="superadmin-profile-input mt-2 w-full rounded-xl border px-4 py-3 font-mono text-sm font-black uppercase tracking-wider outline-none transition"
                  />
                  <span className="superadmin-text-subtle mt-1.5 block text-[11px] font-medium normal-case tracking-normal">
                    Short hospital code shown at the start of every record ID (1–10 letters or digits).
                  </span>
                </label>

                <label className="superadmin-profile-label block text-[10px] font-extrabold uppercase tracking-[0.12em]">
                  Code Separator
                  <select
                    value={settings.separator || "-"}
                    onChange={(event) => updateSetting("separator", event.target.value)}
                    className="superadmin-profile-input mt-2 w-full rounded-xl border px-4 py-3 text-sm font-bold outline-none transition"
                  >
                    <option value="-">Hyphen ( - )</option>
                    <option value="_">Underscore ( _ )</option>
                    <option value="/">Slash ( / )</option>
                  </select>
                  <span className="superadmin-text-subtle mt-1.5 block text-[11px] font-medium normal-case tracking-normal">
                    Character placed between hospital prefix, type code, and sequence number.
                  </span>
                </label>
              </div>
            </section>

            {/* Record Types Table Panel */}
            <section className="superadmin-dashboard-panel rounded-3xl border p-5 sm:p-6">
              <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span aria-hidden="true" className="superadmin-panel-bar mt-0.5 h-9 w-1.5 shrink-0 rounded-full" />
                  <div>
                    <h3 className="superadmin-heading text-base font-extrabold tracking-tight">Record Type Codes</h3>
                    <p className="superadmin-text-muted mt-0.5 text-xs">Edit each type prefix and sequence digit length with live previews</p>
                  </div>
                </div>
                <span className="superadmin-dashboard-badge-primary rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-wider">
                  Live Preview
                </span>
              </div>

              <div className="superadmin-table-wrapper overflow-x-auto rounded-2xl border">
                <table className="w-full min-w-[660px] border-separate border-spacing-0 text-left text-sm">
                  <thead>
                    <tr className="superadmin-table-header text-[10px] font-extrabold uppercase tracking-[0.12em]">
                      <th className="rounded-tl-xl border-b px-5 py-4">Record Type</th>
                      <th className="border-b px-4 py-4">Type Code</th>
                      <th className="border-b px-4 py-4">Number Length</th>
                      <th className="rounded-tr-xl border-b px-5 py-4">Live Example</th>
                    </tr>
                  </thead>
                  <tbody>
                    {codeTypes.map(({ key, label, hint, icon: Icon, tone }) => {
                      const config = settings.codes?.[key] || { prefix: "XX", digits: 3 };
                      const preview = formatPreview(settings.shopPrefix, settings.separator, config);

                      return (
                        <tr key={key} className="superadmin-table-row transition-colors">
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-3">
                              <span className={`${tone} flex h-10 w-10 shrink-0 items-center justify-center rounded-xl`}>
                                <Icon size={18} />
                              </span>
                              <div>
                                <p className="superadmin-heading font-extrabold">{label}</p>
                                <p className="superadmin-text-muted text-[11px]">{hint}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-4">
                            <input
                              aria-label={`${label} type code`}
                              value={config.prefix}
                              onChange={(event) =>
                                updateCode(
                                  key,
                                  "prefix",
                                  event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12),
                                )
                              }
                              maxLength={12}
                              required
                              className="superadmin-profile-input w-28 rounded-xl border px-3 py-2 font-mono text-sm font-black uppercase outline-none transition"
                            />
                          </td>
                          <td className="px-4 py-4">
                            <input
                              aria-label={`${label} number length`}
                              type="number"
                              min="1"
                              max="8"
                              value={config.digits}
                              onChange={(event) => updateCode(key, "digits", event.target.value)}
                              required
                              className="superadmin-profile-input w-24 rounded-xl border px-3 py-2 text-sm font-bold tabular-nums outline-none transition"
                            />
                          </td>
                          <td className="px-5 py-4">
                            <span className="superadmin-table-cell-accent inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 font-mono text-xs font-extrabold tracking-wide shadow-sm">
                              <Hash size={13} />
                              {preview}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Footer Actions */}
              <div className="superadmin-divider mt-6 flex flex-wrap items-center justify-between gap-4 border-t pt-5">
                <p className="superadmin-text-muted max-w-xl text-xs leading-5">
                  {scope === "superadmin"
                    ? "Existing hospital branch, user, medical supply, and payment records keep their original IDs. Updated rules apply to newly generated records."
                    : "Changes apply to newly generated hospital codes. Existing records keep their original IDs."}
                </p>

                <div className="flex items-center gap-2.5">
                  {hasChanges && (
                    <button
                      type="button"
                      onClick={handleReset}
                      className="superadmin-action-pill inline-flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-xs font-bold transition"
                    >
                      <RotateCcw size={14} />
                      Reset
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={saving || !hasChanges}
                    className="superadmin-profile-primary-btn inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-extrabold transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
                  >
                    {saving ? <LoaderCircle size={14} className="animate-spin" /> : <Save size={14} />}
                    {saving ? "Saving..." : "Save Code Settings"}
                  </button>
                </div>
              </div>
            </section>
          </>
        ) : (
          <section role="alert" className="superadmin-profile-error-card rounded-3xl border p-8 text-center">
            <h3 className="superadmin-heading text-lg font-extrabold">Code settings could not be loaded</h3>
            <p className="superadmin-profile-error-text mt-1 text-sm">
              {loadError || "Please check your connection and try again."}
            </p>
            <button
              type="button"
              onClick={() => void retryLoad()}
              className="superadmin-profile-primary-btn mt-5 inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-extrabold transition hover:-translate-y-0.5"
            >
              <RefreshCw size={14} />
              Try again
            </button>
          </section>
        )}
      </form>
    </main>
  );
};

export default CodeSettings;
