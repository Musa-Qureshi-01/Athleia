"use client";
import { Search } from "lucide-react";
import { useConsole } from "./ConsoleContext";
export function AttachedSearchBar() {
  const { setSurface } = useConsole();
  return (
    <button className="ax-top-search" onClick={() => setSurface("search")}>
      <Search size={15} />
      <span>Search console</span>
      <kbd>Ctrl K</kbd>
    </button>
  );
}
