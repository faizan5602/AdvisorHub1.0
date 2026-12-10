"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, GraduationCap, LockKeyhole, Mail, ShieldCheck, Users } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { portalPathForRole } from "@/services/auth";
import { Button, Field, Input } from "@/components/ui";

export default function LoginPage() {
  const router = useRouter();
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);
    const result = await signIn(email, password);
    setLoading(false);
    if (!result.ok || !result.user) {
      setError(result.error ?? "Sign-in failed.");
      return;
    }
    router.push(portalPathForRole(result.user.role));
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden overflow-hidden bg-brand-950 text-brand-100 lg:flex lg:flex-col">
        <div className="absolute inset-0 bg-dots-light opacity-40" aria-hidden />
        <div className="relative flex h-full flex-col px-12 py-10 xl:px-16">
          <Link href="/" className="inline-flex items-center gap-2.5 text-brand-100 transition hover:text-cream">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-800 ring-1 ring-brand-100/20">
              <GraduationCap className="h-5 w-5" />
            </span>
            <span className="font-display text-xl font-semibold tracking-tight text-cream">FYP Portal</span>
          </Link>
          <div className="mt-auto max-w-lg pb-6">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-300">Final year projects</p>
            <h1 className="mt-4 font-display text-[clamp(2rem,3.4vw,3rem)] font-semibold leading-[1.08] tracking-tight text-cream">
              The semester, <em className="italic text-brand-300">well run.</em>
            </h1>
            <p className="mt-4 text-[15px] leading-relaxed text-brand-200/90">
              Groups, advisors, versions, feedback, milestones, and marks — managed in one place.
            </p>
            <ul className="mt-8 space-y-4">
              {[
                { icon: Users, text: "Portals for students, advisors, and administrators" },
                { icon: LockKeyhole, text: "Marks stay hidden until officially published" },
                { icon: ShieldCheck, text: "Server-authorized workflows with an audit trail" },
              ].map((item) => (
                <li key={item.text} className="flex items-center gap-3.5 text-sm text-brand-100">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-800/80 ring-1 ring-brand-100/15">
                    <item.icon className="h-[18px] w-[18px]" />
                  </span>
                  {item.text}
                </li>
              ))}
            </ul>
          </div>
          <p className="relative mt-auto text-xs text-brand-200/70">
            Sign in with an account provisioned by your FYP coordinator.
          </p>
        </div>
      </div>

      <div className="flex flex-col bg-paper px-5 py-8 sm:px-10">
        <div className="flex items-center">
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-medium text-ink-soft transition hover:text-ink">
            <ArrowLeft className="h-4 w-4" /> Back to site
          </Link>
        </div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          <h2 className="font-display text-3xl font-semibold tracking-tight text-ink">Sign in to your portal</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">
            Use the account details provided by your FYP coordinator.
          </p>
          <form onSubmit={submit} className="mt-7 space-y-4">
            <Field label="Email address" required>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@university.edu" className="pl-9" autoComplete="email" required />
              </div>
            </Field>
            <Field label="Password" required>
              <div className="relative">
                <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <Input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Your password" className="pl-9" autoComplete="current-password" required />
              </div>
            </Field>
            {error ? (
              <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">
                {error}
              </p>
            ) : null}
            <Button type="submit" className="w-full" loading={loading}>
              Sign in to portal
            </Button>
          </form>
          <p className="mt-6 rounded-xl bg-cream px-4 py-3 text-[11.5px] leading-relaxed text-stone-500">
            Accounts and permissions are managed by the ASP.NET Core API. Contact your coordinator if you cannot sign in.
          </p>
        </div>
      </div>
    </div>
  );
}
