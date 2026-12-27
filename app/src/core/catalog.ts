/** 지표·섹터·ETF 정의. 지표를 더할 때는 여기에 한 줄을 추가한다. */
export type Kind = "yoy" | "dev5y" | "level";
export type Frequency = "daily" | "weekly" | "ten-day" | "monthly" | "quarterly";
export type Grade = "A" | "B" | "C";
export type SectorId = "chip" | "energy" | "build";

export type IndicatorDef = {
  id: string;
  name: string;
  short: string;
  grade: Grade;
  /** 값이 오르면 섹터에 좋은지(+1) 나쁜지(-1) */
  direction: 1 | -1;
  kind: Kind;
  frequency: Frequency;
  read: string;
  /** level 지표를 보여줄 때 쓰는 단위와 소수 자릿수 */
  unit?: string;
  digits?: number;
  /** 기준일부터 발표까지 걸리는 대략의 날수. 지난주 상태를 다시 계산할 때만 쓴다. */
  lagDays: number;
  /** 값이 있으면 아직 연동하지 못한 지표다. */
  pending?: string;
  note?: string;
};

const MONTHLY_ORDERS = { frequency: "monthly", kind: "yoy", lagDays: 57 } as const;
const CUSTOMS = { frequency: "ten-day", kind: "yoy", lagDays: 1, note: "월초부터의 누적 금액이라 같은 구간(1~10일 또는 1~20일)끼리만 비교합니다. 조업일수 차이는 보정하지 않았습니다." } as const;

export const indicators: IndicatorDef[] = [
  { id: "us_yield_spread_10y3m", name: "미국 장단기 금리차 (10년-3개월)", short: "미국 장단기 금리차", grade: "A", direction: 1, kind: "level", unit: "%p", digits: 2, frequency: "daily", lagDays: 1, read: "마이너스로 내려가면 경기 둔화를 경고하는 신호로 읽습니다." },
  { id: "us_core_capex_orders", name: "미국 핵심 자본재 신규주문", short: "미국 핵심 자본재 주문", grade: "A", direction: 1, ...MONTHLY_ORDERS, read: "늘면 기업이 설비투자를 늘리고 있다는 뜻입니다." },
  { id: "kr_oecd_cli", name: "한국 경기선행지수 (OECD 기준)", short: "한국 선행지수", grade: "A", direction: 1, kind: "level", unit: "", digits: 2, frequency: "monthly", lagDays: 40, read: "수준보다 방향이 바뀌는 시점이 중요합니다. 장기 평균은 100입니다.", note: "국내에서 발표하는 선행지수 순환변동치와 다른 지표라 수치와 전환 시점이 다를 수 있습니다." },
  { id: "us_jobless_claims", name: "미국 신규 실업수당 청구", short: "미국 실업수당 청구", grade: "A", direction: -1, kind: "level", frequency: "weekly", lagDays: 5, read: "늘면 고용이 둔화한다는 뜻입니다.", pending: "미국 노동부 사이트가 자동 접속을 거부합니다." },
  { id: "us_hy_spread", name: "미국 하이일드 신용 스프레드", short: "하이일드 스프레드", grade: "B", direction: -1, kind: "level", frequency: "daily", lagDays: 1, read: "벌어지면 투자자가 위험을 피한다는 뜻입니다.", pending: "약관이 저장을 금지해 허락이 필요합니다." },
  { id: "vix", name: "VIX", short: "VIX", grade: "C", direction: -1, kind: "level", frequency: "daily", lagDays: 1, read: "급등하면 투자자가 위험을 피한다는 뜻입니다.", pending: "Cboe 약관이 동의 없는 저장을 금지합니다." },

  { id: "kr_chip_exports", name: "한국 반도체 수출 (10일 단위)", short: "한국 반도체 수출", grade: "B", direction: 1, ...CUSTOMS, read: "전년 대비 증가율이 빨라지면 업황에 우호적입니다." },
  { id: "kr_chip_equipment_imports", name: "한국 반도체 장비 수입 (10일 단위)", short: "반도체 장비 수입", grade: "B", direction: 1, ...CUSTOMS, read: "늘면 증설을 뜻합니다. 길게는 공급 과잉 위험도 커집니다." },
  { id: "kr_memory_by_country", name: "국가별 메모리 수출", short: "국가별 메모리 수출", grade: "B", direction: 1, kind: "yoy", frequency: "monthly", lagDays: 45, read: "어느 나라의 수요가 늘었는지 구분합니다.", pending: "관세청 API 키가 필요합니다." },
  { id: "us_bigtech_capex", name: "빅테크 4사 설비투자", short: "빅테크 설비투자", grade: "B", direction: 1, kind: "yoy", frequency: "quarterly", lagDays: 32, read: "늘면 AI 서버 수요가 커진다는 뜻입니다.", note: "마이크로소프트, 알파벳, 아마존, 메타의 공시를 합친 값입니다." },
  { id: "us_electronics_orders", name: "미국 컴퓨터·전자 신규주문", short: "컴퓨터·전자 주문", grade: "B", direction: 1, ...MONTHLY_ORDERS, read: "늘면 전자제품 수요에 우호적입니다.", note: "이 통계의 신규주문에는 반도체가 빠져 있습니다." },
  { id: "us_chip_production", name: "미국 반도체·전자부품 생산지수", short: "미국 반도체 생산", grade: "C", direction: 1, kind: "yoy", frequency: "monthly", lagDays: 46, read: "지금 업황을 확인하는 참고 지표입니다." },

  { id: "us_crude_stocks", name: "미국 원유 재고", short: "미국 원유 재고", grade: "B", direction: -1, kind: "dev5y", frequency: "weekly", lagDays: 6, read: "5년 평균보다 적으면 유가에 우호적입니다." },
  { id: "us_gas_storage", name: "미국 천연가스 저장량", short: "미국 천연가스 저장량", grade: "B", direction: -1, kind: "dev5y", frequency: "weekly", lagDays: 7, read: "5년 평균보다 적으면 가스 가격에 우호적입니다." },
  { id: "us_refinery_utilization", name: "미국 정유시설 가동률", short: "정유시설 가동률", grade: "C", direction: 1, kind: "level", unit: "%", digits: 1, frequency: "weekly", lagDays: 6, read: "높으면 원유 수요가 강하다는 뜻입니다." },
  { id: "kr_petroleum_exports", name: "한국 석유제품 수출 (10일 단위)", short: "한국 석유제품 수출", grade: "C", direction: 1, ...CUSTOMS, read: "국내 정유 업황을 봅니다. 금액이라 유가 영향이 섞입니다." },

  { id: "us_building_permits", name: "미국 주택 건축허가", short: "미국 건축허가", grade: "A", direction: 1, kind: "yoy", frequency: "monthly", lagDays: 48, read: "늘면 착공과 매출로 이어집니다." },
  { id: "us_mortgage_30y", name: "미국 30년 주택담보대출 금리", short: "미국 모기지 금리", grade: "B", direction: -1, kind: "level", frequency: "weekly", lagDays: 1, read: "내리면 주택 수요에 우호적입니다.", pending: "프레디맥 약관이 자동 수집을 금지합니다." },
  { id: "kr_construction_orders", name: "한국 건설수주", short: "한국 건설수주", grade: "A", direction: 1, kind: "yoy", frequency: "monthly", lagDays: 60, read: "늘면 1년 이상 뒤 매출로 이어질 것으로 봅니다.", pending: "KOSIS API 키가 필요합니다." },
  { id: "kr_unsold_homes", name: "한국 미분양 주택", short: "한국 미분양", grade: "B", direction: -1, kind: "yoy", frequency: "monthly", lagDays: 60, read: "늘면 건설사에 비우호적입니다.", pending: "자동으로 받을 경로를 아직 찾지 못했습니다." },

  { id: "kospi200_iv", name: "코스피200 옵션 내재변동성", short: "코스피200 내재변동성", grade: "C", direction: 1, kind: "level", frequency: "daily", lagDays: 1, read: "높으면 받는 프리미엄이 커지지만 급락 위험도 큽니다.", pending: "금융위원회 API 키가 필요합니다." },
  { id: "vxn", name: "나스닥100 변동성지수 (VXN)", short: "VXN", grade: "C", direction: 1, kind: "level", frequency: "daily", lagDays: 1, read: "높으면 받는 프리미엄이 커지지만 급락 위험도 큽니다.", pending: "Cboe 약관이 동의 없는 저장을 금지합니다." },
  { id: "realized_vol", name: "네 지수의 실현변동성", short: "실현변동성", grade: "C", direction: -1, kind: "level", frequency: "daily", lagDays: 1, read: "내재변동성보다 낮으면 옵션 매도에 유리합니다.", pending: "지수 시세를 받을 API 키가 필요합니다." },
  { id: "usd_krw", name: "원/달러 환율", short: "원/달러 환율", grade: "C", direction: 1, kind: "level", unit: "원", digits: 0, frequency: "daily", lagDays: 8, read: "내리면(원화 강세) 미국 상품의 원화 수익이 줄어듭니다.", note: "연준이 주 1회 발표해 약 1주 늦습니다." },
  { id: "kr_margin_balance", name: "투자자예탁금·신용융자 잔고", short: "예탁금·신용잔고", grade: "C", direction: -1, kind: "level", frequency: "daily", lagDays: 2, read: "신용이 빠르게 늘면 과열과 급락 위험이 커집니다.", pending: "자동으로 받을 경로를 아직 찾지 못했습니다." },
];

export const indicatorById = Object.fromEntries(indicators.map((i) => [i.id, i])) as Record<string, IndicatorDef>;

export const commonIds = ["us_yield_spread_10y3m", "us_core_capex_orders", "kr_oecd_cli", "us_jobless_claims", "us_hy_spread", "vix"];

export type SectorDef = { id: SectorId; name: string; indicatorIds: string[]; etfs: { name: string; market: "미국" | "국내" }[]; caution?: string };
export const sectors: SectorDef[] = [
  { id: "chip", name: "반도체·AI", indicatorIds: ["kr_chip_exports", "kr_chip_equipment_imports", "us_bigtech_capex", "us_electronics_orders", "kr_memory_by_country", "us_chip_production"],
    etfs: [{ name: "SMH", market: "미국" }, { name: "SOXX", market: "미국" }, { name: "KODEX 반도체", market: "국내" }] },
  { id: "energy", name: "에너지", indicatorIds: ["us_crude_stocks", "us_gas_storage", "us_refinery_utilization", "kr_petroleum_exports"],
    etfs: [{ name: "XLE", market: "미국" }, { name: "XOP", market: "미국" }, { name: "KODEX 에너지화학", market: "국내" }],
    caution: "점수에 들어가는 지표는 모두 미국 지표입니다. KODEX 에너지화학에는 화학이 섞여 있어 같은 신호로 읽으면 안 됩니다." },
  { id: "build", name: "건설", indicatorIds: ["us_building_permits", "kr_construction_orders", "kr_unsold_homes", "us_mortgage_30y"],
    etfs: [{ name: "ITB", market: "미국" }, { name: "XHB", market: "미국" }, { name: "KODEX 건설", market: "국내" }],
    caution: "국내 건설 지표가 아직 없습니다. 미국 건축허가로 KODEX 건설을 판단하지 마세요." },
];

export type CoveredCall = { code: string; name: string; index: string; listed: string; option: string; fee: string; compare: string; directionIds: string[]; usesChip: boolean; volatilityIds: string[]; fx: boolean; caution: string };
export const coveredCalls: CoveredCall[] = [
  { code: "498400", name: "KODEX 200타겟위클리커버드콜", index: "코스피200", listed: "2024-12-03", option: "연 15% 수준의 프리미엄을 목표로 주간 콜옵션 매도 비율을 조절", fee: "연 0.39%", compare: "KODEX 200", directionIds: ["kr_oecd_cli"], usesChip: true, volatilityIds: ["kospi200_iv", "realized_vol"], fx: false, caution: "삼성전자와 SK하이닉스 비중이 커서 반도체 업황의 영향을 많이 받습니다." },
  { code: "0284X0", name: "KODEX 코스닥150커버드콜액티브", index: "코스닥150", listed: "2026-12-22", option: "시장 상황에 따라 콜옵션 매도 비중을 조절", fee: "연 0.65%", compare: "KODEX 코스닥150", directionIds: ["kr_oecd_cli"], usesChip: false, volatilityIds: ["realized_vol"], fx: false, caution: "상장한 지 며칠밖에 되지 않았고, 코스닥150에 잘 맞는 선행지표는 아직 찾지 못했습니다." },
  { code: "494300", name: "KODEX 미국나스닥100데일리커버드콜OTM", index: "나스닥100", listed: "2024-10-22", option: "지수보다 약 1% 높은 하루 만기 콜옵션을 매일 매도", fee: "연 0.25%", compare: "KODEX 미국나스닥100", directionIds: ["us_yield_spread_10y3m", "us_core_capex_orders"], usesChip: true, volatilityIds: ["vxn", "realized_vol"], fx: true, caution: "환헤지를 하지 않아 지수가 올라도 환율 때문에 손실이 날 수 있습니다." },
  { code: "0005A0", name: "KODEX 미국S&P500데일리커버드콜OTM", index: "S&P500", listed: "2025-01-07", option: "지수보다 1% 높은 하루 만기 콜옵션을 매일 매도", fee: "연 0.25%", compare: "KODEX 미국S&P500", directionIds: ["us_yield_spread_10y3m", "us_core_capex_orders"], usesChip: false, volatilityIds: ["vix", "realized_vol"], fx: true, caution: "환헤지를 하지 않아 지수가 올라도 환율 때문에 손실이 날 수 있습니다." },
];

export const frequencyLabel: Record<Frequency, string> = { daily: "매일", weekly: "매주", "ten-day": "10일마다", monthly: "매월", quarterly: "분기" };
export const gradeLabel: Record<Grade, string> = {
  A: "공식 선행지수의 구성 항목이거나 선행성을 다룬 공식 연구가 있음",
  B: "업황 흐름상 매출보다 먼저 움직일 것으로 본 판단. 검증 전",
  C: "현재 상황을 보는 참고용. 섹터 점수에 넣지 않음",
};
