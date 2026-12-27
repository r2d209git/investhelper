import { useLayoutEffect } from "react";
import { coveredCalls, indicators, sectors } from "./core/catalog.ts";
import { restoreScroll, useRoute, useSettings, useSnapshot } from "./store.ts";
import { Nav, TopBar } from "./ui.tsx";
import { Calendar, CoveredCallView, IndicatorView, Setup } from "./views/details.tsx";
import { HomeA, HomeB, HomeC } from "./views/homes.tsx";
import { Sector } from "./views/sector.tsx";

const themeColor = { a: "#e6f2ec", b: "#151716", c: "#ffffff" };
const homes = { a: HomeA, b: HomeB, c: HomeC };
const todayKst = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());

export function App() {
  const [settings, update] = useSettings();
  const { snapshot: snap, error, reload } = useSnapshot();
  const route = useRoute(), { type, favorites } = settings;

  useLayoutEffect(() => {
    document.documentElement.dataset.type = type;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", themeColor[type]);
  }, [type]);
  useLayoutEffect(() => restoreScroll(route), [route]);

  if (!snap) return <div className="app"><main className="empty"><p>{error ? "데이터를 불러오지 못했습니다. 인터넷 연결을 확인하세요." : "불러오는 중"}</p>{error && <button type="button" className="primary" onClick={reload}>다시 시도</button>}</main></div>;

  const today = todayKst(), age = Math.floor((Date.parse(today) - Date.parse(snap.asOf)) / 86_400_000);
  const [kind, key] = [route.split("-")[0], route.slice(route.indexOf("-") + 1)];
  const sector = kind === "sector" ? sectors.find((s) => s.id === key) : undefined;
  const indicator = kind === "ind" ? indicators.find((i) => i.id === key.replaceAll("-", "_")) : undefined;
  const etf = kind === "etf" ? coveredCalls.find((c) => c.code === key) : undefined;
  const order = [...sectors].sort((a, b) => Number(favorites.includes(b.id)) - Number(favorites.includes(a.id)) || Number(snap.sectors[a.id].state === "hold") - Number(snap.sectors[b.id].state === "hold"));
  const Home = homes[type];

  return (
    <div className="app">
      {age > 3 && <p className="stale" role="status">{age}일 전 데이터입니다. 새 데이터를 받지 못했습니다.</p>}
      {sector ? <><TopBar title={sector.name} favorite={{ on: favorites.includes(sector.id), toggle: () => update({ favorites: favorites.includes(sector.id) ? favorites.filter((f) => f !== sector.id) : [...favorites, sector.id] }) }} /><Sector key={sector.id} type={type} snap={snap} sector={sector} /></>
        : indicator ? <><TopBar title={indicator.short} /><IndicatorView key={indicator.id} snap={snap} def={indicator} /></>
        : etf ? <><TopBar title={etf.index} /><CoveredCallView snap={snap} etf={etf} /></>
        : route === "calendar" ? <Calendar today={today} />
        : route === "setup" ? <Setup snap={snap} settings={settings} update={update} />
        : <Home snap={snap} order={order} today={today} />}
      <Nav route={route} />
    </div>
  );
}
