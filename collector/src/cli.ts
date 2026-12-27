import { mkdir, readFile, writeFile } from "node:fs/promises";
import { collectAll } from "./collect.ts";
import { indicators } from "./indicators.ts";

// 사용법: node src/cli.ts [출력 폴더] [지표 id 앞부분]   예) node src/cli.ts data us_
const outDir = process.argv[2] ?? "data";
const prefix = process.argv[3] ?? "";
const fetchedAt = new Date().toISOString();

/** 값이나 설명이 바뀐 때만 파일을 고친다. 관측값을 한 줄씩 적어 git 이력에서 수정된 값을 알아볼 수 있게 한다. */
async function save(path: string, meta: object, observations: object[]) {
  const same = (o: object) => JSON.stringify({ ...o, fetchedAt: "" });
  const next = { ...meta, fetchedAt, observations };
  try { if (same(JSON.parse(await readFile(path, "utf8"))) === same(next)) return; } catch { /* 처음 만드는 파일 */ }
  const head = JSON.stringify({ ...meta, fetchedAt }).slice(0, -1);
  await writeFile(path, `${head},"observations":[\n${observations.map((o) => JSON.stringify(o)).join(",\n")}\n]}\n`);
}

const results = await collectAll(indicators.filter((i) => !i.restricted && i.id.startsWith(prefix)));
await mkdir(outDir, { recursive: true });
for (const r of results) {
  const { collect: _, ...meta } = indicators.find((i) => i.id === r.id)!;
  if (r.ok) {
    await save(`${outDir}/${r.id}.json`, meta, r.observations);
    const last = r.observations.at(-1)!;
    console.log(`OK   ${r.id} ${r.observations.length}건 ${r.observations[0].date}~${last.date} 최신 ${last.value} ${meta.unit}`);
  } else console.log(`FAIL ${r.id} ${r.error}`);
}
await writeFile(`${outDir}/status${prefix && "-" + prefix}.json`, JSON.stringify({ fetchedAt, results: results.map((r) => r.ok ? { id: r.id, ok: true, latest: r.observations.at(-1) } : r) }, null, 2));
if (results.some((r) => !r.ok)) process.exitCode = 1;
