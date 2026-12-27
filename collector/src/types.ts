/** date는 기준 기간의 마지막 날(일·주·10일·분기) 또는 그달 1일(월). yoy는 출처가 직접 발표한 전년 대비 증감률(%). */
export type Observation = { date: string; value: number; yoy?: number };
export type Fetcher = (url: string) => Promise<Uint8Array>;
export type Indicator = {
  id: string;
  name: string;
  source: string;
  sourceUrl: string;
  unit: string;
  frequency: "daily" | "weekly" | "ten-day" | "monthly" | "quarterly";
  /** 공개 앱에서 값을 보여줄 수 있는지에 대한 1차 판단 */
  publicUse: "ok" | "personal-only" | "check";
  /** 약관이 저장·자동 수집을 제한하면 이유를 적는다. 적힌 지표는 기본 수집에서 빠진다. */
  restricted?: string;
  collect: (get: Fetcher) => Promise<Observation[]>;
};
