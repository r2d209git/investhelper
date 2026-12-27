import { test } from "node:test";
import assert from "node:assert/strict";
import { indicatorById, indicators, sectors, commonIds, coveredCalls, type IndicatorDef } from "../src/core/catalog.ts";
import { buildSnapshot, changes3m, read, sectorScore, transform, type Obs, type Reading } from "../src/core/compute.ts";
import { easternToKst, upcoming } from "../src/core/releases.ts";
import { changeSentence, headline, josa, type Fact } from "../src/core/words.ts";

const months = (n: number, f: (i: number) => number): Obs[] =>
  Array.from({ length: n }, (_, i) => ({ date: new Date(Date.UTC(2016, i, 1)).toISOString().slice(0, 10), value: f(i) }));
const weeks = (n: number, f: (i: number) => number): Obs[] =>
  Array.from({ length: n }, (_, i) => ({ date: new Date(Date.UTC(2015, 0, 2 + 7 * i)).toISOString().slice(0, 10), value: f(i) }));

test("전년 대비 증가율", () => {
  const p = transform({ kind: "yoy", frequency: "monthly" }, months(13, (i) => (i === 12 ? 110 : 100)));
  assert.equal(p.length, 1);
  assert.equal(p[0].date, "2017-01-01");
  assert.ok(Math.abs(p[0].x - 10) < 1e-9);
});

test("5년 평균 대비는 과거 5년이 모두 있어야 계산한다", () => {
  const p = transform({ kind: "dev5y", frequency: "weekly" }, weeks(53 * 6, () => 100).map((o) => (o.date > "2020-06" ? { ...o, value: 90 } : o)));
  assert.ok(p[0].date >= "2019-12-20" && p[0].date <= "2020-01-15");
  assert.ok(Math.abs(p.at(-1)!.x + 10) < 1e-9);
});

test("관세청 값은 최신 발표와 같은 구간끼리만 비교한다", () => {
  const p = transform({ kind: "yoy", frequency: "ten-day" }, [
    { date: "2026-11-10", value: 1, yoy: 1 }, { date: "2026-11-20", value: 2, yoy: 2 }, { date: "2026-12-10", value: 1, yoy: 3 }, { date: "2026-12-20", value: 2, yoy: 4 }]);
  assert.deepEqual(p.map((x) => x.x), [2, 4]);
});

test("3개월 변화: 월간은 3칸, 매일은 91일 전 이하의 마지막 값", () => {
  assert.deepEqual(changes3m("monthly", months(4, (i) => i).map((o) => ({ date: o.date, x: o.value }))).map((c) => c.delta), [3]);
  assert.deepEqual(changes3m("daily", [{ date: "2026-01-01", x: 1 }, { date: "2026-01-05", x: 2 }, { date: "2026-04-06", x: 5 }]).map((c) => c.delta), [3]);
});

test("방향이 -1인 지표는 줄어들 때 좋아짐이다", () => {
  const def = { ...indicatorById.us_crude_stocks, frequency: "monthly", kind: "level" } as IndicatorDef;
  const pts = months(40, (i) => (i === 39 ? -20 : i % 2)).map((o) => ({ date: o.date, x: o.value }));
  assert.equal(read(def, pts, "2019-04-20").judgement, "good");
  assert.equal(read({ ...def, direction: 1 }, pts, "2019-04-20").judgement, "bad");
  assert.equal(read(def, pts, "2020-04-20").judgement, "stale");
  assert.equal(read(def, pts.slice(-6), "2019-04-20").judgement, "short");
});

test("섹터 점수: 60% 미만이면 보류, z는 ±2로 자른다", () => {
  const r = (z: number): Reading => ({ judgement: z >= 0.5 ? "good" : "flat", z });
  assert.equal(sectorScore([{ grade: "B", reading: r(1) }, { grade: "B", reading: { judgement: "pending" } }]).state, "hold");
  assert.deepEqual(sectorScore([{ grade: "A", reading: r(9) }, { grade: "A", reading: r(0) }]), { state: "good", score: 1, coverage: 1 });
  assert.equal(sectorScore([{ grade: "C", reading: { judgement: "ref", z: 2 } }]).state, "hold");
});

test("목록의 지표 id가 모두 정의돼 있고 25개다", () => {
  assert.equal(indicators.length, 25);
  for (const id of [...commonIds, ...sectors.flatMap((s) => s.indicatorIds), ...coveredCalls.flatMap((c) => [...c.directionIds, ...c.volatilityIds])]) assert.ok(indicatorById[id], id);
});

test("데이터가 없어도 스냅샷을 만들고 모두 판단 보류로 둔다", () => {
  const s = buildSnapshot([], "2026-12-27", "");
  assert.ok(Object.values(s.sectors).every((x) => x.state === "hold"));
  assert.match(headline(s), /판단할 수 있는 섹터가 없어요/);
});

test("미국 동부 시각을 한국 시각으로 바꾼다", () => {
  assert.deepEqual(easternToKst("2027-01-20", "08:30"), { date: "2027-01-20", time: "22:30" });
  assert.deepEqual(easternToKst("2027-07-07", "10:30"), { date: "2027-07-07", time: "23:30" });
  assert.deepEqual(easternToKst("2026-12-30", "10:30"), { date: "2026-12-31", time: "00:30" });
});

test("2주 일정은 범위 안에서 시간순이다", () => {
  const r = upcoming("2026-12-27");
  assert.equal(r[0].ids[0], "usd_krw");
  assert.ok(r.every((x) => x.date >= "2026-12-27" && x.date <= "2027-01-10"));
  assert.ok(r.some((x) => x.official && x.date === "2027-01-08" && x.ids.includes("us_core_capex_orders")));
});

test("조사와 문장", () => {
  assert.equal(josa("건설", "은", "는"), "건설은");
  assert.equal(josa("반도체·AI", "이", "가"), "반도체·AI가");
  const f = (before: number, now: number): Fact => ({ def: indicatorById.us_building_permits, data: { judgement: "bad", before, now, series: [], recent: [] } });
  assert.equal(changeSentence(f(4, -14), "talk"), "증가에서 감소로 바뀌었어요");
  assert.equal(changeSentence(f(14, 4), "note"), "증가세가 느려졌다");
});
