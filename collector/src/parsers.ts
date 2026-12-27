import { unzipSync } from "fflate";
import * as XLSX from "xlsx";
import type { Observation } from "./types.ts";

export const text = (b: Uint8Array) => new TextDecoder().decode(b).replace(/^\uFEFF/, "");

export function parseCsv(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (input[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell.trim()); cell = ""; }
    else if (c === "\n") { row.push(cell.trim()); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows;
}

const usDate = (s: string) => {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  return m ? `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}` : undefined;
};
/** 빈 칸을 0으로 읽지 않는다. */
export const num = (s: string | undefined) => (s === undefined || s === "" ? NaN : Number(s.replace(/,/g, "")));

export const tidy = (obs: Observation[], what: string) => {
  const ok = obs.filter((o) => Number.isFinite(o.value)).sort((a, b) => a.date.localeCompare(b.date));
  if (!ok.length) throw new Error(`${what}: 값이 없습니다. 출처 형식이 바뀌었을 수 있습니다.`);
  return ok;
};
const column = (header: string[], name: string) => {
  const i = header.findIndex((h) => h.toLowerCase() === name.toLowerCase());
  if (i < 0) throw new Error(`열을 찾지 못했습니다: ${name}`);
  return i;
};

/** 미국 재무부 일별 금리 CSV에서 10년-3개월 차이(%p) */
export function treasurySpread(csv: string): Observation[] {
  const [h, ...rows] = parseCsv(csv);
  const d = column(h, "Date"), long = column(h, "10 Yr"), short = column(h, "3 Mo");
  return tidy(rows.flatMap((r) => {
    const date = usDate(r[d]);
    return date ? [{ date, value: Number((num(r[long]) - num(r[short])).toFixed(4)) }] : [];
  }), "재무부 금리");
}

/** Cboe 지수 CSV의 종가 */
export function cboeClose(csv: string): Observation[] {
  const [h, ...rows] = parseCsv(csv);
  const d = column(h, "DATE"), c = h.findIndex((x) => /^close$/i.test(x));
  const at = c >= 0 ? c : h.length - 1;
  return tidy(rows.flatMap((r) => {
    const date = usDate(r[d]);
    return date ? [{ date, value: num(r[at]) }] : [];
  }), "Cboe");
}

export type CensusKey = { category: string; dataType: string; geo: string; adjusted: boolean };

/** 센서스 경제지표 일괄 ZIP. 코드표(CATEGORIES 등)와 DATA가 한 CSV에 이어져 있다. */
export function censusSeries(zip: Uint8Array, key: CensusKey): Observation[] {
  const files = unzipSync(zip);
  const name = Object.keys(files).find((f) => /\.csv$/i.test(f));
  if (!name) throw new Error("센서스 ZIP에 CSV가 없습니다.");
  const sections = new Map<string, string[][]>();
  let current: string[][] | undefined;
  for (const r of parseCsv(text(files[name]))) {
    if (/^[A-Z][A-Z ]+$/.test(r[0]) && r.slice(1).every((x) => !x)) sections.set(r[0], (current = []));
    else if (r.some(Boolean)) current?.push(r);
  }
  const table = (s: string) => {
    const t = sections.get(s);
    if (!t?.length) throw new Error(`센서스 CSV에 ${s} 구역이 없습니다.`);
    return t;
  };
  const idx = (section: string, idName: string, codeName: string, code: string) => {
    const [h, ...rows] = table(section);
    const i = column(h, idName), c = column(h, codeName);
    const hit = rows.find((r) => r[c] === code);
    if (!hit) throw new Error(`센서스 ${section}에 ${code}가 없습니다.`);
    return hit[i];
  };
  const cat = idx("CATEGORIES", "cat_idx", "cat_code", key.category);
  const dt = idx("DATA TYPES", "dt_idx", "dt_code", key.dataType);
  const geo = idx("GEO LEVELS", "geo_idx", "geo_code", key.geo);
  const [ph, ...prow] = table("TIME PERIODS");
  const pi = column(ph, "per_idx"), pn = column(ph, "per_name");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const periods = new Map(prow.map((r) => {
    const m = /^([A-Z][a-z]{2})-?(\d{4})$/.exec(r[pn]);
    return [r[pi], m ? `${m[2]}-${String(months.indexOf(m[1]) + 1).padStart(2, "0")}-01` : ""];
  }));
  const [h, ...rows] = table("DATA");
  const c = ["per_idx", "cat_idx", "dt_idx", "geo_idx", "is_adj", "val"].map((n) => column(h, n));
  return tidy(rows.flatMap((r) => {
    const date = periods.get(r[c[0]]);
    return date && r[c[1]] === cat && r[c[2]] === dt && r[c[3]] === geo && r[c[4]] === (key.adjusted ? "1" : "0")
      ? [{ date, value: num(r[c[5]]) }] : [];
  }), `센서스 ${key.category}`);
}

/** EIA 이력 XLS: "Data 1" 시트, 날짜와 값 두 열. 파일 안의 Sourcekey로 다른 표를 받지 않았는지 확인한다. */
export function eiaHistory(xls: Uint8Array, seriesKey: string): Observation[] {
  const sheet = XLSX.read(xls, { type: "array" }).Sheets["Data 1"];
  if (!sheet) throw new Error('EIA 파일에 "Data 1" 시트가 없습니다.');
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true });
  const col = rows.find((r) => r[0] === "Sourcekey")?.indexOf(seriesKey) ?? -1;
  if (col < 1) throw new Error(`EIA 파일에 ${seriesKey}가 없습니다.`);
  return tidy(rows.flatMap((r) => {
    if (typeof r[0] !== "number" || typeof r[col] !== "number") return [];
    // 엑셀 날짜 일련번호: 25569 = 1970-01-01
    const date = new Date(Math.round(r[0] - 25569) * 86_400_000).toISOString().slice(0, 10);
    return [{ date, value: r[col] as number }];
  }), `EIA ${seriesKey}`);
}
