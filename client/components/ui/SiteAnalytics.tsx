"use client";

import { Analytics } from "@vercel/analytics/next";
import { evaluationScope } from "@/lib/evaluation";

export function SiteAnalytics() {
  return (
    <Analytics
      beforeSend={(event) =>
        evaluationScope() ||
        location.pathname === "/workspace/integrations/connect"
          ? null
          : event
      }
    />
  );
}
