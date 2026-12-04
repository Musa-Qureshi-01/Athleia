"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { consoleRequest, message } from "@/lib/api";
import { useConsole } from "@/components/workspace/ConsoleContext";

export default function IntegrationCallback() {
  const { identity } = useConsole();
  const started = useRef(false);
  const [status, setStatus] = useState("Finishing provider authorization…");
  useEffect(() => {
    if (started.current || identity.evaluation || identity.local) return;
    started.current = true;
    const params = new URLSearchParams(location.search);
    const code = params.get("code");
    const state = params.get("state");
    history.replaceState(history.state, "", location.pathname);
    Promise.resolve()
      .then(async () => {
        if (!code || !state)
          return "Authorization was cancelled or expired. Start a new connection.";
        await consoleRequest("integrations/oauth/finish", {
          method: "POST",
          body: JSON.stringify({ code, state }),
        });
        return "Authorization complete. Sync the file from Source connections.";
      })
      .then(setStatus)
      .catch((error) => setStatus(message(error)));
  }, [identity.evaluation, identity.local]);
  return (
    <section className="ax-page ax-form">
      <h1>Connect enterprise source</h1>
      <p role="status">
        {identity.evaluation || identity.local
          ? "An organization account is required."
          : status}
      </p>
      <Link href="/workspace/integrations">Return to integrations</Link>
    </section>
  );
}
