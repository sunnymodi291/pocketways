"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

type Theme = "dark" | "light";
const KEY = "theme"; // the same key the old library used, so everyone keeps the choice they made
const Ctx = createContext<{ theme: Theme; resolvedTheme: Theme | undefined; setTheme: (t: Theme) => void }>({ theme: "dark", resolvedTheme: undefined, setTheme: () => {} });

/** The script that sets the theme before the page paints (see the root layout), so there is no flash of the wrong one. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${KEY}"),d=t==="light"?"light":"dark",e=document.documentElement;e.classList.remove("light","dark");e.classList.add(d);e.style.colorScheme=d}catch(e){}`;

function apply(t: Theme) {
  const e = document.documentElement;
  // no colour animation while everything switches at once
  const off = document.createElement("style");
  off.textContent = "*,*::before,*::after{transition:none!important}";
  document.head.appendChild(off);
  e.classList.remove("light", "dark");
  e.classList.add(t);
  e.style.colorScheme = t;
  void getComputedStyle(document.body).opacity; // flush before the animations come back
  setTimeout(() => off.remove(), 1);
}

const read = (): Theme => { try { return localStorage.getItem(KEY) === "light" ? "light" : "dark"; } catch { return "dark"; } };

/** Dark or light, remembered on this device. Dark unless they chose light. Replaces next-themes, whose inline script React 19 warns about. */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, set] = useState<Theme>("dark"); // matches the server render; the real choice is read right after
  const [ready, setReady] = useState(false);
  useEffect(() => {
    set(read());
    setReady(true);
    const sync = (e: StorageEvent) => { if (e.key === KEY) { const t = read(); set(t); apply(t); } }; // another tab changed it
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  const setTheme = useCallback((t: Theme) => {
    set(t);
    apply(t);
    try { localStorage.setItem(KEY, t); } catch { /* storage blocked */ }
  }, []);
  const value = useMemo(() => ({ theme, resolvedTheme: ready ? theme : undefined, setTheme }), [theme, ready, setTheme]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useTheme = () => useContext(Ctx);
