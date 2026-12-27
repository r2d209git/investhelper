import { strFromU8, unzipSync } from "fflate";
import { num, parseCsv, tidy } from "./parsers.ts";
import type { Observation } from "./types.ts";

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const two = (n: number | string) => String(n).padStart(2, "0");

/** 연준 G.17: 한 줄에 "코드" 연도 1월..12월 */
export function fedG17(txt: string, code: string): Observation[] {
  return tidy(txt.split(/\r?\n/).flatMap((line) => {
    const m = /^"([^":]+)"\s+(\d{4})\s+(.+)$/.exec(line);
    if (!m || m[1] !== code) return [];
    return m[3].trim().split(/\s+/).map((v, i) => ({ date: `${m[2]}-${two(i + 1)}-01`, value: num(v) }));
  }), `G.17 ${code}`);
}

/** 연준 H.10 환율 이력 HTML */
export function fedH10(html: string): Observation[] {
  return tidy([...html.matchAll(/<th[^>]*>\s*(\d{1,2})-([A-Z]{3})-(\d{2})\s*<\/th>\s*<td[^>]*>\s*([\d.]+|ND)\s*<\/td>/g)]
    .map(([, d, mon, y, v]) => ({ date: `20${y}-${two(MONTHS.indexOf(mon) + 1)}-${two(d)}`, value: num(v) })), "H.10 환율");
}

/** OECD SDMX CSV. 조건에 맞는 계열이 하나가 아니면 월이 겹치므로 실패시킨다. */
export function oecdCsv(csv: string): Observation[] {
  const [h, ...rows] = parseCsv(csv);
  const p = h.indexOf("TIME_PERIOD"), v = h.indexOf("OBS_VALUE");
  if (p < 0 || v < 0) throw new Error("OECD CSV 열이 바뀌었습니다.");
  const obs = tidy(rows.filter((r) => /^\d{4}-\d{2}$/.test(r[p] ?? "")).map((r) => ({ date: `${r[p]}-01`, value: num(r[v]) })), "OECD");
  if (new Set(obs.map((o) => o.date)).size !== obs.length) throw new Error("OECD 응답에 여러 계열이 섞였습니다.");
  return obs;
}

type Fact = { start: string; end: string; val: number; form: string; filed: string };

/** SEC 공시의 연초 이후 누적액을 분기 값으로 바꾼다. 기준일은 분기 말, 단위는 십억 달러. */
export function secQuarterly(json: string): Observation[] {
  const facts = (JSON.parse(json).units?.USD ?? []) as Fact[];
  const latest = new Map<string, Fact>();
  for (const f of facts) {
    if (!/^10-[QK]/.test(f.form) || !f.start) continue;
    const k = `${f.start}|${f.end}`, old = latest.get(k);
    if (!old || f.filed > old.filed) latest.set(k, f);
  }
  const days = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000;
  const quarters = new Map<string, number>();
  const all = [...latest.values()];
  for (const f of all) {
    if (days(f.start, f.end) < 100) { quarters.set(f.end, f.val); continue; }
    const prev = all.find((g) => g.start === f.start && days(g.end, f.end) > 80 && days(g.end, f.end) < 100);
    if (prev && !quarters.has(f.end)) quarters.set(f.end, f.val - prev.val);
  }
  return tidy([...quarters].map(([date, v]) => ({ date, value: Number((v / 1e9).toFixed(3)) })), "SEC 설비투자");
}

/** 모든 회사의 값이 있는 분기만 더한다. */
export function sumCommon(series: Observation[][]): Observation[] {
  const maps = series.map((s) => new Map(s.map((o) => [o.date, o.value])));
  return tidy([...maps[0].keys()].filter((d) => maps.every((m) => m.has(d)))
    .map((date) => ({ date, value: Number(maps.reduce((a, m) => a + m.get(date)!, 0).toFixed(3)) })), "설비투자 합계");
}

export type Trade = {
  from: string; to: string;
  /** 백만 달러 */
  exports: Record<string, { value: number; yoy: number }>;
  imports: Record<string, { value: number; yoy: number }>;
};

/** 관세청 보도자료 HWPX(ZIP+XML)의 주요품목 표. 전년 대비 증감률의 △는 음수다. */
export function customsHwpx(file: Uint8Array, year: number): Trade {
  const files = unzipSync(file, { filter: (f) => /^Contents\/section\d+\.xml$/.test(f.name) });
  const xml = Object.values(files).map((b) => strFromU8(b)).join("");
  const rows = [...xml.matchAll(/<hp:tr>.*?<\/hp:tr>/gs)].map((tr) =>
    [...tr[0].matchAll(/<hp:tc .*?<\/hp:tc>/gs)].map((tc) =>
      [...tc[0].matchAll(/<hp:t>(.*?)<\/hp:t>/gs)].map((t) => t[1].replace(/<[^>]*>/g, "")).join("").replace(/\s/g, "")));
  const at = rows.findIndex((r) => r[0] === "주요품목" && r[1] === "금액");
  if (at < 0) throw new Error("관세청 보도자료에서 주요품목 표를 찾지 못했습니다.");
  const period = /수출\((\d{1,2})\.1\.~(?:\d{1,2}\.)?(\d{1,2})\.?\)/.exec(xml.replace(/<[^>]*>/g, "").replace(/\s/g, "").replace(/[∼～]/g, "~"));
  if (!period) throw new Error("관세청 보도자료에서 기간을 찾지 못했습니다.");
  const pct = (s: string) => num(s.replace("△", "-"));
  const out: Trade = { from: `${year}-${two(period[1])}-01`, to: `${year}-${two(period[1])}-${two(period[2])}`, exports: {}, imports: {} };
  for (const r of rows.slice(at + 1)) {
    if (r[0] === "주요국가") break;
    if (r.length < 6) continue;
    if (r[0]) out.exports[r[0]] = { value: num(r[1]), yoy: pct(r[2]) };
    if (r[3]) out.imports[r[3]] = { value: num(r[4]), yoy: pct(r[5]) };
  }
  return out;
}
