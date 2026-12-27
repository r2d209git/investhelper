import { useEffect, useRef, useState, type ReactNode } from "react";
import { indicatorById, type IndicatorDef, type SectorId } from "./core/catalog.ts";
import type { Judgement, SectorData, State } from "./core/compute.ts";
import { formatX, judgementLabel, monthLabel, nameWithBasis, periodLabel, stateLabel, type Fact } from "./core/words.ts";
import { goBack } from "./store.ts";

type Shape = "good" | "neutral" | "bad" | "none";
const shapeOf = (j: Judgement | State): Shape => (j === "good" ? "good" : j === "bad" ? "bad" : j === "flat" || j === "neutral" ? "neutral" : "none");
export function Mark({ of }: { of: Judgement | State }) {
  const s = shapeOf(of);
  return (
    <svg aria-hidden="true" className={`mark ${s}`} viewBox="0 0 10 10">
      {s === "good" && <path d="M5 1 L9.5 9 L0.5 9 Z" />}
      {s === "bad" && <path d="M5 9 L9.5 1 L0.5 1 Z" />}
      {s === "neutral" && <path d="M0.5 4 H9.5 V6 H0.5 Z" />}
      {s === "none" && <circle cx="5" cy="5" r="3.5" />}
    </svg>
  );
}
export const StateTag = ({ state, children }: { state: State; children?: ReactNode }) => (
  <span className={`tag ${shapeOf(state)}`}><Mark of={state} />{stateLabel[state]}{children}</span>
);
export const JudgementTag = ({ j }: { j: Judgement }) => <span className={`judge ${shapeOf(j)}`}><Mark of={j} />{judgementLabel[j]}</span>;

const paths = {
  home: <path d="M4 11 L12 4 L20 11 V20 H14 V14 H10 V20 H4 Z" />,
  calendar: <path d="M4 6 H20 V20 H4 Z M4 10 H20 M8 3 V7 M16 3 V7" />,
  setup: <><path d="M4 7 H20 M4 17 H20" /><circle cx="9" cy="7" r="2.5" /><circle cx="15" cy="17" r="2.5" /></>,
  back: <path d="M15 5 L8 12 L15 19" />,
  next: <path d="M9 5 L16 12 L9 19" />,
  star: <path d="M12 4 L14.4 9.2 L20 9.9 L15.9 13.8 L17 19.5 L12 16.7 L7 19.5 L8.1 13.8 L4 9.9 L9.6 9.2 Z" />,
};
export const Icon = ({ name }: { name: keyof typeof paths }) => <svg aria-hidden="true" className={`icon ${name}`} viewBox="0 0 24 24">{paths[name]}</svg>;

export function TopBar({ title, favorite }: { title: string; favorite?: { on: boolean; toggle: () => void } }) {
  return (
    <header className="topbar">
      <button type="button" aria-label="뒤로" onClick={goBack}><Icon name="back" /></button>
      <span>{title}</span>
      {favorite ? <button type="button" aria-label="관심 섹터" aria-pressed={favorite.on} onClick={favorite.toggle}><Icon name="star" /></button> : <i />}
    </header>
  );
}
export function Nav({ route }: { route: string }) {
  const tab = route === "calendar" || route === "setup" ? route : "home";
  return (
    <nav aria-label="주 메뉴">
      {(["home", "calendar", "setup"] as const).map((id, i) => (
        <a key={id} href={`#${id}`} aria-current={tab === id ? "page" : undefined}><Icon name={id} />{["홈", "발표 일정", "설정"][i]}</a>
      ))}
    </nav>
  );
}
export const Section = ({ title, children }: { title: string; children: ReactNode }) => <section className="block"><h2>{title}</h2>{children}</section>;
export const Row = ({ label, children, href, sub }: { label: ReactNode; children?: ReactNode; href?: string; sub?: ReactNode }) => {
  const body = <><span className="row-main"><b>{label}</b>{sub && <small>{sub}</small>}</span><span className="row-end">{children}</span></>;
  return href ? <a className="row" href={href}>{body}<Icon name="next" /></a> : <div className="row">{body}</div>;
};

/** 비우호(왼쪽)에서 우호(오른쪽)까지. 중립 구간이 가운데 3분의 1이 되도록 점수를 옮긴다. */
const trackPosition = (score: number) => Math.max(5, Math.min(95, 50 + (score / 0.5) * 16.7));
export function Track({ name, sector }: { name: string; sector: SectorData }) {
  return (
    <div className="track"><b>{name}</b>
      {sector.state === "hold"
        ? <div className="rail hold"><span>판단 보류</span></div>
        : <div className="rail" role="img" aria-label={`${name} ${stateLabel[sector.state]}`}><i className={shapeOf(sector.state)} style={{ left: `${trackPosition(sector.score!)}%` }} /></div>}
    </div>
  );
}

const PERIODS = [1, 3, 5] as const;
export function PeriodPicker({ years, onChange, max = 5 }: { years: number; onChange: (y: number) => void; max?: number }) {
  return <div className="periods" role="group" aria-label="기간">{PERIODS.filter((y) => y <= max).map((y) => <button key={y} type="button" aria-pressed={years === y} onClick={() => onChange(y)}>{y}년</button>)}</div>;
}

const niceStep = (range: number) => {
  const raw = range / 3, base = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * base).find((s) => s >= raw)!;
};
const cutYears = (series: [string, number][], years: number) => {
  const last = series.at(-1)![0], from = `${Number(last.slice(0, 4)) - years}${last.slice(4)}`;
  return series.filter(([d]) => d >= from);
};
/** 이력이 이보다 짧으면 선으로 그리지 않고 표로만 보여준다. */
export const canChart = (series: unknown[]) => series.length >= 8;

export function Chart({ def, series, years, tone, height = 170 }: { def: IndicatorDef; series: [string, number][]; years: number; tone: Judgement; height?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(340);
  const [at, setAt] = useState<number>();
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, []);
  const data = cutYears(series, years);
  const times = data.map(([d]) => Date.parse(d)), values = data.map(([, v]) => v);
  const lo = Math.min(...values), hi = Math.max(...values), step = niceStep(hi - lo || Math.abs(hi) || 1);
  const min = Math.floor(lo / step) * step, max = Math.max(Math.ceil(hi / step) * step, min + step);
  const left = 46, right = width - 8, top = 8, bottom = height - 22;
  const x = (i: number) => left + ((times[i] - times[0]) / (times.at(-1)! - times[0])) * (right - left);
  const y = (v: number) => bottom - ((v - min) / (max - min)) * (bottom - top);
  const ticks = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => min + i * step);
  const decimals = Math.max(0, -Math.floor(Math.log10(step)));
  const last = data.length - 1, shown = at ?? last;
  const move = (e: React.PointerEvent) => {
    const px = e.clientX - box.current!.getBoundingClientRect().left;
    let best = 0;
    for (let i = 1; i <= last; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    setAt(best);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    setAt(Math.max(0, Math.min(last, shown + (e.key === "ArrowLeft" ? -1 : 1))));
  };
  return (
    <figure className="chart">
      <figcaption><span>{nameWithBasis(def)}</span><span aria-live="polite">{def.frequency === "daily" || def.frequency === "weekly" ? data[shown][0].replaceAll("-", ".") : periodLabel(def, data[shown][0])} <b>{formatX(def, data[shown][1])}</b></span></figcaption>
      <div ref={box} tabIndex={0} role="group" aria-label={`${def.name} 차트. 좌우 화살표로 값을 볼 수 있습니다.`} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(undefined)} onBlur={() => setAt(undefined)} onKeyDown={onKey}>
        <svg width={width} height={height} aria-hidden="true">
          {ticks.map((t) => <g key={t}><line className={Math.abs(t) < step / 1e6 && def.kind !== "level" ? "zero" : "grid"} x1={left} x2={width} y1={y(t)} y2={y(t)} /><text x={left - 6} y={y(t) + 4} textAnchor="end">{(Math.abs(t) < step / 1e6 ? 0 : t).toLocaleString("ko-KR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}{def.kind === "level" ? "" : "%"}</text></g>)}
          <path className={`line ${shapeOf(tone)}`} d={data.map(([, v], i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("")} />
          {at !== undefined && <line className="cross" x1={x(at)} x2={x(at)} y1={top} y2={bottom} />}
          <circle className={`dot ${shapeOf(tone)}`} cx={x(shown)} cy={y(data[shown][1])} r="5" />
          <text x={left} y={height - 4}>{monthLabel(data[0][0])}</text><text x={width} y={height - 4} textAnchor="end">{monthLabel(data[last][0])}</text>
        </svg>
      </div>
    </figure>
  );
}
export function Spark({ series, tone }: { series: [string, number][]; tone: Judgement }) {
  if (!canChart(series)) return null;
  const v = cutYears(series, 1).map(([, n]) => n), lo = Math.min(...v), hi = Math.max(...v);
  const p = v.map((n, i) => [3 + (i / (v.length - 1)) * 88, 33 - ((n - lo) / (hi - lo || 1)) * 26]);
  const [ex, ey] = p.at(-1)!;
  return <svg className="spark" aria-hidden="true" viewBox="0 0 96 40"><path className={`line ${shapeOf(tone)}`} d={p.map(([a, b], i) => `${i ? "L" : "M"}${a.toFixed(1)} ${b.toFixed(1)}`).join("")} /><circle className={`dot ${shapeOf(tone)}`} cx={ex} cy={ey} r="3.5" /></svg>;
}

export const before = ({ def, data }: Fact) => (data.before === undefined ? undefined : `3개월 전 ${formatX(def, data.before)}`);
export const SECTOR_HREF = (id: SectorId) => `#sector-${id}`;
export { indicatorById };
