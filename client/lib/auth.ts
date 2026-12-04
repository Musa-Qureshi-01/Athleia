"use client";

import { activeSessionToken, revokeSession } from "./foundation";
import { endEvaluation, evaluationScope } from "./evaluation";
import { useState, useEffect } from "react";

export interface AuthUser {
  fullName: string;
  email: string;
  role: string;
  isEvaluation: boolean;
  organization?: string;
}

export interface AuthSession {
  isAuthenticated: boolean;
  user: AuthUser | null;
  token: string | null;
  sessionType: "organizational" | "evolution" | null;
}

export function getAuthSession(): AuthSession {
  if (typeof window === "undefined") {
    return {
      isAuthenticated: false,
      user: null,
      token: null,
      sessionType: null,
    };
  }

  try {
    const token = activeSessionToken();
    const sessionType = (
      token?.startsWith("workos-cookie:evaluation:")
        ? "evolution"
        : token?.startsWith("workos-cookie:organizational:")
          ? "organizational"
          : null
    ) as "organizational" | "evolution" | null;
    if (!token?.startsWith("workos-cookie:") || !sessionType) {
      return {isAuthenticated:false,user:null,token:null,sessionType:null};
    }
    const personal = sessionType === "evolution";
    const user: AuthUser = {
      fullName: personal ? "Evaluation Account" : "Organization Account",
      email: "",
      role: personal ? "Personal" : "",
      isEvaluation: personal,
      organization: personal ? "Personal workspace" : "Organization workspace",
    };
    return {
      isAuthenticated: true,
      user,
      token,
      sessionType: sessionType || "organizational",
    };
  } catch (e) {
    console.error("Error reading auth session", e);
    return {
      isAuthenticated: false,
      user: null,
      token: null,
      sessionType: null,
    };
  }
}

export function clearAuthSession(): void {
  if (typeof window === "undefined") return;
  try {
    if (evaluationScope()) {
      endEvaluation();
      return;
    }
    const token = activeSessionToken();
    if (token) void revokeSession(token).catch(() => {});
    sessionStorage.removeItem("axios.tenant");
    sessionStorage.setItem("axios.tab-token", "signed-out");
    if (localStorage.getItem("axios_token") === token) localStorage.removeItem("axios_token");
    localStorage.removeItem("axios_refresh_token");
    sessionStorage.removeItem("axios.preview.identity");
    localStorage.removeItem("axios_user");
    localStorage.removeItem("axios_eval_user");
    localStorage.removeItem("axios_session_type");
    localStorage.removeItem("axios_org_auth");
    localStorage.removeItem("axios_org_user");
    window.dispatchEvent(new Event("axios-auth-changed"));
  } catch (e) {
    console.error("Error clearing auth session", e);
  }
}

export function useAuthSession() {
  const [session, setSession] = useState<AuthSession>({
    isAuthenticated: false,
    user: null,
    token: null,
    sessionType: null,
  });
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const update = () => {
      setSession(getAuthSession());
      setIsLoading(false);
    };

    update();

    window.addEventListener("storage", update);
    window.addEventListener("axios-auth-changed", update);
    return () => {
      window.removeEventListener("storage", update);
      window.removeEventListener("axios-auth-changed", update);
    };
  }, []);

  return { ...session, isLoading, signOut: clearAuthSession };
}
