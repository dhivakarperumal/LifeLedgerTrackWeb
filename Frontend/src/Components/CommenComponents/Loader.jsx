import React from "react";

const BrandWordmark = ({ title, dark = true }) => {
  const isBrandTitle = String(title || "").trim().toLowerCase() === "life ledger";

  if (!isBrandTitle) {
    return <span>{title}</span>;
  }

  return (
    <>
      <span className={dark ? "text-white" : "text-sidebar"}>Life</span>{" "}
      <span
        className={
          dark
            ? "bg-gradient-to-r from-sidebar-gold-soft via-sidebar-gold-light to-sidebar-gold bg-clip-text text-transparent"
            : "bg-gradient-to-r from-[#8f6a14] via-sidebar-gold to-[#8f6a14] bg-clip-text text-transparent"
        }
      >
        Ledger
      </span>
    </>
  );
};

const RingSpinner = ({ id, dark = true, sizeClass = "h-28 w-28 sm:h-32 sm:w-32", logoClass = "h-[82px] w-[82px] sm:h-[94px] sm:w-[94px]" }) => (
  <div className={`relative flex shrink-0 items-center justify-center ${sizeClass}`}>
    <svg
      aria-hidden="true"
      viewBox="0 0 120 120"
      className="animate-ll-spin-smooth h-full w-full motion-reduce:animate-none"
    >
      <defs>
        <linearGradient id={id} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={dark ? "#FEF3C7" : "#0A261B"} />
          <stop offset="55%" stopColor={dark ? "#F5C451" : "#D4AF37"} />
          <stop offset="100%" stopColor={dark ? "#D4AF37" : "#F5C451"} stopOpacity="0.15" />
        </linearGradient>
      </defs>
      <circle
        cx="60"
        cy="60"
        r="54"
        fill="none"
        stroke={dark ? "rgba(253,230,138,0.14)" : "rgba(10,38,27,0.10)"}
        strokeWidth="2.5"
      />
      <circle
        cx="60"
        cy="60"
        r="54"
        fill="none"
        stroke={`url(#${id})`}
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="115 225"
      />
    </svg>

    <div
      className={`absolute flex items-center justify-center overflow-hidden rounded-full bg-[#082411] ${logoClass} ${
        dark
          ? "ring-1 ring-sidebar-gold/45 shadow-[0_0_38px_-6px_rgba(212,175,55,0.45)]"
          : "ring-1 ring-sidebar-gold/40 shadow-[0_10px_24px_-10px_rgba(10,38,27,0.45)]"
      }`}
    >
      <img
        src="/logo.png"
        alt="Life Ledger"
        className="h-full w-full translate-y-[1.3%] scale-[1.12] select-none object-cover"
        draggable="false"
      />
    </div>
  </div>
);

const Loader = ({
  title = "LIFE LEDGER",
  subtitle = "Loading your finance dashboard...",
  fullScreen = true,
}) => {
  if (!fullScreen) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label={subtitle || "Loading"}
        className="relative isolate flex min-h-[360px] w-full flex-col items-center justify-center overflow-hidden rounded-3xl border border-slate-200/80 bg-white px-6 py-12 text-center shadow-[0_14px_38px_-26px_rgba(10,38,27,0.2)]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sidebar-gold/70 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-14 -top-14 h-40 w-40 rounded-full bg-sidebar-gold/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-14 -left-14 h-40 w-40 rounded-full bg-emerald-900/[0.06] blur-3xl"
        />

        <RingSpinner
          id="ll-loader-ring-light"
          dark={false}
          sizeClass="h-24 w-24"
          logoClass="h-[72px] w-[72px]"
        />

        <h2 className="relative mt-6 text-xl font-extrabold tracking-tight sm:text-2xl">
          <BrandWordmark title={title} dark={false} />
        </h2>
        <p className="relative mt-1.5 max-w-sm text-xs font-medium text-slate-500 sm:text-sm">
          {subtitle}
        </p>

        <div className="relative mt-6 h-1 w-48 max-w-full overflow-hidden rounded-full bg-slate-100">
          <div className="animate-ll-progress h-full w-2/5 rounded-full bg-gradient-to-r from-sidebar via-sidebar-gold to-sidebar motion-reduce:w-full motion-reduce:animate-none" />
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={subtitle || "Loading"}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-sidebar px-6 text-white"
    >
      {/* Top champagne-gold hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sidebar-gold-light/70 to-transparent"
      />

      {/* Faint dot matrix */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.045]"
        style={{
          backgroundImage:
            "radial-gradient(rgba(253,230,138,0.95) 1px, transparent 1px)",
          backgroundSize: "28px 28px",
        }}
      />

      {/* Subtle atmospheric glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-sidebar-gold/14 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -left-24 h-96 w-96 rounded-full bg-emerald-500/12 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="animate-ll-float-glow pointer-events-none absolute h-64 w-64 rounded-full bg-sidebar-gold/12 blur-3xl motion-reduce:animate-none"
      />

      {/* Centered content */}
      <div className="relative flex flex-col items-center text-center">
        <RingSpinner id="ll-loader-ring-dark" dark />

        <h1 className="mt-7 text-3xl font-extrabold tracking-tight sm:text-4xl">
          <BrandWordmark title={title} dark />
        </h1>

        <p className="mt-2 max-w-sm text-xs font-medium tracking-wide text-white/65 sm:text-sm">
          {subtitle}
        </p>

        {/* Minimal shimmer progress bar */}
        <div className="mt-7 h-1 w-52 max-w-full overflow-hidden rounded-full bg-white/10">
          <div className="animate-ll-progress h-full w-2/5 rounded-full bg-gradient-to-r from-transparent via-sidebar-gold-soft to-sidebar-gold motion-reduce:w-full motion-reduce:animate-none" />
        </div>
      </div>

      {/* Subtle bottom brand line */}
      <p className="pointer-events-none absolute bottom-7 text-[10px] font-semibold uppercase tracking-[0.3em] text-sidebar-gold-cream/40">
        Clarity · Trust · Prosperity
      </p>
    </div>
  );
};

export default Loader;
