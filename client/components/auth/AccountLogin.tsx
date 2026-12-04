"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import {
  signIn,
  submitLogin,
  type Realm,
  type SocialProvider,
} from "@/lib/foundation";
import { setEvaluationProfileName } from "@/lib/evaluation";
import { DesktopRequiredNotice } from "@/components/auth/DesktopRequiredNotice";
import {
  isDesktopRequiredError,
  useDesktopAccessBlocked,
} from "@/lib/device-policy";

const socialProviders: { id: SocialProvider; label: string; asset?: string }[] =
  [
    { id: "GoogleOAuth", label: "Google", asset: "google-workspace.png" },
    { id: "GitHubOAuth", label: "GitHub", asset: "github.svg" },
    { id: "MicrosoftOAuth", label: "Microsoft" },
    { id: "AppleOAuth", label: "Apple", asset: "apple.png" },
  ];

export function AccountLogin({ realm }: { realm: Realm }) {
  const router = useRouter();

  const organizational = realm === "organizational";
  const [hasInvite] = useState(
    () =>
      organizational &&
      typeof window !== "undefined" &&
      Boolean(new URLSearchParams(window.location.hash.slice(1)).get("invite")),
  );
  const [workEmail, setWorkEmail] = useState("");
  const [creating, setCreating] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const { isMobile: mobileDeviceBlocked } = useDesktopAccessBlocked();
  const [serverDesktopBlocked, setServerDesktopBlocked] = useState(false);
  const desktopBlocked = mobileDeviceBlocked || serverDesktopBlocked;

  async function handleSSO(provider: SocialProvider) {
    if (desktopBlocked) return;
    const invitation = organizational
      ? new URLSearchParams(location.hash.slice(1)).get("invite")
      : null;
    if (!organizational) {
      setIsLoading(true);
      setErrorMessage(null);
      try {
        await signIn(realm, provider);
      } catch (error) {
        if (isDesktopRequiredError(error)) setServerDesktopBlocked(true);
        setErrorMessage(
          error instanceof Error ? error.message : "Could not start sign-in.",
        );
      } finally {
        setIsLoading(false);
      }
      return;
    }
    const newTab = window.open("about:blank", "_blank");
    if (!newTab) {
      setErrorMessage("Allow new tabs for this site to use single sign-on.");
      return;
    }
    newTab.opener = null;
    setIsLoading(true);
    setErrorMessage(null);
    try {
      await signIn(realm, provider, newTab, invitation);
    } catch (error) {
      newTab.close();
      if (isDesktopRequiredError(error)) setServerDesktopBlocked(true);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Could not start single sign-on.",
      );
    } finally {
      setIsLoading(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isLoading || desktopBlocked) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    if (organizational && !workEmail) {
      setWorkEmail(String(values.get("email")).trim());
      form.reset();
      return;
    }
    const fullName = String(values.get("full_name") ?? "").trim();
    if (!organizational && creating && fullName) {
      setEvaluationProfileName(fullName);
    }
    const invitation = organizational
      ? new URLSearchParams(location.hash.slice(1)).get("invite")
      : null;
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const next = pending
        ? await submitLogin(realm, "verify-email", {
            code: String(values.get("code")),
            pending_token: pending,
            invitation,
          })
        : await submitLogin(realm, "password", {
            email: workEmail || String(values.get("email")).trim(),
            password: String(values.get("password")),
            create_account: creating,
            invitation,
          });
      form.reset();
      setPending(next);
      if (!next) router.replace("/workspace");
    } catch (error) {
      if (isDesktopRequiredError(error)) setServerDesktopBlocked(true);
      setErrorMessage(
        error instanceof Error ? error.message : "Sign-in service unavailable.",
      );
    } finally {
      setIsLoading(false);
    }
  }

  const inputClass =
    "mt-1 h-11 w-full rounded-md border border-neutral-300 px-3 text-sm focus-visible:outline-2 focus-visible:outline-brand";

  return (
    <div className="axios-account-login grid min-h-dvh grid-cols-1 bg-white font-sans text-neutral-950 selection:bg-brand/15 selection:text-brand [--login-content-top:clamp(2rem,calc(42dvh-13rem),13rem)] lg:grid-cols-2">
      <div
        className={`relative hidden flex-col overflow-hidden border-r border-neutral-200/70 bg-[#FAF8F5] px-8 lg:flex xl:px-10 ${organizational ? "justify-center py-12" : "pb-6 lg:pt-[var(--login-content-top)]"}`}
      >
        <div className="absolute top-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-md px-2.5 py-1.5 text-base font-semibold hover:bg-black/5 hover:text-black transition-colors"
          >
            <ArrowLeft size={18} />
            <span>Back to website</span>
          </Link>
        </div>

        <div className="mx-auto w-full max-w-[30rem] space-y-5">
          <h2 className="text-3xl font-bold tracking-tight">
            {organizational
              ? "Get your team connected"
              : "Your personal Axios workspace"}
          </h2>
          {organizational ? (
            <>
              <ol className="list-decimal space-y-4 pl-5 text-sm leading-relaxed">
                <li>Request a demo and tell us about your team.</li>
                <li>
                  Axios will contact you to set up your organization and invite
                  the right people.
                </li>
                <li>
                  Use your invited work email to sign in. Your organization
                  assigns your access.
                </li>
              </ol>
              <Link
                href="/get-a-demo"
                className="inline-flex rounded-xl bg-brand px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                Get a demo
              </Link>
            </>
          ) : (
            <>
              <p className="text-sm leading-relaxed">
                Search your documents, explore sources, and keep your work in
                one place.
              </p>
              <div
                aria-hidden="true"
                className="relative mx-auto flex h-[300px] w-full max-w-[425px] items-center justify-center"
              >
                <div className="relative flex h-60 w-full max-w-[340px] scale-125 items-center justify-center">
                  <div className="absolute inset-0 rounded-2xl bg-gradient-to-tr from-[#E6F4EA]/80 via-[#E8F0FE]/90 to-[#FCE8E6]/70 opacity-70 blur-2xl" />
                  <div className="absolute h-[165px] w-[210px] -translate-x-10 -translate-y-3 -rotate-6 rounded-md border border-neutral-300/60 bg-[#E8E6DF]/90 p-3.5 shadow-xs">
                    <span className="rounded-sm bg-neutral-200 px-1.5 py-0.5 font-mono text-[9px] font-bold text-neutral-700">
                      .xlsx
                    </span>
                    <div className="mt-2.5 space-y-1.5">
                      <div className="h-2 w-3/4 rounded-sm bg-neutral-300/70" />
                      <div className="h-2 w-1/2 rounded-sm bg-neutral-300/70" />
                      <div className="h-2 w-5/6 rounded-sm bg-neutral-300/70" />
                    </div>
                  </div>
                  <div className="relative flex h-[185px] w-60 flex-col justify-between rounded-md border border-neutral-200/90 bg-white p-4 shadow-md">
                    <div>
                      <div className="flex items-center justify-between">
                        <div className="h-2.5 w-20 rounded-sm bg-neutral-200" />
                        <span className="rounded-sm border border-brand-border bg-brand-muted px-1.5 py-0.5 font-mono text-[9px] font-bold text-brand">
                          .docx
                        </span>
                      </div>
                      <div className="mt-3.5 space-y-2">
                        <div className="h-2 w-full rounded-sm bg-neutral-100" />
                        <div className="h-2 w-5/6 rounded-sm bg-neutral-100" />
                        <div className="h-2 w-4/6 rounded-sm bg-neutral-100" />
                        <div className="h-2 w-3/4 rounded-sm bg-neutral-100" />
                      </div>
                    </div>
                    <div className="size-7 rounded-sm border border-neutral-200 bg-neutral-100" />
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <div
        className={`relative flex min-w-0 flex-col gap-4 bg-white px-5 py-4 sm:px-8 xl:px-10 ${organizational ? "lg:justify-center lg:py-12" : "lg:pb-6 lg:pt-[var(--login-content-top)]"}`}
      >
        <div className="lg:hidden">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-md px-2.5 py-1.5 text-base font-semibold hover:bg-black/5 hover:text-black transition-colors"
          >
            <ArrowLeft size={18} />
            <span>Back to website</span>
          </Link>
        </div>

        <div className="mx-auto my-auto w-full max-w-[440px] lg:my-0">
          <div className="mb-4 flex justify-center">
            <Link href="/" className="inline-flex items-center">
              <span className="text-[34px] sm:text-[36px] font-bold tracking-tight text-brand font-sans">
                axios
              </span>
            </Link>
          </div>

          <h1 className="mb-2 text-center text-2xl font-semibold tracking-tight">
            {organizational
              ? "Organization sign-in"
              : creating
                ? "Create a personal account"
                : "Sign in to your personal account"}
          </h1>
          <p className="mb-5 text-center text-sm">
            {organizational ? (
              <>
                Use the work email your organization invited.{" "}
                <Link
                  href="/get-a-demo"
                  className="font-semibold hover:underline"
                >
                  Get a demo
                </Link>
              </>
            ) : (
              <Link
                href="/login/organization"
                target="_blank"
                rel="noopener"
                className="font-semibold hover:underline"
              >
                Signing in for work?{" "}
                <span className="sr-only">(opens in a new tab)</span>
              </Link>
            )}
          </p>
          {/* Invitation Banner */}
          {hasInvite && (
            <div
              role="status"
              className="mb-4 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800"
            >
              <strong>Organization invitation detected.</strong> Sign in below with your
              invited email or SSO provider to join your organization.
            </div>
          )}
          {/* Desktop-only access notice */}
          {desktopBlocked ? (
            <div className="mb-4">
              <DesktopRequiredNotice variant="inline" />
            </div>
          ) : (
            errorMessage && (
              <div
                role="alert"
                className="mb-4 p-3 bg-red-50 border border-red-200 text-red-600 text-xs"
              >
                {errorMessage}
              </div>
            )
          )}

          {!pending && !workEmail && (
            <div className="mb-4 grid grid-cols-2 gap-2">
              {(organizational
                ? socialProviders.slice(0, 1)
                : socialProviders
              ).map(({ id, label, asset }) => (
                <button
                  key={id}
                  type="button"
                  disabled={isLoading || desktopBlocked}
                  onClick={() => handleSSO(id)}
                  className={`relative flex h-9 items-center justify-center gap-2 rounded-lg border border-neutral-200 bg-white px-3 text-xs font-semibold transition-colors before:content-none hover:border-neutral-300 hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-50 ${organizational ? "col-span-2" : ""}`}
                >
                  {asset ? (
                    <Image
                      src={"/integrations/" + asset}
                      alt=""
                      width={16}
                      height={16}
                      unoptimized
                      className="size-4 shrink-0 object-contain"
                    />
                  ) : (
                    <svg
                      aria-hidden="true"
                      className="size-4 shrink-0"
                      viewBox="0 0 23 23"
                    >
                      <path fill="#f35325" d="M0 0h11v11H0z" />
                      <path fill="#81bc06" d="M12 0h11v11H12z" />
                      <path fill="#05a6f0" d="M0 12h11v11H0z" />
                      <path fill="#ffba08" d="M12 12h11v11H12z" />
                    </svg>
                  )}
                  {label}
                </button>
              ))}
            </div>
          )}

          <form
            key={String(creating)}
            onSubmit={handleSubmit}
            className="space-y-4"
          >
            {pending ? (
              <label className="block text-sm font-medium">
                Email verification code
                <input
                  name="code"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  className={inputClass}
                />
              </label>
            ) : (
              <>
                {!organizational && creating && (
                  <label className="block text-sm font-medium">
                    Full name <span className="text-neutral-500 font-normal">(optional)</span>
                    <input
                      name="full_name"
                      type="text"
                      autoComplete="name"
                      maxLength={80}
                      placeholder="e.g. Alex Morgan"
                      className={inputClass}
                    />
                  </label>
                )}
                {!workEmail ? (
                  <label className="block text-sm font-medium">
                    {organizational ? "Work email" : "Email"}
                    <input
                      name="email"
                      type="email"
                      autoComplete="username"
                      maxLength={254}
                      required
                      className={inputClass}
                    />
                  </label>
                ) : (
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="break-all">{workEmail}</span>
                    <button
                      type="button"
                      disabled={isLoading || desktopBlocked}
                      onClick={() => {
                        setWorkEmail("");
                        setErrorMessage(null);
                      }}
                      className="hover:underline"
                    >
                      Change
                    </button>
                  </div>
                )}
                {(!organizational || workEmail) && (
                  <label className="block text-sm font-medium">
                    Password
                    <input
                      name="password"
                      type="password"
                      autoComplete={
                        creating ? "new-password" : "current-password"
                      }
                      maxLength={1024}
                      required
                      className={inputClass}
                    />
                  </label>
                )}
              </>
            )}
            <button
              type="submit"
              disabled={isLoading || desktopBlocked}
              className="h-11 w-full rounded-xl bg-brand text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-50"
            >
              {isLoading
                ? "Please wait…"
                : pending
                  ? "Verify email"
                  : creating
                    ? "Create account"
                    : organizational && !workEmail
                      ? "Continue"
                      : "Sign in"}
            </button>
          </form>
          {pending ? (
            <button
              type="button"
              disabled={isLoading}
              onClick={() => {
                setPending(null);
                setWorkEmail("");
                setErrorMessage(null);
              }}
              className="mt-4 text-sm hover:underline"
            >
              Use a different email
            </button>
          ) : (
            !organizational && (
              <button
                type="button"
                disabled={isLoading || desktopBlocked}
                onClick={() => {
                  setCreating(!creating);
                  setErrorMessage(null);
                }}
                className={
                  creating
                    ? "mt-3 text-sm hover:underline"
                    : "mt-3 h-11 w-full rounded-xl border border-brand-border bg-brand-muted text-sm font-semibold transition-colors hover:border-brand/50 hover:bg-brand/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-50"
                }
              >
                {creating
                  ? "Already have an account? Sign in"
                  : "Create an account"}
              </button>
            )
          )}
          {!organizational && !pending && !creating && (
            <div className="mt-5 border-t border-neutral-200 pt-4">
              <a
                href="/login/evaluation"
                className="flex min-h-11 w-full items-center justify-center rounded-xl border border-brand-border px-4 text-sm font-semibold text-brand transition-colors hover:bg-brand-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                Try the evaluation workspace
              </a>
            </div>
          )}
        </div>

        {/* Clean Minimalist Footer matching screenshot */}
        <div
          className={`mt-auto text-center text-xs ${organizational ? "lg:absolute lg:inset-x-6 lg:bottom-6" : ""}`}
        >
          <span>Axios Technologies · Enterprise Support: </span>
          <a
            href="mailto:support.axiosai@gmail.com"
            className="font-medium hover:underline"
          >
            support.axiosai@gmail.com
          </a>
        </div>
      </div>
    </div>
  );
}
