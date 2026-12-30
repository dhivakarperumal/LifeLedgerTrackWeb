import { useState, useContext, useEffect, useRef } from "react";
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
  const [googleWidth, setGoogleWidth] = useState(400);
  const formContainerRef = useRef(null);

  useEffect(() => {
    const el = formContainerRef.current;
    if (!el) return;
    const updateWidth = () => {
      const next = Math.floor(Math.min(400, Math.max(240, el.offsetWidth)));
      setGoogleWidth(next);
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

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
    <div className="min-h-screen w-full font-sans lg:grid lg:h-screen lg:grid-cols-12 lg:overflow-hidden bg-slate-50 selection:bg-sidebar selection:text-sidebar-gold-soft">
      {/* LEFT SHOWCASE PANEL */}
      <aside className="hidden lg:flex lg:col-span-7 relative h-screen flex-col justify-end overflow-hidden bg-sidebar px-10 pb-10 pt-8 xl:px-14 xl:pb-12">
        {/* Crisp Full-Bleed Photo */}
        <img
          src="/login.png"
          alt="Life Ledger workspace"
          className="absolute inset-0 h-full w-full object-cover object-[center_30%]"
        />
        {/* Clean Bottom-Focused Emerald Scrim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-sidebar from-30% via-sidebar/85 via-55% to-sidebar/10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-sidebar/40 via-transparent to-transparent"
        />

        {/* Hero Copy */}
        <div className="relative z-10 max-w-xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-sidebar-gold-light/30 bg-sidebar/75 px-3 py-1 backdrop-blur-md">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-sidebar-gold-dot shadow-[0_0_8px_rgba(252,211,77,0.95)]"
            />
            <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-sidebar-gold-soft">
              Personal Life Workspace
            </span>
          </div>

          <h1 className="mt-4 text-4xl xl:text-[46px] font-extrabold leading-[1.08] tracking-tight text-white">
            Track your finances.
            <br />
            <span className="bg-gradient-to-r from-sidebar-gold-soft via-sidebar-gold-light to-sidebar-gold bg-clip-text text-transparent">
              Keep what matters.
            </span>
          </h1>

          <p className="mt-3 max-w-md text-sm xl:text-[15px] leading-relaxed text-white/80">
            Manage daily expenses, capture treasured memories, write private diary
            entries, and plan every day in one calm, secure space.
          </p>
        </div>

        {/* Feature Strip */}
        <div className="relative z-10 mt-7 grid grid-cols-3 gap-3 border-t border-white/15 pt-5">
          {highlights.map(({ title, sub, icon: FeatureIcon }) => (
            <div key={title} className="flex items-start gap-3 min-w-0">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sidebar-gold/15 text-sidebar-gold-soft ring-1 ring-sidebar-gold-light/30 backdrop-blur-sm">
                <FeatureIcon className="h-[17px] w-[17px]" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold tracking-wide text-white">
                  {title}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-white/65">
                  {sub}
                </p>
              </div>
            </div>
          ))}
        </div>
      </aside>

      {/* RIGHT LOGIN PANEL */}
      <main className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-slate-50 px-5 py-6 sm:px-8 lg:col-span-5 lg:h-screen lg:border-l lg:border-slate-200/70 lg:px-8 lg:py-4 xl:px-12">
        <div className="w-full max-w-[456px] rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_24px_60px_-18px_rgba(10,38,27,0.18),0_6px_16px_-4px_rgba(10,38,27,0.06)] sm:p-7">
          <div
            ref={formContainerRef}
            className="flex w-full flex-col justify-center"
          >
            {/* Compact Brand Anchor */}
            <div className="mb-5 flex items-center justify-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0e3824] to-[#051810] p-1 ring-1 ring-sidebar-gold-light/40 shadow-sm">
                <div className="h-full w-full overflow-hidden rounded-full bg-[#082411]">
                  <img
                    src="/logo.png"
                    alt="Life Ledger"
                    className="h-full w-full object-cover scale-[1.12] translate-y-[1.3%]"
                  />
                </div>
              </div>
              <div className="leading-none text-left">
                <p className="text-lg font-extrabold tracking-tight text-sidebar">
                  Life <span className="text-sidebar-gold">Ledger</span>
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-slate-400">
                  Take Control of Your Life.
                </p>
              </div>
            </div>

            {/* Heading */}
            <div className="mb-5 text-center">
              <h2 className="text-2xl font-bold leading-tight tracking-tight text-slate-900 sm:text-[26px]">
                Welcome back
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Sign in to manage your expenses, diary, and memories.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Email / Mobile */}
              <div>
                <label
                  htmlFor="login-identifier"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Email / Mobile Number
                </label>
                <div className="relative group">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 transition-colors group-focus-within:text-sidebar" />
                  <input
                    id="login-identifier"
                    name="identifier"
                    type="text"
                    value={form.identifier}
                    placeholder="Enter email or mobile number"
                    onChange={handleChange}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-10 pr-3.5 text-sm font-medium text-slate-800 placeholder:text-slate-400 transition-all hover:border-slate-300 focus:border-sidebar focus:bg-white focus:outline-none focus:ring-3 focus:ring-sidebar/10"
                    required
                  />
                </div>
              </div>

              {/* Password */}
              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Password
                </label>
                <div className="relative group">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 transition-colors group-focus-within:text-sidebar" />
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    name="password"
                    value={form.password}
                    placeholder="Enter your password"
                    onChange={handleChange}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-10 pr-10 text-sm font-medium text-slate-800 placeholder:text-slate-400 transition-all hover:border-slate-300 focus:border-sidebar focus:bg-white focus:outline-none focus:ring-3 focus:ring-sidebar/10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-sidebar cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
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
                className="group mt-1 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-sidebar text-sm font-semibold text-white shadow-md shadow-emerald-950/15 transition-all hover:bg-[#0f3526] hover:shadow-lg active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-70 cursor-pointer"
              >
                <span>{submitting ? "Signing in..." : "Secure Login"}</span>
                {!submitting && (
                  <ArrowRight className="h-4 w-4 text-sidebar-gold-soft transition-transform group-hover:translate-x-0.5" />
                )}
              </button>

              {/* Google Login — matched full width */}
              {googleClientId && (
                <>
                  <div className="flex items-center gap-3 py-1">
                    <div className="h-px flex-1 bg-slate-200" />
                    <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                      or continue with
                    </span>
                    <div className="h-px flex-1 bg-slate-200" />
                  </div>

                  <div className="flex w-full justify-center overflow-hidden">
                    <GoogleLogin
                      onSuccess={handleGoogleSuccess}
                      onError={() => toast.error("Google login failed")}
                      type="standard"
                      theme="outline"
                      size="large"
                      shape="rectangular"
                      width={googleWidth}
                      logo_alignment="center"
                    />
                  </div>
                </>
              )}
            </form>

            {/* Register Link */}
            <p className="mt-5 text-center text-sm text-slate-500">
              Don&apos;t have an account?{" "}
              <Link
                to="/register"
                className="font-semibold text-sidebar transition-colors hover:text-sidebar-gold hover:underline"
              >
                Register Now
              </Link>
            </p>

            {/* Security Footer */}
            <p className="mt-4 flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 text-sidebar/60" />
              <span>Protected by encrypted authentication</span>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

export default Login;
