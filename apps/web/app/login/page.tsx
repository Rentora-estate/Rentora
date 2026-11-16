
"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Eye,
  EyeOff,
  Mail,
  LockKeyhole,
  ShieldCheck,
  UserRound,
  Phone,
  CalendarDays,
  LoaderCircle,
  type LucideIcon,
} from "lucide-react";

import { useAuth } from "@/context/auth-context";
import { apiMessage, authApi } from "@/lib/api";

type Mode = "login" | "register";

const inputClass =
  "h-[54px] w-full rounded-2xl border border-[#e1d5c9] " +
  "bg-[#f8fafc] pl-12 pr-4 text-[15px] text-[#30251e] " +
  "outline-none transition placeholder:text-[#a69b90] " +
  "focus:border-[#a87d59] focus:ring-2 focus:ring-[#a87d59]/15";

function GoogleIcon() {
  return (
    <svg width="21" height="21" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 5.38 6.51 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6C44.4 38.03 46.98 31.88 46.98 24.55z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.2A23.9 23.9 0 0 0 0 24c0 3.87.93 7.52 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.15 1.45-4.92 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.97 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

function InputField({
  label,
  icon: Icon,
  value,
  onChange,
  type = "text",
  placeholder,
  autoComplete,
  min,
  max,
}: {
  label: string;
  icon: LucideIcon;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder: string;
  autoComplete?: string;
  min?: number;
  max?: number;
}) {
  return (
    <div>
      <label className="mb-2 block text-[13px] font-semibold text-[#514034]">
        {label}
      </label>

      <div className="relative">
        <Icon
          size={19}
          strokeWidth={1.8}
          className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#a17b59]"
        />

        <input
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          min={min}
          max={max}
          required
          className={inputClass}
        />
      </div>
    </div>
  );
}

export default function LoginPage() {
  const router = useRouter();

  const {
    signIn,
    signUp,
    completeGoogleSignIn,
  } = useAuth();

  const [mode, setMode] = useState<Mode>("login");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [name, setName] = useState("");
  const [gmail, setGmail] = useState("");
  const [phone, setPhone] = useState("");
  const [age, setAge] = useState("");
  const [password, setPassword] = useState("");

  const [registrationToken, setRegistrationToken] =
    useState<string | null>(null);

  const googleExchangeStarted = useRef(false);

  const isLogin = mode === "login";
  const isGoogleRegistration = Boolean(registrationToken);

  // Google returns to /login?google=1 after OAuth.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);

    if (
      googleExchangeStarted.current ||
      params.get("google") !== "1"
    ) {
      return;
    }

    googleExchangeStarted.current = true;

    // Remove the callback flag from the URL.
    window.history.replaceState(
      window.history.state,
      "",
      "/login",
    );

    setLoading(true);
    setError("");

    async function finishGoogleLogin() {
      try {
        const result = await authApi.googleExchange();

        if (result.status === "authenticated") {
          await completeGoogleSignIn(result.accessToken);
          router.replace("/");
          return;
        }

        if (result.status === "registration_required") {
          setRegistrationToken(result.registrationToken);
          setMode("register");
          return;
        }

        if (result.status === "link_required") {
          setMode("login");
          setError(
            "This email already has a Rentora account. " +
            "Sign in with your password. Google linking " +
            "is not configured yet.",
          );
          return;
        }

        setError("Unexpected Google authentication response.");
      } catch (err) {
        setError(apiMessage(err));
      } finally {
        setLoading(false);
      }
    }

    void finishGoogleLogin();
  }, [completeGoogleSignIn, router]);

  function changeMode(nextMode: Mode) {
    setMode(nextMode);
    setRegistrationToken(null);
    setError("");
    setPassword("");
    setShowPassword(false);
  }

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (loading) return;

    setLoading(true);
    setError("");

    try {
      if (registrationToken) {
        // New account created through Google.
        // Name and email were already obtained by NestJS.
        const result = await authApi.completeGoogleRegistration({
          registrationToken,
          phone: phone.trim(),
          age: Number(age),
        });

        await completeGoogleSignIn(result.accessToken);
      } else if (isLogin) {
        // Existing password login.
        await signIn(gmail.trim(), password);
      } else {
        // Existing Rentora registration.
        await signUp({
          name: name.trim(),
          gmail: gmail.trim(),
          phone: phone.trim(),
          age: Number(age),
          password,
        });
      }

      router.replace("/");
      router.refresh();
    } catch (err) {
      setError(apiMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen text-[#34271f]">
      <section
        className="flex min-h-screen items-center justify-center px-4 py-12 sm:px-6 sm:py-16"
        style={{
          background:
            "radial-gradient(ellipse at 88% 12%, rgba(192,151,111,0.20), transparent 38%), " +
            "radial-gradient(ellipse at 8% 94%, rgba(196,164,131,0.18), transparent 37%), " +
            "linear-gradient(145deg, #fbf8f4, #f8f2eb)",
        }}
      >
        <div className="w-full max-w-[560px] rounded-[30px] border border-[#e7d7c5] bg-[#fffdfa] px-6 py-8 shadow-[0_24px_65px_rgba(68,45,28,0.09)] sm:px-9 sm:py-9">

          {/* Rentora logo */}
          <div className="mb-8 flex items-center justify-between">
            <Link href="/" className="flex items-center gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#f6f0e9]">
                <img
                  src="/brand/rentora-symbol.png"
                  alt=""
                  className="h-10 w-10 object-contain"
                />
              </span>

              <span className="text-xl font-extrabold tracking-tight text-[#30231c]">
                Rentora
              </span>
            </Link>

            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#e8d8c7] bg-[#f5e9dc] text-[#8b5b38]">
              <ShieldCheck size={19} strokeWidth={1.8} />
            </div>
          </div>

          {/* Heading */}
          <div className="mb-7">
            <p className="mb-3 text-[11px] font-extrabold uppercase tracking-[0.13em] text-[#a3764f]">
              {isGoogleRegistration
                ? "Almost done"
                : isLogin
                  ? "Welcome back"
                  : "Welcome to Rentora"}
            </p>

            <h1 className="text-[39px] font-extrabold leading-[1.1] tracking-[-0.045em] text-[#30231c] sm:text-[43px]">
              {isGoogleRegistration
                ? "Complete account"
                : isLogin
                  ? "Sign in"
                  : "Create account"}
            </h1>

            <p className="mt-3 text-[15px] text-[#807368]">
              {isGoogleRegistration
                ? "Your Google account is verified. Add your phone number and age."
                : isLogin
                  ? "Sign in to continue with Rentora."
                  : "Create your Rentora account to get started."}
            </p>
          </div>

          {/* Sign in / Sign up switch */}
          {!isGoogleRegistration && (
            <div className="mb-7 grid grid-cols-2 rounded-2xl border border-[#eee6de] bg-[#f6f1eb] p-1">
              <button
                type="button"
                onClick={() => changeMode("login")}
                disabled={loading}
                className={`rounded-xl px-3 py-3 text-sm font-semibold transition ${
                  isLogin
                    ? "bg-white text-[#463124] shadow-sm"
                    : "text-[#928477] hover:text-[#463124]"
                }`}
              >
                Sign in
              </button>

              <button
                type="button"
                onClick={() => changeMode("register")}
                disabled={loading}
                className={`rounded-xl px-3 py-3 text-sm font-semibold transition ${
                  !isLogin
                    ? "bg-white text-[#463124] shadow-sm"
                    : "text-[#928477] hover:text-[#463124]"
                }`}
              >
                Create account
              </button>
            </div>
          )}

          {/* Authentication form */}
          <form
            onSubmit={handleSubmit}
            className="space-y-4"
          >
            {!isLogin && !isGoogleRegistration && (
              <InputField
                label="Full name"
                icon={UserRound}
                value={name}
                onChange={setName}
                placeholder="Your full name"
                autoComplete="name"
              />
            )}

            {!isGoogleRegistration && (
              <InputField
                label="Email"
                icon={Mail}
                type="email"
                value={gmail}
                onChange={setGmail}
                placeholder="you@example.com"
                autoComplete="email"
              />
            )}

            {!isLogin && (
              <>
                <InputField
                  label="Phone number"
                  icon={Phone}
                  type="tel"
                  value={phone}
                  onChange={setPhone}
                  placeholder="+37499123456"
                  autoComplete="tel"
                />

                <InputField
                  label="Age"
                  icon={CalendarDays}
                  type="number"
                  value={age}
                  onChange={setAge}
                  placeholder="Your age"
                  min={18}
                  max={120}
                />
              </>
            )}

            {!isGoogleRegistration && (
              <div>
                <label className="mb-2 block text-[13px] font-semibold text-[#514034]">
                  Password
                </label>

                <div className="relative">
                  <LockKeyhole
                    size={19}
                    strokeWidth={1.8}
                    className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#a17b59]"
                  />

                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    autoComplete={
                      isLogin
                        ? "current-password"
                        : "new-password"
                    }
                    required
                    className={`${inputClass} pr-12`}
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={
                      showPassword
                        ? "Hide password"
                        : "Show password"
                    }
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-[#9e7e64] hover:text-[#493426]"
                  >
                    {showPassword ? (
                      <EyeOff size={19} />
                    ) : (
                      <Eye size={19} />
                    )}
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#50392a] text-[15px] font-bold text-white shadow-[0_9px_20px_rgba(80,57,42,0.14)] transition hover:bg-[#3c2a1f] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading && (
                <LoaderCircle
                  size={18}
                  className="animate-spin"
                />
              )}

              {isGoogleRegistration
                ? "Complete Google registration"
                : isLogin
                  ? "Sign in"
                  : "Create account"}
            </button>
          </form>

          {/* Google login */}
          {!isGoogleRegistration && (
            <>
              <div className="my-6 flex items-center gap-4">
                <div className="h-px flex-1 bg-[#e9ddd2]" />
                <span className="whitespace-nowrap text-[11px] font-semibold uppercase tracking-wide text-[#a39588]">
                  Or continue with
                </span>
                <div className="h-px flex-1 bg-[#e9ddd2]" />
              </div>

              <a
                href="http://localhost:2000/auth/google"
                className="flex h-[54px] w-full items-center justify-center gap-3 rounded-2xl border border-[#e5d7ca] bg-white text-[15px] font-semibold text-[#3e3026] transition hover:border-[#c9af96] hover:bg-[#fcf7f2]"
              >
                <GoogleIcon />
                {isLogin
                  ? "Sign in with Google"
                  : "Sign up with Google"}
              </a>
            </>
          )}

          {/* Bottom navigation */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-[13px] font-semibold">
            {isGoogleRegistration ? (
              <button
                type="button"
                onClick={() => changeMode("login")}
                className="text-[#8b5d3c] hover:underline"
              >
                Cancel Google registration
              </button>
            ) : isLogin ? (
              <>
                <Link
                  href="/forgot-password"
                  className="text-[#8b5d3c] hover:underline"
                >
                  Forgot password?
                </Link>

                <button
                  type="button"
                  onClick={() => changeMode("register")}
                  className="text-[#463124] hover:underline"
                >
                  Create your account
                </button>
              </>
            ) : (
              <>
                <span className="font-normal text-[#8a7d72]">
                  Already have an account?
                </span>

                <button
                  type="button"
                  onClick={() => changeMode("login")}
                  className="text-[#463124] hover:underline"
                >
                  Sign in
                </button>
              </>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
