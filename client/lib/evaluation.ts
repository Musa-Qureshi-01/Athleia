const marker = "axios.evaluation.scope";
const dataPrefix = "axios.evaluation.data.";

export function evaluationScope() {
  if (typeof window === "undefined") return null;
  return sessionStorage.getItem(marker);
}

export function startEvaluation() {
  endEvaluation();
  sessionStorage.setItem(marker, "sample:" + crypto.randomUUID());
}

export function endEvaluation() {
  sessionStorage.removeItem(marker);
  for (let i = sessionStorage.length - 1; i >= 0; i--) {
    const key = sessionStorage.key(i);
    if (key?.startsWith(dataPrefix)) sessionStorage.removeItem(key);
  }
}

export function evaluationKey(key: string) {
  return dataPrefix + key;
}

export function setEvaluationQuery(
  destination: "assistant" | "search",
  query: string,
) {
  sessionStorage.setItem(evaluationKey(destination + ".query"), query);
}

export function evaluationQuery(destination: "assistant" | "search") {
  return sessionStorage.getItem(evaluationKey(destination + ".query")) ?? "";
}

const profileNameKey = "axios.evaluation.profile.name";

export function evaluationProfileName() {
  if (typeof window === "undefined") return "";
  try {
    return (localStorage.getItem(profileNameKey) ?? "").trim();
  } catch {
    return "";
  }
}

export function setEvaluationProfileName(name: string) {
  if (typeof window === "undefined") return;
  const cleaned = name.trim().slice(0, 80);
  try {
    if (cleaned) localStorage.setItem(profileNameKey, cleaned);
    else localStorage.removeItem(profileNameKey);
  } catch {}
  window.dispatchEvent(new Event("console-preferences"));
}

export function evaluationWorkspaceLabel(identity: {
  evaluation: boolean;
  name?: string;
  workspace: string;
}) {
  if (!identity.evaluation) return identity.workspace;
  const saved = evaluationProfileName();
  if (saved) return `Evaluation Account for ${saved}`;
  const fallbackName = identity.name?.trim();
  if (fallbackName && !fallbackName.includes("@") && fallbackName !== "Evaluation") {
    return `Evaluation Account for ${fallbackName}`;
  }
  return "Evaluation Account";
}
