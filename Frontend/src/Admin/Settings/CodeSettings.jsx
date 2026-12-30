import { useCallback, useEffect, useMemo, useState } from "react";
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
import { useAuth } from "../../PrivateRouter/AuthContext";

const ADMIN_CODE_TYPES = [
  { key: "expense", label: "Expense", hint: "Spending & receipts", icon: CreditCard, tone: "bg-teal-50 text-teal-700 ring-1 ring-teal-200/80" },
  { key: "income", label: "Income", hint: "Earnings & salary records", icon: CreditCard, tone: "bg-emerald-900/[0.08] text-sidebar ring-1 ring-emerald-900/10" },
  { key: "transfer", label: "Transfer", hint: "Money transferred between accounts", icon: Layers, tone: "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80" },
  { key: "customer", label: "Customer", hint: "Customer records", icon: Users, tone: "bg-slate-100 text-slate-700 ring-1 ring-slate-200" },
  { key: "category", label: "Category", hint: "Expense & income categories", icon: Layers, tone: "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80" },
  { key: "diary", label: "Diary", hint: "Personal diary entries", icon: ShieldCheck, tone: "bg-amber-500/12 text-amber-700 ring-1 ring-amber-500/20" },
  { key: "memory", label: "Memory", hint: "Photos, videos & memories", icon: Sparkles, tone: "bg-orange-50 text-orange-700 ring-1 ring-orange-200/80" },
  { key: "todo", label: "To-Do", hint: "Tasks & reminders", icon: ShieldCheck, tone: "bg-sky-50 text-sky-700 ring-1 ring-sky-200/80" },
  { key: "calendar", label: "Calendar", hint: "Calendar events & reminders", icon: Sparkles, tone: "bg-rose-50 text-rose-700 ring-1 ring-rose-200/80" },
];

const SUPERADMIN_CODE_TYPES = [
  { key: "branch", label: "Workspace Branch", hint: "Connected workspaces", icon: Building2, tone: "bg-emerald-900/[0.08] text-sidebar ring-1 ring-emerald-900/10" },
  { key: "customer", label: "User / Admin Account", hint: "Registered Life Ledger users", icon: Users, tone: "bg-slate-100 text-slate-700 ring-1 ring-slate-200" },
  { key: "material", label: "Inventory / Record", hint: "Saved assets & entries", icon: ShieldCheck, tone: "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80" },
  { key: "sale", label: "Payment / Transaction", hint: "Income & transfer records", icon: CreditCard, tone: "bg-rose-50 text-rose-700 ring-1 ring-rose-200/80" },
];

function formatPreview(shopPrefix, separator, config) {
  const safePrefix = (shopPrefix || "LL").trim().toUpperCase() || "LL";
  const safeCode = (config?.prefix || "REC").trim().toUpperCase() || "REC";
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

function getDefaultCodeSettings(codeTypes, usernamePrefix = "LL") {
  return {
    shopPrefix: usernamePrefix,
    separator: "-",
    codes: Object.fromEntries(
      codeTypes.map(({ key }) => [
        key,
        {
          prefix: key.slice(0, 3).toUpperCase(),
          digits: 3,
        },
      ]),
    ),
  };
}

const CodeSettings = ({ backTo = "/admin/settings", scope = "admin" }) => {
  const { user } = useAuth();
  const loginPrefix = String(user?.username || user?.name || "LL")
    .replace(/[^A-Z0-9]/gi, "")
    .slice(0, 2)
    .toUpperCase() || "LL";
  const codeTypes = useMemo(
    () => scope === "superadmin" ? SUPERADMIN_CODE_TYPES : ADMIN_CODE_TYPES,
    [scope],
  );
  const [settings, setSettings] = useState(null);
  const [savedSettings, setSavedSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadedScope, setLoadedScope] = useState(null);

  const loadSettings = useCallback(async (signal) => {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    const loginName = String(user?.username || user?.name || "LL")
      .replace(/[^A-Z0-9]/gi, "")
      .slice(0, 2)
      .toUpperCase() || "LL";
    const storageKey = `life-ledger-code-settings-${scope}`;
    const saved = localStorage.getItem(storageKey);
    if (!saved) return getDefaultCodeSettings(codeTypes, loginName);

    try {
      return { ...getDefaultCodeSettings(codeTypes, loginName), ...JSON.parse(saved) };
    } catch {
      return getDefaultCodeSettings(codeTypes, loginName);
    }
  }, [scope, codeTypes, user]);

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
      localStorage.setItem(`life-ledger-code-settings-${scope}`, JSON.stringify(payload));
      setSettings(payload);
      setSavedSettings(payload);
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
    : "LL-REC-001";

  return (
    <main className="mx-auto w-full max-w-[1400px] space-y-6 pb-10">
      {/* HERO BANNER */}
      <section className="relative isolate overflow-hidden rounded-3xl border border-sidebar-gold/20 bg-sidebar p-6 text-white shadow-[0_20px_50px_-24px_rgba(10,38,27,0.45)] sm:p-7">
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

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={backTo}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white/90 backdrop-blur-md transition hover:border-sidebar-gold-light/50 hover:bg-white/18"
              >
                <ArrowLeft size={12} />
                Back to Settings
              </Link>
              <span className="rounded-full border border-sidebar-gold-light/30 bg-sidebar-gold/12 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-sidebar-gold-soft">
                Record Identifiers
              </span>
              {settings && (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold ${
                    hasChanges
                      ? "border-amber-300/40 bg-amber-400/15 text-amber-100"
                      : "border-emerald-300/35 bg-emerald-400/15 text-emerald-100"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 rounded-full ${
                      hasChanges ? "bg-amber-300" : "animate-pulse bg-emerald-300"
                    }`}
                  />
                  {hasChanges ? "Unsaved changes" : "Synced"}
                </span>
              )}
            </div>

            <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Code{" "}
              <span className="bg-gradient-to-r from-sidebar-gold-soft via-sidebar-gold-light to-sidebar-gold bg-clip-text text-transparent">
                Generation
              </span>
            </h2>
            <p className="text-xs leading-relaxed text-white/75 sm:text-sm">
              Customize your Life Ledger prefix, record type codes, separators, and sequence padding for newly generated IDs.
            </p>
          </div>

          <div className="flex min-w-[230px] items-center gap-3.5 rounded-2xl border border-sidebar-gold-light/25 bg-white/[0.08] px-4 py-3.5 backdrop-blur-md">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-sidebar-gold/20 text-sidebar-gold-soft ring-1 ring-sidebar-gold-light/30">
              <Hash size={22} />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-sidebar-gold-cream/70">
                Sample Format
              </p>
              <p className="mt-0.5 font-mono text-lg font-extrabold tracking-wide text-white">
                {samplePreview}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FORM CARD */}
      <form onSubmit={saveSettings} className="space-y-6">
        {loading || loadedScope !== scope ? (
          <div role="status" aria-label="Loading code settings" className="space-y-5 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="h-16 animate-pulse rounded-xl bg-slate-200/70" />
              <div className="h-16 animate-pulse rounded-xl bg-slate-200/70" />
            </div>
            <div className="h-64 animate-pulse rounded-xl bg-slate-200/70" />
            <p className="flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-400">
              <LoaderCircle size={15} className="animate-spin text-sidebar" />
              Loading Code Settings...
            </p>
          </div>
        ) : settings ? (
          <>
            {/* Prefix & Separator Panel */}
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] sm:p-6">
              <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-start gap-3">
                  <span aria-hidden="true" className="mt-0.5 h-9 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-sidebar-gold-light to-sidebar" />
                  <div>
                    <h3 className="text-base font-bold tracking-tight text-slate-900">Global Format Rules</h3>
                    <p className="mt-0.5 text-xs text-slate-500">Applies across every generated identifier in this scope.</p>
                  </div>
                </div>
                <span className="rounded-full border border-sidebar-gold/30 bg-sidebar-gold/12 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-800">
                  {codeTypes.length} Record Types
                </span>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <label className="block text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
                  Life Ledger Prefix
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
                    placeholder={loginPrefix}
                    className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 font-mono text-sm font-bold uppercase tracking-wider text-slate-800 outline-none transition hover:border-slate-300 focus:border-sidebar focus:bg-white focus:ring-3 focus:ring-sidebar/10"
                  />
                  <span className="mt-1.5 block text-[11px] font-medium normal-case tracking-normal text-slate-400">
                    Short prefix shown at the start of every record ID (1–10 letters or digits).
                  </span>
                </label>

                <label className="block text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
                  Code Separator
                  <select
                    value={settings.separator || "-"}
                    onChange={(event) => updateSetting("separator", event.target.value)}
                    className="mt-2 h-11 w-full cursor-pointer rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-sm font-semibold text-slate-800 outline-none transition hover:border-slate-300 focus:border-sidebar focus:bg-white focus:ring-3 focus:ring-sidebar/10"
                  >
                    <option value="-">Hyphen ( - )</option>
                    <option value="_">Underscore ( _ )</option>
                    <option value="/">Slash ( / )</option>
                  </select>
                  <span className="mt-1.5 block text-[11px] font-medium normal-case tracking-normal text-slate-400">
                    Character placed between Life Ledger prefix, type code, and sequence number.
                  </span>
                </label>
              </div>
            </section>

            {/* Record Types Table Panel */}
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] sm:p-6">
              <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-start gap-3">
                  <span aria-hidden="true" className="mt-0.5 h-9 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-sidebar-gold-light to-sidebar" />
                  <div>
                    <h3 className="text-base font-bold tracking-tight text-slate-900">Record Type Codes</h3>
                    <p className="mt-0.5 text-xs text-slate-500">Edit each type prefix and sequence digit length with live previews.</p>
                  </div>
                </div>
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                  Live Preview
                </span>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-slate-200/80">
                <table className="w-full min-w-[660px] border-separate border-spacing-0 text-left text-sm">
                  <thead>
                    <tr className="bg-sidebar text-[10px] font-bold uppercase tracking-[0.12em] text-sidebar-gold-dot">
                      <th className="border-b border-sidebar-gold/25 px-5 py-3.5">Record Type</th>
                      <th className="border-b border-sidebar-gold/25 px-4 py-3.5">Type Code</th>
                      <th className="border-b border-sidebar-gold/25 px-4 py-3.5">Number Length</th>
                      <th className="border-b border-sidebar-gold/25 px-5 py-3.5">Live Example</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {codeTypes.map(({ key, label, hint, icon: Icon, tone }) => {
                      const config = settings.codes?.[key] || { prefix: "XX", digits: 3 };
                      const preview = formatPreview(settings.shopPrefix, settings.separator, config);

                      return (
                        <tr key={key} className="transition-colors hover:bg-slate-50/70">
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-3">
                              <span className={`${tone} flex h-10 w-10 shrink-0 items-center justify-center rounded-xl`}>
                                <Icon size={18} />
                              </span>
                              <div>
                                <p className="font-bold text-slate-900">{label}</p>
                                <p className="text-[11px] text-slate-500">{hint}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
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
                              className="h-10 w-28 rounded-xl border border-slate-200 bg-slate-50/70 px-3 font-mono text-sm font-bold uppercase text-slate-800 outline-none transition hover:border-slate-300 focus:border-sidebar focus:bg-white focus:ring-3 focus:ring-sidebar/10"
                            />
                          </td>
                          <td className="px-4 py-3.5">
                            <input
                              aria-label={`${label} number length`}
                              type="number"
                              min="1"
                              max="8"
                              value={config.digits}
                              onChange={(event) => updateCode(key, "digits", event.target.value)}
                              required
                              className="h-10 w-24 rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-sm font-bold tabular-nums text-slate-800 outline-none transition hover:border-slate-300 focus:border-sidebar focus:bg-white focus:ring-3 focus:ring-sidebar/10"
                            />
                          </td>
                          <td className="px-5 py-3.5">
                            <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-900/15 bg-emerald-900/[0.06] px-3 py-1.5 font-mono text-xs font-bold tracking-wide text-sidebar">
                              <Hash size={13} className="text-sidebar-gold" />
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
              <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-5">
                <p className="max-w-xl text-xs leading-5 text-slate-500">
                  Existing records keep their original IDs. Updated prefix and length rules apply to newly generated identifiers and are saved in this browser.
                </p>

                <div className="flex items-center gap-2.5">
                  {hasChanges && (
                    <button
                      type="button"
                      onClick={handleReset}
                      className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      <RotateCcw size={14} />
                      Reset
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={saving || !hasChanges}
                    className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-sidebar px-5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#0f3526] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {saving ? <LoaderCircle size={14} className="animate-spin text-sidebar-gold-soft" /> : <Save size={14} className="text-sidebar-gold-soft" />}
                    {saving ? "Saving..." : "Save Code Settings"}
                  </button>
                </div>
              </div>
            </section>
          </>
        ) : (
          <section role="alert" className="rounded-3xl border border-rose-200 bg-rose-50/80 p-8 text-center">
            <h3 className="text-lg font-bold text-slate-900">Code settings could not be loaded</h3>
            <p className="mt-1 text-sm text-rose-700">
              {loadError || "Please check your connection and try again."}
            </p>
            <button
              type="button"
              onClick={() => void retryLoad()}
              className="mt-5 inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-sidebar px-5 text-xs font-semibold text-white transition hover:bg-[#0f3526]"
            >
              <RefreshCw size={14} className="text-sidebar-gold-soft" />
              Try again
            </button>
          </section>
        )}
      </form>
    </main>
  );
};

export default CodeSettings;
