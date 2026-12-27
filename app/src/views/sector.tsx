import { useState } from "react";
import { frequencyLabel, type SectorDef } from "../core/catalog.ts";
import type { Snapshot } from "../core/compute.ts";
import { basis, byMovement, changeSentence, count, detailBody, detailHeadline, factsOf, formatX, periodLabel, shortHistory, shortHistoryNote, sinceLabel, stateLabel, type Fact } from "../core/words.ts";
import { indicatorHref, type ViewType } from "../store.ts";
import { before, canChart, Chart, JudgementTag, Mark, PeriodPicker, Row, Section, Spark, StateTag } from "../ui.tsx";

type Props = { snap: Snapshot; sector: SectorDef };
/** 판단에 쓴 지표를 먼저, 연동 전 지표를 마지막에 둔다. */
const sorted = (snap: Snapshot, s: SectorDef) => {
  const all = factsOf(snap, s.indicatorIds), main = byMovement(all);
  return [...main, ...all.filter((f) => !main.includes(f)).sort((a, b) => Number(!!a.def.pending) - Number(!!b.def.pending))];
};
const holdNote = "제때 갱신된 지표가 전체 가중치의 60%에 못 미치면 판단하지 않습니다.";

function MainChart({ facts }: { facts: Fact[] }) {
  const [years, setYears] = useState(1);
  const f = facts.find((x) => canChart(x.data.series));
  if (!f) return null;
  return <section className="main-chart"><PeriodPicker years={years} onChange={setYears} /><Chart def={f.def} series={f.data.series} years={years} tone={f.data.judgement} /><p className="fine">ETF 시세는 아직 연동하지 않아 주가와 비교한 차트는 없습니다.</p></section>;
}
const ShortNote = ({ facts, asOf }: { facts: Fact[]; asOf: string }) => {
  const names = facts.filter((f) => f.def.grade !== "C" && shortHistory(f, asOf)).map((f) => f.def.short);
  return names.length > 0 && <p className="fine">{names.join(", ")}: {shortHistoryNote}</p>;
};
const Etfs = ({ sector }: { sector: SectorDef }) => (
  <Section title="관련 ETF">
    {sector.etfs.map((e) => <Row key={e.name} label={e.name}>{e.market}</Row>)}
    <p className="fine">{sector.caution} 지표가 ETF 주가를 앞서는지는 아직 검증하지 않았습니다. ETF의 현재 상장 여부도 확인 전입니다.</p>
  </Section>
);
const meta = (f: Fact) => [frequencyLabel[f.def.frequency], f.data.date && periodLabel(f.def, f.data.date), before(f)].filter(Boolean).join(" · ");

function SectorA({ snap, sector }: Props) {
  const facts = sorted(snap, sector), s = snap.sectors[sector.id];
  return (
    <main>
      <section className="verdict"><StateTag state={s.state}> · {sinceLabel(s)}</StateTag><h1>{detailHeadline(s, facts, "talk")}</h1><p>{detailBody(facts)}. {s.state === "hold" && holdNote}</p></section>
      <MainChart facts={facts} />
      <Section title="근거 지표">
        {facts.map((f) => (
          <a key={f.def.id} className="row evidence" href={indicatorHref(f.def.id)}>
            <b>{f.def.short}</b><strong>{f.def.pending ? "" : formatX(f.def, f.data.now)}</strong>
            <small>{f.def.pending ?? meta(f)}</small><JudgementTag j={f.data.judgement} />
          </a>
        ))}
        <ShortNote facts={facts} asOf={snap.asOf} />
      </Section>
      <Etfs sector={sector} />
    </main>
  );
}
function SectorB({ snap, sector }: Props) {
  const facts = sorted(snap, sector), s = snap.sectors[sector.id];
  return (
    <main className="stack">
      <section className={`state-tile ${s.state}`}><div>섹터 상태<h1>{stateLabel[s.state]}</h1></div><span>{sinceLabel(s)}</span></section>
      <div className="counts">{([["good", "좋아짐"], ["flat", "비슷함"], ["bad", "나빠짐"]] as const).map(([j, l]) => <div key={j}><b>{count(facts, j)}</b><span><Mark of={j} />{l}</span></div>)}</div>
      {s.state === "hold" && <p className="fine">{holdNote}</p>}
      <MainChart facts={facts} />
      <section className="block compare">
        <div className="compare-row head"><h2>근거 지표</h2><span>3개월 전</span><span>이번</span></div>
        {facts.map((f) => (
          <a key={f.def.id} className="compare-row" href={indicatorHref(f.def.id)}>
            <span>{f.def.short}<small>{[frequencyLabel[f.def.frequency], basis(f.def)].filter(Boolean).join(" · ")}</small></span>
            {f.def.pending ? <span className="span">연동 전</span> : <><span>{f.data.before === undefined ? "이력 부족" : formatX(f.def, f.data.before)}</span><b>{formatX(f.def, f.data.now)}<Mark of={f.data.judgement} /></b></>}
          </a>
        ))}
        <ShortNote facts={facts} asOf={snap.asOf} />
      </section>
      <Etfs sector={sector} />
    </main>
  );
}
function SectorC({ snap, sector }: Props) {
  const facts = sorted(snap, sector), s = snap.sectors[sector.id];
  return (
    <main>
      <article className="lead"><p className="kicker"><StateTag state={s.state} /><span>{sinceLabel(s)}</span></p><h1>{detailHeadline(s, facts, "note")}</h1><p>{detailBody(facts)}. {s.state === "hold" && holdNote}</p></article>
      <MainChart facts={facts} />
      <Section title="근거 지표">
        {facts.map((f) => (
          <a key={f.def.id} className="story" href={indicatorHref(f.def.id)}>
            <span className="story-body"><span><small>{f.def.short}{basis(f.def) && `, ${basis(f.def)}`}</small><h3>{changeSentence(f, "note")}</h3><small>{f.def.pending ?? <><JudgementTag j={f.data.judgement} /> {formatX(f.def, f.data.now)}{f.data.before !== undefined && `, ${before(f)}`}</>}</small></span><Spark series={f.data.series} tone={f.data.judgement} /></span>
          </a>
        ))}
        <ShortNote facts={facts} asOf={snap.asOf} />
      </Section>
      <Etfs sector={sector} />
    </main>
  );
}
export const Sector = ({ type, ...p }: Props & { type: ViewType }) => (type === "a" ? <SectorA {...p} /> : type === "b" ? <SectorB {...p} /> : <SectorC {...p} />);
