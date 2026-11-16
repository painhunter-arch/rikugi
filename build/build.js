#!/usr/bin/env node
/* src/ をひとつの JS にまとめ、JSX を変換して dist/rikugi.html を生成する
   使い方:  npm run build
   依存:    @babel/core @babel/preset-react react react-dom（npm install で入る）*/
const fs = require("fs");
const path = require("path");
const babel = require("@babel/core");

const ROOT = path.resolve(__dirname, "..");
const SRC = path.join(ROOT, "src");
const DIST = path.join(ROOT, "dist");
const read = (p) => fs.readFileSync(p, "utf8");

// 1) 追加過去問 src/data/exams/*.json → EXTRA_EXAMS
const examDir = path.join(SRC, "data", "exams");
const extra = [];
if (fs.existsSync(examDir)) {
  for (const f of fs.readdirSync(examDir).filter((x) => x.endsWith(".json")).sort()) {
    const arr = JSON.parse(read(path.join(examDir, f)));
    for (const e of arr) {
      for (const k of ["id", "sid", "year", "period", "no", "q", "ch", "a"]) {
        if (e[k] === undefined) throw new Error(`${f}: ${e.id || "?"} に ${k} がありません`);
      }
      if (!Array.isArray(e.ch) || e.a < 0 || e.a >= e.ch.length) throw new Error(`${f}: ${e.id} の正答インデックスが不正`);
      extra.push(e);
    }
  }
}
const extraJs = "const EXTRA_EXAMS = " + JSON.stringify(extra, null, 0) + ";\n";

// 2) データ → UI の順に結合（依存順）
const order = ["subjects.js", "figs.js", "drill.js", "patterns.js", "kakomon.js"];
let src = "";
for (const f of order) src += read(path.join(SRC, "data", f)) + "\n";
src = src.replace("const DRILL = Object.fromEntries", extraJs + "const DRILL = Object.fromEntries");
src += read(path.join(SRC, "app.jsx"));
src = src.replace("export default function App", "function App");

// 3) JSX → JS（classic runtime: React.createElement）
const out = babel.transformSync(src, {
  presets: [[require.resolve("@babel/preset-react"), { runtime: "classic", pragma: "React.createElement", pragmaFrag: "React.Fragment", development: false }]],
  compact: false, comments: false, filename: "app.jsx",
});
const app = out.code;

// 4) HTML に埋め込み
const shim = `window.storage={async get(k){const v=localStorage.getItem(k);return v===null?null:{key:k,value:v};},
async set(k,v){localStorage.setItem(k,typeof v==="string"?v:JSON.stringify(v));return{key:k,value:v};},
async delete(k){localStorage.removeItem(k);return{key:k,deleted:true};},
async list(p=""){const keys=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith(p))keys.push(k);}return{keys,prefix:p};}};`;

// React / ReactDOM を UMD でインライン化（CDN 不要・オフライン動作）
const umd = (pkg, file) => fs.readFileSync(path.join(__dirname, "..", "node_modules", pkg, "umd", file), "utf8").replace(/<\/script/gi, "<\\/script");
const reactUmd = umd("react", "react.production.min.js");
const reactDomUmd = umd("react-dom", "react-dom.production.min.js");
const html = `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#EEF3F9">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="一陸技">
<title>第一級陸上無線技術士 合格アプリ</title>
<style>
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;padding:0}
body{background:#EEF3F9;-webkit-text-size-adjust:100%;-webkit-tap-highlight-color:transparent;
font-family:-apple-system,BlinkMacSystemFont,"Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic",Meiryo,sans-serif}
#root{padding-bottom:env(safe-area-inset-bottom)}
button{font-family:inherit;-webkit-appearance:none;appearance:none;cursor:pointer}
img{max-width:100%;height:auto}
#boot{padding:48px 20px;text-align:center;color:#3B5B80;font-size:14px;line-height:2}
</style>
<script>
${reactUmd}
</script>
<script>
${reactDomUmd}
</script>
</head>
<body>
<div id="root"><div id="boot">読み込み中…</div></div>
<script>
${shim}
var {useState,useEffect,useMemo,useCallback,useRef,useReducer}=React;
${app}
try{ReactDOM.createRoot(document.getElementById("root")).render(React.createElement(App));}
catch(e){document.getElementById("root").innerHTML='<div id="boot">起動エラー<br><span style="font-size:12px">'+(e&&e.message)+'</span></div>';}
</script>
</body>
</html>
`;
fs.mkdirSync(DIST, { recursive: true });
fs.writeFileSync(path.join(DIST, "rikugi.html"), html);
console.log(`dist/rikugi.html  ${(Buffer.byteLength(html) / 1048576).toFixed(2)} MB  追加過去問 ${extra.length} 問`);
