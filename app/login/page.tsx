"use client";

import React, { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { signInWithEmailAndPassword, signOut } from "firebase/auth";
import { ShieldAlert, Loader2, Lock, Mail } from "lucide-react";
import { getFirebaseClientAuth } from "@/lib/firebase/client";
import { useAdminAuth } from "@/components/auth/AdminAuthProvider";

export default function LoginPage() {
  const router = useRouter();
  const { refreshSession } = useAdminAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isUnauthorized, setIsUnauthorized] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsUnauthorized(false);
    setSubmitting(true);

    try {
      const auth = getFirebaseClientAuth();
      const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
      const idToken = await credential.user.getIdToken(true);

      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ idToken }),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        await signOut(auth).catch(() => {});
        if (res.status === 403) {
          setIsUnauthorized(true);
        }
        setError(data.error ?? "Unable to sign in with this account.");
        return;
      }

      await refreshSession();
      router.replace("/");
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
              .replace("Firebase: ", "")
              .replace(/\(auth\/[^)]+\)\.?/, "")
              .trim()
          : "Sign in failed. Please check your credentials.";
      setError(msg || "Invalid email or password.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-emerald-950 via-slate-900 to-slate-950 p-4">
      <div className="w-full max-w-md">
        <div className="bg-white rounded-2xl shadow-2xl border border-slate-200/80 overflow-hidden">
          <div className="bg-emerald-900 px-8 py-7 text-white">
            <div className="flex items-center gap-3 mb-2">
              <Image
                src="/app_icon.png"
                alt="Trippii logo"
                width={40}
                height={40}
                className="h-10 w-10 rounded-xl object-cover shrink-0 shadow-sm"
                priority
              />
              <div>
                <h1 className="text-xl font-bold tracking-tight">Trippii Admin</h1>
                <p className="text-xs text-emerald-200/80">Sarawak Travel Operations Console</p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-8 space-y-5">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Administrator Sign In</h2>
              <p className="text-sm text-slate-500 mt-1">
                Sign in with your Firebase administrator account.
              </p>
            </div>

            {error && (
              <div
                className={`rounded-xl p-3.5 text-sm flex items-start gap-2.5 border ${
                  isUnauthorized
                    ? "bg-amber-50 border-amber-200 text-amber-900"
                    : "bg-rose-50 border-rose-200 text-rose-800"
                }`}
              >
                <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium">
                    {isUnauthorized ? "Access Restricted" : "Authentication Failed"}
                  </p>
                  <p className="text-xs mt-0.5 opacity-90">{error}</p>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700" htmlFor="email">
                Email address
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@trippii.app"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700" htmlFor="password">
                Password
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-medium text-sm transition flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Verifying admin role...
                </>
              ) : (
                "Sign in to Dashboard"
              )}
            </button>
          </form>
        </div>

        <p className="text-center text-xs text-slate-400 mt-5">
          Protected by Firebase Auth &amp; Server-Side Role Verification
        </p>
      </div>
    </div>
  );
}
