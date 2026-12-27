/** 앞으로 나올 지표. 기관이 공개한 날짜는 "공식", 요일 규칙으로 계산한 날짜는 "예상"으로 구분한다. */
import { officialDates } from "./release-dates.ts";

export type Release = { date: string; time: string; ids: string[]; official: boolean };
const DAY = 86_400_000;

/** 미국 동부 시각을 한국 날짜와 시각으로 바꾼다. */
export function easternToKst(date: string, time: string): { date: string; time: string } {
  const guess = Date.parse(`${date}T${time}:00-05:00`);
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "2-digit", hourCycle: "h23" }).format(guess));
  const at = guess - (hour - Number(time.slice(0, 2))) * 3_600_000; // 서머타임이면 한 시간 당긴다
  const [d, t] = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul", dateStyle: "short", timeStyle: "short" }).format(at).split(" ");
  return { date: d, time: t };
}

/** 발표일을 날짜로 알 수 없는 지표 */
export const unscheduled = ["kr_oecd_cli", "us_bigtech_capex"];
export const everyBusinessDay = ["us_yield_spread_10y3m"];

export function upcoming(today: string, days = 14): Release[] {
  const start = Date.parse(today), out: Release[] = [];
  const us = (date: string, time: string, ids: string[], official: boolean) => out.push({ ...easternToKst(date, time), ids, official });
  for (let t = start - DAY; t <= start + days * DAY; t += DAY) {
    const date = new Date(t).toISOString().slice(0, 10), weekday = new Date(t).getUTCDay(), day = Number(date.slice(8));
    if (weekday === 1) us(date, "16:15", ["usd_krw"], false);
    if (weekday === 3) us(date, "10:30", ["us_crude_stocks", "us_refinery_utilization"], false);
    if (weekday === 4) us(date, "10:30", ["us_gas_storage"], false);
    if (day === 11 || day === 21) out.push({ date, time: "09:00", ids: ["kr_chip_exports", "kr_chip_equipment_imports", "kr_petroleum_exports"], official: false });
  }
  for (const d of officialDates.permits) us(d, "08:30", ["us_building_permits"], true);
  for (const d of officialDates.m3adv) us(d, "08:30", ["us_core_capex_orders", "us_electronics_orders"], true);
  for (const d of officialDates.m3) us(d, "10:00", ["us_core_capex_orders", "us_electronics_orders"], true);
  for (const d of officialDates.g17) us(d, "09:15", ["us_chip_production"], true);
  const end = new Date(start + days * DAY).toISOString().slice(0, 10);
  return out.filter((r) => r.date >= today && r.date <= end).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}
