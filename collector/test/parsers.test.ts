// 여기 값은 형식 확인용으로 만든 가짜 값이며 실제 통계가 아니다.
import test from "node:test";
import assert from "node:assert/strict";
import { strToU8, zipSync } from "fflate";
import * as XLSX from "xlsx";
import { cboeClose, censusSeries, eiaHistory, treasurySpread } from "../src/parsers.ts";
import { collectAll, httpGet } from "../src/collect.ts";
import type { Indicator } from "../src/types.ts";

test("재무부: 차이 계산, 날짜순, 빈 칸 제외", () => {
  assert.deepEqual(treasurySpread('Date,"3 Mo","10 Yr"\n01/03/2025,4.00,4.50\n01/02/2025,4.10,4.00\n01/01/2025,,4.00\n'),
    [{ date: "2025-01-02", value: -0.1 }, { date: "2025-01-03", value: 0.5 }]);
});
test("Cboe: 종가", () => {
  assert.deepEqual(cboeClose("DATE,OPEN,HIGH,LOW,CLOSE\r\n01/02/2025,1,3,1,2\r\n"), [{ date: "2025-01-02", value: 2 }]);
});
test("센서스: 계절조정 값만 고른다", () => {
  const csv = `CATEGORIES\ncat_idx,cat_code,cat_desc,cat_indent\n1,AAA,"A, all",0\n2,BBB,B,0\n\nDATA TYPES\ndt_idx,dt_code,dt_desc,dt_unit\n1,NO,New Orders,MLN$\n\nGEO LEVELS\ngeo_idx,geo_code,geo_desc\n1,US,United States\n\nTIME PERIODS\nper_idx,per_name\n1,Jan-2025\n2,Feb-2025\n\nDATA\nper_idx,cat_idx,dt_idx,et_idx,geo_idx,is_adj,val\n1,1,1,0,1,1,10\n1,1,1,0,1,0,99\n2,1,1,0,1,1,11\n2,2,1,0,1,1,50\n`;
  const zip = zipSync({ "X-mf.csv": strToU8(csv) });
  const key = { category: "AAA", dataType: "NO", geo: "US", adjusted: true };
  assert.deepEqual(censusSeries(zip, key), [{ date: "2025-01-01", value: 10 }, { date: "2025-02-01", value: 11 }]);
  assert.throws(() => censusSeries(zip, { ...key, category: "ZZZ" }), /ZZZ/);
});
test("EIA: 시리즈 코드가 다르면 실패", () => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Back"], ["Sourcekey", "KEY1"], ["Date", "x"], [45660, 100]]), "Data 1");
  const xls = new Uint8Array(XLSX.write(wb, { type: "array", bookType: "biff8" }));
  assert.deepEqual(eiaHistory(xls, "KEY1"), [{ date: "2025-01-03", value: 100 }]);
  assert.throws(() => eiaHistory(xls, "KEY2"), /KEY2/);
});
test("한 지표가 실패해도 나머지는 수집하고, 같은 주소는 한 번만 받는다", async () => {
  let calls = 0;
  const get = async () => { calls++; return new Uint8Array(); };
  const mk = (id: string, bad = false) => ({ id, collect: async (g: typeof get) => { await (g as any)("u"); if (bad) throw new Error("x"); return [{ date: "2025-01-01", value: 1 }]; } }) as unknown as Indicator;
  const r = await collectAll([mk("a", true), mk("b")], get);
  assert.deepEqual(r.map((x) => x.ok), [false, true]);
  assert.equal(calls, 1);
});
import { customsHwpx, fedG17, fedH10, oecdCsv, secQuarterly, sumCommon } from "../src/parsers-more.ts";
import { findReleases, hwpxId, releaseWindows } from "../src/customs.ts";

test("관세청 HWPX: 기간, 금액, △ 음수", () => {
  const row = (...c: string[]) => `<hp:tr>${c.map((x) => `<hp:tc a="1"><hp:t>${x}</hp:t></hp:tc>`).join("")}</hp:tr>`;
  const xml = `<hp:t>수출(3.1.∼10.)수입(3.1.∼10.)</hp:t>` + row("주요품목", "금액", "증감률", "주요품목", "금액", "증감률") +
    row("반 도 체", "1,234", "△5.5", "원유", "10", "2.0") + row("주요국가", "금액", "증감률", "주요국가", "금액", "증감률") + row("중국", "9", "9", "중국", "9", "9");
  const t = customsHwpx(zipSync({ "Contents/section0.xml": strToU8(xml) }), 2025);
  assert.deepEqual([t.from, t.to], ["2025-03-01", "2025-03-10"]);
  assert.deepEqual(t.exports, { 반도체: { value: 1234, yoy: -5.5 } });
});
test("관세청: 확정치는 빼고 잠정치만 찾는다", () => {
  const li = (id: number, t: string) => `<a href="/x?newsId=${id}&a=1">\n<span class="text">\n<strong>${t}</strong>`;
  assert.deepEqual(findReleases(li(1, '2025년 3월 1일 ~ 3월 10일 <span class="h">수출입</span> 현황 [잠정치]') + li(2, "2025년 2월 월간 수출입 현황 [확정치]")), [{ id: "1", year: 2025 }]);
  assert.deepEqual(releaseWindows(new Date("2025-01-12T00:00:00Z"), 0), [["2025-01-11", "2025-01-19"]]);
});
test("SEC: 누적액에서 분기 값을 구하고 모든 회사가 있는 분기만 더한다", () => {
  const f = (start: string, end: string, val: number) => ({ start, end, val: val * 1e9, form: "10-Q", filed: "2025-08-01" });
  const q = secQuarterly(JSON.stringify({ units: { USD: [f("2025-01-01", "2025-03-31", 1), f("2025-01-01", "2025-06-30", 3)] } }));
  assert.deepEqual(q, [{ date: "2025-03-31", value: 1 }, { date: "2025-06-30", value: 2 }]);
  assert.deepEqual(sumCommon([q, [q[1]]]), [{ date: "2025-06-30", value: 4 }]);
});
test("연준 G.17·H.10, OECD", () => {
  assert.deepEqual(fedG17('"A: 설명"\n"A"  2025  1.5 2.5\n"AB" 2025 9\n', "A"), [{ date: "2025-01-01", value: 1.5 }, { date: "2025-02-01", value: 2.5 }]);
  assert.deepEqual(fedH10('<th id="r"> 4-JAN-00 </th>\n<td>  1122.5 </td><th>5-JAN-00</th><td>ND</td>'), [{ date: "2000-01-04", value: 1122.5 }]);
  assert.throws(() => oecdCsv("TIME_PERIOD,OBS_VALUE\n2025-01,1\n2025-01,2\n"), /여러 계열/);
});
test("관세청: PDF가 먼저 있어도 HWPX를 고른다", () => {
  const a = (id: number, n: string) => `<a href="/common/download.do?fileId=${id}&amp;tblKey=GMN">\n<img alt="x">${n}\n</a>`;
  assert.equal(hwpxId(a(1, "a.pdf") + a(2, "a.hwpx")), "2");
});
test("요청에 Accept-Language를 명시한다 (OECD는 기본값 *에 500을 돌려준다)", async (t) => {
  let headers = new Headers();
  t.mock.method(globalThis, "fetch", async (_: string, init: RequestInit) => { headers = new Headers(init.headers); return new Response("ok"); });
  await httpGet("https://example.com/");
  assert.equal(headers.get("accept-language"), "en");
});
