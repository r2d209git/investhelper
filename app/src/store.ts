/** 기기에 저장하는 설정과 화면 주소. 저장이 막혀 있어도 앱은 동작해야 한다. */
import { useCallback, useEffect, useState } from "react";
import type { SectorId } from "./core/catalog.ts";
import type { Snapshot } from "./core/compute.ts";

export type ViewType = "a" | "b" | "c";
export type Settings = { type: ViewType; favorites: SectorId[] };
const KEY = "settings", DEFAULT: Settings = { type: "a", favorites: [] };

function loadSettings(): Settings {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return { type: ["a", "b", "c"].includes(s.type) ? s.type : DEFAULT.type, favorites: Array.isArray(s.favorites) ? s.favorites : [] };
  } catch { return DEFAULT; }
}
export function useSettings() {
  const [settings, set] = useState(loadSettings);
  const update = useCallback((patch: Partial<Settings>) => set((s) => ({ ...s, ...patch })), []);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* 저장이 막힌 브라우저 */ } }, [settings]);
  return [settings, update] as const;
}

export type Loaded = { snapshot?: Snapshot; error?: string };
export function useSnapshot(): Loaded & { reload: () => void } {
  const [state, set] = useState<Loaded>({});
  const reload = useCallback(async () => {
    try {
      const inline = document.getElementById("snapshot")?.textContent;
      if (inline) return set({ snapshot: JSON.parse(inline) });
      const res = await fetch("./data/snapshot.json");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      set({ snapshot: await res.json() });
    } catch (e) { set((s) => ({ ...s, error: (e as Error).message })); }
  }, []);
  useEffect(() => {
    void reload();
    const onShow = () => { if (document.visibilityState === "visible") void reload(); };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [reload]);
  return { ...state, reload };
}

/** 주소는 #sector-energy, #ind-us-crude-stocks, #etf-498400, #calendar, #setup. 없으면 홈이다. */
const read = () => location.hash.slice(1) || "home";
const scrolls = new Map<string, number>();
let depth = 0;
export function useRoute(): string {
  const [route, set] = useState(read);
  useEffect(() => {
    let current = read();
    const onScroll = () => scrolls.set(current, scrollY);
    const onChange = () => { current = read(); set(current); };
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("hashchange", onChange);
    return () => { removeEventListener("scroll", onScroll); removeEventListener("hashchange", onChange); };
  }, []);
  return route;
}
/** 뒤로 갈 때만 보던 위치로 돌아간다. */
let goingBack = false;
const markSeen = () => { try { history.replaceState({ seen: true }, ""); } catch { /* 미리보기 프레임에서는 막힐 수 있다 */ } };
markSeen();
addEventListener("popstate", () => { goingBack = history.state?.seen === true; if (!goingBack) { depth++; markSeen(); } });
export const restoreScroll = (route: string) => { scrollTo(0, goingBack ? scrolls.get(route) ?? 0 : 0); goingBack = false; };
export const goBack = () => { if (depth > 0) { depth--; history.back(); } else location.hash = "home"; };
export const indicatorHref = (id: string) => `#ind-${id.replaceAll("_", "-")}`;

type InstallEvent = Event & { prompt: () => Promise<void> };
let installEvent: InstallEvent | undefined;
const listeners = new Set<() => void>();
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvent = e as InstallEvent; listeners.forEach((l) => l()); });
addEventListener("appinstalled", () => { installEvent = undefined; listeners.forEach((l) => l()); });
export function useInstall() {
  const [, bump] = useState(0);
  useEffect(() => { const l = () => bump((n) => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  return installEvent && (() => void installEvent?.prompt());
}
