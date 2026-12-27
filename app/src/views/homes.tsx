import { commonIds, coveredCalls, sectors, type SectorDef } from "../core/catalog.ts";
import type { Snapshot } from "../core/compute.ts";
import { upcoming } from "../core/releases.ts";
import { basis, byMovement, changeSentence, count, factsOf, formatX, fullSentence, groupedSentences, headline, judgementLabel, leadSector, longDate, sectorReason, shortDate, sinceLabel, type Fact, type Tone } from "../core/words.ts";
import { indicatorHref } from "../store.ts";
import { canChart, Chart, Icon, indicatorById, JudgementTag, Mark, Row, Section, SECTOR_HREF, Spark, StateTag, Track } from "../ui.tsx";

export type HomeProps = { snap: Snapshot; order: SectorDef[]; today: string };

const directionLine = (snap: Snapshot, ids: string[]) =>
  factsOf(snap, ids).map((f) => `${f.def.short} ${judgementLabel[f.data.judgement]}`).join(", ");
function CoveredCalls({ snap }: { snap: Snapshot }) {
  return (
    <Section title="지수 커버드콜 ETF">
      {coveredCalls.map((c) => <Row key={c.code} href={`#etf-${c.code}`} label={c.index} sub={directionLine(snap, c.directionIds)}><small>변동성 연동 전</small></Row>)}
    </Section>
  );
}
function Common({ snap, tone = "talk" }: { snap: Snapshot; tone?: Tone }) {
  return (
    <Section title="시장 전체">
      {factsOf(snap, commonIds).filter((f) => !f.def.pending).map((f) => <Row key={f.def.id} href={indicatorHref(f.def.id)} label={f.def.short} sub={changeSentence(f, tone)}><JudgementTag j={f.data.judgement} /></Row>)}
    </Section>
  );
}
function Next({ today, title }: { today: string; title: string }) {
  return (
    <Section title={title}>
      {upcoming(today).slice(0, 3).map((r) => <Row key={r.date + r.ids[0]} label={r.ids.map((id) => indicatorById[id].short).join(", ")}>{shortDate(r.date)}{r.official ? "" : " 예상"}</Row>)}
      <a className="more" href="#calendar">2주 일정 보기<Icon name="next" /></a>
    </Section>
  );
}

export function HomeA({ snap, order, today }: HomeProps) {
  return (
    <main>
      <section className="hero">
        <p>{longDate(today)}</p>
        <h1>{headline(snap)}</h1>
        <div className="tracks">
          {order.map((s) => <Track key={s.id} name={s.name} sector={snap.sectors[s.id]} />)}
          <div className="track legend" aria-hidden="true"><i /><div><span>비우호</span><span>중립</span><span>우호</span></div></div>
        </div>
      </section>
      <section className="block">
        {order.map((s) => (
          <a key={s.id} className="row big" href={SECTOR_HREF(s.id)}>
            <span className="row-main"><span className="row-title"><b>{s.name}</b><StateTag state={snap.sectors[s.id].state} /></span><small>{sectorReason(snap.sectors[s.id], factsOf(snap, s.indicatorIds), "talk")}</small></span><Icon name="next" />
          </a>
        ))}
      </section>
      <Common snap={snap} />
      <CoveredCalls snap={snap} />
      <Next today={today} title="곧 나올 지표" />
    </main>
  );
}

const heat = ({ data }: Fact) => {
  if (data.judgement === "pending" || data.judgement === "short" || data.judgement === "stale") return "empty";
  if (data.judgement !== "good" && data.judgement !== "bad") return "calm";
  const size = Math.abs(data.z!);
  return data.judgement + (size >= 1.5 ? 3 : size >= 1 ? 2 : 1);
};
export const Tile = ({ fact, wide }: { fact: Fact; wide: boolean }) => (
  <a className={`tile ${heat(fact)} ${wide ? "wide" : ""}`} href={indicatorHref(fact.def.id)}>
    <span>{fact.def.short}{basis(fact.def) && <small>{basis(fact.def)}</small>}</span>
    <span className="tile-value">{fact.data.judgement === "pending" ? <em>연동 전</em> : <b>{formatX(fact.def, fact.data.now)}</b>}
      {["good", "flat", "bad"].includes(fact.data.judgement) ? <Mark of={fact.data.judgement} /> : fact.data.judgement !== "pending" && <em>{judgementLabel[fact.data.judgement]}</em>}</span>
  </a>
);
export function HomeB({ snap, order, today }: HomeProps) {
  const group = (ids: string[]) => {
    const facts = factsOf(snap, ids);
    return <div className="tiles">{[...byMovement(facts), ...facts.filter((f) => !byMovement(facts).includes(f)).sort((a, b) => Number(!!a.def.pending) - Number(!!b.def.pending))].map((f, i, all) => <Tile key={f.def.id} fact={f} wide={i === 0 && all.length % 2 === 1} />)}</div>;
  };
  return (
    <main>
      <header className="board-head">
        <div><h1>지표 보드</h1><span>{shortDate(today)}</span></div>
        <div className="scale" aria-hidden="true">{["bad3", "bad2", "bad1", "calm", "good1", "good2", "good3"].map((c) => <i key={c} className={c} />)}</div>
        <div className="scale-label"><span>섹터에 불리</span><span>변화 작음</span><span>섹터에 유리</span></div>
      </header>
      {order.map((s) => (
        <section key={s.id} className="board">
          <a href={SECTOR_HREF(s.id)}><h2>{s.name}</h2><StateTag state={snap.sectors[s.id].state} /><span>{sinceLabel(snap.sectors[s.id])}</span><Icon name="next" /></a>
          {group(s.indicatorIds)}
        </section>
      ))}
      <section className="board"><div><h2>시장 전체</h2></div>{group(commonIds)}</section>
      <CoveredCalls snap={snap} />
      <Next today={today} title="곧 나올 지표" />
    </main>
  );
}

export function HomeC({ snap, order, today }: HomeProps) {
  const leadId = leadSector(snap);
  const lead = sectors.find((s) => s.id === leadId);
  const leadFacts = lead ? factsOf(snap, lead.indicatorIds) : [];
  const top = byMovement(leadFacts);
  return (
    <main>
      <header className="masthead"><b>주간 선행지표</b><span>{shortDate(today)}</span></header>
      {lead && (
        <article className="lead">
          <p className="kicker"><b>{lead.name}</b><StateTag state={snap.sectors[lead.id].state} /><span>{sinceLabel(snap.sectors[lead.id])}</span></p>
          <h1>{fullSentence(top[0], "note")}</h1>
          <p>{groupedSentences(top.slice(1), "note").join(" ")} 좋아진 지표는 {count(leadFacts, "good")}개, 나빠진 지표는 {count(leadFacts, "bad")}개다.</p>
          {canChart(top[0].data.series) && <Chart def={top[0].def} series={top[0].data.series} years={1} tone={top[0].data.judgement} />}
          <a className="more" href={SECTOR_HREF(lead.id)}>근거 지표 보기<Icon name="next" /></a>
        </article>
      )}
      {order.filter((s) => s.id !== leadId).map((s) => {
        const facts = factsOf(snap, s.indicatorIds), f = byMovement(facts)[0];
        return (
          <a key={s.id} className="story" href={SECTOR_HREF(s.id)}>
            <span className="kicker"><b>{s.name}</b><StateTag state={snap.sectors[s.id].state} /></span>
            <span className="story-body"><h2>{f ? fullSentence(f, "note") : sectorReason(snap.sectors[s.id], facts, "note")}</h2>{f && <Spark series={f.data.series} tone={f.data.judgement} />}</span>
            <small>{f && `${formatX(f.def, f.data.now)}, 3개월 전 ${formatX(f.def, f.data.before)}. `}{snap.sectors[s.id].state === "hold" && f && `${sectorReason(snap.sectors[s.id], facts, "note")}.`}</small>
          </a>
        );
      })}
      <Common snap={snap} tone="note" /><CoveredCalls snap={snap} /><Next today={today} title="다음 발표" />
    </main>
  );
}
