"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import { Bell, CalendarClock, CheckCheck, CircleAlert, CircleCheck, GraduationCap, Info, LogOut, Menu, Repeat, ShieldAlert, X } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useStoreVersion } from "@/hooks/use-store";
import { mockStore } from "@/services/store";
import { apiRequest, refreshPortalSnapshot } from "@/services/api";
import { useToast } from "@/hooks/use-toast";
import type { NotificationItem, Role } from "@/types";
import { cn, relativeTime } from "@/lib/utils";
import { Avatar } from "@/components/ui";

export interface NavEntry {
  type?: "item" | "label";
  href?: string;
  label: string;
  icon?: ComponentType<{ className?: string }>;
}

const roleLabels: Record<Role, string> = {
  admin: "Administrator",
  advisor: "Advisor",
  student: "Student",
};

const notifIcons: Record<NotificationItem["type"], ComponentType<{ className?: string }>> = {
  info: Info,
  success: CircleCheck,
  warning: CircleAlert,
  deadline: CalendarClock,
};

const notifTones: Record<NotificationItem["type"], string> = {
  info: "text-sky-700 bg-sky-50",
  success: "text-brand-700 bg-brand-50",
  warning: "text-amber-700 bg-amber-50",
  deadline: "text-violet-700 bg-violet-50",
};

function NotificationBell({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { toast } = useToast();
  useStoreVersion();
  const notifications = mockStore.notificationsFor(userId);
  const unread = mockStore.unreadCount(userId);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        className="relative grid h-10 w-10 place-items-center rounded-xl border border-line bg-white text-ink-soft transition hover:border-brand-300 hover:text-brand-700"
      >
        <Bell className="h-[18px] w-[18px]" />
        {unread > 0 ? (
          <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
            {unread}
          </span>
        ) : null}
      </button>
      {open ? (
        <div className="absolute right-0 z-50 mt-2 w-[min(92vw,380px)] overflow-hidden rounded-2xl border border-line bg-white shadow-panel animate-scale-in">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-semibold text-ink">Notifications</p>
            {unread > 0 ? (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await apiRequest<void>("/api/notifications/read-all", { method: "PATCH" });
                    await refreshPortalSnapshot();
                  } catch (error) {
                    toast("error", "Could not update notifications", error instanceof Error ? error.message : undefined);
                  }
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:text-brand-800"
              >
                <CheckCheck className="h-3.5 w-3.5" /> Mark all read
              </button>
            ) : null}
          </div>
          <div className="scroll-slim max-h-[380px] overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-ink-soft">You are all caught up.</p>
            ) : (
              notifications.slice(0, 12).map((n) => {
                const Icon = notifIcons[n.type];
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={async () => {
                      try {
                        await apiRequest<void>(`/api/notifications/${n.id}/read`, { method: "PATCH" });
                        await refreshPortalSnapshot();
                      } catch (error) {
                        toast("error", "Could not update notification", error instanceof Error ? error.message : undefined);
                      }
                    }}
                    className={cn("flex w-full items-start gap-3 border-b border-line/70 px-4 py-3 text-left transition hover:bg-cream", !n.read && "bg-brand-50/40")}
                  >
                    <span className={cn("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg", notifTones[n.type])}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-[13px] font-semibold text-ink">{n.title}</span>
                        {!n.read ? <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" /> : null}
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-ink-soft">{n.body}</span>
                      <span className="mt-1 block text-[11px] font-medium text-stone-400">{relativeTime(n.createdAt)}</span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
          <p className="border-t border-line bg-cream px-4 py-2 text-[11px] text-stone-500">
            Notifications for your account.
          </p>
        </div>
      ) : null}
    </div>
  );
}

function SidebarContent({ role, nav, onNavigate }: { role: Role; nav: NavEntry[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  const { user, signOut } = useAuth();
  const router = useRouter();

  return (
    <div className="flex h-full flex-col">
      <Link href="/" className="flex items-center gap-3 px-6 pb-6 pt-6" onClick={onNavigate}>
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-700 text-white shadow-sm">
          <GraduationCap className="h-5 w-5" />
        </span>
        <span>
          <span className="block font-display text-[17px] font-semibold leading-tight tracking-tight text-ink">FYP Portal</span>
          <span className="block text-[11px] font-medium uppercase tracking-[0.14em] text-stone-500">{roleLabels[role]}</span>
        </span>
      </Link>
      <nav className="scroll-slim flex-1 space-y-0.5 overflow-y-auto px-3 pb-4">
        {nav.map((entry, i) =>
          entry.type === "label" ? (
            <p key={`label-${i}`} className="px-3 pb-1.5 pt-5 text-[10px] font-semibold uppercase tracking-[0.16em] text-stone-400">
              {entry.label}
            </p>
          ) : (
            <Link
              key={entry.href}
              href={entry.href!}
              onClick={onNavigate}
              aria-current={pathname === entry.href ? "page" : undefined}
              className={cn(
                "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all",
                pathname === entry.href
                  ? "bg-brand-700 text-white shadow-sm"
                  : "text-ink-soft hover:bg-stone-100 hover:text-ink",
              )}
            >
              {entry.icon ? <entry.icon className={cn("h-[18px] w-[18px] shrink-0", pathname === entry.href ? "text-brand-100" : "text-stone-400 group-hover:text-brand-700")} /> : null}
              {entry.label}
            </Link>
          ),
        )}
      </nav>
      <div className="border-t border-line p-3">
        <div className="rounded-xl bg-cream p-3">
          <div className="flex items-center gap-3">
            <Avatar name={user?.name ?? "?"} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-ink">{user?.name}</p>
              <p className="truncate text-xs text-ink-soft">{user?.title ?? user?.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              await signOut();
              router.push("/login");
            }}
            className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-lg border border-line bg-white px-3 py-2 text-xs font-medium text-ink-soft transition hover:border-red-200 hover:text-red-700"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </button>
        </div>
        <p className="mt-3 flex items-start gap-1.5 px-1 text-[10.5px] leading-snug text-stone-500">
          <ShieldAlert className="mt-0.5 h-3 w-3 shrink-0" />
          Your session is secured by the API.
        </p>
      </div>
    </div>
  );
}

export function PortalShell({ role, nav, children }: { role: Role; nav: NavEntry[]; children: ReactNode }) {
  const { user, ready } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const wrongRole = ready && (!user || user.role !== role);
  useEffect(() => {
    if (wrongRole) router.replace("/login");
  }, [wrongRole, router]);

  const title = useMemo(() => {
    const match = [...nav].filter((n) => n.href).sort((a, b) => (b.href!.length - a.href!.length)).find((n) => pathname === n.href || pathname.startsWith(`${n.href}/`));
    return match?.label ?? roleLabels[role];
  }, [nav, pathname, role]);

  if (!ready || wrongRole) {
    return (
      <div className="grid min-h-screen place-items-center bg-paper">
        <div className="flex flex-col items-center gap-3 text-ink-soft">
          <span className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-brand-700" />
          <p className="text-sm">{ready ? "Redirecting to sign in…" : "Loading your workspace…"}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-paper lg:pl-[264px]">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-[264px] border-r border-line bg-white lg:block">
        <SidebarContent role={role} nav={nav} />
      </aside>

      {/* Mobile drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-[70] lg:hidden">
          <div className="absolute inset-0 bg-brand-950/45 backdrop-blur-[2px]" onClick={() => setDrawerOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[280px] bg-white shadow-panel animate-fade-in">
            <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Close menu" className="absolute right-3 top-4 rounded-lg p-1.5 text-ink-soft hover:bg-stone-100">
              <X className="h-5 w-5" />
            </button>
            <SidebarContent role={role} nav={nav} onNavigate={() => setDrawerOpen(false)} />
          </div>
        </div>
      ) : null}

      {/* Topbar */}
      <header className="sticky top-0 z-40 border-b border-line bg-paper/85 backdrop-blur-md">
        <div className="flex items-center gap-3 px-4 py-3 sm:px-6 lg:px-9">
          <button type="button" onClick={() => setDrawerOpen(true)} aria-label="Open menu" className="grid h-10 w-10 place-items-center rounded-xl border border-line bg-white text-ink-soft lg:hidden">
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-xl font-semibold tracking-tight text-ink sm:text-[22px]">{title}</h1>
          </div>
          <Link
            href="/login"
            className="hidden items-center gap-1.5 rounded-lg border border-dashed border-brand-300 bg-brand-50 px-3 py-1.5 text-xs font-medium text-brand-800 transition hover:bg-brand-100 sm:inline-flex"
            title="Sign in with another account"
          >
            <Repeat className="h-3.5 w-3.5" /> Switch account
          </Link>
          <NotificationBell userId={user!.id} />
        </div>
      </header>

      <main className="px-4 py-6 sm:px-6 lg:px-9 lg:py-8">{children}</main>
    </div>
  );
}
