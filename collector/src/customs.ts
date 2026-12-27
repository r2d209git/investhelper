import { mkdir, readFile, writeFile } from "node:fs/promises";
import { text } from "./parsers.ts";
import { customsHwpx, type Trade } from "./parsers-more.ts";
import type { Fetcher } from "./types.ts";

const HOST = "https://www.korea.kr";
const CACHE = process.env.CUSTOMS_CACHE ?? "data/customs-releases.json";
const MONTHS_BACK = Number(process.env.CUSTOMS_MONTHS ?? 2);
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** 1~10일, 1~20일 실적이 나오는 기간(휴일로 밀리는 경우 포함). 매월 1일의 월간 잠정치에는 품목별 표가 없어 찾지 않는다. */
export function releaseWindows(today: Date, monthsBack: number): [string, string][] {
  const out: [string, string][] = [];
  for (let m = monthsBack; m >= 0; m--) for (const day of [11, 21]) {
    const from = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - m, day));
    if (from <= today) out.push([iso(from), iso(new Date(from.getTime() + 8 * 86_400_000))]);
  }
  return out;
}

export function findReleases(html: string): { id: string; year: number }[] {
  return [...html.matchAll(/newsId=(\d+)[^"]*"[^>]*>\s*<span class="text">\s*<strong>(.*?)<\/strong>/gs)].flatMap(([, id, raw]) => {
    const title = raw.replace(/<[^>]*>/g, "").replace(/\s+/g, " ");
    const y = /(\d{4})년 ?\d{1,2}월 ?1일 ?~.*수출입 ?현황 ?\[ ?잠정치 ?\]/.exec(title);
    return y ? [{ id, year: Number(y[1]) }] : [];
  });
}

/** 첨부 순서가 발표마다 달라서 파일 이름이 .hwpx인 링크를 고른다. */
export const hwpxId = (html: string) =>
  [...html.matchAll(/<a href="[^"]*download\.do\?fileId=(\d+)[^"]*">(.*?)<\/a>/gs)].find((m) => /\.hwpx\s*$/.test(m[2]))?.[1];

const load = async (): Promise<Record<string, Trade>> => {
  try { return JSON.parse(await readFile(CACHE, "utf8")); } catch { return {}; }
};

let running: Promise<Trade[]> | undefined;
/** 이미 받은 발표는 캐시에서 읽고 새 발표만 내려받는다. 서버 부담을 줄이려고 한 건씩 받는다. */
export const customsTrades = (get: Fetcher) => (running ??= collect(get));

async function collect(get: Fetcher): Promise<Trade[]> {
  const cache = await load();
  const done = new Set(Object.values(cache).map((t) => t.to));
  const errors: string[] = [];
  for (const [from, to] of releaseWindows(new Date(), MONTHS_BACK)) {
    const covers = iso(new Date(Date.parse(from) - 86_400_000)); // 11일 발표는 10일까지의 실적
    if (done.has(covers)) continue;
    try {
      const q = new URLSearchParams({ deptCode: "B00003", startDate: from, endDate: to, period: "direct", srchWord: "잠정치", pageIndex: "1" });
      const found = findReleases(text(await get(`${HOST}/briefing/pressReleaseList.do?${q}`)));
      if (!found.length && to < iso(new Date())) throw new Error("발표를 찾지 못했습니다.");
      for (const r of found) {
        if (cache[r.id]) continue;
        const page = text(await get(`${HOST}/briefing/pressReleaseView.do?newsId=${r.id}`));
        const file = hwpxId(page);
        if (!file) throw new Error(`HWPX 첨부 없음 (newsId=${r.id})`);
        cache[r.id] = customsHwpx(await get(`${HOST}/common/download.do?fileId=${file}&tblKey=GMN`), r.year);
        await mkdir(CACHE.replace(/[^/]*$/, "") || ".", { recursive: true });
        await writeFile(CACHE, JSON.stringify(cache));
      }
    } catch (e) { errors.push(`${from}: ${(e as Error).message}`); }
  }
  if (errors.length) console.error(`관세청 일부 실패: ${errors.join("; ")}`);
  const trades = Object.values(cache).sort((a, b) => a.to.localeCompare(b.to));
  if (!trades.length) throw new Error(`관세청 발표를 받지 못했습니다. ${errors.join("; ")}`);
  return trades;
}
