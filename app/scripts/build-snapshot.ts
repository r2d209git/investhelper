import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { buildSnapshot, type Source } from "../src/core/compute.ts";

// 사용법: node scripts/build-snapshot.ts [수집 데이터 폴더]
const dir = process.argv[2] ?? "../collector/data";
const sources: Source[] = [];
for (const f of await readdir(dir)) {
  if (!f.endsWith(".json")) continue;
  const json = JSON.parse(await readFile(`${dir}/${f}`, "utf8"));
  if (Array.isArray(json.observations)) sources.push(json);
}
if (!sources.length) throw new Error(`${dir}에 수집된 지표가 없습니다.`);
const now = new Date();
const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(now);
const snapshot = buildSnapshot(sources, today, now.toISOString());
await mkdir("public/data", { recursive: true });
await writeFile("public/data/snapshot.json", JSON.stringify(snapshot));
for (const [id, s] of Object.entries(snapshot.sectors)) console.log(id, JSON.stringify(s));
for (const [id, r] of Object.entries(snapshot.indicators)) if (r.date) console.log(id, r.judgement, r.date, "3개월 전", r.before?.toFixed(2), "지금", r.now?.toFixed(2), "z", r.z?.toFixed(2), r.series.length);
