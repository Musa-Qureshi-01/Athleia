"use client";
import { AttachedSearchBar } from "./AttachedSearchBar";
import { NotificationBell } from "./NotificationBell";
import Link from "next/link";
import {
  Building2,
  ChevronDown,
  CircleHelp,
  Grid2X2,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  UserRound,
} from "lucide-react";
import { useConsole } from "./ConsoleContext";
import { evaluationWorkspaceLabel } from "@/lib/evaluation";
export function TopNav() {
  const { identity, setSurface, sidebarOpen, toggleSidebar } = useConsole();
  return (
    <header className="ax-top">
      <button
        className="ax-mobile ax-top-icon"
        aria-label="Open navigation"
        onClick={() => setSurface("navigation")}
      >
        <Menu size={20} />
      </button>
      <button
        type="button"
        className="ax-side-toggle ax-top-icon"
        aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
        aria-expanded={sidebarOpen}
        onClick={toggleSidebar}
      >
        {sidebarOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
      </button>
      <Link
        className="ax-brand"
        href="/workspace"
        aria-label="Axios Console Home"
      >
        <strong>axios</strong>
        <span>Console</span>
      </Link>
      <button
        className="ax-launch"
        aria-label="Application launcher"
        onClick={() => setSurface("launcher")}
      >
        <Grid2X2 size={16} />
        <span>Applications</span>
        <ChevronDown size={13} />
      </button>
      <AttachedSearchBar />
      <div className="ax-top-right">
        <NotificationBell />
        <span className="ax-context">
          <Building2 size={15} />
          {evaluationWorkspaceLabel(identity)}
        </span>
        <button
          className="ax-top-icon"
          aria-label="Console help"
          onClick={() => setSurface("help")}
        >
          <CircleHelp size={17} />
        </button>
        <button
          aria-label="Account menu"
          className="ax-account"
          onClick={() => setSurface("account")}
        >
          <UserRound size={16} />
        </button>
      </div>
    </header>
  );
}
