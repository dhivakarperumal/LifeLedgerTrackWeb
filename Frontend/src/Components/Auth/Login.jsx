import { useState, useContext } from "react";
import api from "../../api";
import { useNavigate, Link } from "react-router-dom";
import { AuthContext } from "../../PrivateRouter/AuthContext";
import { toast } from "react-hot-toast";
import { GoogleLogin } from "@react-oauth/google";
import { jwtDecode } from "jwt-decode";
import {
  Eye,
  EyeOff,
  Mail,
  Lock,
  ArrowRight,
  TrendingUp,
  BookOpen,
  Image,
  ShieldCheck,
} from "lucide-react";

function Login() {
  const navigate = useNavigate();
  const { login } = useContext(AuthContext);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    identifier: "",
    password: "",
  });

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post("/auth/login", form);
      const userData = {
        ...res.data.user,
        role: String(res.data.user.role || "").trim().toLowerCase(),
      };
      login(userData, res.data.token);
      toast.success("Login successful!");
      if (userData.role === "admin") {
        navigate("/admin");
      } else {
        navigate("/login");
      }
    } catch (error) {
      console.error("Login Error:", error);
      const message = error.response?.data?.message || "Login failed";
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  const handleGoogleSuccess = async (credentialResponse) => {
    try {
      const decoded = jwtDecode(credentialResponse.credential);
      const googleUser = {
        name: decoded.name,
        email: decoded.email,
        picture: decoded.picture,
        googleId: decoded.sub,
      };

      const res = await api.post("/auth/google-login", googleUser);
      const userData = {
        ...res.data.user,
        role: String(res.data.user.role || "").trim().toLowerCase(),
      };

      login(userData, res.data.token);
      toast.success("Google login successful!");

      if (userData.role === "admin") {
        navigate("/admin");
      } else {
        navigate("/login");
      }
    } catch (error) {
      console.error("Google Login Error:", error);
      toast.error(error.response?.data?.message || error.message || "Google login failed");
    }
  };

  const highlights = [
    {
      title: "Expense Insights",
      sub: "Track daily spending",
      icon: TrendingUp,
    },
    {
      title: "Diary Journal",
      sub: "Private daily notes",
      icon: BookOpen,
    },
    {
      title: "Memory Vault",
      sub: "Save special moments",
      icon: Image,
    },
  ];

  return (
    <div className="min-h-screen w-full font-sans lg:grid lg:grid-cols-12 bg-[#F8FAFC] selection:bg-sidebar selection:text-sidebar-gold-soft">
      {/* LEFT SHOWCASE PANEL */}
      <aside className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative min-h-screen flex-col justify-end gap-10 overflow-hidden bg-sidebar p-10 xl:p-14">
        {/* Background Photo & Atmospheric Emerald Scrim */}
        <img
          src="/login.png"
          alt="Life Ledger workspace"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-sidebar/95 via-sidebar/80 to-sidebar/45"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-sidebar via-sidebar/35 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.05]"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(253,230,138,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(253,230,138,0.6) 1px, transparent 1px)",
            backgroundSize: "36px 36px",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-sidebar-gold/18 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-px bg-gradient-to-b from-transparent via-sidebar-gold-light/40 to-transparent"
        />

        {/* Hero Messaging */}
        <div className="relative z-10 max-w-xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-sidebar-gold-light/30 bg-sidebar/65 px-3.5 py-1.5 backdrop-blur-md">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-sidebar-gold-dot shadow-[0_0_8px_rgba(252,211,77,0.95)]"
            />
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-sidebar-gold-soft">
              Personal Life Workspace
            </span>
          </div>

          <h1 className="mt-5 text-4xl xl:text-5xl font-extrabold leading-[1.1] tracking-tight text-white drop-shadow-sm">
            Track your finances.
            <br />
            <span className="bg-gradient-to-r from-sidebar-gold-soft via-sidebar-gold-light to-sidebar-gold bg-clip-text text-transparent">
              Keep what matters.
            </span>
          </h1>

          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/80">
            Manage daily expenses, capture treasured memories, write private diary
            entries, and plan every day in one calm, secure space.
          </p>

          <div className="mt-6 flex items-center gap-3 text-[11px] font-bold uppercase tracking-[0.24em] text-sidebar-gold-cream/80">
            <span>Purity</span>
            <span aria-hidden="true" className="h-1 w-1 rounded-full bg-sidebar-gold-dot" />
            <span>Trust</span>
            <span aria-hidden="true" className="h-1 w-1 rounded-full bg-sidebar-gold-dot" />
            <span>Prosperity</span>
          </div>
        </div>

        {/* Feature Cards */}
        <div className="relative z-10 grid grid-cols-3 gap-3.5">
          {highlights.map(({ title, sub, icon: FeatureIcon }) => (
            <div
              key={title}
              className="rounded-2xl border border-white/12 bg-sidebar/65 p-4 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sidebar-gold/15 text-sidebar-gold-soft ring-1 ring-sidebar-gold-light/30">
                <FeatureIcon className="h-[18px] w-[18px]" />
              </span>
              <p className="mt-3 text-xs font-bold tracking-wide text-white">
                {title}
              </p>
              <p className="mt-0.5 text-[11px] text-white/65">{sub}</p>
            </div>
          ))}
        </div>
      </aside>

      {/* RIGHT LOGIN FORM PANEL */}
      <main className="relative flex min-h-screen lg:col-span-6 xl:col-span-5 flex-col items-center justify-center overflow-hidden px-5 py-10 sm:px-10 lg:px-12 xl:px-16">
        {/* Subtle ambient corner accents */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -right-28 h-80 w-80 rounded-full bg-emerald-200/35 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 -left-24 h-72 w-72 rounded-full bg-amber-200/30 blur-3xl"
        />

        <div className="relative z-10 w-full max-w-[420px]">
          {/* Mobile Brand Header */}
          <div className="mb-7 flex flex-col items-center text-center lg:hidden">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0e3824] to-[#051810] p-1.5 ring-1 ring-sidebar-gold-light/45 shadow-lg shadow-emerald-950/20">
              <div className="h-full w-full overflow-hidden rounded-full bg-[#082411] ring-1 ring-sidebar-gold/30">
                <img
                  src="/logo.png"
                  alt="Life Ledger"
                  className="h-full w-full object-cover scale-[1.12] translate-y-[1.3%]"
                />
              </div>
            </div>
            <p className="mt-3 text-2xl font-extrabold tracking-tight text-sidebar">
              Life{" "}
              <span className="text-sidebar-gold">Ledger</span>
            </p>
            <p className="mt-0.5 text-xs font-medium text-slate-500">
              Manage Your Life
            </p>
          </div>

          {/* Form Card */}
          <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_24px_60px_-24px_rgba(10,38,27,0.18)] sm:p-8">
            <div className="mb-6">
              <div className="mb-3 hidden lg:inline-flex items-center gap-2 rounded-full border border-emerald-900/10 bg-emerald-900/[0.05] px-3 py-1">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-sidebar-gold"
                />
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-sidebar">
                  Admin Sign In
                </span>
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[26px]">
                Welcome back
              </h2>
              <p className="mt-1.5 text-sm text-slate-500">
                Sign in to manage your expenses, diary, and memories.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Email / Mobile */}
              <div>
                <label
                  htmlFor="login-identifier"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600"
                >
                  Email / Mobile Number
                </label>
                <div className="relative group">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-[18px] w-[18px] text-slate-400 transition-colors group-focus-within:text-sidebar" />
                  <input
                    id="login-identifier"
                    name="identifier"
                    type="text"
                    value={form.identifier}
                    placeholder="Enter email or mobile number"
                    onChange={handleChange}
                    className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-11 pr-4 text-sm font-medium text-slate-800 placeholder:text-slate-400 transition-all focus:border-sidebar/50 focus:bg-white focus:outline-none focus:ring-3 focus:ring-sidebar/10"
                    required
                  />
                </div>
              </div>

              {/* Password */}
              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600"
                >
                  Password
                </label>
                <div className="relative group">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-[18px] w-[18px] text-slate-400 transition-colors group-focus-within:text-sidebar" />
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    name="password"
                    value={form.password}
                    placeholder="Enter your password"
                    onChange={handleChange}
                    className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-11 pr-11 text-sm font-medium text-slate-800 placeholder:text-slate-400 transition-all focus:border-sidebar/50 focus:bg-white focus:outline-none focus:ring-3 focus:ring-sidebar/10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-sidebar cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {/* Remember & Forgot */}
              <div className="flex items-center justify-between pt-0.5">
                <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600 select-none">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-slate-300 accent-sidebar"
                  />
                  <span className="font-medium">Remember me</span>
                </label>
                <a
                  href="#"
                  className="text-sm font-semibold text-sidebar transition-colors hover:text-sidebar-gold hover:underline"
                >
                  Forgot password?
                </a>
              </div>

              {/* Login Button */}
              <button
                type="submit"
                disabled={submitting}
                className="group relative mt-1 flex h-12 w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-sidebar text-sm font-semibold text-white shadow-lg shadow-emerald-950/20 transition-all hover:bg-[#0f3526] hover:shadow-xl hover:shadow-emerald-950/25 active:scale-[0.99] disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer"
              >
                <span className="relative z-10 flex items-center gap-2">
                  <span>{submitting ? "Signing in..." : "Secure Login"}</span>
                  {!submitting && (
                    <ArrowRight className="h-4 w-4 text-sidebar-gold-soft transition-transform group-hover:translate-x-0.5" />
                  )}
                </span>
              </button>

              {/* OR Divider */}
              {googleClientId && (
                <>
                  <div className="flex items-center gap-3 py-1">
                    <div className="h-px flex-1 bg-slate-200" />
                    <span className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
                      or continue with
                    </span>
                    <div className="h-px flex-1 bg-slate-200" />
                  </div>

                  <div className="flex w-full justify-center">
                    <GoogleLogin
                      onSuccess={handleGoogleSuccess}
                      onError={() => toast.error("Google login failed")}
                      type="standard"
                      theme="outline"
                      size="large"
                      shape="rectangular"
                      width="100%"
                      logo_alignment="center"
                    />
                  </div>
                </>
              )}
            </form>

            {/* Register Link */}
            <p className="mt-6 text-center text-sm text-slate-500">
              Don&apos;t have an account?{" "}
              <Link
                to="/register"
                className="font-bold text-sidebar transition-colors hover:text-sidebar-gold hover:underline"
              >
                Register Now
              </Link>
            </p>
          </div>

          {/* Security Footer */}
          <p className="mt-5 flex items-center justify-center gap-1.5 text-xs font-medium text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-sidebar/70" />
            <span>Protected by encrypted authentication</span>
          </p>
        </div>
      </main>
    </div>
  );
}

export default Login;
