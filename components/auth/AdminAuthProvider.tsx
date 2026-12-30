"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { getFirebaseClientAuth } from "@/lib/firebase/client";

export interface AdminUser {
  uid: string;
  email: string;
  name: string;
  picture?: string;
}

interface AdminAuthContextValue {
  admin: AdminUser | null;
  loading: boolean;
  signOutAdmin: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextValue>({
  admin: null,
  loading: true,
  signOutAdmin: async () => {},
  refreshSession: async () => {},
});

export function useAdminAuth() {
  return useContext(AdminAuthContext);
}

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();

  const verifyServerSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/session", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as { admin: AdminUser };
        setAdmin(data.admin);
        return true;
      }
      setAdmin(null);
      return false;
    } catch {
      setAdmin(null);
      return false;
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function init() {
      // First check existing HTTP-only server session cookie
      const ok = await verifyServerSession();
      if (!active) return;
      if (ok) {
        setLoading(false);
        return;
      }

      // If no server cookie yet, listen to Firebase Auth state for automatic session restore
      try {
        const auth = getFirebaseClientAuth();
        const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
          if (!active) return;
          if (!fbUser) {
            setAdmin(null);
            setLoading(false);
            return;
          }

          try {
            const idToken = await fbUser.getIdToken();
            const res = await fetch("/api/auth/session", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              credentials: "include",
              body: JSON.stringify({ idToken }),
            });
            if (res.ok) {
              const data = (await res.json()) as { admin: AdminUser };
              if (active) setAdmin(data.admin);
            } else {
              await signOut(auth).catch(() => {});
              if (active) setAdmin(null);
            }
          } catch {
            if (active) setAdmin(null);
          } finally {
            if (active) setLoading(false);
          }
        });
        return () => unsubscribe();
      } catch {
        if (active) setLoading(false);
      }
    }

    init();
    return () => {
      active = false;
    };
  }, [verifyServerSession]);

  useEffect(() => {
    if (loading) return;
    const isLoginRoute = pathname === "/login";
    if (!admin && !isLoginRoute) {
      router.replace("/login");
    } else if (admin && isLoginRoute) {
      router.replace("/");
    }
  }, [admin, loading, pathname, router]);

  const signOutAdmin = useCallback(async () => {
    try {
      await fetch("/api/auth/session", { method: "DELETE", credentials: "include" });
      const auth = getFirebaseClientAuth();
      await signOut(auth);
    } catch {
      // ignore
    } finally {
      setAdmin(null);
      router.replace("/login");
    }
  }, [router]);

  const refreshSession = useCallback(async () => {
    await verifyServerSession();
  }, [verifyServerSession]);

  return (
    <AdminAuthContext.Provider value={{ admin, loading, signOutAdmin, refreshSession }}>
      {children}
    </AdminAuthContext.Provider>
  );
}
