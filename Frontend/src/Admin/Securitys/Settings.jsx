import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
    ArrowLeft,
    AlertCircle,
    CheckCircle2,
    Fingerprint,
    Grid3X3,
    KeyRound,
    LockKeyhole,
    ShieldCheck,
    Timer,
    UnlockKeyhole,
} from "lucide-react";
import { startRegistration } from "@simplewebauthn/browser";
import api from "../../api.js";
import { useAppLock } from "../../PrivateRouter/AppLockContext.jsx";
import { checkPlatformAuthenticatorSupport, PasswordField, PatternGrid, PinKeypad } from "../../PrivateRouter/AppLockScreen.jsx";

const lockMethods = [
    { id: "fingerprint", label: "Fingerprint", detail: "Platform authenticator", icon: Fingerprint },
    { id: "pin", label: "PIN", detail: "4 to 6 digits", icon: KeyRound },
    { id: "pattern", label: "Pattern", detail: "Connect at least 4 dots", icon: Grid3X3 },
    { id: "password", label: "Password", detail: "12 characters minimum", icon: LockKeyhole },
];

const getConfiguredLockMethod = (savedSettings) => {
    if (savedSettings?.method === "biometric" && savedSettings.biometricEnrolled) return "fingerprint";
    if (["pin", "pattern", "password"].includes(savedSettings?.method) && savedSettings.hasCredential) return savedSettings.method;
    return null;
};

const Settings = () => {
    const { settings, applySettings, refreshStatus, lock } = useAppLock();
    const [enabled, setEnabled] = useState(false);
    const [selectedLockMethod, setSelectedLockMethod] = useState(null);
    const [configuredLockMethod, setConfiguredLockMethod] = useState(null);
    const [lockOnHidden, setLockOnHidden] = useState(true);
    const [idleTimeoutMinutes, setIdleTimeoutMinutes] = useState(5);
    const [biometricEnabled, setBiometricEnabled] = useState(false);
    const [biometricSupport, setBiometricSupport] = useState(null);
    const [currentPassword, setCurrentPassword] = useState("");
    const [credential, setCredential] = useState("");
    const [confirmCredential, setConfirmCredential] = useState("");
    const [credentialStage, setCredentialStage] = useState("first");
    const [changeCredential, setChangeCredential] = useState(false);
    const [confirmDisable, setConfirmDisable] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    useEffect(() => {
        checkPlatformAuthenticatorSupport().then(setBiometricSupport);
    }, []);

    useEffect(() => {
        if (!settings || selectedLockMethod !== null) return;
        const configuredMethod = getConfiguredLockMethod(settings);
        setConfiguredLockMethod(configuredMethod);
        setSelectedLockMethod(settings.enabled ? configuredMethod : null);
        setEnabled(Boolean(settings.enabled && configuredMethod));
        setLockOnHidden(settings.lockOnHidden !== false);
        setIdleTimeoutMinutes(Number(settings.idleTimeoutMinutes ?? 5));
        setBiometricEnabled(Boolean(settings.biometricEnabled));
    }, [settings]);

    const needsCredential = selectedLockMethod && selectedLockMethod !== "fingerprint" && (
        selectedLockMethod !== configuredLockMethod || changeCredential
    );

    const selectMethod = (value) => {
        setSelectedLockMethod(value);
        setCredential("");
        setConfirmCredential("");
        setCredentialStage("first");
        setChangeCredential(false);
        setBiometricEnabled(Boolean(settings?.biometricEnabled));
        setError("");
    };

    const registerBiometric = async () => {
        setError("");
        setNotice("");
        if (!currentPassword) {
            setError("Enter your account password first to confirm this security change.");
            return;
        }
        setBusy(true);
        try {
            const { data: options } = await api.post("/app-lock/webauthn/register/options", { currentPassword });
            const response = await startRegistration({ optionsJSON: options });
            await api.post("/app-lock/webauthn/register/verify", { response });
            await refreshStatus();
            setConfiguredLockMethod("fingerprint");
            setBiometricEnabled(true);
            setNotice("Platform authenticator registered and verified.");
        } catch (requestError) {
            setError(requestError.name === "NotAllowedError"
                ? "Biometric registration was cancelled. No authenticator was changed."
                : requestError.response?.data?.message || "Biometric registration failed.");
        } finally {
            setBusy(false);
        }
    };

    const saveSettings = async (event) => {
        event.preventDefault();
        setError("");
        setNotice("");
        if (enabled && !selectedLockMethod) {
            setError("Choose and configure a lock method before enabling App Lock.");
            return;
        }
        if (!currentPassword) {
            setError("Enter your account password to confirm security changes.");
            return;
        }
        if (settings?.enabled && !enabled && !confirmDisable) {
            setError("Confirm that you want to disable App Lock.");
            return;
        }
        if (enabled && biometricSupport !== true && (selectedLockMethod === "fingerprint" || biometricEnabled)) {
            setError("This browser or device cannot use platform biometrics. Choose another method.");
            return;
        }
        if (enabled && biometricEnabled && !settings?.biometricEnrolled) {
            setError("Register a platform authenticator before enabling biometric unlock.");
            return;
        }
        if (needsCredential) {
            if (selectedLockMethod !== "password" && credentialStage !== "ready") {
                setError("Enter and confirm the new lock credential.");
                return;
            }
            if (selectedLockMethod === "password" && (!credential || !confirmCredential)) {
                setError("Enter and confirm the new lock password.");
                return;
            }
            if (credential !== confirmCredential) {
                setError("The new lock credentials do not match.");
                return;
            }
            if (selectedLockMethod === "pin" && !/^\d{4,6}$/.test(credential)) {
                setError("PIN must contain 4 to 6 digits.");
                return;
            }
            if (selectedLockMethod === "pattern" && (credential.split(",").length < 4 || new Set(credential.split(",")).size !== credential.split(",").length)) {
                setError("Pattern must use at least 4 different dots.");
                return;
            }
            if (selectedLockMethod === "password" && (credential.length < 12 || credential.length > 128)) {
                setError("Lock password must be between 12 and 128 characters.");
                return;
            }
        }

        setBusy(true);
        try {
            const body = {
                currentPassword,
                enabled,
                method: selectedLockMethod === "fingerprint" ? "biometric" : selectedLockMethod,
                lockOnHidden,
                idleTimeoutMinutes: Number(idleTimeoutMinutes),
                biometricEnabled: biometricEnabled || selectedLockMethod === "fingerprint",
                confirmDisable: confirmDisable && !enabled,
            };
            if (needsCredential) {
                body.credential = credential;
                body.confirmCredential = confirmCredential;
            }
            const { data } = await api.put("/app-lock/settings", body);
            setCredential("");
            setConfirmCredential("");
            setCredentialStage("first");
            setCurrentPassword("");
            setChangeCredential(false);
            setConfirmDisable(false);
            setConfiguredLockMethod(getConfiguredLockMethod(data.settings));
            setSelectedLockMethod(data.settings.enabled ? getConfiguredLockMethod(data.settings) : null);
            setEnabled(Boolean(data.settings.enabled));
            if (data.settings.enabled) {
                await applySettings(data.settings);
            } else {
                await applySettings(data.settings);
                setNotice(data.message);
            }
        } catch (requestError) {
            setError(requestError.response?.data?.message || "Unable to save App Lock settings.");
        } finally {
            setBusy(false);
        }
    };

    const advanceCredential = () => {
        if (credentialStage === "first") {
            setCredentialStage("confirm");
        } else {
            setCredentialStage("ready");
        }
    };

    const credentialLabel = credentialStage === "first" ? "New credential" : "Confirm credential";

    const selectedMethodLabel = lockMethods.find((item) => item.id === selectedLockMethod)?.label || "None selected";

    return (
        <div className="space-y-6 pb-10">
            {/* Hero Banner */}
            <header className="relative isolate overflow-hidden rounded-3xl border border-sidebar-gold/20 bg-sidebar p-6 text-white shadow-[0_20px_50px_-24px_rgba(10,38,27,0.45)] sm:p-7">
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 opacity-[0.06]"
                    style={{
                        backgroundImage: "radial-gradient(rgba(253,230,138,0.9) 1px, transparent 1px)",
                        backgroundSize: "24px 24px",
                    }}
                />
                <div aria-hidden="true" className="pointer-events-none absolute -right-14 -top-16 h-56 w-56 rounded-full bg-sidebar-gold/18 blur-3xl" />
                <div aria-hidden="true" className="pointer-events-none absolute -bottom-20 left-10 h-48 w-48 rounded-full bg-emerald-500/15 blur-3xl" />
                <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sidebar-gold-light/60 to-transparent" />

                <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-0">
                        <div className="mb-3 flex flex-wrap items-center gap-2">
                            <Link
                                to="/admin/settings"
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[10px] font-bold uppercase leading-4 tracking-[0.14em] text-white/90 backdrop-blur-md transition hover:border-sidebar-gold-light/50 hover:bg-white/18 hover:text-white active:scale-[0.98]"
                            >
                                <ArrowLeft className="h-3 w-3 shrink-0" aria-hidden="true" />
                                Back to Settings
                            </Link>
                            <span className="inline-flex items-center gap-2 rounded-full border border-sidebar-gold-light/30 bg-sidebar-gold/12 px-3 py-1 text-[10px] font-bold uppercase leading-4 tracking-[0.2em] text-sidebar-gold-soft backdrop-blur-sm">
                                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-sidebar-gold-dot shadow-[0_0_8px_rgba(252,211,77,0.9)]" />
                                Security &amp; Access
                            </span>
                        </div>
                        <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                            App Lock
                        </h1>
                        <p className="mt-1.5 max-w-2xl text-sm text-white/75">
                            Require a verified lock method before opening private Life Ledger records and APIs.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                        <div
                            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold backdrop-blur-sm ${
                                settings?.enabled
                                    ? "border-emerald-300/35 bg-emerald-400/15 text-emerald-100"
                                    : "border-white/15 bg-white/[0.08] text-white/80"
                            }`}
                        >
                            <span
                                className={`h-2 w-2 rounded-full ${
                                    settings?.enabled
                                        ? "bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.9)]"
                                        : "bg-white/45"
                                }`}
                            />
                            {settings?.enabled ? "App Lock is On" : "App Lock is Off"}
                        </div>

                        {settings?.enabled && (
                            <button
                                type="button"
                                onClick={() => { void lock(); }}
                                className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-sidebar-gold-light/35 bg-white/10 px-4 py-2 text-xs font-semibold text-sidebar-gold-cream backdrop-blur-sm transition hover:border-sidebar-gold-light/60 hover:bg-white/18 active:scale-[0.98]"
                            >
                                <UnlockKeyhole size={14} className="text-sidebar-gold-soft" aria-hidden="true" />
                                Lock now
                            </button>
                        )}
                    </div>
                </div>
            </header>

            <form onSubmit={saveSettings} className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
                {/* LEFT COLUMN: Protection, Methods & Policy */}
                <div className="space-y-5 lg:col-span-7 xl:col-span-8">
                    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] sm:p-6">
                        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
                            <div className="flex items-start gap-3.5">
                                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-900/[0.07] text-sidebar ring-1 ring-emerald-900/10">
                                    <ShieldCheck size={20} aria-hidden="true" />
                                </span>
                                <div>
                                    <h2 className="text-base font-bold text-slate-900">Lock protection</h2>
                                    <p className="mt-0.5 text-sm text-slate-500">
                                        Your private pages and authenticated data APIs are gated together.
                                    </p>
                                </div>
                            </div>

                            <label className="inline-flex cursor-pointer items-center gap-3 select-none">
                                <span
                                    className={`text-xs font-bold uppercase tracking-wider ${
                                        enabled ? "text-sidebar" : "text-slate-400"
                                    }`}
                                >
                                    {enabled ? "Enabled" : "Disabled"}
                                </span>
                                <input
                                    type="checkbox"
                                    checked={enabled}
                                    onChange={(event) => {
                                        if (event.target.checked && (!selectedLockMethod || configuredLockMethod !== selectedLockMethod)) {
                                            setError(selectedLockMethod
                                                ? `Set up and save ${lockMethods.find((item) => item.id === selectedLockMethod)?.label} before enabling App Lock.`
                                                : "Choose and configure a lock method before enabling App Lock.");
                                            return;
                                        }
                                        if (event.target.checked && selectedLockMethod === "fingerprint" && biometricSupport !== true) {
                                            setError("This browser or device cannot use platform biometrics. Choose another method.");
                                            return;
                                        }
                                        setEnabled(event.target.checked);
                                        if (!event.target.checked) {
                                            setSelectedLockMethod(null);
                                            setChangeCredential(false);
                                            setCredential("");
                                            setConfirmCredential("");
                                        }
                                        setConfirmDisable(false);
                                        setError("");
                                    }}
                                    className="peer sr-only"
                                    aria-label="Enable App Lock"
                                />
                                <span className="relative h-7 w-12 rounded-full bg-slate-200 transition peer-checked:bg-sidebar after:absolute after:left-1 after:top-1 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow-sm after:transition peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-sidebar peer-focus-visible:ring-offset-2" />
                            </label>
                        </div>

                        <div className="pt-5">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                Choose a lock method
                            </h3>
                            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                                {lockMethods.map(({ id, label, detail, icon: Icon }) => {
                                    const isSelected = selectedLockMethod === id;
                                    const isConfigured = configuredLockMethod === id;
                                    return (
                                        <button
                                            key={id}
                                            type="button"
                                            aria-pressed={isSelected}
                                            disabled={id === "fingerprint" && biometricSupport === false}
                                            onClick={() => selectMethod(id)}
                                            className={`group flex min-h-[82px] cursor-pointer items-center gap-3.5 rounded-xl border p-4 text-left transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
                                                isSelected
                                                    ? "border-sidebar bg-emerald-950/[0.04] ring-1 ring-sidebar/25 shadow-sm"
                                                    : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70"
                                            }`}
                                        >
                                            <span
                                                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                                                    isSelected
                                                        ? "bg-sidebar text-sidebar-gold-soft shadow-sm"
                                                        : "bg-slate-100 text-slate-500 group-hover:bg-emerald-900/[0.07] group-hover:text-sidebar"
                                                }`}
                                            >
                                                <Icon size={19} aria-hidden="true" />
                                            </span>
                                            <span className="min-w-0 flex-1">
                                                <span className="flex items-center gap-2">
                                                    <span className="font-semibold text-slate-900">{label}</span>
                                                    {isConfigured && (
                                                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-800">
                                                            Saved
                                                        </span>
                                                    )}
                                                </span>
                                                <span className="mt-0.5 block text-xs text-slate-500">
                                                    {id === "fingerprint" && biometricSupport === null ? "Checking device support..." : detail}
                                                </span>
                                            </span>
                                            <span
                                                aria-hidden="true"
                                                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                                                    isSelected
                                                        ? "border-sidebar bg-sidebar text-sidebar-gold-soft"
                                                        : "border-slate-300 bg-white"
                                                }`}
                                            >
                                                {isSelected && <span className="h-2 w-2 rounded-full bg-sidebar-gold-soft" />}
                                            </span>
                                            {isSelected && <span className="sr-only">Selected</span>}
                                        </button>
                                    );
                                })}
                            </div>
                            {biometricSupport === false && (
                                <p className="mt-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs font-medium text-amber-900">
                                    <AlertCircle size={15} className="shrink-0 text-amber-600" aria-hidden="true" />
                                    Platform biometric unlock is unavailable. Use HTTPS or localhost on a supported device.
                                </p>
                            )}
                        </div>

                        {(selectedLockMethod === "fingerprint" || biometricEnabled) && (
                            <div className="mt-5 rounded-xl border border-slate-200/90 bg-slate-50/75 p-4 sm:p-5">
                                <div className="flex flex-wrap items-start justify-between gap-4">
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h3 className="text-sm font-bold text-slate-900">Platform authenticator</h3>
                                            <span
                                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                                                    settings?.biometricEnrolled
                                                        ? "bg-emerald-100 text-emerald-800"
                                                        : "bg-slate-200 text-slate-600"
                                                }`}
                                            >
                                                {settings?.biometricEnrolled ? "Registered" : "Not registered"}
                                            </span>
                                        </div>
                                        <p className="mt-1 text-xs leading-relaxed text-slate-500">
                                            Register with a server-verified passkey prompt. Life Ledger never reads fingerprint data.
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={registerBiometric}
                                        disabled={busy || !currentPassword || biometricSupport !== true}
                                        className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-sidebar/30 hover:bg-emerald-50/60 hover:text-sidebar disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        {settings?.biometricEnrolled ? "Register another device" : "Register device"}
                                    </button>
                                </div>
                                <label className="mt-4 flex cursor-pointer items-start gap-3 border-t border-slate-200/80 pt-3.5 text-sm text-slate-700">
                                    <input
                                        type="checkbox"
                                        checked={biometricEnabled || selectedLockMethod === "fingerprint"}
                                        disabled={!settings?.biometricEnrolled && selectedLockMethod !== "fingerprint"}
                                        onChange={(event) => setBiometricEnabled(event.target.checked)}
                                        className="mt-0.5 h-4 w-4 rounded accent-sidebar"
                                    />
                                    <span className="text-xs font-medium text-slate-700">
                                        Allow biometric unlock as an alternate method
                                    </span>
                                </label>
                            </div>
                        )}

                        {needsCredential && (
                            <div className="mt-5 rounded-xl border border-slate-200/90 bg-slate-50/50 p-4 sm:p-5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <h3 className="text-sm font-bold text-slate-900">
                                            Set up {selectedMethodLabel}
                                        </h3>
                                        <p className="mt-0.5 text-xs text-slate-500">
                                            {selectedLockMethod === "password"
                                                ? "Use 12 to 128 characters."
                                                : selectedLockMethod === "pin"
                                                    ? "Choose 4 to 6 digits."
                                                    : "Draw at least 4 different dots."}
                                        </p>
                                    </div>
                                    {selectedLockMethod !== "password" && (
                                        <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">
                                            {credentialStage === "first" ? "Step 1 of 2" : credentialStage === "confirm" ? "Step 2 of 2" : "Ready"}
                                        </span>
                                    )}
                                </div>

                                {selectedLockMethod === "pin" && credentialStage !== "ready" && (
                                    <div className="mt-5">
                                        <p className="mb-2 text-center text-sm font-semibold text-slate-700">
                                            {credentialStage === "first" ? "Enter a new PIN" : "Enter the PIN again"}
                                        </p>
                                        <PinKeypad
                                            value={credentialStage === "first" ? credential : confirmCredential}
                                            onChange={credentialStage === "first" ? setCredential : setConfirmCredential}
                                            onSubmit={advanceCredential}
                                            actionLabel={credentialStage === "first" ? "Continue" : "Confirm PIN"}
                                            disabled={busy}
                                        />
                                    </div>
                                )}

                                {selectedLockMethod === "pattern" && credentialStage !== "ready" && (
                                    <div className="mt-5">
                                        <p className="mb-3 text-center text-sm font-semibold text-slate-700">
                                            {credentialStage === "first" ? "Draw a new pattern" : "Draw it again to confirm"}
                                        </p>
                                        <PatternGrid
                                            value={credentialStage === "first" ? credential : confirmCredential}
                                            onChange={credentialStage === "first" ? setCredential : setConfirmCredential}
                                            disabled={busy}
                                        />
                                        <button
                                            type="button"
                                            onClick={advanceCredential}
                                            disabled={(credentialStage === "first" ? credential : confirmCredential).split(",").length < 4}
                                            className="mt-4 h-11 w-full cursor-pointer rounded-xl bg-sidebar px-4 text-sm font-semibold text-white transition hover:bg-[#0f3526] disabled:cursor-not-allowed disabled:opacity-50"
                                        >
                                            {credentialStage === "first" ? "Continue" : "Confirm pattern"}
                                        </button>
                                    </div>
                                )}

                                {selectedLockMethod === "password" && (
                                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                                        <PasswordField value={credential} onChange={setCredential} label="New lock password" autoComplete="new-password" disabled={busy} />
                                        <PasswordField value={confirmCredential} onChange={setConfirmCredential} label="Confirm lock password" autoComplete="new-password" disabled={busy} />
                                    </div>
                                )}

                                {credentialStage === "ready" && selectedLockMethod !== "password" && (
                                    <p className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
                                        <CheckCircle2 size={15} className="shrink-0 text-emerald-600" aria-hidden="true" />
                                        Credential entered twice. It will be hashed on the server when you save.
                                    </p>
                                )}
                            </div>
                        )}

                        {enabled && selectedLockMethod !== "fingerprint" && selectedLockMethod === configuredLockMethod && (
                            <label className="mt-5 flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 text-sm text-slate-700 transition hover:bg-slate-50">
                                <input
                                    type="checkbox"
                                    checked={changeCredential}
                                    onChange={(event) => {
                                        setChangeCredential(event.target.checked);
                                        setCredential("");
                                        setConfirmCredential("");
                                        setCredentialStage("first");
                                    }}
                                    className="h-4 w-4 rounded accent-sidebar"
                                />
                                <span className="font-medium">
                                    Change my {selectedMethodLabel.toLowerCase()}
                                </span>
                            </label>
                        )}
                    </section>

                    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] sm:p-6">
                        <div className="flex items-start gap-3.5 border-b border-slate-100 pb-4">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-900/[0.07] text-sidebar ring-1 ring-emerald-900/10">
                                <Timer size={19} aria-hidden="true" />
                            </span>
                            <div>
                                <h2 className="text-base font-bold text-slate-900">Lock policy</h2>
                                <p className="mt-0.5 text-sm text-slate-500">
                                    Choose when Life Ledger should ask for your lock method again.
                                </p>
                            </div>
                        </div>

                        <div className="mt-5 grid gap-4 sm:grid-cols-2">
                            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-sm text-slate-700 transition hover:border-slate-300">
                                <input
                                    type="checkbox"
                                    checked={lockOnHidden}
                                    onChange={(event) => setLockOnHidden(event.target.checked)}
                                    className="mt-0.5 h-4 w-4 shrink-0 rounded accent-sidebar"
                                />
                                <span>
                                    <strong className="block font-semibold text-slate-900">Lock when tab is hidden</strong>
                                    <span className="mt-1 block text-xs leading-relaxed text-slate-500">
                                        Automatically lock as soon as Life Ledger moves to the background.
                                    </span>
                                </span>
                            </label>

                            <label className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-sm">
                                <span className="font-semibold text-slate-900">Inactivity timeout</span>
                                <select
                                    value={idleTimeoutMinutes}
                                    onChange={(event) => setIdleTimeoutMinutes(Number(event.target.value))}
                                    className="mt-2 h-11 w-full cursor-pointer rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 outline-none transition focus:border-sidebar focus:ring-2 focus:ring-sidebar/10"
                                >
                                    <option value={0}>Disabled</option>
                                    <option value={1}>1 minute</option>
                                    <option value={5}>5 minutes</option>
                                    <option value={10}>10 minutes</option>
                                    <option value={30}>30 minutes</option>
                                </select>
                            </label>
                        </div>
                    </section>
                </div>

                {/* RIGHT COLUMN: Summary, Confirm Password & Save */}
                <aside className="space-y-5 lg:col-span-5 xl:col-span-4 lg:sticky lg:top-[90px]">
                    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_16px_40px_-20px_rgba(10,38,27,0.16)] sm:p-6">
                        <div className="flex items-start gap-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sidebar text-sidebar-gold-soft shadow-sm">
                                <LockKeyhole size={18} aria-hidden="true" />
                            </span>
                            <div>
                                <h2 className="text-base font-bold text-slate-900">Confirm &amp; Save</h2>
                                <p className="mt-0.5 text-xs text-slate-500">
                                    Verify with your account password to apply security changes.
                                </p>
                            </div>
                        </div>

                        {/* Live Summary */}
                        <div className="mt-5 divide-y divide-slate-100 rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 text-xs">
                            <div className="flex items-center justify-between py-2.5">
                                <span className="font-medium text-slate-500">Protection</span>
                                <span
                                    className={`font-bold ${
                                        enabled ? "text-emerald-700" : "text-slate-600"
                                    }`}
                                >
                                    {enabled ? "Enabled" : "Disabled"}
                                </span>
                            </div>
                            <div className="flex items-center justify-between py-2.5">
                                <span className="font-medium text-slate-500">Method</span>
                                <span className="font-semibold text-slate-800">{selectedMethodLabel}</span>
                            </div>
                            <div className="flex items-center justify-between py-2.5">
                                <span className="font-medium text-slate-500">Idle timeout</span>
                                <span className="font-semibold text-slate-800">
                                    {Number(idleTimeoutMinutes) === 0 ? "Disabled" : `${idleTimeoutMinutes} min`}
                                </span>
                            </div>
                            <div className="flex items-center justify-between py-2.5">
                                <span className="font-medium text-slate-500">Hidden tab</span>
                                <span className="font-semibold text-slate-800">
                                    {lockOnHidden ? "Locks immediately" : "Stays unlocked"}
                                </span>
                            </div>
                        </div>

                        {settings?.enabled && !enabled && (
                            <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
                                <input
                                    type="checkbox"
                                    checked={confirmDisable}
                                    onChange={(event) => setConfirmDisable(event.target.checked)}
                                    className="mt-0.5 h-4 w-4 shrink-0 rounded accent-amber-700"
                                />
                                <span>
                                    <strong className="block font-bold">Confirm disabling App Lock</strong>
                                    <span className="mt-0.5 block leading-relaxed text-amber-900/80">
                                        Private pages will no longer require a separate unlock.
                                    </span>
                                </span>
                            </label>
                        )}

                        <div className="mt-5">
                            <PasswordField value={currentPassword} onChange={setCurrentPassword} label="Account password" disabled={busy} />
                        </div>

                        {error && (
                            <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                                <AlertCircle size={15} className="mt-0.5 shrink-0 text-rose-600" aria-hidden="true" />
                                <span>{error}</span>
                            </p>
                        )}

                        {notice && (
                            <p role="status" className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                                <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" />
                                <span>{notice}</span>
                            </p>
                        )}

                        <div className="mt-5 space-y-2.5">
                            <button
                                type="submit"
                                disabled={busy}
                                className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-sidebar px-5 text-sm font-semibold text-white shadow-md shadow-emerald-950/20 transition hover:bg-[#0f3526] hover:shadow-lg active:scale-[0.99] disabled:cursor-wait disabled:opacity-60"
                            >
                                <ShieldCheck size={17} className="text-sidebar-gold-soft" aria-hidden="true" />
                                {busy ? "Saving..." : "Save security settings"}
                            </button>

                            <button
                                type="button"
                                onClick={() => { void lock(); }}
                                disabled={!settings?.enabled}
                                className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:border-sidebar/30 hover:bg-emerald-50/50 hover:text-sidebar disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <UnlockKeyhole size={15} aria-hidden="true" />
                                Lock now
                            </button>
                        </div>
                    </section>
                </aside>
            </form>
        </div>
    );
};

export default Settings;
