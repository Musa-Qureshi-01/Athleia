"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { useConsole } from "./ConsoleContext";
import { scopedGateway } from "@/lib/console-registry";
import { consoleRequest } from "@/lib/api";

export function NotificationBell() {
  const { identity } = useConsole();
  const enabled =
    scopedGateway &&
    !identity.local &&
    identity.permissions.includes("workspace.read");
  const [unread, setUnread] = useState<number>();
  useEffect(() => {
    if (!enabled) return;
    let request: AbortController | undefined;
    function refresh() {
      if (document.hidden) return;
      request?.abort();
      const current = new AbortController();
      request = current;
      consoleRequest<{ unread: number }>("notifications?unread=true&limit=1", {
        signal: current.signal,
      })
        .then((result) => {
          if (!current.signal.aborted) setUnread(result.unread);
        })
        .catch(() => {
          if (!current.signal.aborted) setUnread(undefined);
        });
    }
    refresh();
    const timer = window.setInterval(refresh, 45_000);
    window.addEventListener("axios-notifications-changed", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      request?.abort();
      window.removeEventListener("axios-notifications-changed", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [enabled, identity.subject]);
  if (!enabled) return null;
  return (
    <Link
      href="/workspace/notifications"
      className="ax-top-icon"
      aria-label={unread ? `Notifications (${unread} unread)` : "Notifications"}
    >
      <Bell size={17} aria-hidden />
      {unread ? <small>{unread > 99 ? "99+" : unread}</small> : null}
    </Link>
  );
}
