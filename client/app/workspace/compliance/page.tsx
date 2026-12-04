"use client";
import { Operations } from "@/components/workspace/Operations";
import { ComplianceWorkspace } from "@/components/workspace/OperationsWorkspace";
import { useConsole } from "@/components/workspace/ConsoleContext";
export default function Page() {
  const { identity } = useConsole();
  return identity.local || identity.evaluation || !identity.permissions.includes("operations.read") ? (
    <Operations kind="compliance" />
  ) : (
    <ComplianceWorkspace />
  );
}
