"use client";

import { useEffect, useState } from "react";

export const DESKTOP_REQUIRED_TITLE = "Desktop access required";
export const DESKTOP_REQUIRED_MESSAGE =
  "Axios is currently available on desktop devices only. Please continue on your computer.";

const MOBILE_UA_RE =
  /android|iphone|ipad|ipod|mobile|tablet|iemobile|windows phone|webos|blackberry|opera mini|silk\/|kindle|playbook|bb10|crios|fxios|edgios|samsungbrowser|ucbrowser|miuibrowser|huaweibrowser/i;
const MOBILE_PLATFORMS = new Set(["android", "ios", "ipados", "windows phone"]);

export interface DeviceSignals {
  ua_mobile: boolean;
  ch_mobile: boolean;
  ch_platform: string;
  platform: string;
  touch_points: number;
  coarse_pointer: boolean;
  no_hover: boolean;
  fine_pointer: boolean;
  has_orientation: boolean;
  screen_min: number;
}

export interface MobileDetectionResult {
  isMobile: boolean;
  reason: string | null;
  signals: DeviceSignals;
}

type NavigatorWithUAData = Navigator & {
  userAgentData?: { mobile?: boolean; platform?: string };
};

export function collectDeviceSignals(): DeviceSignals {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return {
      ua_mobile: false,
      ch_mobile: false,
      ch_platform: "",
      platform: "",
      touch_points: 0,
      coarse_pointer: false,
      no_hover: false,
      fine_pointer: true,
      has_orientation: false,
      screen_min: 0,
    };
  }

  const nav = navigator as NavigatorWithUAData;
  const ua = nav.userAgent || "";
  const chMobile = nav.userAgentData?.mobile === true;
  const chPlatform = (nav.userAgentData?.platform || "").trim();
  const platform = (nav.platform || "").trim();
  const touchPoints = typeof nav.maxTouchPoints === "number" ? nav.maxTouchPoints : 0;
  const match = (query: string) =>
    typeof window.matchMedia === "function" && window.matchMedia(query).matches;

  const screenWidth = typeof window.screen?.width === "number" ? window.screen.width : 0;
  const screenHeight = typeof window.screen?.height === "number" ? window.screen.height : 0;
  const screenMin =
    screenWidth > 0 && screenHeight > 0 ? Math.min(screenWidth, screenHeight) : 0;

  return {
    ua_mobile: MOBILE_UA_RE.test(ua),
    ch_mobile: chMobile,
    ch_platform: chPlatform,
    platform,
    touch_points: touchPoints,
    coarse_pointer: match("(pointer: coarse)"),
    no_hover: match("(hover: none)"),
    fine_pointer: match("(any-pointer: fine)"),
    has_orientation: "orientation" in window,
    screen_min: screenMin,
  };
}

export function detectMobileDevice(): MobileDetectionResult {
  if (typeof window === "undefined") {
    return { isMobile: false, reason: null, signals: collectDeviceSignals() };
  }

  const s = collectDeviceSignals();
  if (s.ch_mobile) return { isMobile: true, reason: "client_hint_mobile", signals: s };
  if (MOBILE_PLATFORMS.has(s.ch_platform.toLowerCase())) {
    return { isMobile: true, reason: "client_hint_platform", signals: s };
  }
  if (s.ua_mobile) return { isMobile: true, reason: "user_agent", signals: s };

  // iPadOS / iOS "Request Desktop Website" sends MacIntel with multi-touch.
  if (s.platform.toLowerCase() === "macintel" && s.touch_points > 1) {
    return { isMobile: true, reason: "ipados_desktop_mode", signals: s };
  }

  // Mobile/tablet browsers in desktop mode lack a fine pointer and hover capability.
  if (s.coarse_pointer && s.no_hover && !s.fine_pointer) {
    return { isMobile: true, reason: "touch_only_capabilities", signals: s };
  }

  if (s.has_orientation && s.touch_points > 0 && !s.fine_pointer) {
    return { isMobile: true, reason: "mobile_orientation_touch", signals: s };
  }

  if (s.screen_min > 0 && s.screen_min <= 820 && s.touch_points > 0 && s.no_hover) {
    return { isMobile: true, reason: "small_touch_screen", signals: s };
  }

  return { isMobile: false, reason: null, signals: s };
}

export function deviceSignalHeaderValue(): string {
  return JSON.stringify(collectDeviceSignals());
}

export function isDesktopRequiredError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return error.message.toLowerCase().includes("desktop access required");
}

export function useDesktopAccessBlocked(): {
  checked: boolean;
  isMobile: boolean;
  reason: string | null;
} {
  const [state, setState] = useState<{
    checked: boolean;
    isMobile: boolean;
    reason: string | null;
  }>({ checked: false, isMobile: false, reason: null });

  useEffect(() => {
    const evaluate = () => {
      const result = detectMobileDevice();
      setState({
        checked: true,
        isMobile: result.isMobile,
        reason: result.reason,
      });
    };

    evaluate();
    const pointerQuery = window.matchMedia?.("(pointer: coarse)");
    const hoverQuery = window.matchMedia?.("(hover: none)");
    pointerQuery?.addEventListener?.("change", evaluate);
    hoverQuery?.addEventListener?.("change", evaluate);
    window.addEventListener("resize", evaluate);
    return () => {
      pointerQuery?.removeEventListener?.("change", evaluate);
      hoverQuery?.removeEventListener?.("change", evaluate);
      window.removeEventListener("resize", evaluate);
    };
  }, []);

  return state;
}
