import type { DemoUser, Role } from "@/types";
import { apiRequest } from "@/services/api";

export interface LoginResult {
  ok: boolean;
  user?: DemoUser;
  error?: string;
}

export async function loginWithEmail(email: string, password: string): Promise<LoginResult> {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return { ok: false, error: "Enter a valid email address." };
  }
  if (!password) return { ok: false, error: "Enter your password." };

  try {
    const user = await apiRequest<DemoUser>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: email.trim(), password }),
    });
    return { ok: true, user };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Sign-in failed.",
    };
  }
}

export function currentUser(): Promise<DemoUser> {
  return apiRequest<DemoUser>("/api/auth/me");
}

export function logout(): Promise<void> {
  return apiRequest<void>("/api/auth/logout", { method: "POST" });
}

export const portalPathForRole = (role: Role): string => `/${role}`;
