import { readFile, writeFile } from "node:fs/promises";

// preview 빌드에 스냅샷을 넣어 파일 하나로 열리게 한다.
const file = "dist-preview/index.html";
const json = (await readFile("public/data/snapshot.json", "utf8")).replaceAll("<", "\\u003c");
const html = (await readFile(file, "utf8")).replace(/<link rel="(icon|apple-touch-icon)"[^>]*>\n?/g, "");
await writeFile(file, html.replace('<div id="root"></div>', () => `<div id="root"></div>\n<script type="application/json" id="snapshot">${json}</script>`));
