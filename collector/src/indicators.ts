import { cboeClose, censusSeries, eiaHistory, text, treasurySpread, type CensusKey } from "./parsers.ts";
import { fedG17, fedH10, oecdCsv, secQuarterly, sumCommon } from "./parsers-more.ts";
import { customsTrades } from "./customs.ts";
import type { Fetcher, Indicator } from "./types.ts";

const treasuryUrl = (y: number) =>
  `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${y}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${y}&_format=csv`;
const census = (program: string, key: CensusKey): Indicator["collect"] => async (get) =>
  censusSeries(await get(`https://www.census.gov/econ_getzippedfile/?programCode=${program}`), key);
/** 속보(M3ADV)는 확정 보고서(M3)보다 한 달 앞서 나온다. 같은 달은 확정 보고서 값을 쓴다. */
const orders = (category: string): Indicator["collect"] => async (get) => {
  const key = { category, dataType: "NO", geo: "US", adjusted: true };
  const full = await census("M3", key)(get);
  const last = full.at(-1)!.date;
  return [...full, ...(await census("M3ADV", key)(get)).filter((o) => o.date > last)];
};
const eia = (path: string, key: string): Indicator["collect"] => async (get) =>
  eiaHistory(await get(`https://www.eia.gov/dnav/${path}`), key);
const cboe = (symbol: string): Indicator["collect"] => async (get) =>
  cboeClose(text(await get(`https://cdn.cboe.com/api/global/us_indices/daily_prices/${symbol}_History.csv`)));

const CENSUS = { source: "미국 인구조사국", frequency: "monthly", publicUse: "ok" } as const;
const EIA = { source: "미국 에너지정보청(EIA)", frequency: "weekly", publicUse: "ok" } as const;
const CBOE = { source: "Cboe", sourceUrl: "https://www.cboe.com/tradable_products/vix/vix_historical_data/", unit: "지수", frequency: "daily", publicUse: "personal-only",
  restricted: "Cboe 약관이 사전 동의 없는 저장과 재배포를 금지" } as const;
const FED = { source: "미국 연방준비제도", publicUse: "ok" } as const;
const CUSTOMS = {
  source: "관세청 보도자료(정책브리핑, 공공누리 제1유형)", sourceUrl: "https://www.korea.kr/briefing/pressReleaseList.do",
  unit: "백만 달러(월초부터 누적)", frequency: "ten-day", publicUse: "ok",
} as const;
const trade = (side: "exports" | "imports", item: string): Indicator["collect"] => async (get) => {
  const obs = (await customsTrades(get)).flatMap((t) => (t[side][item] ? [{ date: t.to, ...t[side][item] }] : []));
  if (!obs.length) throw new Error(`관세청 보도자료에 ${item} 항목이 없습니다.`);
  return obs;
};
const CAPEX: [cik: string, tag: string][] = [
  ["0000789019", "PaymentsToAcquirePropertyPlantAndEquipment"], // MSFT
  ["0001652044", "PaymentsToAcquirePropertyPlantAndEquipment"], // GOOGL
  ["0001018724", "PaymentsToAcquireProductiveAssets"], // AMZN
  ["0001326801", "PaymentsToAcquirePropertyPlantAndEquipment"], // META
];
const capex = async (get: Fetcher) => sumCommon(await Promise.all(CAPEX.map(async ([cik, tag]) =>
  secQuarterly(text(await get(`https://data.sec.gov/api/xbrl/companyconcept/CIK${cik}/us-gaap/${tag}.json`))))));
const M3 = "https://www.census.gov/manufacturing/m3/";
const HOUSING = "https://www.census.gov/construction/nrc/";
const WPSR = "https://www.eia.gov/petroleum/supply/weekly/";

export const indicators: Indicator[] = [
  {
    id: "us_yield_spread_10y3m", name: "미국 장단기 금리차 (10년-3개월)", source: "미국 재무부",
    sourceUrl: "https://home.treasury.gov/policy-issues/financing-the-government/interest-rate-statistics",
    unit: "%p", frequency: "daily", publicUse: "ok",
    collect: async (get) => {
      const year = new Date().getUTCFullYear();
      const out = [];
      for (let y = year - 5; y <= year; y++) {
        try { out.push(...treasurySpread(text(await get(treasuryUrl(y))))); }
        catch (e) { if (y !== year || !out.length) throw e; } // 새해 첫 영업일 전에는 올해 파일이 비어 있다
      }
      return out;
    },
  },
  { id: "us_core_capex_orders", name: "미국 핵심 자본재 신규주문", ...CENSUS, sourceUrl: M3, unit: "백만 달러", collect: orders("NXA") },
  { id: "us_electronics_orders", name: "미국 컴퓨터·전자 신규주문", ...CENSUS, sourceUrl: M3, unit: "백만 달러", collect: orders("34S") },
  { id: "us_building_permits", name: "미국 주택 건축허가", ...CENSUS, sourceUrl: HOUSING, unit: "천 호(연율)", collect: census("RESCONST", { category: "APERMITS", dataType: "TOTAL", geo: "US", adjusted: true }) },
  { id: "us_crude_stocks", name: "미국 원유 재고", ...EIA, sourceUrl: WPSR, unit: "천 배럴", collect: eia("pet/hist_xls/WCESTUS1w.xls", "WCESTUS1") },
  { id: "us_refinery_utilization", name: "미국 정유시설 가동률", ...EIA, sourceUrl: WPSR, unit: "%", collect: eia("pet/hist_xls/WPULEUS3w.xls", "WPULEUS3") },
  { id: "us_gas_storage", name: "미국 천연가스 저장량", ...EIA, sourceUrl: "https://ir.eia.gov/ngs/ngs.html", unit: "Bcf", collect: eia("ng/hist_xls/NW2_EPG0_SWO_R48_BCFw.xls", "NW2_EPG0_SWO_R48_BCF") },
  { id: "kr_chip_exports", name: "한국 반도체 수출 (10일 단위)", ...CUSTOMS, collect: trade("exports", "반도체") },
  { id: "kr_chip_equipment_imports", name: "한국 반도체 장비 수입 (10일 단위)", ...CUSTOMS, collect: trade("imports", "반도체제조장비") },
  { id: "kr_petroleum_exports", name: "한국 석유제품 수출 (10일 단위)", ...CUSTOMS, collect: trade("exports", "석유제품") },
  {
    id: "kr_oecd_cli", name: "한국 OECD 경기선행지수", source: "OECD", sourceUrl: "https://data-explorer.oecd.org/",
    unit: "지수(장기평균 100)", frequency: "monthly", publicUse: "ok",
    collect: async (get) => oecdCsv(text(await get("https://sdmx.oecd.org/public/rest/data/OECD.SDD.STES,DSD_STES@DF_CLI,/KOR.M.LI...AA...H?startPeriod=2000-01&dimensionAtObservation=AllDimensions&format=csvfile"))),
  },
  { id: "us_bigtech_capex", name: "빅테크 4사 설비투자", source: "미국 증권거래위원회(SEC)", sourceUrl: "https://www.sec.gov/search-filings/edgar-application-programming-interfaces", unit: "십억 달러", frequency: "quarterly", publicUse: "ok", collect: capex },
  { id: "us_chip_production", name: "미국 반도체·전자부품 생산지수", ...FED, sourceUrl: "https://www.federalreserve.gov/releases/g17/", unit: "지수(2017=100)", frequency: "monthly", collect: async (get) => fedG17(text(await get("https://www.federalreserve.gov/releases/g17/Current/ipdisk/ip_sa.txt")), "G3344") },
  { id: "usd_krw", name: "원/달러 환율", ...FED, sourceUrl: "https://www.federalreserve.gov/releases/h10/", unit: "원", frequency: "daily", collect: async (get) => fedH10(text(await get("https://www.federalreserve.gov/releases/h10/hist/dat00_ko.htm"))) },
  { id: "vix", name: "VIX", ...CBOE, collect: cboe("VIX") },
  { id: "vxn", name: "나스닥100 변동성지수(VXN)", ...CBOE, collect: cboe("VXN") },
];
