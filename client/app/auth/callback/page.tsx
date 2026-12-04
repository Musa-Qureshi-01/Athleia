"use client";

import { useEffect, useRef, useState, Suspense, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, AlertCircle, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { finishSignIn } from "@/lib/foundation";
import { DesktopRequiredNotice } from "@/components/auth/DesktopRequiredNotice";
import {
  isDesktopRequiredError,
  useDesktopAccessBlocked,
} from "@/lib/device-policy";

function CallbackFrame({ children }: { children: ReactNode }) {
  return (
    <main className="axios-auth-callback grid min-h-dvh place-items-center bg-neutral-50 px-4 py-6 font-sans text-neutral-950">
      <div className="w-full max-w-md rounded-xl border border-neutral-200 bg-white p-6 text-center shadow-sm sm:p-8">
        <div className="mb-6 text-[32px] font-bold tracking-tight">axios</div>
        {children}
      </div>
    </main>
  );
}

function CallbackLoading() {
  return (
    <div role="status" className="space-y-3">
      <Loader2
        size={28}
        aria-hidden="true"
        className="mx-auto motion-safe:animate-spin"
      />
      <h1 className="text-base font-semibold">Signing you in…</h1>
    </div>
  );
}

function CallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const exchange = useRef<{
    code: string;
    state: string;
    request: Promise<void>;
  } | null>(null);
  const providerError = searchParams.get("error");
  const initialError = providerError
    ? searchParams.get("error_description") || providerError
    : !code || !state
      ? "The sign-in response is incomplete. Please start again."
      : null;
  const [result, setResult] = useState<{ error?: string; desktopBlocked?: boolean } | null>(null);
  const { checked: deviceChecked, isMobile: mobileDeviceBlocked } = useDesktopAccessBlocked();
  const desktopBlocked = mobileDeviceBlocked || Boolean(result?.desktopBlocked);
  const errorMessage = initialError || result?.error;
  const status = desktopBlocked
    ? "desktop_blocked"
    : errorMessage
      ? "error"
      : result
        ? "success"
        : "loading";

  useEffect(() => {
    if (!deviceChecked || mobileDeviceBlocked || initialError || !code || !state) return;
    let current = true;
    if (exchange.current?.code !== code || exchange.current.state !== state) {
      exchange.current = { code, state, request: finishSignIn(code, state) };
    }
    exchange.current.request
      .then(() => {
        if (!current) return;
        setResult({});
        router.replace("/workspace");
      })
      .catch((error) => {
        if (current)
          setResult({
            desktopBlocked: isDesktopRequiredError(error),
            error:
              error instanceof Error ? error.message : "WorkOS sign-in failed.",
          });
      });
    return () => {
      current = false;
    };
  }, [deviceChecked, mobileDeviceBlocked, code, state, initialError, router]);

  return (
    <CallbackFrame>
      {status === "loading" && <CallbackLoading />}

      {status === "desktop_blocked" && (
        <div className="space-y-4">
          <DesktopRequiredNotice variant="inline" />
          <div className="pt-2 text-center">
            <Link
              href="/login"
              className="inline-flex items-center justify-center h-10 px-6 rounded-full bg-black hover:bg-neutral-800 text-white text-xs font-semibold transition-all"
            >
              Return to Sign In
            </Link>
          </div>
        </div>
      )}

      {status === "success" && (
        <div role="status" className="space-y-3">
          <CheckCircle2 size={28} aria-hidden="true" className="mx-auto" />
          <h1 className="text-base font-semibold">Opening your workspace…</h1>
        </div>
      )}

      {status === "error" && (
        <div className="space-y-4 text-left">
          <div className="flex items-center gap-2">
            <AlertCircle size={20} aria-hidden="true" className="shrink-0" />
            <h1 className="text-base font-semibold">Sign-in error</h1>
          </div>
          <div
            role="alert"
            className="rounded-lg border border-neutral-200 bg-neutral-50 p-3 text-sm wrap-break-word"
          >
            {errorMessage}
          </div>
          <div className="pt-4 text-center">
            <Link
              href="/login"
              className="inline-flex items-center justify-center h-10 px-6 rounded-full bg-black hover:bg-neutral-800 text-white text-xs font-semibold transition-all"
            >
              Return to Sign In
            </Link>
          </div>
        </div>
      )}
    </CallbackFrame>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <CallbackFrame>
          <CallbackLoading />
        </CallbackFrame>
      }
    >
      <CallbackContent />
    </Suspense>
  );
}
