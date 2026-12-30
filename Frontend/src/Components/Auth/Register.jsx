import { useState, useEffect, useRef } from "react";
import api from "../../api";
import { useNavigate, Link } from "react-router-dom";
import { toast } from "react-hot-toast";
import { GoogleLogin } from "@react-oauth/google";
import { jwtDecode } from "jwt-decode";
import {
  Eye,
  EyeOff,
  User,
  Mail,
  Phone,
  Lock,
  ArrowRight,
  TrendingUp,
  BookOpen,
  Image,
  ShieldCheck,
} from "lucide-react";

function Register() {
  const navigate = useNavigate();

  const [form, setForm] = useState({
    username: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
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

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.password !== form.confirmPassword) {
      return toast.error("Passwords do not match");
    }
    setSubmitting(true);
    try {
      await api.post("/auth/register", {
        username: form.username,
        email: form.email,
        phone: form.phone,
        role: "admin",
        password: form.password,
      });
      toast.success("Registration successful! Please login.");
      navigate("/login");
    } catch (error) {
      toast.error(error.response?.data?.message || "Registration failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSuccess = async (credentialResponse) => {
    try {
      const decoded = jwtDecode(credentialResponse.credential);
      const googleUser = {
        name: decoded.name,
        email: decoded.email,
        picture: decoded.picture,
        googleId: decoded.sub,
      };

      await api.post("/auth/google-login", googleUser);
      toast.success("Google sign up successful! Please login.");
      navigate("/login");
    } catch (error) {
      console.error("Google Sign Up Error:", error);
      toast.error(error.response?.data?.message || error.message || "Google sign up failed");
    }
  };

  const passwordsMismatch =
    form.confirmPassword.length > 0 && form.password !== form.confirmPassword;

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
    <div className="min-h-screen w-full font-sans lg:grid lg:h-screen lg:grid-cols-12 lg:overflow-hidden bg-white selection:bg-sidebar selection:text-sidebar-gold-soft">
      {/* LEFT SHOWCASE PANEL */}
      <aside className="hidden lg:flex lg:col-span-7 relative h-screen flex-col justify-end overflow-hidden bg-sidebar px-10 pb-10 pt-8 xl:px-14 xl:pb-12">
        {/* Crisp Full-Bleed Photo */}
        <img
          src="/login.png"
          alt="Life Ledger workspace"
          className="absolute inset-0 h-full w-full object-cover object-[center_30%]"
        />
        {/* Clean Bottom-Focused Emerald Scrim: bright clear photo up top, razor-sharp text below */}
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
              Start Your Journey
            </span>
          </div>

          <h1 className="mt-4 text-4xl xl:text-[46px] font-extrabold leading-[1.08] tracking-tight text-white">
            Track every chapter.
            <br />
            <span className="bg-gradient-to-r from-sidebar-gold-soft via-sidebar-gold-light to-sidebar-gold bg-clip-text text-transparent">
              Live with clarity.
            </span>
          </h1>

          <p className="mt-3 max-w-md text-sm xl:text-[15px] leading-relaxed text-white/80">
            Bring your daily expenses, private diary, treasured memories, and
            personal plans together in one calm, secure workspace.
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

      {/* RIGHT REGISTER PANEL — Clean Full-Height White Surface */}
      <main className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-white px-6 py-8 sm:px-10 lg:col-span-5 lg:h-screen lg:border-l lg:border-slate-100 lg:px-10 lg:py-6 xl:px-14">
        <div
          ref={formContainerRef}
          className="flex w-full max-w-[400px] flex-col justify-center"
        >
          {/* Compact Brand Anchor */}
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0e3824] to-[#051810] p-1 ring-1 ring-sidebar-gold-light/40 shadow-sm">
              <div className="h-full w-full overflow-hidden rounded-full bg-[#082411]">
                <img
                  src="/logo.png"
                  alt="Life Ledger"
                  className="h-full w-full object-cover scale-[1.12] translate-y-[1.3%]"
                />
              </div>
            </div>
            <div className="leading-none">
              <p className="text-lg font-extrabold tracking-tight text-sidebar">
                Life <span className="text-sidebar-gold">Ledger</span>
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-slate-400">
                Manage Your Life
              </p>
            </div>
          </div>

          {/* Heading */}
          <div className="mb-5">
            <h2 className="text-2xl font-bold leading-tight tracking-tight text-slate-900 sm:text-[26px]">
              Create your account
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Start tracking your life with clarity and confidence.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {/* Full Name & Mobile */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="register-username"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Full Name
                </label>
                <div className="relative group">
                  <User className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 transition-colors group-focus-within:text-sidebar" />
                  <input
                    id="register-username"
                    name="username"
                    type="text"
                    value={form.username}
                    placeholder="Full name"
                    onChange={handleChange}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-9 pr-3 text-sm font-medium text-slate-800 placeholder:text-slate-400 transition-all hover:border-slate-300 focus:border-sidebar focus:bg-white focus:outline-none focus:ring-3 focus:ring-sidebar/10"
                    required
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="register-phone"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Mobile Number
                </label>
                <div className="relative group">
                  <Phone className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 transition-colors group-focus-within:text-sidebar" />
                  <input
                    id="register-phone"
                    name="phone"
                    type="text"
                    value={form.phone}
                    placeholder="Mobile number"
                    onChange={handleChange}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-9 pr-3 text-sm font-medium text-slate-800 placeholder:text-slate-400 transition-all hover:border-slate-300 focus:border-sidebar focus:bg-white focus:outline-none focus:ring-3 focus:ring-sidebar/10"
                    required
                  />
                </div>
              </div>
            </div>

            {/* Email */}
            <div>
              <label
                htmlFor="register-email"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Email Address
              </label>
              <div className="relative group">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 transition-colors group-focus-within:text-sidebar" />
                <input
                  id="register-email"
                  name="email"
                  type="email"
                  value={form.email}
                  placeholder="you@example.com"
                  onChange={handleChange}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-10 pr-3.5 text-sm font-medium text-slate-800 placeholder:text-slate-400 transition-all hover:border-slate-300 focus:border-sidebar focus:bg-white focus:outline-none focus:ring-3 focus:ring-sidebar/10"
                  required
                />
              </div>
            </div>

            {/* Passwords */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="register-password"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Password
                </label>
                <div className="relative group">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 transition-colors group-focus-within:text-sidebar" />
                  <input
                    id="register-password"
                    type={showPassword ? "text" : "password"}
                    name="password"
                    value={form.password}
                    placeholder="Password"
                    onChange={handleChange}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-9 pr-9 text-sm font-medium text-slate-800 placeholder:text-slate-400 transition-all hover:border-slate-300 focus:border-sidebar focus:bg-white focus:outline-none focus:ring-3 focus:ring-sidebar/10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-sidebar cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="register-confirm-password"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Confirm Password
                </label>
                <div className="relative group">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 transition-colors group-focus-within:text-sidebar" />
                  <input
                    id="register-confirm-password"
                    type={showConfirmPassword ? "text" : "password"}
                    name="confirmPassword"
                    value={form.confirmPassword}
                    placeholder="Repeat"
                    onChange={handleChange}
                    className={`h-11 w-full rounded-xl border bg-slate-50/60 pl-9 pr-9 text-sm font-medium text-slate-800 placeholder:text-slate-400 transition-all focus:bg-white focus:outline-none focus:ring-3 ${
                      passwordsMismatch
                        ? "border-rose-300 focus:border-rose-400 focus:ring-rose-500/15"
                        : "border-slate-200 hover:border-slate-300 focus:border-sidebar focus:ring-sidebar/10"
                    }`}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={
                      showConfirmPassword ? "Hide confirm password" : "Show confirm password"
                    }
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-sidebar cursor-pointer"
                  >
                    {showConfirmPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>
            </div>

            {passwordsMismatch && (
              <p className="text-xs font-medium text-rose-600">
                Passwords do not match.
              </p>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={submitting}
              className="group mt-1 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-sidebar text-sm font-semibold text-white shadow-md shadow-emerald-950/15 transition-all hover:bg-[#0f3526] hover:shadow-lg active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-70 cursor-pointer"
            >
              <span>{submitting ? "Creating account..." : "Create Account"}</span>
              {!submitting && (
                <ArrowRight className="h-4 w-4 text-sidebar-gold-soft transition-transform group-hover:translate-x-0.5" />
              )}
            </button>

            {/* Google Sign Up — matched full width */}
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
                    onError={() => toast.error("Google sign up failed")}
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

          {/* Login Link */}
          <p className="mt-5 text-center text-sm text-slate-500">
            Already have an account?{" "}
            <Link
              to="/login"
              className="font-semibold text-sidebar transition-colors hover:text-sidebar-gold hover:underline"
            >
              Sign in
            </Link>
          </p>

          {/* Security Footer */}
          <p className="mt-4 flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-sidebar/60" />
            <span>Protected by encrypted authentication</span>
          </p>
        </div>
      </main>
    </div>
  );
}

export default Register;





