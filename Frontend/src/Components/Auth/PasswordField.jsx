import { useState } from "react";
import { CheckCircle2, Eye, EyeOff, Lock, XCircle } from "lucide-react";

export const PasswordField = ({
  id,
  name,
  label,
  value,
  onChange,
  onBlur,
  placeholder,
  autoComplete,
  hasError = false,
  isValid = false,
  required = true,
  describedBy,
}) => {
  const [visible, setVisible] = useState(false);

  return (
    <div>
      {label && (
        <label
          htmlFor={id}
          className="mb-1.5 block text-xs font-semibold text-slate-700"
        >
          {label}
        </label>
      )}
      <div className="relative group">
        <Lock
          className={`pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 transition-colors ${
            hasError
              ? "text-rose-500"
              : isValid
                ? "text-emerald-600"
                : "text-slate-400 group-focus-within:text-sidebar"
          }`}
        />
        <input
          id={id}
          type={visible ? "text" : "password"}
          name={name}
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          placeholder={placeholder}
          autoComplete={autoComplete}
          aria-invalid={hasError || undefined}
          aria-describedby={describedBy}
          required={required}
          className={`h-11 w-full rounded-xl border bg-slate-50/60 pl-10 pr-10 text-sm font-medium text-slate-800 placeholder:text-slate-400 transition-all focus:bg-white focus:outline-none focus:ring-3 ${
            hasError
              ? "border-rose-300 focus:border-rose-400 focus:ring-rose-500/15"
              : isValid
                ? "border-emerald-300 focus:border-emerald-500 focus:ring-emerald-500/15"
                : "border-slate-200 hover:border-slate-300 focus:border-sidebar focus:ring-sidebar/10"
          }`}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? `Hide ${label || "password"}` : `Show ${label || "password"}`}
          aria-pressed={visible}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-sidebar"
        >
          {visible ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
    </div>
  );
};

export const PasswordRequirements = ({ rules, showValidationState = false, id }) => (
  <ul
    id={id}
    aria-label="Password requirements"
    className="mt-2 grid grid-cols-1 gap-x-3 gap-y-1.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 sm:grid-cols-2"
  >
    {rules.map((rule) => {
      const isMet = rule.valid;
      const colorClass = isMet
        ? "text-emerald-600"
        : showValidationState
          ? "text-rose-600"
          : "text-slate-500";

      return (
        <li
          key={rule.key}
          className={`flex items-center gap-1.5 text-[11px] font-medium leading-tight transition-colors ${colorClass} ${
            rule.key === "special" ? "sm:col-span-2" : ""
          }`}
        >
          {isMet ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
          ) : (
            <XCircle
              className={`h-3.5 w-3.5 shrink-0 ${
                showValidationState ? "text-rose-500" : "text-slate-300"
              }`}
              aria-hidden="true"
            />
          )}
          <span>{rule.label}</span>
        </li>
      );
    })}
  </ul>
);
