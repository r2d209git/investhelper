/** 설계서 "섹터 상태 계산"의 구현. 화면과 무관한 순수 함수만 둔다. */
import { indicators, sectors, type Frequency, type Grade, type IndicatorDef, type SectorId } from "./catalog.ts";

export type Obs = { date: string; value: number; yoy?: number };
export type Point = { date: string; x: number };
/** good/flat/bad: 섹터에 좋은·비슷한·나쁜 방향. ref: 참고용. short: 이력 부족. stale: 갱신이 늦음. pending: 연동 전 */
export type Judgement = "good" | "flat" | "bad" | "ref" | "short" | "stale" | "pending";
export type State = "good" | "neutral" | "bad" | "hold";
export type Reading = { judgement: Judgement; date?: string; now?: number; before?: number; z?: number };

const WEIGHT: Record<Grade, number> = { A: 1, B: 0.7, C: 0 };
const THRESHOLD = 0.5;
const MIN_COVERAGE = 0.6;
/** 평소 변동 폭을 재려면 3개월 변화가 최소 이만큼은 있어야 한다. */
const MIN_CHANGES = 12;
const STALE_DAYS: Record<Frequency, number> = { daily: 14, weekly: 21, "ten-day": 27, monthly: 100, quarterly: 140 };
/** 3개월 전 관측치까지의 칸 수. 매일 값은 날짜로 찾는다. */
const STEPS: Record<Exclude<Frequency, "daily">, number> = { weekly: 13, "ten-day": 3, monthly: 3, quarterly: 1 };

const DAY = 86_400_000;
export const addDays = (date: string, n: number) => new Date(Date.parse(date) + n * DAY).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / DAY;
const yearsBefore = (date: string, n: number) => `${Number(date.slice(0, 4)) - n}${date.slice(4)}`;

/** date 이하인 마지막 관측치의 위치 (이진 탐색) */
function lastAtOrBefore(points: { date: string }[], date: string): number {
  let lo = 0, hi = points.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (points[mid].date <= date) lo = mid + 1; else hi = mid; }
  return lo - 1;
}
function nearest(points: Obs[], date: string, withinDays: number): Obs | undefined {
  const i = lastAtOrBefore(points, date);
  return [points[i], points[i + 1]].filter((p) => p && Math.abs(daysBetween(p.date, date)) <= withinDays)
    .sort((a, b) => Math.abs(daysBetween(a.date, date)) - Math.abs(daysBetween(b.date, date)))[0];
}

/** 10일 단위 값은 월초부터의 누적이라 최신 발표와 같은 구간만 남긴다. */
const sameWindow = (obs: Obs[]) => obs.filter((o) => o.date.slice(8) === obs.at(-1)?.date.slice(8));

/** 관측치를 비교할 수 있는 값으로 바꾼다: 전년 대비 %, 5년 평균 대비 %, 또는 수준 그대로. */
export function transform(def: Pick<IndicatorDef, "kind" | "frequency">, obs: Obs[]): Point[] {
  if (def.kind === "level") return obs.map((o) => ({ date: o.date, x: o.value }));
  if (def.frequency === "ten-day") return sameWindow(obs).flatMap((o) => (o.yoy === undefined ? [] : [{ date: o.date, x: o.yoy }]));
  return obs.flatMap((o) => {
    const span = def.kind === "yoy" ? 1 : 5;
    const past = Array.from({ length: span }, (_, i) => nearest(obs, yearsBefore(o.date, i + 1), 10));
    if (past.some((p) => !p)) return [];
    const base = past.reduce((s, p) => s + p!.value, 0) / span;
    return [{ date: o.date, x: (o.value / base - 1) * 100 }];
  });
}

export type Change = { date: string; from: number; delta: number };
export function changes3m(frequency: Frequency, points: Point[]): Change[] {
  return points.flatMap((p, i) => {
    const j = frequency === "daily" ? lastAtOrBefore(points, addDays(p.date, -91)) : i - STEPS[frequency];
    return j < 0 ? [] : [{ date: p.date, from: points[j].x, delta: p.x - points[j].x }];
  });
}

const std = (v: number[]) => {
  const mean = v.reduce((a, b) => a + b, 0) / v.length;
  return Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / (v.length - 1));
};

/** asOf 시점에서 지표 하나를 판정한다. points는 그때까지 발표된 값만 담아야 한다. */
export function read(def: IndicatorDef, points: Point[], asOf: string): Reading {
  if (def.pending) return { judgement: "pending" };
  const last = points.at(-1);
  if (!last) return { judgement: "short" };
  const changes = changes3m(def.frequency, points);
  const recent = changes.filter((c) => c.date > yearsBefore(last.date, 5));
  const now = changes.at(-1);
  const base = { date: last.date, now: last.x, before: now?.from };
  const sigma = recent.length >= MIN_CHANGES ? std(recent.map((c) => c.delta)) : 0;
  const z = now && sigma > 0 ? (def.direction * now.delta) / sigma : undefined;
  if (daysBetween(last.date, asOf) > STALE_DAYS[def.frequency]) return { ...base, z, judgement: "stale" };
  if (def.grade === "C") return { ...base, z, judgement: "ref" };
  if (z === undefined) return { ...base, judgement: "short" };
  return { ...base, z, judgement: z >= THRESHOLD ? "good" : z <= -THRESHOLD ? "bad" : "flat" };
}

/** 전체 가중치에는 연동 전 지표도 넣는다. 쓸 수 있는 가중치가 60% 미만이면 판단을 보류한다. */
export function sectorScore(items: { grade: Grade; reading: Reading }[]): { state: State; score?: number; coverage: number } {
  let total = 0, usable = 0, sum = 0;
  for (const { grade, reading } of items) {
    const w = WEIGHT[grade];
    total += w;
    if (["good", "flat", "bad"].includes(reading.judgement)) {
      usable += w;
      sum += w * Math.max(-2, Math.min(2, reading.z!));
    }
  }
  const coverage = total ? usable / total : 0;
  if (coverage < MIN_COVERAGE) return { state: "hold", coverage };
  const score = sum / usable;
  return { state: score >= THRESHOLD ? "good" : score <= -THRESHOLD ? "bad" : "neutral", score, coverage };
}

export type Source = { id: string; source: string; sourceUrl: string; unit: string; fetchedAt: string; observations: Obs[] };
export type IndicatorData = Reading & { source?: string; sourceUrl?: string; unit?: string; fetchedAt?: string; raw?: Obs; series: [string, number][]; recent: Obs[] };
export type SectorData = { state: State; score?: number; coverage: number; previous: State; weeks: number };
export type Snapshot = { asOf: string; generatedAt: string; indicators: Record<string, IndicatorData>; sectors: Record<SectorId, SectorData> };

const HISTORY_WEEKS = 52;
const round = (n: number) => Math.round(n * 1000) / 1000;

/** 매일 값은 차트용으로 주 1개만 남긴다. 마지막 값은 항상 남긴다. */
function thin(points: Point[], frequency: Frequency): Point[] {
  if (frequency !== "daily") return points;
  return points.filter((p, i) => i === points.length - 1 || new Date(p.date).getUTCDay() > new Date(points[i + 1].date).getUTCDay());
}

export function buildSnapshot(sources: Source[], asOf: string, generatedAt: string): Snapshot {
  const byId = new Map(sources.map((s) => [s.id, s]));
  const points = new Map(indicators.map((d) => [d.id, byId.has(d.id) && !d.pending ? transform(d, byId.get(d.id)!.observations) : []]));

  const readings = Object.fromEntries(indicators.map((d) => [d.id, read(d, points.get(d.id)!, asOf)]));
  const out: Snapshot["indicators"] = {};
  for (const d of indicators) {
    const s = byId.get(d.id);
    const from = yearsBefore(asOf, 5);
    out[d.id] = {
      ...readings[d.id],
      ...(s && { source: s.source, sourceUrl: s.sourceUrl, unit: s.unit, fetchedAt: s.fetchedAt, raw: s.observations.at(-1) }),
      series: thin(points.get(d.id)!.filter((p) => p.date >= from), d.frequency).map((p) => [p.date, round(p.x)]),
      recent: s ? s.observations.slice(-8).reverse() : [],
    };
  }

  /** 그때 이미 발표됐을 값만으로 다시 계산한다. 10일 단위는 그때의 최신 구간에 맞춰 다시 고른다. */
  const pointsAt = (d: IndicatorDef, date: string) => {
    const known = (p: { date: string }) => addDays(p.date, d.lagDays) <= date;
    return d.frequency === "ten-day" ? transform(d, (byId.get(d.id)?.observations ?? []).filter(known)) : points.get(d.id)!.filter(known);
  };
  const stateAt = (ids: string[], date: string) => sectorScore(ids.map((id) => {
    const d = indicators.find((i) => i.id === id)!;
    return { grade: d.grade, reading: read(d, pointsAt(d, date), date) };
  }));
  const sectorData = Object.fromEntries(sectors.map((s) => {
    const now = sectorScore(s.indicatorIds.map((id) => ({ grade: indicators.find((i) => i.id === id)!.grade, reading: readings[id] })));
    const past = Array.from({ length: HISTORY_WEEKS }, (_, i) => stateAt(s.indicatorIds, addDays(asOf, -7 * (i + 1))).state);
    const changed = past.findIndex((p) => p !== now.state);
    return [s.id, { ...now, previous: past[0], weeks: (changed < 0 ? HISTORY_WEEKS : changed) + 1 }];
  })) as Snapshot["sectors"];
  return { asOf, generatedAt, indicators: out, sectors: sectorData };
}
