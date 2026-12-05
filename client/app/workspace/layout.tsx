"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter, usePathname } from "next/navigation";
import { validateSessionToken } from "@/lib/api";
import { FoundationRequestError, workspaceContext } from "@/lib/foundation";
import { clearAuthSession } from "@/lib/auth";
import {
  type ConsoleIdentity,
  registry,
  permitted,
} from "@/lib/console-registry";
import {
  ConsoleProvider,
  useConsole,
} from "@/components/workspace/ConsoleContext";
import { Sidebar } from "@/components/workspace/Sidebar";
import { TopNav } from "@/components/workspace/TopNav";
import { ConsoleDialog } from "@/components/workspace/ConsoleDialog";
import Link from "next/link";
import { rememberWorkspaceLocation } from "@/lib/workspace-return";
import { evaluationProfileName, evaluationScope } from "@/lib/evaluation";
import { DesktopRequiredNotice } from "@/components/auth/DesktopRequiredNotice";
import {
  isDesktopRequiredError,
  useDesktopAccessBlocked,
} from "@/lib/device-policy";
import "./console.css";

function subscribe(fn: () => void) {
  window.addEventListener("storage", fn);
  window.addEventListener("axios-auth-changed", fn);
  return () => {
    window.removeEventListener("storage", fn);
    window.removeEventListener("axios-auth-changed", fn);
  };
}
function Shell({ children }: { children: React.ReactNode }) {
  const { identity, prefs, active, setSurface, sidebarOpen } = useConsole();
  const path = usePathname();
  const requested = registry.find((e) => e.href === path);
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSurface("search");
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [setSurface]);
  return (
    <div
      className="workspace-shell ax-console"
      data-density={prefs.compact ? "compact" : "normal"}
      data-appearance={prefs.dark ? "dark" : "light"}
      data-sidebar={sidebarOpen ? "open" : "closed"}
    >
      <a className="ax-skip" href="#console-content">
        Skip to content
      </a>
      <TopNav />
      <div className="ax-body">
        <Sidebar />
        <main id="console-content" key={path} tabIndex={-1}>
          <nav className="ax-crumb" aria-label="Breadcrumb">
            <Link href="/workspace">
              <span className="ax-wide-label">Console</span>
              <span className="ax-small-label">{identity.workspace}</span>
            </Link>
            <span>/</span>
            {active.category !== "Console" && (
              <>
                <Link href="/workspace/apps">Applications</Link>
                <span>/</span>
              </>
            )}
            {requested?.title ?? active.title}
          </nav>
          {requested && !permitted(requested, identity) ? (
            <section className="ax-page">
              <h1>Access restricted</h1>
              <p>This destination requires verified administrative access.</p>
              <Link href="/workspace">Return to Console Home</Link>
            </section>
          ) : (
            children
          )}
        </main>
      </div>
      <ConsoleDialog />
    </div>
  );
}
function SessionGate({
  token,
  children,
}: {
  token: string | null;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [identity, setIdentity] = useState<ConsoleIdentity | null>(null);
  const [error, setError] = useState("");
  const [serverDesktopBlocked, setServerDesktopBlocked] = useState(false);
  const { checked: deviceChecked, isMobile: mobileDeviceBlocked } =
    useDesktopAccessBlocked();
  const desktopBlocked = mobileDeviceBlocked || serverDesktopBlocked;

  useEffect(() => {
    setIdentity(null);
    setError("");
    if (!deviceChecked || mobileDeviceBlocked) {
      return;
    }
    if (!token) {
      rememberWorkspaceLocation();
      router.replace("/login");
      return;
    }
    let current = true;

    const verify = async () => {
      if (token.startsWith("sample:")) {
        setIdentity({
          name: evaluationProfileName() || "Evaluation Guest",
          workspace: "Evaluation Sandbox",
          subject: token,
          permissions: [],
          scope: `evaluation:${token}`,
          evaluation: true,
          admin: false,
          local: true,
        });
        return;
      }

      if (token.startsWith("workos-cookie:")) {
        const ctx = await workspaceContext(token);
        if (!current) return;
        if (!ctx.session_valid) {
          const wasOrg = token.startsWith("workos-cookie:organizational:");
          clearAuthSession();
          router.replace((wasOrg ? "/login/organization" : "/login") + "?error=session_expired");
          return;
        }
        const isEval = ctx.realm === "evaluation";
        const role = String(ctx.role || ctx.memberships?.[0]?.role || (isEval ? "EVOLUTION_GUEST" : "MEMBER")).toUpperCase();
        setIdentity({
          name: ctx.email,
          workspace: ctx.organization || (isEval ? "Evaluation Sandbox" : "Axios Enterprise"),
          subject: ctx.user_id,
          permissions: Array.isArray(ctx.permissions) ? ctx.permissions : isEval ? [] : ["workspace.read"],
          applications: Array.isArray(ctx.applications) ? ctx.applications : undefined,
          allowance: ctx.queries_remaining,
          scope: `${ctx.realm}:${ctx.user_id}`,
          evaluation: isEval,
          admin: !isEval && (role === "OWNER" || role === "SUPER_ADMIN" || role === "ADMIN"),
          local: false,
        });
        return;
      }

      const res = await validateSessionToken(token);
      if (!current) return;
      if (!res.valid) {
        clearAuthSession();
        router.replace("/login?error=session_expired");
        return;
      }
      const userObj = (res.user && typeof res.user === "object" ? res.user : {}) as Record<string, unknown>;
      const serverType = typeof res.type === "string" ? res.type : "";
      const isEval = serverType === "evolution";
      const email = String(userObj.email || userObj.demo_user || (isEval ? "guest@evaluation.demo" : "user@axios.ai"));
      const name = String(userObj.full_name || email);
      const org = String(userObj.organization || (isEval ? "Evaluation Sandbox" : "Axios Enterprise"));
      const role = String(userObj.role || (isEval ? "EVOLUTION_GUEST" : "MEMBER")).toUpperCase();
      const userId = String(userObj.user_id || userObj.session_id || email);

      setIdentity({
        name,
        workspace: org,
        subject: userId,
        permissions: isEval ? [] : ["workspace.read"],
        scope: `${isEval ? "evaluation" : "organizational"}:${userId}`,
        evaluation: isEval,
        admin: !isEval && (role === "OWNER" || role === "SUPER_ADMIN" || role === "ADMIN"),
        local: token === "eval_mock_token_local",
      });
    };

    verify().catch((e) => {
      if (!current) return;
      if (e instanceof FoundationRequestError && e.status === 403 && isDesktopRequiredError(e)) {
        setServerDesktopBlocked(true);
        return;
      }
      if (e instanceof FoundationRequestError && e.status === 401) {
        const wasOrg = token.startsWith("workos-cookie:organizational:");
        clearAuthSession();
        router.replace((wasOrg ? "/login/organization" : "/login") + "?error=session_expired");
        return;
      }
      setError(e instanceof Error ? e.message : "Workspace unavailable");
    });

    return () => {
      current = false;
    };
  }, [deviceChecked, mobileDeviceBlocked, token, router]);

  if (desktopBlocked) {
    return (
      <DesktopRequiredNotice
        variant="page"
        onSignOut={() => {
          clearAuthSession();
          router.replace("/login");
        }}
      />
    );
  }

  if (!identity && error) {
    return (
      <main className="ax-page">
        <h1>Workspace unavailable</h1>
        <p role="alert">{error}</p>
        <button className="ax-btn" onClick={() => location.reload()}>
          Retry access
        </button>
        <button
          className="ax-btn"
          onClick={() => {
            clearAuthSession();
            router.replace("/login");
          }}
        >
          Return to sign in
        </button>
      </main>
    );
  }

  return identity ? (
    <ConsoleProvider identity={identity}>
      <Shell>{children}</Shell>
    </ConsoleProvider>
  ) : (
    <div className="ax-auth" role="status">
      Verifying workspace access…
    </div>
  );
}
export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const token = useSyncExternalStore(
    subscribe,
    () => evaluationScope() || localStorage.getItem("axios_token"),
    () => undefined,
  );
  return token === undefined ? null : (
    <SessionGate key={token} token={token}>
      {children}
    </SessionGate>
  );
}
