"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

export function ThemeToggle() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    function syncTheme() {
      const preference = document.documentElement.dataset.theme;
      setDark(preference ? preference === "dark" : system.matches);
    }
    syncTheme();
    system.addEventListener("change", syncTheme);
    return () => system.removeEventListener("change", syncTheme);
  }, []);

  function toggleTheme() {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    setDark(!dark);
    try {
      localStorage.setItem("groundcheck-theme", next);
    } catch {
      // The current page still works when browser storage is blocked.
    }
  }

  const Icon = dark ? Sun : Moon;
  return (
    <Button variant="ghost" className="size-9 px-0 pointer-coarse:size-11" onClick={toggleTheme}
      aria-label="Dark mode" aria-pressed={dark} title={dark ? "Switch to light mode" : "Switch to dark mode"}>
      <Icon size={17} aria-hidden />
    </Button>
  );
}
