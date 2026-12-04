"use client";

import Link from "next/link";
import { Laptop } from "lucide-react";
import {
  DESKTOP_REQUIRED_MESSAGE,
  DESKTOP_REQUIRED_TITLE,
} from "@/lib/device-policy";

interface DesktopRequiredNoticeProps {
  variant?: "inline" | "page";
  onSignOut?: () => void;
}

export function DesktopRequiredNotice({
  variant = "inline",
  onSignOut,
}: DesktopRequiredNoticeProps) {
  const card = (
    <div
      role="alert"
      data-testid="desktop-required-notice"
      className="rounded-xl border border-neutral-200 bg-neutral-50/90 p-4 text-left text-neutral-900 shadow-xs"
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-700">
          <Laptop size={16} aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h2 className="text-sm font-semibold tracking-tight text-neutral-950">
            {DESKTOP_REQUIRED_TITLE}
          </h2>
          <p className="text-xs leading-relaxed text-neutral-600">
            {DESKTOP_REQUIRED_MESSAGE}
          </p>
        </div>
      </div>
      {variant === "page" && (
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-neutral-200/80 pt-3 text-xs">
          <Link
            href="/"
            className="font-medium text-neutral-900 underline-offset-4 hover:underline"
          >
            Back to website
          </Link>
          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              className="text-neutral-600 underline-offset-4 hover:text-neutral-900 hover:underline"
            >
              Sign out
            </button>
          )}
        </div>
      )}
    </div>
  );

  if (variant === "inline") {
    return card;
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-[#FAF8F5] px-5 py-10 font-sans text-neutral-950">
      <div className="w-full max-w-md space-y-5">
        <div className="text-2xl font-bold tracking-tight text-neutral-950">
          axios
        </div>
        {card}
      </div>
    </main>
  );
}
