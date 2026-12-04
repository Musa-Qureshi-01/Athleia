"use client";
import { Operations } from "@/components/workspace/Operations";
import { AssetWorkspace } from "@/components/workspace/OperationsWorkspace";
import { useConsole } from "@/components/workspace/ConsoleContext";
export default function Page() {
  const { identity } = useConsole();
  return identity.local || identity.evaluation || !identity.permissions.includes("operations.read") ? (
    <Operations kind="maintenance" />
  ) : (
    <AssetWorkspace maintenance />
  );
}
