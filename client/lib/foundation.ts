import { evaluationScope } from "./evaluation";
import {
  DESKTOP_REQUIRED_MESSAGE,
  detectMobileDevice,
  deviceSignalHeaderValue,
} from "./device-policy";

export type Realm = "organizational" | "evaluation";
export type SocialProvider =
  | "GoogleOAuth"
  | "GitHubOAuth"
  | "MicrosoftOAuth"
  | "AppleOAuth";
export type WorkspaceContext = {
  user_id: string;
  realm: Realm;
  email: string;
  role?: string;
  session_valid: boolean;
  tenant_id: string | null;
  workspace_id?: string;
  organization?: string;
  policy_version?: number;
  permissions: string[];
  applications: string[];
  queries_remaining?: number;
  memberships: { tenant_id: string; role: string | null }[];
};
const gateway = (process.env.NEXT_PUBLIC_GATEWAY_URL ?? "http://localhost:8000").replace(/\/+$/, "");

export function activeSessionToken() {
  if (evaluationScope()) return null;
  const tab = sessionStorage.getItem("axios.tab-token");
  return tab === "signed-out"
    ? null
    : tab || localStorage.getItem("axios_token");
}

export function identityHeaders(token: string) {
  const headers = new Headers();
  if (!token.startsWith("workos-cookie:"))
    headers.set("Authorization", "Bearer " + token);
  headers.set(
    "X-Axios-Realm",
    token.startsWith("workos-cookie:evaluation:")
      ? "evaluation"
      : "organizational",
  );
  const selection = sessionStorage.getItem("axios.tenant");
  if (selection) headers.set("X-Workspace-Selection", selection);
  return headers;
}

export class FoundationRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (typeof window !== "undefined" && !headers.has("X-Axios-Device-Signals")) {
    headers.set("X-Axios-Device-Signals", deviceSignalHeaderValue());
  }
  const response = await fetch(gateway + "/api/v1/" + path, {
    ...init,
    headers,
    credentials: "include",
    cache: "no-store",
  });
  if (!response.ok)
    throw new FoundationRequestError(
      (await response.json().catch(() => ({}))).detail ||
        "Sign-in service unavailable.",
      response.status,
    );
  return response.json();
}

function base64url(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

export async function signIn(
  realm: Realm,
  provider: "authkit" | SocialProvider = "authkit",
  destination: Window = window,
  invitation: string | null = null,
) {
  if (detectMobileDevice().isMobile) {
    throw new FoundationRequestError(DESKTOP_REQUIRED_MESSAGE, 403);
  }
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(48)));
  const state = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = base64url(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)),
    ),
  );
  destination.sessionStorage.setItem(
    "axios.oauth",
    JSON.stringify({ realm, state, verifier, invitation, at: Date.now() }),
  );
  const result = await call<{ authorization_url: string }>(
    `auth/${realm}/authorize?` +
      new URLSearchParams({
        challenge,
        state,
        provider,
        screen_hint: "sign-in",
      }),
  );
  if (!destination.closed)
    destination.location.replace(result.authorization_url);
}

export async function finishSignIn(code: string, state: string) {
  if (detectMobileDevice().isMobile) {
    throw new FoundationRequestError(DESKTOP_REQUIRED_MESSAGE, 403);
  }
  const flow = JSON.parse(sessionStorage.getItem("axios.oauth") || "null");
  sessionStorage.removeItem("axios.oauth");
  if (!flow || flow.state !== state || Date.now() - flow.at > 600000)
    throw Error("Sign-in request expired. Start again.");
  const session = await call<{ realm: Realm }>(`auth/${flow.realm}/callback`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      code,
      verifier: flow.verifier,
      invitation: flow.invitation,
    }),
  });
  if (session.realm !== flow.realm)
    throw Error("Sign-in returned a different account type.");
  rememberSignIn(flow.realm);
}

function rememberSignIn(realm: Realm) {
  sessionStorage.removeItem("axios.tenant");
  for (const key of [
    "axios_user",
    "axios_org_user",
    "axios_eval_user",
    "axios_refresh_token",
  ])
    localStorage.removeItem(key);
  localStorage.setItem(
    "axios_session_type",
    realm === "evaluation" ? "evolution" : "organizational",
  );
  const marker = "workos-cookie:" + realm + ":" + crypto.randomUUID();
  sessionStorage.setItem("axios.tab-token", marker);
  localStorage.setItem("axios_token", marker);
  window.dispatchEvent(new Event("axios-auth-changed"));
}

type LoginResult =
  | { realm: Realm }
  | { step: "verify_email"; pending_token: string };

export async function submitLogin(
  realm: Realm,
  action: "password" | "verify-email",
  body:
    | {
        email: string;
        password: string;
        create_account: boolean;
        invitation: string | null;
      }
    | { code: string; pending_token: string; invitation: string | null },
) {
  if (detectMobileDevice().isMobile) {
    throw new FoundationRequestError(DESKTOP_REQUIRED_MESSAGE, 403);
  }
  const result = await call<LoginResult>(`auth/${realm}/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if ("step" in result) return result.pending_token;
  if (result.realm !== realm)
    throw Error("Sign-in returned a different account type.");
  rememberSignIn(realm);
  return null;
}

export function workspaceContext(token: string) {
  return call<WorkspaceContext>("auth/context", {
    headers: identityHeaders(token),
  });
}
export function revokeSession(token: string) {
  return call("auth/logout", {
    method: "POST",
    headers: identityHeaders(token),
    keepalive: true,
  });
}
