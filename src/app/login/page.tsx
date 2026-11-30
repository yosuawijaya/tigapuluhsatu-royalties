"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { signInWithEmailAndPassword } from "firebase/auth";
import { getFirebaseAuth } from "@/lib/firebase";

const WAVE_BARS = [
  18, 28, 22, 36, 26, 44, 32, 24, 38, 52, 42, 64, 78, 92, 84, 100, 88, 72, 60,
  76, 68, 50, 40, 34, 46, 32, 24, 20,
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      let idToken: string | null = null;
      try {
        const auth = getFirebaseAuth();
        const cred = await signInWithEmailAndPassword(
          auth,
          email.trim(),
          password
        );
        idToken = await cred.user.getIdToken();
      } catch {
        // Fall back to local seeded auth when credentials do not match Firebase Auth.
      }

      if (idToken) {
        const fbRes = await fetch("/api/auth/firebase", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken }),
        });
        const fbData = await fbRes.json();
        if (fbRes.ok) {
          router.push(fbData.user?.role === "artist" ? "/artist" : "/admin");
          router.refresh();
          return;
        }
        setError(fbData.error || "Account is not registered in TIGAPULUHSATU");
        setLoading(false);
        return;
      }

      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid email or password");
        setLoading(false);
        return;
      }
      router.push(data.user?.role === "artist" ? "/artist" : "/admin");
      router.refresh();
    } catch {
      setError("Unable to reach the server. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen bg-[#FFFFFF] lg:grid-cols-12">
      <aside className="hidden flex-col justify-between border-r border-[#E2E6E3] bg-[#F3F5F3] p-10 lg:col-span-5 lg:flex xl:p-12">
        <div className="flex items-center">
          <img
            src="/logo-tigapuluhsatu.png"
            alt="TIGAPULUHSATU Records"
            width={1024}
            height={640}
            fetchPriority="high"
            className="h-11 w-auto object-contain"
          />
        </div>

        <div className="max-w-sm">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#187A32]">
            ROYALTY MANAGEMENT
          </p>
          <h2 className="mt-3 text-3xl font-semibold leading-[1.18] tracking-tight text-[#111613]">
            Royalty accounting, built for clarity.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#525C56]">
            Process distributor statements, lock split agreements, and settle
            artist payouts in Indonesian Rupiah from a single ledger.
          </p>

          <div
            aria-hidden="true"
            className="mt-10 rounded-xl border border-[#DFE4E0] bg-[#FFFFFF] p-5"
          >
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[#525C56]">
              <span>LEDGER SIGNAL</span>
              <span className="text-[#187A32]">IDR · VERIFIED</span>
            </div>
            <div className="mt-5 flex h-20 items-center gap-[5px]">
              {WAVE_BARS.map((h, i) => (
                <div
                  key={i}
                  style={{ height: `${h}%` }}
                  className={`flex-1 rounded-full ${
                    i >= 10 && i <= 20 ? "bg-[#22A142]" : "bg-[#CBD3CE]"
                  }`}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[#525C56]">
          <span>TIGAPULUHSATU RECORDS</span>
          <span>MVP v1.0</span>
        </div>
      </aside>

      <main className="flex flex-col justify-between px-6 py-8 sm:px-10 lg:col-span-7">
        <div className="flex items-center justify-between lg:justify-end">
          <div className="flex items-center lg:hidden">
            <img
              src="/logo-tigapuluhsatu.png"
              alt="TIGAPULUHSATU Records"
              width={1024}
              height={640}
              fetchPriority="high"
              className="h-9 w-auto object-contain"
            />
          </div>
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#525C56]">
            INTERNAL PORTAL
          </span>
        </div>

        <div className="mx-auto my-auto w-full max-w-[380px] py-10">
          <h1 className="text-2xl font-semibold tracking-tight text-[#111613]">
            Sign in
          </h1>
          <p className="mt-1.5 text-sm text-[#525C56]">
            Enter your label or artist account credentials.
          </p>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
              >
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor="login-email"
                className="mb-1.5 block text-xs font-medium text-[#111613]"
              >
                Email
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@tigapuluhsatu.id"
                className="h-11 w-full rounded-lg border border-[#D4DBD6] bg-[#FFFFFF] px-3.5 text-sm text-[#111613] placeholder-[#828D87] transition-colors focus:border-[#187A32]"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block text-xs font-medium text-[#111613]"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="h-11 w-full rounded-lg border border-[#D4DBD6] bg-[#FFFFFF] pl-3.5 pr-10 text-sm text-[#111613] placeholder-[#828D87] transition-colors focus:border-[#187A32]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-[#525C56] hover:text-[#111613]"
                >
                  {showPassword ? (
                    <EyeOff aria-hidden="true" className="h-4 w-4" />
                  ) : (
                    <Eye aria-hidden="true" className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 h-11 w-full rounded-lg bg-[#111613] px-4 text-sm font-medium text-[#FFFFFF] transition-colors hover:bg-[#1E2621] disabled:opacity-60"
            >
              {loading ? "Signing in..." : "Continue"}
            </button>
          </form>
        </div>

        <div className="text-center text-[11px] text-[#525C56] lg:text-left">
          Protected by role-based access control.
        </div>
      </main>
    </div>
  );
}
