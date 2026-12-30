import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  FiAlertCircle,
  FiArrowLeft,
  FiArrowRight,
  FiCalendar,
  FiClock,
  FiCreditCard,
  FiEdit2,
  FiExternalLink,
  FiFileText,
  FiHash,
  FiMapPin,
  FiPaperclip,
  FiRepeat,
  FiTag,
  FiTrendingDown,
} from "react-icons/fi";
import api from "../../api";
import { formatDateOnly } from "../../utils/date";

const formatMoney = (value) =>
  Number(value || 0).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatDate = (value) =>
  value
    ? formatDateOnly(value, "en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "Not recorded";

const getMediaUrl = (value) => {
  if (!value) return "";
  if (/^https?:\/\//i.test(value)) return value;
  const apiBase = import.meta.env.VITE_API_URL || "/api";
  const backendBase = apiBase.replace(/\/api\/?$/, "").replace(/\/$/, "");
  return `${backendBase}${value.startsWith("/") ? value : `/${value}`}`;
};

const DetailRow = ({ icon: Icon, iconClass = "bg-slate-100 text-slate-500", label, children }) => (
  <div className="flex min-w-0 items-center justify-between gap-4 border-b border-slate-100 py-3.5 last:border-b-0">
    <dt className="flex shrink-0 items-center gap-2.5 text-xs font-semibold text-slate-500">
      <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${iconClass}`}>
        <Icon size={14} aria-hidden="true" />
      </span>
      <span>{label}</span>
    </dt>
    <dd className="min-w-0 break-words text-right text-sm font-bold text-slate-800">
      {children || <span className="font-medium text-slate-400">Not recorded</span>}
    </dd>
  </div>
);

const ExpenseDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [expense, setExpense] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api
      .get(`/expenses/${id}`)
      .then(({ data }) => active && setExpense(data))
      .catch((requestError) => {
        if (!active) return;
        setError(requestError.response?.data?.message || "Unable to load this expense.");
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <main
        role="status"
        aria-label="Loading expense details"
        className="mx-auto max-w-[1400px] space-y-5 pb-12"
      >
        <div className="h-44 animate-pulse rounded-3xl bg-slate-200/80" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[...Array(4)].map((_, idx) => (
            <div key={idx} className="h-28 animate-pulse rounded-2xl bg-slate-200/70" />
          ))}
        </div>
        <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="h-72 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-72 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      </main>
    );
  }

  if (error || !expense) {
    return (
      <main className="mx-auto max-w-[1400px] py-10">
        <section className="mx-auto max-w-md rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-200/80">
            <FiAlertCircle size={24} aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-slate-900">Expense not found</h1>
          <p className="mt-1.5 text-sm text-slate-500">
            {error || "This expense may have been removed or you may not have access to view it."}
          </p>
          <button
            type="button"
            onClick={() => navigate("/admin/expensive/all")}
            className="mt-5 inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-sidebar px-5 text-xs font-bold text-sidebar-gold-cream shadow-sm transition hover:bg-[#0f3526]"
          >
            <FiArrowLeft size={14} aria-hidden="true" />
            Back to Expenses
          </button>
        </section>
      </main>
    );
  }

  const hasTransfer =
    expense.transfer_amount !== null && expense.transfer_amount !== undefined;
  const transferAmount = hasTransfer ? Number(expense.transfer_amount || 0) : 0;
  const remainingAmount = hasTransfer ? Number(expense.remaining_amount || 0) : 0;
  const transferUsed = hasTransfer ? Math.max(0, transferAmount - remainingAmount) : 0;
  const transferUsedPct =
    transferAmount > 0
      ? Math.min(100, Math.max(0, (transferUsed / transferAmount) * 100))
      : 0;

  const formattedTime = expense.expense_time
    ? String(expense.expense_time).slice(0, 5)
    : "";
  const isRecurring = expense.recurring === "Yes";
  const hasRoute = Boolean(expense.from || expense.to);

  const receiptUrl = getMediaUrl(expense.attachment);
  const isPdf = /\.pdf(?:$|\?)/i.test(expense.attachment || "");
  const isImage = /\.(png|jpe?g|gif|webp|bmp)(?:$|\?)/i.test(expense.attachment || "");

  return (
    <main className="mx-auto max-w-[1400px] space-y-5 pb-12">
      {/* Hero Banner */}
      <header className="relative isolate overflow-hidden rounded-3xl border border-sidebar-gold/20 bg-sidebar p-6 text-white shadow-[0_20px_50px_-24px_rgba(10,38,27,0.45)] sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 opacity-[0.06]"
          style={{
            backgroundImage:
              "radial-gradient(rgba(253,230,138,0.9) 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-20 -z-10 h-60 w-60 rounded-full bg-sidebar-gold/18 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-12 -z-10 h-52 w-52 rounded-full bg-emerald-500/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sidebar-gold-light/60 to-transparent"
        />

        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-sidebar-gold-light/25 bg-sidebar-gold/12 text-sidebar-gold-soft shadow-sm backdrop-blur-sm">
              <FiTrendingDown size={21} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="mb-2.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate("/admin/expensive/all")}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white/90 backdrop-blur-md transition hover:border-sidebar-gold-light/50 hover:bg-white/18"
                >
                  <FiArrowLeft size={12} aria-hidden="true" />
                  All Expenses
                </button>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-sidebar-gold-light/30 bg-sidebar-gold/12 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-sidebar-gold-soft backdrop-blur-sm">
                  <FiTag size={11} aria-hidden="true" />
                  {expense.category || "Uncategorized"}
                </span>
                {isRecurring && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/35 bg-emerald-400/15 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-emerald-100 backdrop-blur-sm">
                    <FiRepeat size={11} aria-hidden="true" />
                    Recurring
                  </span>
                )}
                <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.08] px-2.5 py-1 text-[10px] font-bold text-white/80 tabular-nums">
                  <FiHash size={10} aria-hidden="true" />
                  {expense.id}
                </span>
              </div>

              <h1 className="break-words text-2xl font-bold leading-tight tracking-tight text-white sm:text-3xl">
                {expense.title}
              </h1>
              <p className="mt-1.5 text-xs font-medium text-white/75 sm:text-sm tabular-nums">
                Recorded {formatDate(expense.expense_date)}
                {formattedTime ? ` · ${formattedTime}` : ""}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-3 sm:flex-nowrap">
            <div className="min-w-[180px] rounded-2xl border border-white/15 bg-white/[0.08] px-5 py-3 text-left backdrop-blur-md lg:text-right">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-sidebar-gold-soft">
                Expense Amount
              </p>
              <p className="mt-1 text-2xl font-extrabold leading-none tracking-tight text-white tabular-nums">
                {formatMoney(expense.expense_amount)}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                navigate("/admin/expensive/all", { state: { editExpense: expense } })
              }
              className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-sidebar-gold-soft via-sidebar-gold-light to-sidebar-gold px-5 text-sm font-bold text-sidebar shadow-lg shadow-black/20 transition hover:brightness-105 active:scale-[0.98]"
            >
              <FiEdit2 size={15} aria-hidden="true" />
              Edit Expense
            </button>
          </div>
        </div>
      </header>

      {/* Quick Summary Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="group relative isolate flex min-h-[126px] flex-col justify-between overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-[#4A1421] via-[#6B1C2F] to-[#8C273F] p-5 text-white shadow-[0_14px_32px_-16px_rgba(10,38,27,0.45)]">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sidebar-gold-light/55 to-transparent" />
          <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 -z-10 h-28 w-28 rounded-full bg-rose-300/20 blur-2xl" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-10 -right-8 -z-10 h-24 w-24 rounded-full border border-white/[0.08]" />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/75">
                Total Spent
              </p>
              <p className="mt-2 truncate text-2xl font-extrabold leading-none tabular-nums">
                {formatMoney(expense.expense_amount)}
              </p>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-rose-100 ring-1 ring-white/25">
              <FiTrendingDown size={17} aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 border-t border-white/12 pt-2.5 text-[11px] font-medium text-white/70">
            {expense.category || "Uncategorized"}
          </p>
        </div>

        <div className="group relative isolate flex min-h-[126px] flex-col justify-between overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-[#0A261B] via-[#0F3A29] to-[#1A5840] p-5 text-white shadow-[0_14px_32px_-16px_rgba(10,38,27,0.45)]">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sidebar-gold-light/55 to-transparent" />
          <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 -z-10 h-28 w-28 rounded-full bg-sidebar-gold/25 blur-2xl" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-10 -right-8 -z-10 h-24 w-24 rounded-full border border-white/[0.08]" />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/75">
                Payment Method
              </p>
              <p className="mt-2 truncate text-xl font-extrabold leading-tight">
                {expense.payment_method || "Not set"}
              </p>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sidebar-gold/20 text-sidebar-gold-soft ring-1 ring-sidebar-gold-light/35">
              <FiCreditCard size={17} aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 border-t border-white/12 pt-2.5 text-[11px] font-medium text-white/70">
            Transaction channel
          </p>
        </div>

        <div className="group relative isolate flex min-h-[126px] flex-col justify-between overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-[#6E4909] via-[#916110] to-[#BD8819] p-5 text-white shadow-[0_14px_32px_-16px_rgba(10,38,27,0.45)]">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sidebar-gold-light/55 to-transparent" />
          <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 -z-10 h-28 w-28 rounded-full bg-amber-200/25 blur-2xl" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-10 -right-8 -z-10 h-24 w-24 rounded-full border border-white/[0.08]" />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/75">
                Recorded Date
              </p>
              <p className="mt-2 truncate text-xl font-extrabold leading-tight tabular-nums">
                {formatDateOnly(expense.expense_date, "en-IN", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })}
              </p>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-amber-100 ring-1 ring-white/25">
              <FiCalendar size={17} aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 border-t border-white/12 pt-2.5 text-[11px] font-medium text-white/70 tabular-nums">
            {formattedTime ? `Logged at ${formattedTime}` : "No time recorded"}
          </p>
        </div>

        <div className="group relative isolate flex min-h-[126px] flex-col justify-between overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-[#0B3938] via-[#11524F] to-[#19706B] p-5 text-white shadow-[0_14px_32px_-16px_rgba(10,38,27,0.45)]">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sidebar-gold-light/55 to-transparent" />
          <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 -z-10 h-28 w-28 rounded-full bg-teal-300/20 blur-2xl" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-10 -right-8 -z-10 h-24 w-24 rounded-full border border-white/[0.08]" />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/75">
                {hasTransfer ? "Transfer Balance" : "Schedule"}
              </p>
              <p className="mt-2 truncate text-2xl font-extrabold leading-none tabular-nums">
                {hasTransfer
                  ? formatMoney(remainingAmount)
                  : isRecurring
                    ? "Recurring"
                    : "One-time"}
              </p>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-teal-100 ring-1 ring-white/25">
              <FiRepeat size={17} aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 border-t border-white/12 pt-2.5 text-[11px] font-medium text-white/70 tabular-nums">
            {hasTransfer
              ? `Of ${formatMoney(transferAmount)} transferred`
              : isRecurring
                ? "Repeating expense entry"
                : "Single expense entry"}
          </p>
        </div>
      </section>

      {/* Main Details Split */}
      <section className="grid items-start gap-5 lg:grid-cols-[1.15fr_0.85fr]">
        {/* Transaction Details Card */}
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_12px_-4px_rgba(10,38,27,0.06)]">
          <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sidebar text-sidebar-gold-soft shadow-xs">
              <FiFileText size={17} aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-black uppercase tracking-[0.14em] text-slate-900">
                Transaction Details
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Complete metadata for expense #{expense.id}
              </p>
            </div>
          </div>

          <dl className="px-5 py-1 sm:px-6">
            <DetailRow
              icon={FiTag}
              iconClass="bg-rose-50 text-rose-600"
              label="Category"
            >
              {expense.category ? (
                <span className="inline-flex items-center rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-700 ring-1 ring-rose-200/80">
                  {expense.category}
                </span>
              ) : null}
            </DetailRow>
            <DetailRow
              icon={FiCalendar}
              iconClass="bg-amber-50 text-amber-700"
              label="Date"
            >
              <span className="tabular-nums">{formatDate(expense.expense_date)}</span>
            </DetailRow>
            <DetailRow
              icon={FiClock}
              iconClass="bg-sky-50 text-sky-700"
              label="Time"
            >
              <span className="tabular-nums">{formattedTime || null}</span>
            </DetailRow>
            <DetailRow
              icon={FiCreditCard}
              iconClass="bg-emerald-900/[0.08] text-sidebar"
              label="Payment Method"
            >
              {expense.payment_method}
            </DetailRow>
            <DetailRow
              icon={FiRepeat}
              iconClass="bg-teal-50 text-teal-700"
              label="Recurring"
            >
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ${
                  isRecurring
                    ? "bg-emerald-50 text-emerald-700 ring-emerald-200/80"
                    : "bg-slate-100 text-slate-600 ring-slate-200/80"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${
                    isRecurring ? "bg-emerald-500" : "bg-slate-400"
                  }`}
                />
                {isRecurring ? "Yes" : "No"}
              </span>
            </DetailRow>
            <DetailRow
              icon={FiMapPin}
              iconClass="bg-amber-50 text-amber-700"
              label="Location"
            >
              {expense.location}
            </DetailRow>
          </dl>

          {hasRoute && (
            <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-4 sm:px-6">
              <p className="mb-2.5 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                Travel Route
              </p>
              <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200/80 bg-white px-4 py-3 text-sm font-bold text-slate-800">
                <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                  <FiMapPin size={14} className="shrink-0 text-emerald-600" aria-hidden="true" />
                  {expense.from || "Origin not set"}
                </span>
                <FiArrowRight size={14} className="shrink-0 text-sidebar-gold" aria-hidden="true" />
                <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                  <FiMapPin size={14} className="shrink-0 text-rose-500" aria-hidden="true" />
                  {expense.to || "Destination not set"}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Transfer Breakdown + Notes */}
        <div className="space-y-5">
          {hasTransfer && (
            <section className="overflow-hidden rounded-2xl border border-teal-200/70 bg-white shadow-[0_2px_12px_-4px_rgba(10,38,27,0.06)]">
              <div className="flex items-center justify-between gap-3 border-b border-teal-100 bg-teal-50/40 px-5 py-4 sm:px-6">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-teal-50 shadow-xs">
                    <FiRepeat size={17} aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="text-sm font-black uppercase tracking-[0.14em] text-slate-900">
                      Transfer Breakdown
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Allocated vs remaining transfer funds
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-teal-800 ring-1 ring-teal-200/80 tabular-nums">
                  {transferUsedPct.toFixed(1)}% used
                </span>
              </div>

              <div className="space-y-4 p-5 sm:p-6">
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#0B3938] via-[#19706B] to-sidebar-gold transition-all duration-500"
                    style={{ width: `${transferUsedPct}%` }}
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-100 bg-slate-50/75 p-3.5">
                    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                      Transfer Amount
                    </p>
                    <p className="mt-1 text-lg font-extrabold text-slate-900 tabular-nums">
                      {formatMoney(transferAmount)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-teal-200/60 bg-teal-50/45 p-3.5">
                    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-teal-700/80">
                      Remaining Balance
                    </p>
                    <p
                      className={`mt-1 text-lg font-extrabold tabular-nums ${
                        remainingAmount <= 0 ? "text-rose-600" : "text-teal-800"
                      }`}
                    >
                      {formatMoney(remainingAmount)}
                    </p>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Notes Card */}
          <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_12px_-4px_rgba(10,38,27,0.06)]">
            <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 ring-1 ring-amber-200/80">
                <FiFileText size={17} aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-black uppercase tracking-[0.14em] text-slate-900">
                  Notes
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Additional context for this transaction
                </p>
              </div>
            </div>
            <div className="p-5 sm:p-6">
              {expense.notes ? (
                <div className="rounded-xl border border-slate-100 bg-slate-50/75 p-4">
                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">
                    {expense.notes}
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center">
                  <p className="text-xs font-semibold text-slate-400">
                    No notes were added for this expense.
                  </p>
                </div>
              )}
            </div>
          </section>
        </div>
      </section>

      {/* Receipt Attachment */}
      {expense.attachment && (
        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_12px_-4px_rgba(10,38,27,0.06)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sidebar text-sidebar-gold-soft shadow-xs">
                <FiPaperclip size={17} aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-black uppercase tracking-[0.14em] text-slate-900">
                  Receipt Attachment
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Uploaded proof of payment
                </p>
              </div>
            </div>
            <a
              href={receiptUrl}
              target="_blank"
              rel="noreferrer"
              crossOrigin="use-credentials"
              className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-bold text-sidebar transition hover:border-sidebar-gold/50 hover:bg-emerald-50/60"
            >
              <FiExternalLink size={13} aria-hidden="true" />
              Open Receipt
            </a>
          </div>
          <div className="p-5 sm:p-6">
            {isImage && (
              <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50 p-3">
                <img
                  src={receiptUrl}
                  alt={`Receipt for ${expense.title}`}
                  crossOrigin="use-credentials"
                  className="mx-auto max-h-[560px] w-full rounded-lg object-contain"
                />
              </div>
            )}
            {isPdf && (
              <iframe
                title={`Receipt for ${expense.title}`}
                src={receiptUrl}
                className="h-[65vh] min-h-[360px] w-full rounded-xl border border-slate-200/80"
              />
            )}
            {!isImage && !isPdf && (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center">
                <p className="text-sm font-medium text-slate-500">
                  Receipt is attached. Use &ldquo;Open Receipt&rdquo; above to view it.
                </p>
              </div>
            )}
          </div>
        </section>
      )}
    </main>
  );
};

export default ExpenseDetails;
