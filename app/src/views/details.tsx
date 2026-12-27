/** 지표 상세, 커버드콜 상세, 발표 일정, 설정. 세 화면 타입이 구조를 같이 쓴다. */
import { useState } from "react";
import { frequencyLabel, gradeLabel, indicators, sectors, type CoveredCall, type IndicatorDef, type SectorId } from "../core/catalog.ts";
import type { Snapshot } from "../core/compute.ts";
import { everyBusinessDay, unscheduled, upcoming } from "../core/releases.ts";
import { basis, changeSentence, factsOf, formatX, judgementLabel, longDate, periodLabel, shortHistory, shortHistoryNote } from "../core/words.ts";
import { indicatorHref, useInstall, type Settings, type ViewType } from "../store.ts";
import { before, canChart, Chart, indicatorById, JudgementTag, PeriodPicker, Row, Section, SECTOR_HREF, StateTag } from "../ui.tsx";

export function IndicatorView({ snap, def }: { snap: Snapshot; def: IndicatorDef }) {
  const [years, setYears] = useState(3);
  const data = snap.indicators[def.id], fact = { def, data };
  const next = upcoming(snap.asOf, 45).find((r) => r.ids.includes(def.id));
  const release = def.pending ? undefined : everyBusinessDay.includes(def.id) ? "미국 영업일마다" : next ? `${longDate(next.date)} ${next.time}${next.official ? "" : " (예상)"}` : "날짜 미확인";
  return (
    <main>
      <section className="verdict">
        <JudgementTag j={data.judgement} />
        <h1>{def.pending ? "아직 연동하지 못했어요" : formatX(def, data.now)}</h1>
        <p>{def.pending ?? [data.date && periodLabel(def, data.date), basis(def), before(fact)].filter(Boolean).join(" · ")}</p>
        {!def.pending && <p>{changeSentence(fact, "talk")}.</p>}
      </section>
      {canChart(data.series) && <section className="main-chart"><PeriodPicker years={years} onChange={setYears} /><Chart def={def} series={data.series} years={years} tone={data.judgement} height={220} /></section>}
      <Section title="읽는 법"><p>{def.read}</p>{def.note && <p>{def.note}</p>}{shortHistory(fact, snap.asOf) && <p>{shortHistoryNote}</p>}</Section>
      {data.recent.length > 0 && (
        <Section title="최근 발표값">
          <table><thead><tr><th>기준</th><th>{data.unit}</th>{data.recent[0].yoy !== undefined && <th>전년 대비</th>}</tr></thead>
            <tbody>{data.recent.map((o) => <tr key={o.date}><td>{periodLabel(def, o.date)}</td><td>{o.value.toLocaleString("ko-KR")}</td>{o.yoy !== undefined && <td>{formatX(def, o.yoy)}</td>}</tr>)}</tbody></table>
        </Section>
      )}
      <Section title="지표 정보">
        <Row label="선행성 등급" sub={gradeLabel[def.grade]}>{def.grade}</Row>
        <Row label="주기">{frequencyLabel[def.frequency]}</Row>
        {release && <Row label="다음 발표 (한국 시각)">{release}</Row>}
        {data.source && <Row label="출처"><a className="link" href={data.sourceUrl} target="_blank" rel="noreferrer">{data.source}</a></Row>}
      </Section>
    </main>
  );
}

export function CoveredCallView({ snap, etf }: { snap: Snapshot; etf: CoveredCall }) {
  return (
    <main>
      <section className="verdict"><span className="tag none">{etf.index} · {etf.code}</span><h1>{etf.name}</h1><p>커버드콜은 옵션을 팔아 프리미엄을 받는 대신 상승 수익 일부를 포기합니다. 그래서 우호·비우호 대신 시장 방향과 변동성을 따로 보여줍니다.</p></section>
      <Section title="시장 방향">
        {factsOf(snap, etf.directionIds).map((f) => <Row key={f.def.id} href={indicatorHref(f.def.id)} label={f.def.short} sub={changeSentence(f, "talk")}><JudgementTag j={f.data.judgement} /></Row>)}
        {etf.usesChip && <Row href={SECTOR_HREF("chip")} label="반도체·AI 섹터"><StateTag state={snap.sectors.chip.state} /></Row>}
      </Section>
      <Section title="변동성">{etf.volatilityIds.map((id) => <Row key={id} label={indicatorById[id].short} sub={indicatorById[id].pending}>{judgementLabel.pending}</Row>)}</Section>
      {etf.fx && <Section title="환율">{factsOf(snap, ["usd_krw"]).map((f) => <Row key={f.def.id} href={indicatorHref(f.def.id)} label={f.def.short} sub={changeSentence(f, "talk")}>{formatX(f.def, f.data.now)}</Row>)}</Section>}
      <Section title="시장 상황별 일반적인 특징">
        <Row label="횡보, 변동성 높음" sub="프리미엄이 커서 상대적으로 유리" /><Row label="횡보, 변동성 낮음" sub="프리미엄이 작아 이점이 줄어듦" />
        <Row label="급등" sub="상승 일부를 놓쳐 일반 지수 ETF보다 불리" /><Row label="급락" sub="프리미엄만큼만 덜 잃고 손실은 그대로 남음" />
      </Section>
      <Section title="상품 정보"><Row label="옵션 매도" sub={etf.option} /><Row label="비교할 ETF">{etf.compare}</Row><Row label="총보수">{etf.fee}</Row><Row label="상장일">{etf.listed.replaceAll("-", ".")}</Row><p className="fine">{etf.caution} 보수와 조건은 바뀔 수 있으니 운용사 자료에서 다시 확인하세요.</p></Section>
    </main>
  );
}

export function Calendar({ today }: { today: string }) {
  const list = upcoming(today), days = [...new Set(list.map((r) => r.date))];
  return (
    <main>
      <header className="page-head"><h1>발표 일정</h1><p>앞으로 2주, 한국 시각 기준</p></header>
      {days.map((d) => (
        <Section key={d} title={longDate(d)}>
          {list.filter((r) => r.date === d).map((r) => r.ids.map((id) => <Row key={id} href={indicatorHref(id)} label={indicatorById[id].short}>{r.time} {r.official ? "" : "예상"}</Row>))}
        </Section>
      ))}
      <Section title="날짜가 정해지지 않은 지표">
        {everyBusinessDay.map((id) => <Row key={id} href={indicatorHref(id)} label={indicatorById[id].short}>미국 영업일마다</Row>)}
        {unscheduled.map((id) => <Row key={id} href={indicatorHref(id)} label={indicatorById[id].short}>날짜 미확인</Row>)}
        <p className="fine">"예상"은 평소 발표 요일이나 날짜로 계산한 값이라 휴일에는 바뀔 수 있습니다. 표시가 없으면 기관이 공개한 일정입니다.</p>
      </Section>
    </main>
  );
}

const types: { id: ViewType; name: string; note: string }[] = [
  { id: "a", name: "한 줄 결론", note: "결론 문장부터 간단히" }, { id: "b", name: "지표 보드", note: "지표를 색 타일로 한눈에" }, { id: "c", name: "리서치 노트", note: "제목과 차트를 읽듯이" }];
const Thumb = ({ id }: { id: ViewType }) => (
  <svg aria-hidden="true" viewBox="0 0 64 84" className="thumb">
    {id === "a" && <><path fill="#fff" d="M0 0H64V84H0Z" /><path fill="#e6f2ec" d="M0 0H64V36H0Z" /><path fill="#16191d" d="M8 9H52V14H8ZM8 18H40V23H8Z" /><path fill="#08704d" d="M8 28H48V30H8Z" /><path fill="#59626e" d="M8 44H46V47H8Z" /><path fill="#c5cbd1" d="M8 54H52V57H8ZM8 64H42V67H8Z" /></>}
    {id === "b" && <><path fill="#151716" d="M0 0H64V84H0Z" /><rect x="7" y="7" width="50" height="21" rx="3" fill="#5fd0b4" /><rect x="7" y="31" width="23.5" height="21" rx="3" fill="#1f7f6a" /><rect x="33.5" y="31" width="23.5" height="21" rx="3" fill="#5a3018" /><rect x="7" y="55" width="23.5" height="22" rx="3" fill="#ffa066" /><rect x="33.5" y="55" width="23.5" height="22" rx="3" fill="#343937" /></>}
    {id === "c" && <><path fill="#fff" d="M0 0H64V84H0Z" /><path fill="#14161a" d="M8 8H56V9.5H8ZM8 16H54V21H8ZM8 25H38V30H8Z" /><path d="M9 62 L20 56 L30 57 L42 48 L54 39" fill="none" stroke="#0b5d63" strokeWidth="2" /><path fill="#d5d9dc" d="M8 72H56V73H8Z" /></>}
  </svg>
);
export function Setup({ snap, settings, update }: { snap: Snapshot; settings: Settings; update: (p: Partial<Settings>) => void }) {
  const install = useInstall();
  const toggle = (id: SectorId) => update({ favorites: settings.favorites.includes(id) ? settings.favorites.filter((f) => f !== id) : [...settings.favorites, id] });
  const live = indicators.filter((i) => !i.pending);
  return (
    <main>
      <header className="page-head"><h1>설정</h1></header>
      <section className="block"><h2>화면 타입</h2><p>고르면 앱 전체가 바로 바뀝니다.</p>
        <div className="types" role="radiogroup" aria-label="화면 타입">
          {types.map((t) => <label key={t.id}><input type="radio" name="type" id={`type-${t.id}`} checked={settings.type === t.id} onChange={() => update({ type: t.id })} /><Thumb id={t.id} /><span><b>{t.name}</b><small>{t.note}</small></span></label>)}
        </div>
      </section>
      <Section title="관심 섹터"><p>고른 섹터를 홈에서 먼저 보여줍니다.</p>
        {sectors.map((s) => <label key={s.id} className="row"><b>{s.name}</b><input type="checkbox" id={`fav-${s.id}`} checked={settings.favorites.includes(s.id)} onChange={() => toggle(s.id)} /></label>)}
      </Section>
      <Section title="알림"><p>상태가 바뀔 때 알려주는 기능은 아직 없습니다.</p></Section>
      <Section title="앱 설치">{install ? <button type="button" className="primary" onClick={install}>홈 화면에 설치</button> : <p>안드로이드는 크롬 메뉴의 "홈 화면에 추가", 아이폰은 사파리 공유 메뉴의 "홈 화면에 추가"를 누르세요. 이미 설치했다면 그대로 쓰시면 됩니다.</p>}</Section>
      <Section title="데이터 수집 상태"><p>25개 중 {live.filter((i) => snap.indicators[i.id].date).length}개를 받고 있습니다. 마지막 계산은 {new Date(snap.generatedAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "short" })}입니다.</p>
        {live.map((i) => <Row key={i.id} href={indicatorHref(i.id)} label={i.short}>{snap.indicators[i.id].date ? periodLabel(i, snap.indicators[i.id].date!) : "값 없음"}</Row>)}
        <details><summary>연동 전 지표 {indicators.length - live.length}개</summary>{indicators.filter((i) => i.pending).map((i) => <Row key={i.id} label={i.short} sub={i.pending} />)}</details>
      </Section>
      <Section title="판단 기준"><p>지표마다 최근 3개월 변화를 지난 5년의 평소 변동 폭과 비교합니다. 섹터 점수가 0.5 이상이면 우호, -0.5 이하이면 비우호입니다. 이 기준은 출발점으로 정한 값이며 주가 예측력은 검증하지 않았습니다.</p><p>이 앱은 매수나 매도를 추천하지 않습니다.</p></Section>
    </main>
  );
}
