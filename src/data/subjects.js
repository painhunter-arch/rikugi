/* 基礎定数（色・フォント・URL・図ヘルパー）＋科目定義 */

const C = {
  paper: "#EEF3F9", ink: "#0D2340", ink2: "#3B5B80", line: "#BFD2E6",
  amber: "#1B5FA8", teal: "#0A4C8C", ok: "#1F6FB2", ng: "#C0392B", card: "#FFFFFF",
};
const F = {
  disp: "'MS PGothic','MS Pゴシック','Hiragino Sans','Noto Sans JP',sans-serif",
  body: "'MS PGothic','MS Pゴシック','Hiragino Sans','Noto Sans JP',sans-serif",
  mono: "'MS Gothic','MS ゴシック','SFMono-Regular',Menlo,Consolas,monospace",
};

const YT = "https://youtube.com/playlist?list=PLsQhjbMsA2x6q662O9fOrZEocv6cnRJSO";
const NICHIMU = "https://www.nichimu.or.jp/kshiken/siken/index.html";
const EGOV = "https://laws.e-gov.go.jp/law/325AC0000000131";

const imgFig = (b64, fmt = "png", maxW = 380) => (
  <img src={`data:image/${fmt};base64,${b64}`} alt="図"
    style={{ width: "100%", maxWidth: maxW, height: "auto", display: "block", margin: "12px auto",
             border: `1px solid ${C.line}`, borderRadius: 4, background: "#fff", padding: 6 }} />
);
const svgWrap = (children, vb = "0 0 300 120") => (
  <svg viewBox={vb} style={{ width: "100%", maxWidth: 330, height: "auto", display: "block", margin: "12px auto" }}>
    {children}
  </svg>
);
const S = { stroke: C.ink, strokeWidth: 1.4, fill: "none" };
const T = { fontSize: 11, fill: C.ink, fontFamily: F.mono };

const REVIEW_GAP = [0, 1, 3, 7, 16, 35];   // 連続正解数 → 何日後に再出題するか
const DAY = 86400000;

/* 取組カウント：問題ごとに「何回解いたか／正解数／最終日時」を記録する
   progress["seen:<qid>"] = { n, ok, last } */

/* 計算問題の判定：単位付き数値を含む設問、又は q.calc===true */
const CALC_RE = /(値として|最も近いもの|求めよ|いくらか|計算せよ|おおよそ)/;
const NUM_RE = /[0-9０-９][0-9０-９,.]*\s*\[?(V|A|Ω|W|Hz|kHz|MHz|GHz|dB|dBm|dBi|m|km|cm|mm|μ|F|H|s|秒)\]?/;
const isCalc = (q) => q.calc === true || (q.calc !== false && CALC_RE.test(q.q || "") && NUM_RE.test(q.q || ""));

const SUBJECTS = [
  { id: "kiso", name: "無線工学の基礎", short: "基礎",
    format: "A20問(5肢)＋B5問／125点満点・75点合格",
    areas: ["電気物理", "電気回路", "半導体・電子管", "電子回路", "電気磁気測定"],
    mix: [{ a: "電気物理", n: 5 }, { a: "電気回路", n: 4 }, { a: "半導体・電子管", n: 2 }, { a: "電子回路", n: 5 }, { a: "電気磁気測定", n: 3 }] },
  { id: "koA", name: "無線工学A", short: "工学A",
    format: "A20問(5肢)＋B5問／125点満点・75点合格",
    areas: ["変復調", "送信機", "受信機", "デジタル伝送", "電源", "測定"],
    mix: [{ a: "変復調", n: 5 }, { a: "送信機", n: 3 }, { a: "受信機", n: 5 }, { a: "デジタル伝送", n: 5 }, { a: "電源", n: 2 }, { a: "測定", n: 5 }] },
  { id: "koB", name: "無線工学B", short: "工学B",
    format: "A20問(5肢)＋B5問／125点満点・75点合格",
    areas: ["アンテナ理論", "各種アンテナ", "給電線・整合", "電波伝搬", "アンテナ測定"],
    mix: [{ a: "アンテナ理論", n: 5 }, { a: "各種アンテナ", n: 6 }, { a: "給電線・整合", n: 4 }, { a: "電波伝搬", n: 6 }, { a: "アンテナ測定", n: 4 }] },
  { id: "hoki", name: "法規", short: "法規",
    format: "A15問(4肢)＋B5問／100点満点・60点合格",
    areas: ["目的・定義", "免許", "無線設備", "無線従事者", "運用", "監督"],
    mix: [{ a: "目的・定義", n: 2 }, { a: "免許", n: 3 }, { a: "無線設備", n: 4 }, { a: "無線従事者", n: 2 }, { a: "運用", n: 5 }, { a: "監督", n: 4 }] },
];

const YEARS = [
  { label: "令和8年7月期", note: "公式サイトに掲載中", url: NICHIMU },
  { label: "令和8年1月期", note: "公式サイトに掲載中", url: NICHIMU },
  { label: "令和7年7月期", note: "公式サイトからは掲載終了（旧URLが残存する場合あり）", url: NICHIMU },
  { label: "令和7年1月期", note: "公式サイトからは掲載終了", url: NICHIMU },
  { label: "令和6年7月期", note: "公式サイトからは掲載終了", url: NICHIMU },
  { label: "令和6年1月期", note: "公式サイトからは掲載終了", url: NICHIMU },
  { label: "令和5年7月期", note: "公式サイトからは掲載終了", url: NICHIMU },
];

/* ---------- 自作SVG図 ---------- */
const TOTAL_SETS = 10;

const setsOf = (sid) => Math.ceil(((DRILL[sid] || []).length) / 10);

/* ---------- ドリル ---------- */
const SRC_SELF = "自作の類似問題（図も自作）。出題形式の参照元：公益財団法人日本無線協会「試験問題と解答」";

/* ---------- 過去問解説用 自作図（原図の転載ではなく、同概念を独自に作図） ---------- */
