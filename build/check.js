#!/usr/bin/env node
/* データの整合性チェック：ID重複・正答インデックス・図の未添付・準備中の数 */
const fs = require("fs"), path = require("path");
const SRC = path.join(__dirname, "..", "src", "data");
const read = (f) => fs.readFileSync(path.join(SRC, f), "utf8");
const drill = read("drill.js"), figs = read("figs.js");
const ids = [...drill.matchAll(/id: "(D-\w+-\d+)"/g)].map((m) => m[1]);
const dup = ids.filter((x, i) => ids.indexOf(x) !== i);
const figIds = new Set([...figs.matchAll(/"(D-\w+-\d+)": (?:imgFig|svgWrap)/g)].map((m) => m[1]));
let bad = [], noFig = [], ready = 0, prep = 0;
for (const m of drill.matchAll(/\{ id: "(D-\w+-\d+)"[\s\S]*?q: "([^"]*)"[\s\S]*?ch: \[([\s\S]*?)\], a: (\d+),/g)) {
  const [, id, q, chs, a] = m;
  const n = (chs.match(/"/g) || []).length / 2;
  if (+a >= n) bad.push(id);
  if (/^（準備中/.test(q)) prep++; else ready++;
  if (/図(?!る|り)/.test(q) && !figIds.has(id) && !/^（準備中/.test(q)) noFig.push(id);
}
console.log(`ドリル 完成 ${ready} / 準備中 ${prep}  図 ${figIds.size} 点`);
console.log(`ID重複: ${dup.length ? dup.join(",") : "なし"}`);
console.log(`正答異常: ${bad.length ? bad.join(",") : "なし"}`);
console.log(`図の未添付: ${noFig.length ? noFig.join(",") : "なし"}`);
process.exit(dup.length || bad.length ? 1 : 0);
