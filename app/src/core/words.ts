/** 숫자 표기와 문장 틀. 문장에는 계산된 사실만 넣고 매매 권유나 주가 예측은 넣지 않는다. */
import { indicatorById, sectors, type IndicatorDef, type SectorId } from "./catalog.ts";
import type { IndicatorData, Judgement, SectorData, Snapshot, State } from "./compute.ts";

/** 받침에 맞는 조사. 한글이 아닌 글자로 끝나면 영문·숫자를 읽을 때의 받침으로 판단한다. */
export function josa(word: string, withFinal: string, without: string): string {
  const last = word.replace(/\s*\(.*\)$/, "").at(-1) ?? "";
  const code = last.charCodeAt(0) - 0xac00;
  const final = code >= 0 && code < 11172 ? code % 28 > 0 : /[LMNR013678]/i.test(last);
  return word + (final ? withFinal : without);
}

const signed = (n: number, digits: number) => {
  const s = Math.abs(n).toFixed(digits);
  return Number(s) === 0 ? s : (n > 0 ? "+" : "-") + s;
};
export function formatX(d: IndicatorDef, x: number | undefined): string {
  if (x === undefined) return "없음";
  if (d.kind !== "level") return `${signed(x, 1)}%`;
  const digits = d.digits ?? 1;
  return x.toLocaleString("ko-KR", { minimumFractionDigits: digits, maximumFractionDigits: digits }) + (d.unit ?? "");
}
export const basis = (d: IndicatorDef) => ({ yoy: "전년 대비", dev5y: "5년 평균 대비", level: "" })[d.kind];
export const nameWithBasis = (d: IndicatorDef) => [d.short, basis(d)].filter(Boolean).join(", ");

export const stateLabel: Record<State, string> = { good: "우호", neutral: "중립", bad: "비우호", hold: "판단 보류" };
export const judgementLabel: Record<Judgement, string> = { good: "좋아짐", flat: "비슷함", bad: "나빠짐", ref: "참고용", short: "이력 부족", stale: "갱신 지연", pending: "연동 전" };

export const longDate = (d: string) => new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "long", timeZone: "UTC" }).format(new Date(d));
export const shortDate = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일`;
export const monthLabel = (d: string) => `${d.slice(2, 4)}년 ${Number(d.slice(5, 7))}월`;
/** 관측치의 기준 기간 */
export function periodLabel(d: IndicatorDef, date: string): string {
  if (d.frequency === "monthly") return monthLabel(date);
  if (d.frequency === "quarterly") return `${date.slice(2, 4)}년 ${Math.ceil(Number(date.slice(5, 7)) / 3)}분기`;
  if (d.frequency === "ten-day") return `${Number(date.slice(5, 7))}월 1~${Number(date.slice(8))}일`;
  return shortDate(date);
}

/** talk는 "~요", note는 "~다"로 끝난다. */
export type Tone = "talk" | "note";
export type Fact = { def: IndicatorDef; data: IndicatorData };
export const factsOf = (snap: Snapshot, ids: string[]): Fact[] => ids.map((id) => ({ def: indicatorById[id], data: snap.indicators[id] }));
export const judged = (facts: Fact[]) => facts.filter((f) => ["good", "flat", "bad"].includes(f.data.judgement));
/** 평소보다 크게 움직인 지표부터 */
export const byMovement = (facts: Fact[]) => [...judged(facts)].sort((a, b) => Math.abs(b.data.z!) - Math.abs(a.data.z!));
export const count = (facts: Fact[], j: Judgement) => facts.filter((f) => f.data.judgement === j).length;

const say = (tone: Tone, talk: string, note: string) => (tone === "talk" ? talk : note);

/** 지표 하나가 3개월 전과 비교해 어떻게 바뀌었는지 말한다. */
export function changeSentence({ def, data }: Fact, tone: Tone): string {
  if (data.judgement === "pending") return say(tone, "아직 연동하지 못했어요", "아직 연동하지 못했다");
  if (data.now === undefined) return say(tone, "아직 값이 없어요", "아직 값이 없다");
  if (data.before === undefined) return say(tone, "비교할 이력이 아직 짧아요", "비교할 이력이 아직 짧다");
  const { now, before } = data, up = now > before;
  if (formatX(def, now) === formatX(def, before)) return say(tone, "3개월 전과 같아요", "3개월 전과 같다");
  if (def.kind === "level") return up ? say(tone, "3개월 전보다 올랐어요", "3개월 전보다 올랐다") : say(tone, "3개월 전보다 내렸어요", "3개월 전보다 내렸다");
  if (def.kind === "dev5y") return `5년 평균보다 ${Math.abs(now).toFixed(1)}% ${now < 0 ? say(tone, "적어요", "적다") : say(tone, "많아요", "많다")}`;
  if (before >= 0 && now < 0) return say(tone, "증가에서 감소로 바뀌었어요", "증가에서 감소로 바뀌었다");
  if (before < 0 && now >= 0) return say(tone, "감소에서 증가로 바뀌었어요", "감소에서 증가로 바뀌었다");
  if (now < 0) return up ? say(tone, "감소 폭이 줄었어요", "감소 폭이 줄었다") : say(tone, "감소 폭이 커졌어요", "감소 폭이 커졌다");
  return up ? say(tone, "증가세가 빨라졌어요", "증가세가 빨라졌다") : say(tone, "증가세가 느려졌어요", "증가세가 느려졌다");
}
export const fullSentence = (f: Fact, tone: Tone) =>
  `${f.def.kind === "yoy" ? f.def.short : josa(f.def.short, "이", "가")} ${changeSentence(f, tone)}`;

/** 같은 변화를 겪은 지표를 한 문장으로 묶는다. */
export function groupedSentences(facts: Fact[], tone: Tone): string[] {
  const groups = new Map<string, string[]>();
  for (const f of facts) groups.set(changeSentence(f, tone), [...(groups.get(changeSentence(f, tone)) ?? []), f.def.short]);
  return [...groups].map(([sentence, names]) => `${josa(names.join(", "), "은", "는")} ${sentence}.`);
}

export function holdReason(facts: Fact[], tone: Tone): string {
  const scored = facts.filter((f) => f.def.grade !== "C");
  return `판단에 쓸 지표 ${scored.length}개 중 ${judged(scored).length}개만 확인${say(tone, "돼요", "된다")}`;
}
export const sectorReason = (s: SectorData, facts: Fact[], tone: Tone) =>
  s.state === "hold" ? holdReason(facts, tone) : fullSentence(byMovement(facts)[0], tone);

export function sinceLabel(s: SectorData): string {
  if (s.state === "hold") return "근거 부족";
  if (s.previous === "hold") return "이번 주부터 판단";
  if (s.previous !== s.state) return `지난주 ${stateLabel[s.previous]}`;
  return s.weeks > 52 ? "1년 넘게 유지" : `${s.weeks}주째`;
}

/** 이번 주에 상태가 바뀐 섹터, 중립이 아닌 섹터, 판단할 수 있는 섹터 순으로 고른다. */
export function leadSector(snap: Snapshot): SectorId | undefined {
  const known = sectors.filter((s) => snap.sectors[s.id].state !== "hold");
  return (known.find((s) => snap.sectors[s.id].previous !== snap.sectors[s.id].state) ?? known.find((s) => snap.sectors[s.id].state !== "neutral") ?? known[0])?.id;
}
export function headline(snap: Snapshot): string {
  const id = leadSector(snap);
  if (!id) return "아직 판단할 수 있는 섹터가 없어요";
  const s = snap.sectors[id], label = stateLabel[s.state];
  const known = sectors.filter((x) => snap.sectors[x.id].state !== "hold");
  const steady = known.every((x) => snap.sectors[x.id].state === s.state && snap.sectors[x.id].previous === s.state);
  if (known.length > 1 && steady) return `${josa(known.map((x) => x.name).join(", "), "은", "는")} 모두 ${josa(label, "이에요", "예요")}`;
  const name = sectors.find((x) => x.id === id)!.name;
  if (s.previous !== s.state && s.previous !== "hold") return `${josa(name, "이", "가")} 이번 주 ${josa(label, "으로", "로")} 바뀌었어요`;
  const since = s.weeks > 52 ? "1년 넘게 " : s.weeks > 1 ? `${s.weeks}주째 ` : "";
  return `${josa(name, "은", "는")} ${since}${josa(label, "이에요", "예요")}`;
}
export function detailHeadline(s: SectorData, facts: Fact[], tone: Tone): string {
  if (s.state === "hold") return say(tone, "아직 판단할 근거가 부족해요", "아직 판단할 근거가 부족하다");
  const n = judged(facts).length, good = count(facts, "good"), bad = count(facts, "bad");
  if (!good && !bad) return say(tone, "뚜렷하게 움직인 지표가 없어요", "뚜렷하게 움직인 지표가 없다");
  if (good === bad) return say(tone, "좋아진 지표와 나빠진 지표가 같아요", "좋아진 지표와 나빠진 지표가 맞섰다");
  return `지표 ${n}개 중 ${Math.max(good, bad)}개가 ${good > bad ? say(tone, "좋아지고 있어요", "좋아졌다") : say(tone, "나빠지고 있어요", "나빠졌다")}`;
}
export function detailBody(facts: Fact[]): string {
  const labels: [Judgement, string][] = [["good", "좋아진 지표"], ["flat", "비슷한 지표"], ["bad", "나빠진 지표"], ["short", "이력이 짧은 지표"], ["stale", "갱신이 늦은 지표"], ["pending", "연동 전 지표"], ["ref", "참고 지표"]];
  return labels.map(([j, label]) => [label, count(facts, j)] as const).filter(([, n]) => n).map(([l, n]) => `${l} ${n}개`).join(", ");
}

/** 평소 변동 폭을 재는 5년을 채우지 못한 지표 */
export const shortHistory = ({ data }: Fact, asOf: string) =>
  data.series.length > 0 && Date.parse(data.series[0][0]) > Date.parse(asOf) - 4.5 * 365 * 86_400_000;
export const shortHistoryNote = "이력이 5년보다 짧아 있는 기간만으로 평소 변동 폭을 쟀습니다.";
