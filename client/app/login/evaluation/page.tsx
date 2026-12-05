"use client";

import { type FormEvent, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronDown } from "lucide-react";
import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
} from "libphonenumber-js/min";
import "flag-icons/css/flag-icons.min.css";
import { setEvaluationProfileName, startEvaluation } from "@/lib/evaluation";
import { DesktopRequiredNotice } from "@/components/auth/DesktopRequiredNotice";
import {
  deviceSignalHeaderValue,
  useDesktopAccessBlocked,
} from "@/lib/device-policy";

const regions = new Intl.DisplayNames(["en"], { type: "region" });
const countries = getCountries()
  .map((id) => ({
    id,
    name: regions.of(id) ?? id,
    code: "+" + getCountryCallingCode(id),
  }))
  .sort((a, b) => a.name.localeCompare(b.name, "en"));
const gateway = (process.env.NEXT_PUBLIC_GATEWAY_URL || "http://localhost:8000").replace(/\/+$/, "");
const field =
  "min-h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-950 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";

export default function EvaluationLogin() {
  const [country, setCountry] = useState<(typeof countries)[number]>();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { isMobile: mobileDeviceBlocked } = useDesktopAccessBlocked();
  const [serverDesktopBlocked, setServerDesktopBlocked] = useState(false);
  const desktopBlocked = mobileDeviceBlocked || serverDesktopBlocked;
  const picker = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const matches = countries.filter(({ id, name, code }) =>
    [id, name, code, code.slice(1)].some((value) =>
      value.toLowerCase().includes(filter.trim().toLowerCase()),
    ),
  );

  async function enter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || desktopBlocked) return;
    const fields = new FormData(event.currentTarget);
    const entered = String(fields.get("phone")).trim();
    const phone = parsePhoneNumberFromString(entered, {
      defaultCountry: country?.id,
      extract: false,
    });
    if (!phone?.isValid()) {
      setError("Enter a valid phone number with a country code.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(gateway + "/api/v1/forms/evaluation", {
        method: "POST",
        credentials: "omit",
        headers: {
          "Content-Type": "application/json",
          "X-Axios-Device-Signals": deviceSignalHeaderValue(),
        },
        signal: AbortSignal.timeout(12000),
        body: JSON.stringify({
          full_name: String(fields.get("name")).trim(),
          email: String(fields.get("email")).trim(),
          phone: phone.number,
          company_or_description: String(fields.get("company")).trim(),
          email_consent: fields.has("email_consent"),
          contact_consent: fields.has("contact_consent"),
        }),
      });
      if (response.status === 403) {
        setServerDesktopBlocked(true);
        return;
      }
      if (response.status !== 204) {
        setError(
          response.status === 422
            ? "Check that all required fields are complete."
            : response.status === 429
              ? "Too many attempts. Wait a moment and try again."
              : "Evaluation access is temporarily unavailable. Please try again.",
        );
        return;
      }
      startEvaluation();
      setEvaluationProfileName(String(fields.get("name")).trim());
      location.replace("/workspace");
    } catch {
      setError(
        "Could not open the evaluation workspace. Check your connection and allow browser storage, then try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="axios-account-login grid min-h-dvh bg-white text-neutral-950 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
      <aside className="flex flex-col border-neutral-200/70 bg-[#FAF8F5] px-5 py-6 sm:px-9 lg:border-r lg:p-10">
        <a
          href="/login"
          className="flex w-fit items-center gap-2 text-sm font-semibold text-brand hover:underline"
        >
          <ArrowLeft size={16} aria-hidden="true" /> Back to personal sign-in
        </a>
        <div className="mx-auto my-auto w-full max-w-md pt-8 lg:py-12">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Explore Axios
          </h1>
          <p className="mt-3 max-w-prose leading-relaxed">
            See what Axios can do with sample documents and a temporary
            workspace. Files and activity stay in this browser tab and clear
            when the evaluation ends.
          </p>
          <p className="mt-3 text-sm">
            <a
              className="font-semibold text-brand underline underline-offset-4"
              href="/login"
            >
              Use a personal account
            </a>{" "}
            to save work across sessions.
          </p>
        </div>
      </aside>
      <div className="flex items-center justify-center px-5 py-8 sm:px-9 lg:py-12">
        <form method="post" onSubmit={enter} className="w-full max-w-lg space-y-4">
          <h2 className="text-2xl font-semibold tracking-tight">
            Start your evaluation
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1.5 text-sm font-medium">
              Full name
              <input
                className={field}
                name="name"
                autoComplete="name"
                maxLength={120}
                required
              />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              Email
              <input
                className={field}
                name="email"
                type="email"
                autoComplete="email"
                maxLength={254}
                required
              />
            </label>
          </div>
          <div>
            <label
              htmlFor="evaluation-phone"
              className="mb-1.5 block text-sm font-medium"
            >
              Phone number
            </label>
            <div className="flex gap-2">
              <details
                ref={picker}
                className="relative shrink-0"
                onToggle={(event) => {
                  setPickerOpen(event.currentTarget.open);
                  if (event.currentTarget.open) search.current?.focus();
                }}
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget))
                    event.currentTarget.open = false;
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape" && picker.current?.open) {
                    event.preventDefault();
                    picker.current.open = false;
                    summary.current?.focus();
                  }
                }}
              >
                <summary
                  ref={summary}
                  aria-label={
                    country
                      ? `Country code, ${country.name} ${country.code}`
                      : "Choose country code"
                  }
                  className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg border border-neutral-300 bg-white px-3 text-sm font-medium hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-brand [&::-webkit-details-marker]:hidden"
                >
                  {country && (
                    <span
                      className={`fi fi-${country.id.toLowerCase()}`}
                      aria-hidden="true"
                    />
                  )}
                  {country?.code ?? "Country code"}
                  <ChevronDown
                    className="text-brand"
                    size={15}
                    aria-hidden="true"
                  />
                </summary>
                <div className="absolute left-0 top-full z-10 mt-2 w-[min(19rem,calc(100vw-2.5rem))] rounded-xl border border-neutral-200 bg-white p-2 shadow-lg">
                  <input
                    ref={search}
                    type="search"
                    aria-label="Find a country or calling code"
                    className={field}
                    placeholder="Search country or code"
                    value={filter}
                    onChange={(event) => setFilter(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") event.preventDefault();
                    }}
                  />
                  <ul className="mt-2 max-h-52 overflow-y-auto overscroll-contain">
                    {pickerOpen && matches.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          className="flex min-h-10 w-full items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-brand-muted focus-visible:outline-2 focus-visible:outline-brand"
                          onClick={() => {
                            setCountry(item);
                            setFilter("");
                            if (picker.current) picker.current.open = false;
                            document
                              .getElementById("evaluation-phone")
                              ?.focus();
                          }}
                        >
                          <span
                            className={`fi fi-${item.id.toLowerCase()}`}
                            aria-hidden="true"
                          />
                          <span className="min-w-0 flex-1">{item.name}</span>
                          <span className="shrink-0 tabular-nums text-brand">
                            {item.code}
                          </span>
                          {country?.id === item.id && (
                            <Check size={14} aria-label="Selected" />
                          )}
                        </button>
                      </li>
                    ))}
                    {pickerOpen && !matches.length && (
                      <li className="p-2 text-sm">No countries found.</li>
                    )}
                  </ul>
                </div>
              </details>
              <input
                id="evaluation-phone"
                name="phone"
                className={field}
                type="tel"
                autoComplete="tel"
                maxLength={40}
                required
              />
            </div>
          </div>
          <label className="grid gap-1.5 text-sm font-medium">
            Company or what best describes you
            <input
              name="company"
              className={field}
              maxLength={160}
              placeholder="Company name, independent consultant, student…"
              required
            />
          </label>
          <div className="space-y-3 text-sm">
            <label className="flex items-start gap-2.5">
              <input
                className="mt-0.5 size-4 shrink-0 accent-brand"
                name="email_consent"
                type="checkbox"
                required
              />
              <span>
                I agree to receive emails about Axios and this evaluation.
              </span>
            </label>
            <label className="flex items-start gap-2.5">
              <input
                className="mt-0.5 size-4 shrink-0 accent-brand"
                name="contact_consent"
                type="checkbox"
              />
              <span>
                Axios may contact me directly about my needs.{" "}
                <span className="text-neutral-600">(Optional)</span>
              </span>
            </label>
          </div>
          {desktopBlocked ? (
            <DesktopRequiredNotice variant="inline" />
          ) : (
            error && (
              <p
                role="alert"
                className="rounded-lg bg-red-50 p-3 text-sm text-red-800"
              >
                {error}
              </p>
            )
          )}
          <button
            className="min-h-11 w-full rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-60"
            disabled={busy || desktopBlocked}
          >
            {busy ? "Opening workspace…" : "Open evaluation workspace"}
          </button>
          <p className="text-sm text-neutral-700">
            We store your form submission separately from workspace activity.{" "}
            <a href="/privacy" className="underline underline-offset-4">
              Privacy policy
            </a>
          </p>
        </form>
      </div>
    </main>
  );
}
