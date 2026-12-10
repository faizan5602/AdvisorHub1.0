"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { DemoUser } from "@/types";
import { apiRequest, refreshPortalSnapshot } from "@/services/api";
import { currentUser, loginWithEmail, logout as serviceLogout, type LoginResult } from "@/services/auth";
import { mockStore } from "@/services/store";

interface AuthContextValue {
  user: DemoUser | null;
  ready: boolean;
  signIn: (email: string, password: string) => Promise<LoginResult>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<DemoUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const signedInUser = await currentUser();
        await refreshPortalSnapshot();
        if (active) setUser(signedInUser);
      } catch {
        mockStore.clear();
        if (active) setUser(null);
      } finally {
        if (active) setReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const result = await loginWithEmail(email, password);
    if (!result.ok || !result.user) return result;
    try {
      await refreshPortalSnapshot();
      setUser(result.user);
      return result;
    } catch (error) {
      try {
        await serviceLogout();
      } finally {
        mockStore.clear();
      }
      return { ok: false, error: error instanceof Error ? error.message : "Could not load your portal." };
    }
  }, []);

  const signOut = useCallback(async () => {
    try {
      await serviceLogout();
    } finally {
      mockStore.clear();
      setUser(null);
    }
  }, []);

  const value = useMemo(() => ({ user, ready, signIn, signOut }), [user, ready, signIn, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
