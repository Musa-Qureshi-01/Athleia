"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Sun, Moon } from "lucide-react";
import { cn } from "@/lib/utils";

function subscribe(fn: () => void) {
  window.addEventListener("axios-theme-changed", fn);
  return () => window.removeEventListener("axios-theme-changed", fn);
}

function getTheme() {
  const saved = localStorage.getItem("axios-theme");
  return saved || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
}

export function ThemeToggle({ className }: { className?: string }) {
  const theme = useSyncExternalStore(subscribe, getTheme, () => null);
  useEffect(() => {
    if (theme) document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);
  const toggle = () => {
    localStorage.setItem("axios-theme", theme === "light" ? "dark" : "light");
    window.dispatchEvent(new Event("axios-theme-changed"));
  };

  if (!theme) {
    return <div className={cn("w-8 h-8", className)} />;
  }

  return (
    <button
      onClick={toggle}
      aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
      className={cn(
        "w-8 h-8 flex items-center justify-center rounded-sm",
        "text-text-secondary hover:text-text-primary",
        "transition-colors duration-200",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent",
        className
      )}
    >
      {theme === "light" ? (
        <Moon size={15} strokeWidth={1.5} />
      ) : (
        <Sun size={15} strokeWidth={1.5} />
      )}
    </button>
  );
}
