import { useEffect } from "react";
import { createPortal } from "react-dom";

const LogoutConfirmModal = ({ isOpen, loading = false, onCancel, onConfirm }) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !loading) {
        onCancel?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, loading, onCancel]);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      onClick={() => !loading && onCancel?.()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="logout-modal-title"
    >
      <div
        className="w-full max-w-[380px] rounded-2xl border border-slate-100 bg-white px-7 py-7 text-center shadow-[0_24px_60px_-15px_rgba(15,23,42,0.35)]"
        onClick={(event) => event.stopPropagation()}
      >
        <h2
          id="logout-modal-title"
          className="text-[22px] font-bold tracking-tight text-slate-900"
        >
          Confirm Logout
        </h2>
        <p className="mt-2 text-sm text-slate-500">
          Are you sure you want to logout?
        </p>

        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="min-w-[108px] cursor-pointer rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:border-sidebar/30 hover:bg-emerald-50/50 hover:text-sidebar active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className="min-w-[108px] cursor-pointer rounded-xl bg-sidebar px-5 py-2.5 text-sm font-semibold text-sidebar-gold-cream shadow-md shadow-emerald-950/25 transition-all hover:bg-[#0f3526] hover:shadow-lg active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70"
          >
            {loading ? "Logging out..." : "Logout"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default LogoutConfirmModal;
