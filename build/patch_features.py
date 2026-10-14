import re
NL = chr(10)
Q = chr(0x22)
P = '/tmp/rikugi/src/app.jsx'
s = open(P).read()

# ============ 1) 取組カウント：markAnswer に seen 記録を追加 ============
old = '''function markAnswer(prog, sid, qid, correct) {
  const key = `wrong:${qid}`;'''
new = '''/* 取組カウント：問題ごとに「何回解いたか／正解数／最終日時」を記録する
   progress["seen:<qid>"] = { n, ok, last } */
function markSeen(prog, qid, correct) {
  const k = `seen:${qid}`;
  const c = prog[k] || { n: 0, ok: 0, last: 0 };
  return { ...prog, [k]: { n: c.n + 1, ok: c.ok + (correct ? 1 : 0), last: Date.now() } };
}
function seenOf(prog, qid) { return (prog && prog[`seen:${qid}`]) || { n: 0, ok: 0, last: 0 }; }

function markAnswer(prog, sid, qid, correct) {
  prog = markSeen(prog, qid, correct);
  const key = `wrong:${qid}`;'''
assert old in s
s = s.replace(old, new)

# Quiz（ドリル）の保存時にも全問を markAnswer 経由で記録
old = '''    setDone(true);
    await save({ ...progress, [`${subj.id}:${setNo}`]: {'''
new = '''    setDone(true);
    let _p = { ...progress };
    qs.forEach((x, k) => { _p = markAnswer(_p, subj.id, x.id, picks[k] === x.a); });
    progress = _p;
    await save({ ...progress, [`${subj.id}:${setNo}`]: {'''
assert old in s
s = s.replace(old, new)

# ============ 2) 計算問題の判定 ============
calc = '''
/* 計算問題の判定：単位付き数値を含む設問、又は q.calc===true */
const CALC_RE = /[0-9０-９][0-9０-９,.]*\\s*\\[?(V|A|Ω|W|Hz|kHz|MHz|GHz|dB|dBm|m|km|cm|mm|μ|F|H|s|秒|%|°)\\]?/;
const isCalc = (q) => q.calc === true || (q.calc !== false && CALC_RE.test(q.q || ""));
function calcList(sid) { return (DRILL[sid] || []).filter(isCalc); }

/* 年期コード（R08-07 等）のパース。R=令和・H=平成を西暦年に直す */
function eraToYear(code) {
  const m = /^(R|H)(\\d{2})/.exec(code); if (!m) return null;
  return m[1] === "R" ? 2018 + parseInt(m[2], 10) : 1988 + parseInt(m[2], 10);
}
/* PATTERNS の hits 文字列から (年, 期) を抽出 */
function hitCodes(hits) {
  return Array.from((hits || "").matchAll(/(R\\d{2}|H\\d{2})-(\\d{2})/g)).map((m) => ({ code: m[1] + "-" + m[2], year: eraToYear(m[1]), period: m[2] }));
}
/* 過去 N 年の出題回数（基準年は今年＝2026） */
const THIS_YEAR = 2026;
function hitsWithin(hits, years) {
  return hitCodes(hits).filter((h) => h.year !== null && h.year > THIS_YEAR - years).length;
}

'''
i = s.index('function markSeen')
s = s[:i] + calc + s[i:]

# ============ 3) 年期分析コンポーネント＋計算問題ドリル ============
ui = '''
function YearAnalysis({ subj, go, progress }) {
  const sb = subj || SUBJECTS[0];
  const [win, setWin] = useState(5);
  const pats = PATTERNS[sb.id] || [];
  const rows = pats.map((p) => ({ p, n: hitsWithin(p.hits, win), all: hitCodes(p.hits).length }))
                   .sort((a, b) => b.n - a.n || b.all - a.all);
  const maxN = rows.length ? Math.max(1, rows[0].n) : 1;
  const extra = (typeof EXTRA_EXAMS !== "undefined" ? EXTRA_EXAMS : []).filter((e) => e.sid === sb.id && eraToYear(e.year) > THIS_YEAR - win);
  return (
    <div>
      <Eyebrow>過去問分析 — 出題頻度（年期別）</Eyebrow>
      <h2 style={{ fontFamily: F.disp, fontSize: 20, margin: "0 0 10px" }}>{sb.name}</h2>
      <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
        {[3, 5, 10].map((y) => (
          <Btn key={y} tone={win === y ? "solid" : "ghost"} onClick={() => setWin(y)} style={{ flex: 1 }}>過去 {y} 年</Btn>
        ))}
      </div>
      <Card>
        <div style={{ fontSize: 12, color: C.ink2, lineHeight: 1.9, marginBottom: 8 }}>
          {THIS_YEAR - win + 1}〜{THIS_YEAR} 年の実測出題回数。1 陸技は年 2 回（1 月期・7 月期）、各回 2 セッション。
          数字が大きいほど「毎回出る」論点。追加した過去問（{extra.length} 問）も集計に含む。
        </div>
        {rows.map(({ p, n, all }) => {
          const rec = progress[`pat:${p.id}`];
          return (
            <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 8, margin: "6px 0" }}>
              <div style={{ fontSize: 12, width: 150, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.title}</div>
              <div style={{ flex: 1, height: 8, background: C.line, borderRadius: 4, overflow: "hidden" }}>
                <div style={{ width: `${(n / maxN) * 100}%`, height: "100%", background: n >= maxN * 0.6 ? C.ng : C.amber }} />
              </div>
              <div style={{ fontFamily: F.mono, fontSize: 11, width: 56, textAlign: "right", color: C.ink2 }}>{n} / {all}</div>
              <button onClick={() => go({ name: "patternRun", subject: sb.id, pid: p.id })}
                style={{ fontSize: 11, padding: "3px 7px", borderRadius: 5, border: `1px solid ${rec ? C.ok : C.line}`, background: rec ? "#E8F2FB" : C.card, color: C.ink }}>
                {rec ? "済" : "解く"}
              </button>
            </div>
          );
        })}
      </Card>
      <Btn full style={{ marginTop: 12 }} onClick={() => go({ name: "modePick", subject: sb.id })}>← {sb.short} メニューへ</Btn>
    </div>
  );
}

function CalcPick({ subj, go, progress }) {
  const sb = subj || SUBJECTS[0];
  const list = calcList(sb.id);
  const sets = Math.ceil(list.length / 10);
  return (
    <div>
      <Eyebrow>計算問題ドリル</Eyebrow>
      <h2 style={{ fontFamily: F.disp, fontSize: 20, margin: "0 0 6px" }}>{sb.name}</h2>
      <div style={{ fontSize: 12.5, color: C.ink2, margin: "0 0 12px", lineHeight: 1.9 }}>
        数値・単位を含む {list.length} 問を 10 問ずつ。各問に取組回数と正答率を表示。
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 8 }}>
        {Array.from({ length: sets }).map((_, i) => {
          const part = list.slice(i * 10, i * 10 + 10);
          const seen = part.reduce((a, q) => a + seenOf(progress, q.id).n, 0);
          const ok = part.reduce((a, q) => a + seenOf(progress, q.id).ok, 0);
          return (
            <Btn key={i} tone={seen ? "amber" : "solid"} onClick={() => go({ name: "calcRun", subject: sb.id, setNo: i + 1 })}>
              <div style={{ fontFamily: F.disp, fontSize: 15 }}>計算 {i + 1}</div>
              <div style={{ fontSize: 11, opacity: 0.8 }}>{part.length} 問 ／ 延べ {seen} 回 ／ 正答 {seen ? Math.round((ok / seen) * 100) : 0}%</div>
            </Btn>
          );
        })}
      </div>
      <Btn full style={{ marginTop: 12 }} onClick={() => go({ name: "modePick", subject: sb.id })}>← {sb.short} メニューへ</Btn>
    </div>
  );
}

function CalcRun({ subj, setNo, go, progress, save }) {
  const sb = subj || SUBJECTS[0];
  const qs = useMemo(() => calcList(sb.id).slice((setNo - 1) * 10, setNo * 10), [sb.id, setNo]);
  const [idx, setIdx] = useState(0);
  const [pick, setPick] = useState(null);
  const q = qs[idx];
  if (!q) return <div><Card>この科目に計算問題はありません。</Card><Btn full onClick={() => go({ name: "calcPick", subject: sb.id })}>戻る</Btn></div>;
  const shown = pick !== null;
  const sn = seenOf(progress, q.id);
  const answer = (ci) => { setPick(ci); save(markAnswer(progress, sb.id, q.id, ci === q.a)); };
  const next = () => { if (idx + 1 >= qs.length) go({ name: "calcPick", subject: sb.id }); else { setPick(null); setIdx(idx + 1); } };
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", fontFamily: F.mono, fontSize: 11.5, color: C.ink2, marginBottom: 8 }}>
        <span>計算 {setNo}　{idx + 1} / {qs.length}</span>
        <span>この問題：{sn.n} 回目{sn.n ? `（正答 ${sn.ok}/${sn.n}）` : ""}</span>
      </div>
      <Card>
        <div style={{ fontFamily: F.mono, fontSize: 10.5, color: C.amber, letterSpacing: ".12em" }}>{q.area}</div>
        <div style={{ fontSize: 14, lineHeight: 2, whiteSpace: "pre-wrap", margin: "8px 0" }}>{q.q}</div>
        {FIGS[q.id] && <div>{FIGS[q.id]}</div>}
        <div style={{ display: "grid", gap: 7, marginTop: 10 }}>
          {q.ch.map((c, ci) => {
            const isA = shown && ci === q.a, isMy = shown && ci === pick && ci !== q.a;
            return (
              <button key={ci} disabled={shown} onClick={() => answer(ci)} style={{
                textAlign: "left", padding: "10px 12px", borderRadius: 7, fontSize: 13.5, lineHeight: 1.8,
                border: `1.5px solid ${isA ? C.ok : isMy ? C.ng : C.line}`, background: isA ? "#E8F2FB" : isMy ? "#FBEAEA" : C.card, color: C.ink }}>
                <b style={{ fontFamily: F.mono, marginRight: 8, color: C.amber }}>{ci + 1}</b>{c}
              </button>
            );
          })}
        </div>
        {shown && <div style={{ fontSize: 12.5, lineHeight: 1.95, whiteSpace: "pre-wrap", color: C.ink2, borderTop: `1px solid ${C.line}`, marginTop: 10, paddingTop: 10 }}>{q.exp}</div>}
      </Card>
      {shown && <Btn tone="solid" full style={{ marginTop: 12 }} onClick={next}>{idx + 1 >= qs.length ? "一覧へ戻る" : "次の問題 →"}</Btn>}
    </div>
  );
}

'''
i = s.index('function ExamPick')
s = s[:i] + ui + s[i:]

# ============ 4) ModePick にボタン追加 ============
old = '''        <Btn full onClick={() => go({ name: "stats", subject: sb.id })}>'''
new = '''        <Btn full onClick={() => go({ name: "yearAnalysis", subject: sb.id })}>
          <div style={{ fontFamily: F.disp, fontSize: 16 }}>過去問分析（3年／5年／10年）</div>
          <div style={{ fontSize: 12, color: C.ink2, marginTop: 2 }}>論点ごとの実測出題回数を年期で絞り込む</div>
        </Btn>
        <Btn full onClick={() => go({ name: "calcPick", subject: sb.id })}>
          <div style={{ fontFamily: F.disp, fontSize: 16 }}>計算問題ドリル（{calcList(sb.id).length} 問）</div>
          <div style={{ fontSize: 12, color: C.ink2, marginTop: 2 }}>数値計算だけを抜き出して反復。取組回数つき</div>
        </Btn>
        <Btn full onClick={() => go({ name: "stats", subject: sb.id })}>'''
assert old in s
s = s.replace(old, new)

# ============ 5) Stats に取組カウントの集計を追加 ============
old = '''      <Card style={{ marginTop: 10 }}>
        <Eyebrow>つまずいている分野</Eyebrow>'''
new = '''      <Card style={{ marginTop: 10 }}>
        <Eyebrow>取組回数（同一問題の反復）</Eyebrow>
        {(() => {
          const all = DRILL[sb.id] || [];
          const seen = all.map((q) => ({ q, s: seenOf(progress, q.id) })).filter((x) => x.s.n > 0);
          const total = seen.reduce((a, x) => a + x.s.n, 0);
          const multi = seen.filter((x) => x.s.n >= 2).length;
          const never = all.length - seen.length;
          const top = [...seen].sort((a, b) => b.s.n - a.s.n).slice(0, 5);
          return (
            <div style={{ fontSize: 12.5, lineHeight: 1.9 }}>
              延べ <b>{total}</b> 回解答 ／ 2 回以上解いた問題 <b>{multi}</b> ／ 未着手 <b>{never}</b> 問
              {top.length > 0 && (
                <div style={{ marginTop: 6, borderTop: `1px solid ${C.line}`, paddingTop: 6 }}>
                  {top.map(({ q, s: sn }) => (
                    <div key={q.id} style={{ display: "flex", gap: 8, fontSize: 11.5 }}>
                      <span style={{ fontFamily: F.mono, color: C.ink2, width: 92 }}>{q.id}</span>
                      <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{(q.q || "").replace(/^【[^】]*】/, "").slice(0, 28)}</span>
                      <span style={{ fontFamily: F.mono, color: sn.ok / sn.n >= 0.6 ? C.ok : C.ng }}>{sn.n}回 {Math.round((sn.ok / sn.n) * 100)}%</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })()}
      </Card>
      <Card style={{ marginTop: 10 }}>
        <Eyebrow>つまずいている分野</Eyebrow>'''
assert old in s
s = s.replace(old, new)

# ============ 6) ルーティング ============
anchor = '{loaded && view.name === "examPick" && <ExamPick subj={subj} go={setView} progress={progress} />}'
add = ('{loaded && view.name === "yearAnalysis" && <YearAnalysis subj={subj} go={setView} progress={progress} />}' + NL
       + '        {loaded && view.name === "calcPick" && <CalcPick subj={subj} go={setView} progress={progress} />}' + NL
       + '        {loaded && view.name === "calcRun" && <CalcRun subj={subj} setNo={view.setNo} go={setView} progress={progress} save={save} />}' + NL
       + '        ' + anchor)
assert anchor in s
s = s.replace(anchor, add)

# ============ 7) 追加過去問（EXTRA_EXAMS）をドリルへ合流 ============
old = 'const DRILL = Object.fromEntries(Object.entries(DRILL_RAW).map(([k, v]) => [k, v.filter((q) => !/^（準備中/.test(q.q || ""))]));'
new = '''const DRILL = Object.fromEntries(Object.entries(DRILL_RAW).map(([k, v]) => [
  k,
  v.filter((q) => !/^（準備中/.test(q.q || "")).concat(
    (typeof EXTRA_EXAMS !== "undefined" ? EXTRA_EXAMS : []).filter((e) => e.sid === k).map((e) => ({
      id: e.id, set: 99, area: e.area || "追加", q: `【${e.year}-${e.period} ${e.no}】` + e.q,
      ch: e.ch, a: e.a, exp: e.exp, src: SRC_SELF, calc: e.calc,
    }))
  ),
]));'''
d = open('/tmp/rikugi/src/data/drill.js').read()
assert old in d
d = d.replace(old, new)
open('/tmp/rikugi/src/data/drill.js', 'w').write(d)

open(P, 'w').write(s)
print('app.jsx に新機能を組み込み  %.0f KB' % (len(s)/1024))
