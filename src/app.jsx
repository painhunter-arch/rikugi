/* UI コンポーネント（データは data/ 配下） */

function calcList(sid) { return (DRILL[sid] || []).filter(isCalc); }

/* 年期コード（R08-07 等）のパース。R=令和・H=平成を西暦年に直す */
function eraToYear(code) {
  const m = /^(R|H)(\d{2})/.exec(code); if (!m) return null;
  return m[1] === "R" ? 2018 + parseInt(m[2], 10) : 1988 + parseInt(m[2], 10);
}
/* PATTERNS の hits 文字列から (年, 期) を抽出 */
function hitCodes(hits) {
  return Array.from((hits || "").matchAll(/(R\d{2}|H\d{2})-(\d{2})/g)).map((m) => ({ code: m[1] + "-" + m[2], year: eraToYear(m[1]), period: m[2] }));
}
/* 過去 N 年の出題回数（基準年は今年＝2026） */
const THIS_YEAR = 2026;
function hitsWithin(hits, years) {
  return hitCodes(hits).filter((h) => h.year !== null && h.year > THIS_YEAR - years).length;
}

function markSeen(prog, qid, correct) {
  const k = `seen:${qid}`;
  const c = prog[k] || { n: 0, ok: 0, last: 0 };
  return { ...prog, [k]: { n: c.n + 1, ok: c.ok + (correct ? 1 : 0), last: Date.now() } };
}
function seenOf(prog, qid) { return (prog && prog[`seen:${qid}`]) || { n: 0, ok: 0, last: 0 }; }

function markAnswer(prog, sid, qid, correct) {
  prog = markSeen(prog, qid, correct);
  const key = `wrong:${qid}`;
  const cur = prog[key] || { n: 0, ok: 0, at: 0, sid };
  const next = correct
    ? { ...cur, ok: cur.ok + 1, at: Date.now(), sid }
    : { ...cur, n: cur.n + 1, ok: 0, at: Date.now(), sid };
  // 5回連続正解したら卒業（キューから外す）
  if (correct && next.ok >= 5) { const c = { ...prog }; delete c[key]; return c; }
  return { ...prog, [key]: next };
}

/* いま復習すべき問題（期日が来たもの）を返す */
function dueList(prog, sid) {
  const now = Date.now();
  const out = [];
  Object.keys(prog).forEach((k) => {
    if (!k.startsWith("wrong:")) return;
    const r = prog[k];
    if (sid && r.sid !== sid) return;
    const gap = (REVIEW_GAP[Math.min(r.ok, REVIEW_GAP.length - 1)] || 0) * DAY;
    if (now - (r.at || 0) >= gap) {
      const qid = k.slice(6);
      const q = (DRILL[r.sid] || []).find((x) => x.id === qid);
      if (q) out.push({ q, rec: r });
    }
  });
  // 間違えた回数が多い順 → 古い順
  return out.sort((a, b) => (b.rec.n - a.rec.n) || (a.rec.at - b.rec.at));
}

/* 科目ごとの弱点集計 */
function weakAreas(prog, sid) {
  const m = {};
  Object.keys(prog).forEach((k) => {
    if (!k.startsWith("wrong:")) return;
    const r = prog[k];
    if (r.sid !== sid) return;
    const q = (DRILL[sid] || []).find((x) => x.id === k.slice(6));
    if (!q) return;
    const ar = q.area || "その他";
    m[ar] = (m[ar] || 0) + r.n;
  });
  return Object.entries(m).sort((a, b) => b[1] - a[1]);
}

const EXAM_SPEC = {
  kiso: { a: 20, b: 5, full: 125, pass: 75, min: 150 },
  koA:  { a: 20, b: 5, full: 125, pass: 75, min: 150 },
  koB:  { a: 20, b: 5, full: 125, pass: 75, min: 150 },
  hoki: { a: 15, b: 5, full: 100, pass: 60, min: 150 },
};

/* B問題形式（ア〜オの5設問）かどうか */
const isB = (q) => /^B-/.test(q.no || "") || /［\s*[アイウエオ]\s*］/.test(q.q || "");

/* 科目ごとに A/B に仕分け */
function splitAB(sid) {
  const all = DRILL[sid] || [];
  const bs = all.filter(isB);
  const as = all.filter((q) => !isB(q));
  return { as, bs };
}

/* 模試の回数（既存問題から非重複で組める回数） */
function examCount(sid) {
  const sp = EXAM_SPEC[sid];
  const { as, bs } = splitAB(sid);
  return Math.max(1, Math.min(Math.floor(as.length / sp.a), Math.floor(bs.length / sp.b)));
}

/* 第 n 回（1始まり）の出題を決定的に組み立てる */
function buildExam(sid, no) {
  const sp = EXAM_SPEC[sid];
  const { as, bs } = splitAB(sid);
  const k = no - 1;
  const pickA = [];
  for (let i = 0; i < sp.a; i++) pickA.push(as[(k * sp.a + i) % as.length]);
  const pickB = [];
  for (let i = 0; i < sp.b; i++) pickB.push(bs[(k * sp.b + i) % bs.length]);
  return { a: pickA.filter(Boolean), b: pickB.filter(Boolean), spec: sp };
}

const Eyebrow = ({ children }) => (
  <div style={{ fontFamily: F.mono, fontSize: 11, letterSpacing: ".14em", color: C.teal, marginBottom: 6 }}>{children}</div>
);
const Src = ({ children }) => (
  <div style={{ marginTop: 12, paddingTop: 10, borderTop: `1px dashed ${C.line}`, fontSize: 11.5, lineHeight: 1.6, color: C.ink2 }}>
    <span style={{ fontFamily: F.mono, color: C.teal }}>出典 </span>{children}
  </div>
);
const FreqBadge = ({ level, small }) => {
  const m = FREQ_META[level] || FREQ_META["-"];
  return (
    <span style={{ fontFamily: F.mono, fontSize: small ? 9.5 : 10.5, color: "#fff", background: m.color,
      borderRadius: 3, padding: small ? "1px 5px" : "2px 6px", whiteSpace: "nowrap", letterSpacing: ".04em" }}>
      {level} {m.label}
    </span>
  );
};

const Card = ({ children, style }) => (
  <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 12, padding: 16, ...style }}>{children}</div>
);

/* ---------- 本体 ---------- */
export default function App() {
  const [view, setView] = useState({ name: "home" });
  const [progress, setProgress] = useState({});
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      try { const r = await window.storage.get("rikugi:progress"); if (r) setProgress(JSON.parse(r.value)); }
      catch (e) {}
      setLoaded(true);
    })();
  }, []);
  const save = async (n) => { setProgress(n); try { await window.storage.set("rikugi:progress", JSON.stringify(n)); } catch (e) {} };

  const subj = view.subject ? SUBJECTS.find((s) => s.id === view.subject) : null;
  const doneSets = Object.keys(progress).length;

  return (
    <div style={{ minHeight: "100vh", background: C.paper, fontFamily: F.body, color: C.ink,
      backgroundImage: `linear-gradient(${C.line}33 1px,transparent 1px),linear-gradient(90deg,${C.line}33 1px,transparent 1px)`,
      backgroundSize: "28px 28px" }}>
      <div style={{ maxWidth: 560, margin: "0 auto", padding: "20px 16px 60px" }}>
        <header style={{ marginBottom: 20 }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
            <div>
              <div style={{ fontFamily: F.mono, fontSize: 10.5, letterSpacing: ".2em", color: C.amber }}>1st CLASS LAND RADIO</div>
              <h1 style={{ fontFamily: F.disp, fontSize: 25, margin: "2px 0 0" }}>第一級陸上無線技術士</h1>
            </div>
            {view.name !== "home" && (
              <div style={{ display: "flex", gap: 6 }}>
                {view.subject && view.name !== "modePick" && (
                  <Btn tone="ghost" onClick={() => setView({ name: "modePick", subject: view.subject })}
                    style={{ padding: "6px 8px", fontSize: 13 }}>← {subj ? subj.short : "科目"}</Btn>
                )}
                <Btn tone="ghost" onClick={() => setView({ name: "home" })} style={{ padding: "6px 8px", fontSize: 13 }}>← 入口</Btn>
              </div>
            )}
          </div>
          <Dial value={doneSets} max={SUBJECTS.reduce((a, x) => a + setsOf(x.id), 0)} />
          <div style={{ fontFamily: F.mono, fontSize: 11, color: C.ink2 }}>完了セット {doneSets} / {SUBJECTS.reduce((a, x) => a + setsOf(x.id), 0)}</div>
        </header>

        {!loaded && <div style={{ color: C.ink2 }}>読み込み中…</div>}
        {loaded && view.name === "home" && <Home go={setView} progress={progress} />}
        {loaded && view.name === "modePick" && <ModePick subj={subj} go={setView} progress={progress} />}
        {loaded && view.name === "kakomon" && <Kakomon subj={subj} go={setView} progress={progress} />}
        {loaded && view.name === "horei" && <Horei go={setView} />}
        {loaded && view.name === "setPick" && <SetPick subj={subj} go={setView} progress={progress} />}
        {loaded && view.name === "quiz" && <Quiz subj={subj} setNo={view.set} go={setView} progress={progress} save={save} />}
        {loaded && view.name === "patternPick" && <PatternPick subj={subj} go={setView} progress={progress} />}
        {loaded && view.name === "patternRun" && <PatternRun subj={subj} pid={view.pid} go={setView} progress={progress} save={save} reviewOnly={view.reviewOnly} />}
        {loaded && view.name === "review" && <Review subj={subj} go={setView} progress={progress} save={save} />}
        {loaded && view.name === "stats" && <Stats subj={subj} go={setView} progress={progress} />}
        {loaded && view.name === "yearAnalysis" && <YearAnalysis subj={subj} go={setView} progress={progress} />}
        {loaded && view.name === "calcPick" && <CalcPick subj={subj} go={setView} progress={progress} />}
        {loaded && view.name === "calcRun" && <CalcRun subj={subj} setNo={view.setNo} go={setView} progress={progress} save={save} />}
        {loaded && view.name === "examPick" && <ExamPick subj={subj} go={setView} progress={progress} />}
        {loaded && view.name === "examRun" && <ExamRun subj={subj} no={view.no} go={setView} progress={progress} save={save} />}
        {loaded && view.name === "analysis" && <Analysis progress={progress} go={setView} />}
      </div>
    </div>
  );
}

function Home({ go, progress }) {
  return (
    <div>
      <p style={{ fontSize: 14, lineHeight: 1.8, color: C.ink2, margin: "0 0 20px" }}>
        まず科目を選びます。科目ごとに過去問解説・ドリル・類似問題が用意されています。
      </p>
      <Eyebrow>STEP 1 — 科目を選ぶ</Eyebrow>
      <div style={{ display: "grid", gap: 10 }}>
        {SUBJECTS.map((sb) => {
          const done = Array.from({ length: setsOf(sb.id) }).filter((_, k) => progress[`${sb.id}:${k + 1}`]).length;
          const nd = (DRILL[sb.id] || []).length;
          const nk = kakomonGroups(sb.id).reduce((a, g) => a + g.items.length, 0);
          const np = (PATTERNS[sb.id] || []).length;
          return (
            <Btn key={sb.id} tone="solid" full onClick={() => go({ name: "modePick", subject: sb.id })}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ textAlign: "left" }}>
                  <div style={{ fontFamily: F.disp, fontSize: 18 }}>{sb.name}</div>
                  <div style={{ fontSize: 12, opacity: 0.78, marginTop: 3 }}>
                    ドリル {nd} 問（完了 {done}/{setsOf(sb.id)} セット） ／ 解説 {nk} 件 ／ {np} パターン
                  </div>
                </div>
                <span style={{ fontFamily: F.mono, fontSize: 11, opacity: 0.8 }}>{sb.short}</span>
              </div>
            </Btn>
          );
        })}
      </div>
      <Btn tone="teal" full style={{ marginTop: 12 }} onClick={() => go({ name: "analysis" })}>
        <div style={{ fontFamily: F.disp, fontSize: 16 }}>分析（全科目）</div>
        <div style={{ fontSize: 12, opacity: 0.85, marginTop: 2 }}>出題構成マップと分野別正答率から次の一手を決める</div>
      </Btn>
      <Card style={{ marginTop: 22 }}>
        <Eyebrow>合格要件</Eyebrow>
        <div style={{ fontSize: 13, lineHeight: 1.9 }}>
          工学3科目は125点満点で75点、法規は100点満点で60点。いずれも6割。
          科目合格は3年間有効なので、1回で全科目を狙うより「取れる科目を確実に落とさない」設計が最短経路。
        </div>
        <Src>公益財団法人日本無線協会「試験科目・合格基準等」</Src>
      </Card>
      <Card style={{ marginTop: 10 }}>
        <Eyebrow>参考</Eyebrow>
        <div style={{ fontSize: 13, lineHeight: 1.9 }}>
          動画教材：<a href={YT} target="_blank" rel="noreferrer" style={{ color: C.amber }}>一陸技合格パスポート（RFエンジニア育成所／全54本）</a>
          <div style={{ fontSize: 12, color: C.ink2, marginTop: 4 }}>
            本アプリの解説は動画の内容を要約したものではありません。動画は別途ご視聴ください。
          </div>
        </div>
        <div style={{ fontSize: 13, lineHeight: 1.9, marginTop: 8 }}>
          法令原文：<a href={EGOV} target="_blank" rel="noreferrer" style={{ color: C.amber }}>e-Gov法令検索 電波法</a>
        </div>
      </Card>
      <Card style={{ marginTop: 10 }}>
        <Eyebrow>出典・権利表示</Eyebrow>
        <div style={{ fontSize: 12, lineHeight: 1.95, color: C.ink2 }}>
          本アプリに収録した試験問題は、第一級陸上無線技術士 国家試験の過去問題です。<br />
          <b style={{ color: C.ink }}>試験問題の著作権は公益財団法人日本無線協会に帰属します。</b><br />
          同協会は「国家試験の受験など試験制度の意義に反しない場合に限り、公表されている過去の試験問題を無償で問題集等に使用することができる」としており、本アプリはこの範囲で問題を収録しています。<br />
          解説・図・編集・アプリケーションの著作権は制作者に帰属します。<br />
          <span style={{ fontSize: 11.5 }}>出典：公益財団法人日本無線協会「試験問題と解答」／総務省 e-Gov法令検索</span>
        </div>
        <Src>公益財団法人日本無線協会「試験問題と解答」利用条件</Src>
      </Card>
    </div>
  );
}

function ModePick({ subj, go, progress }) {
  const sb = subj || SUBJECTS[0];
  const done = Array.from({ length: setsOf(sb.id) }).filter((_, k) => progress[`${sb.id}:${k + 1}`]).length;
  const nd = (DRILL[sb.id] || []).length;
  const nk = kakomonGroups(sb.id).reduce((a, g) => a + g.items.length, 0);
  const pats = PATTERNS[sb.id] || [];
  const isHoki = sb.id === "hoki";
  const dueN = dueList(progress, sb.id).length;
  return (
    <div>
      <Eyebrow>STEP 2 — 学習モードを選ぶ</Eyebrow>
      <h2 style={{ fontFamily: F.disp, fontSize: 20, margin: "0 0 4px" }}>{sb.name}</h2>
      <div style={{ fontSize: 12, color: C.ink2, margin: "0 0 14px" }}>
        ドリル完了 {done}/{setsOf(sb.id)} セット
      </div>
      <div style={{ display: "grid", gap: 10 }}>
        <Btn tone="solid" full onClick={() => go({ name: "kakomon", subject: sb.id })}>
          <div style={{ fontFamily: F.disp, fontSize: 18 }}>過去問 解説</div>
          <div style={{ fontSize: 12.5, opacity: 0.75, marginTop: 3 }}>解説 {nk} 件 ＋ 年度別の公式PDF（図つき原本）を併読</div>
        </Btn>
        <Btn tone="amber" full onClick={() => go({ name: "setPick", subject: sb.id })}>
          <div style={{ fontFamily: F.disp, fontSize: 18 }}>ドリル演習</div>
          <div style={{ fontSize: 12.5, opacity: 0.85, marginTop: 3 }}>図つき {nd} 問。10問1セット、終了後に解説を一括表示</div>
        </Btn>
        <Btn full onClick={() => go({ name: "patternPick", subject: sb.id })}
          style={{ background: "#F6F3EC", border: `1px solid ${C.amber}` }}>
          <div style={{ fontFamily: F.disp, fontSize: 18, color: C.amber }}>類似問題（パターン反復）</div>
          <div style={{ fontSize: 12.5, color: C.ink2, marginTop: 3 }}>
            {pats.length} パターン ／ 計 {pats.reduce((a, b) => a + b.v.length, 0)} 問。同じ公式を数値違いで続けて解く
          </div>
        </Btn>
        <Btn full onClick={() => go({ name: "review", subject: sb.id })}
          style={{ background: "#FBEAEA", border: `1px solid ${C.ng}` }}>
          <div style={{ fontFamily: F.disp, fontSize: 18, color: C.ng }}>
            復習キュー{dueN > 0 ? `（${dueN} 問）` : ""}
          </div>
          <div style={{ fontSize: 12.5, color: C.ink2, marginTop: 3 }}>
            間違えた問題だけを、忘れかけた頃に出し直す
          </div>
        </Btn>
        <Btn full onClick={() => go({ name: "yearAnalysis", subject: sb.id })}>
          <div style={{ fontFamily: F.disp, fontSize: 16 }}>過去問分析（3年／5年／10年）</div>
          <div style={{ fontSize: 12, color: C.ink2, marginTop: 2 }}>論点ごとの実測出題回数を年期で絞り込む</div>
        </Btn>
        <Btn full onClick={() => go({ name: "calcPick", subject: sb.id })}>
          <div style={{ fontFamily: F.disp, fontSize: 16 }}>計算問題ドリル（{calcList(sb.id).length} 問）</div>
          <div style={{ fontSize: 12, color: C.ink2, marginTop: 2 }}>数値計算だけを抜き出して反復。取組回数つき</div>
        </Btn>
        <Btn full onClick={() => go({ name: "stats", subject: sb.id })}>
          <div style={{ fontFamily: F.disp, fontSize: 16 }}>学習状況</div>
          <div style={{ fontSize: 12, color: C.ink2, marginTop: 2 }}>進捗・最高得点・つまずいている分野</div>
        </Btn>
        <Btn tone="teal" full onClick={() => go({ name: "examPick", subject: sb.id })}>
          <div style={{ fontFamily: F.disp, fontSize: 18 }}>模擬国家試験</div>
          <div style={{ fontSize: 12.5, opacity: 0.85, marginTop: 3 }}>
            本試験と同じ {EXAM_SPEC[sb.id].a + EXAM_SPEC[sb.id].b} 問・{EXAM_SPEC[sb.id].full} 点満点。時間計測と自動採点つき
          </div>
        </Btn>
        {isHoki && (
          <Btn tone="teal" full onClick={() => go({ name: "horei" })}>
            <div style={{ fontFamily: F.disp, fontSize: 16 }}>電波法 条文</div>
            <div style={{ fontSize: 12, opacity: 0.85, marginTop: 2 }}>頻出条文を原文のまま収録</div>
          </Btn>
        )}
      </div>
      <Btn full style={{ marginTop: 14 }} onClick={() => go({ name: "home" })}>← 科目選択へ戻る</Btn>
    </div>
  );
}



function Review({ subj, go, progress, save }) {
  const sb = subj || SUBJECTS[0];
  const list = useMemo(() => dueList(progress, sb.id), [progress, sb.id]);
  const [idx, setIdx] = useState(0);
  const [pick, setPick] = useState(null);
  const [shown, setShown] = useState(false);

  if (!list.length) {
    const total = Object.keys(progress).filter((k) => k.startsWith("wrong:") && progress[k].sid === sb.id).length;
    return (
      <div>
        <Eyebrow>復習キュー</Eyebrow>
        <h2 style={{ fontFamily: F.disp, fontSize: 20, margin: "0 0 12px" }}>{sb.name}</h2>
        <Card>
          <div style={{ fontSize: 14, lineHeight: 2 }}>
            {total ? "いま復習すべき問題はありません。" : "まだ誤答の記録がありません。"}
          </div>
          <div style={{ fontSize: 12.5, color: C.ink2, lineHeight: 1.95, marginTop: 8 }}>
            {total
              ? `キューに ${total} 問ありますが、次の出題日はまだ先です。連続正解するほど間隔が延び、5回連続で正解した問題はキューから外れます。`
              : "ドリルや模試で間違えた問題が、自動でここに集まります。"}
          </div>
        </Card>
        <Btn full style={{ marginTop: 12 }} onClick={() => go({ name: "modePick", subject: sb.id })}>← {sb.short} メニューへ</Btn>
      </div>
    );
  }

  const { q, rec } = list[Math.min(idx, list.length - 1)];
  const answer = (ci) => {
    setPick(ci); setShown(true);
    save(markAnswer(progress, sb.id, q.id, ci === q.a));
  };
  const next = () => { setPick(null); setShown(false); setIdx(idx + 1); };

  if (idx >= list.length) {
    return (
      <div>
        <Eyebrow>復習おわり</Eyebrow>
        <Card><div style={{ fontSize: 14, lineHeight: 2 }}>{list.length} 問を復習しました。</div></Card>
        <Btn tone="solid" full style={{ marginTop: 12 }} onClick={() => go({ name: "modePick", subject: sb.id })}>{sb.short} メニューへ</Btn>
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <div style={{ fontFamily: F.mono, fontSize: 11.5, color: C.ink2 }}>復習 {idx + 1} / {list.length}</div>
        <div style={{ fontFamily: F.mono, fontSize: 11, color: C.ng }}>誤答 {rec.n} 回 ／ 連続正解 {rec.ok}</div>
      </div>
      <div style={{ height: 5, background: C.line, borderRadius: 3, overflow: "hidden", marginBottom: 12 }}>
        <div style={{ width: `${((idx + 1) / list.length) * 100}%`, height: "100%", background: C.ng }} />
      </div>
      <Card>
        <div style={{ fontFamily: F.mono, fontSize: 10.5, color: C.amber, letterSpacing: ".12em" }}>{q.area}</div>
        <div style={{ fontSize: 14, lineHeight: 2, whiteSpace: "pre-wrap", margin: "8px 0" }}>{q.q}</div>
        {FIGS[q.id] && <div>{FIGS[q.id]}</div>}
        <div style={{ display: "grid", gap: 7, marginTop: 10 }}>
          {q.ch.map((c, ci) => {
            const isA = shown && ci === q.a, isMy = shown && ci === pick && ci !== q.a;
            return (
              <button key={ci} disabled={shown} onClick={() => answer(ci)}
                style={{
                  textAlign: "left", padding: "10px 12px", borderRadius: 7, fontSize: 13.5, lineHeight: 1.8,
                  border: `1.5px solid ${isA ? C.ok : isMy ? C.ng : C.line}`,
                  background: isA ? "#E8F2FB" : isMy ? "#FBEAEA" : C.card, color: C.ink,
                }}>
                <b style={{ fontFamily: F.mono, marginRight: 8, color: C.amber }}>{ci + 1}</b>{c}
              </button>
            );
          })}
        </div>
        {shown && (
          <div style={{ fontSize: 12.5, lineHeight: 1.95, whiteSpace: "pre-wrap", color: C.ink2, borderTop: `1px solid ${C.line}`, marginTop: 10, paddingTop: 10 }}>
            {q.exp}
          </div>
        )}
      </Card>
      {shown && <Btn tone="solid" full style={{ marginTop: 12 }} onClick={next}>次の問題 →</Btn>}
    </div>
  );
}

function Stats({ subj, go, progress }) {
  const sb = subj || SUBJECTS[0];
  const weak = weakAreas(progress, sb.id);
  const due = dueList(progress, sb.id).length;
  const queued = Object.keys(progress).filter((k) => k.startsWith("wrong:") && progress[k].sid === sb.id).length;
  const sets = Array.from({ length: setsOf(sb.id) }).filter((_, i) => progress[`${sb.id}:${i + 1}`]).length;
  const exams = Object.keys(progress).filter((k) => k.startsWith(`exam:${sb.id}:`)).map((k) => progress[k]);
  const best = exams.length ? Math.max(...exams.map((e) => e.score)) : null;
  const sp = EXAM_SPEC[sb.id];
  const maxN = weak.length ? weak[0][1] : 1;
  return (
    <div>
      <Eyebrow>学習状況</Eyebrow>
      <h2 style={{ fontFamily: F.disp, fontSize: 20, margin: "0 0 12px" }}>{sb.name}</h2>
      <Card>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div>
            <div style={{ fontSize: 11.5, color: C.ink2 }}>ドリル完了</div>
            <div style={{ fontFamily: F.disp, fontSize: 26 }}>{sets}<span style={{ fontSize: 13, color: C.ink2 }}> / {setsOf(sb.id)}</span></div>
          </div>
          <div>
            <div style={{ fontSize: 11.5, color: C.ink2 }}>模試 最高得点</div>
            <div style={{ fontFamily: F.disp, fontSize: 26, color: best !== null && best >= sp.pass ? C.ok : C.ink }}>
              {best !== null ? best : "—"}<span style={{ fontSize: 13, color: C.ink2 }}> / {sp.full}</span>
            </div>
          </div>
          <div>
            <div style={{ fontSize: 11.5, color: C.ink2 }}>復習キュー</div>
            <div style={{ fontFamily: F.disp, fontSize: 26 }}>{queued}<span style={{ fontSize: 13, color: C.ink2 }}> 問</span></div>
          </div>
          <div>
            <div style={{ fontSize: 11.5, color: C.ink2 }}>今日やるべき</div>
            <div style={{ fontFamily: F.disp, fontSize: 26, color: due ? C.ng : C.ok }}>{due}<span style={{ fontSize: 13, color: C.ink2 }}> 問</span></div>
          </div>
        </div>
      </Card>
      <Card style={{ marginTop: 10 }}>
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
        <Eyebrow>つまずいている分野</Eyebrow>
        {weak.length === 0 && <div style={{ fontSize: 13, color: C.ink2 }}>まだ誤答の記録がありません。</div>}
        {weak.map(([ar, n]) => (
          <div key={ar} style={{ display: "flex", alignItems: "center", gap: 8, margin: "5px 0" }}>
            <div style={{ fontSize: 12.5, width: 108 }}>{ar}</div>
            <div style={{ flex: 1, height: 7, background: C.line, borderRadius: 4, overflow: "hidden" }}>
              <div style={{ width: `${(n / maxN) * 100}%`, height: "100%", background: C.ng }} />
            </div>
            <div style={{ fontFamily: F.mono, fontSize: 11, color: C.ink2, width: 40, textAlign: "right" }}>{n} 回</div>
          </div>
        ))}
        {weak.length > 0 && (
          <div style={{ fontSize: 12, color: C.ink2, lineHeight: 1.9, marginTop: 8, borderTop: `1px solid ${C.line}`, paddingTop: 8 }}>
            上位の分野から復習すると、得点の伸びが大きくなります。
          </div>
        )}
      </Card>
      <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
        {due > 0 && <Btn tone="solid" full onClick={() => go({ name: "review", subject: sb.id })}>復習を始める（{due} 問）</Btn>}
        <Btn full onClick={() => go({ name: "modePick", subject: sb.id })}>← {sb.short} メニューへ</Btn>
      </div>
    </div>
  );
}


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

function ExamPick({ subj, go, progress }) {
  const sb = subj || SUBJECTS[0];
  const sp = EXAM_SPEC[sb.id];
  const n = examCount(sb.id);
  const { as, bs } = splitAB(sb.id);
  return (
    <div>
      <Eyebrow>模擬国家試験 — 回を選ぶ</Eyebrow>
      <h2 style={{ fontFamily: F.disp, fontSize: 20, margin: "0 0 4px" }}>{sb.name}</h2>
      <div style={{ fontSize: 12.5, color: C.ink2, lineHeight: 1.9, margin: "0 0 14px" }}>
        本試験と同じ構成：A問題 {sp.a} 問（1問5点）＋ B問題 {sp.b} 問（1設問1点）＝ {sp.full} 点満点。
        <br />合格ライン <b style={{ color: C.amber }}>{sp.pass} 点</b>（6割）／ 制限時間 {sp.min} 分。
      </div>
      <div style={{ display: "grid", gap: 10 }}>
        {Array.from({ length: n }).map((_, k) => {
          const key = `exam:${sb.id}:${k + 1}`;
          const rec = progress[key];
          return (
            <Btn key={k} tone={rec ? "amber" : "solid"} full onClick={() => go({ name: "examRun", subject: sb.id, no: k + 1 })}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ textAlign: "left" }}>
                  <div style={{ fontFamily: F.disp, fontSize: 17 }}>模擬試験 第 {k + 1} 回</div>
                  <div style={{ fontSize: 12, opacity: 0.8, marginTop: 3 }}>
                    {rec ? `前回 ${rec.score} 点 — ${rec.score >= sp.pass ? "合格ライン到達" : "あと " + (sp.pass - rec.score) + " 点"}` : "未受験"}
                  </div>
                </div>
                <span style={{ fontFamily: F.mono, fontSize: 11, opacity: 0.85 }}>{sp.a}+{sp.b}</span>
              </div>
            </Btn>
          );
        })}
      </div>
      <Card style={{ marginTop: 14 }}>
        <Eyebrow>出題の内訳</Eyebrow>
        <div style={{ fontSize: 12.5, lineHeight: 1.9 }}>
          A問題プール {as.length} 問 ／ B問題プール {bs.length} 問。
          全 {n} 回は互いに重複しないよう組んでいます。すべて過去問からの移植で、図と解説つきです。
        </div>
      </Card>
      <Btn full style={{ marginTop: 12 }} onClick={() => go({ name: "modePick", subject: sb.id })}>← {sb.short} メニューへ</Btn>
    </div>
  );
}

function ExamRun({ subj, no, go, progress, save }) {
  const sb = subj || SUBJECTS[0];
  const ex = useMemo(() => buildExam(sb.id, no), [sb.id, no]);
  const sp = ex.spec;
  const items = [...ex.a, ...ex.b];
  const [picks, setPicks] = useState({});
  const [idx, setIdx] = useState(0);
  const [done, setDone] = useState(false);
  const [left, setLeft] = useState(sp.min * 60);
  const [running, setRunning] = useState(true);

  useEffect(() => {
    if (done || !running) return;
    const t = setInterval(() => setLeft((v) => {
      if (v <= 1) { clearInterval(t); setDone(true); return 0; }
      return v - 1;
    }), 1000);
    return () => clearInterval(t);
  }, [done, running]);

  const mmss = (sec) => `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
  const isBq = (k) => k >= sp.a;
  const cur = items[idx];
  const answered = Object.keys(picks).length;

  const score = () => {
    let pt = 0;
    items.forEach((q, k) => {
      if (picks[k] === undefined) return;
      if (picks[k] === q.a) pt += 5;               // A問題5点／B問題も全設問正解で5点
    });
    return pt;
  };

  const finish = () => {
    const pt = score();
    setDone(true);
    let p = { ...progress, [`exam:${sb.id}:${no}`]: { score: pt, at: Date.now() } };
    items.forEach((q, k) => { p = markAnswer(p, sb.id, q.id, picks[k] === q.a); });
    save(p);
  };

  if (done) {
    const pt = score();
    const ok = pt >= sp.pass;
    const wrong = items.map((q, k) => ({ q, k })).filter(({ q, k }) => picks[k] !== q.a);
    const byArea = {};
    items.forEach((q, k) => {
      const ar = q.area || "その他";
      if (!byArea[ar]) byArea[ar] = { n: 0, ok: 0 };
      byArea[ar].n++;
      if (picks[k] === q.a) byArea[ar].ok++;
    });
    return (
      <div>
        <Eyebrow>採点結果</Eyebrow>
        <h2 style={{ fontFamily: F.disp, fontSize: 21, margin: "0 0 10px" }}>{sb.name} 模擬試験 第 {no} 回</h2>
        <Card style={{ borderColor: ok ? C.ok : C.ng }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <div style={{ fontFamily: F.disp, fontSize: 40, color: ok ? C.ok : C.ng }}>{pt}</div>
            <div style={{ fontSize: 14, color: C.ink2 }}>/ {sp.full} 点</div>
            <div style={{ marginLeft: "auto", fontFamily: F.disp, fontSize: 16, color: ok ? C.ok : C.ng }}>
              {ok ? "合格ライン到達" : `あと ${sp.pass - pt} 点`}
            </div>
          </div>
          <Dial value={pt} max={sp.full} />
          <div style={{ fontFamily: F.mono, fontSize: 11, color: C.ink2, marginTop: 4 }}>
            合格 {sp.pass} 点 ／ 解答 {answered}/{items.length} 問 ／ 残り時間 {mmss(left)}
          </div>
        </Card>
        <Card style={{ marginTop: 10 }}>
          <Eyebrow>分野別</Eyebrow>
          {Object.entries(byArea).sort((a, b) => b[1].n - a[1].n).map(([ar, v]) => (
            <div key={ar} style={{ display: "flex", alignItems: "center", gap: 8, margin: "5px 0" }}>
              <div style={{ fontSize: 12.5, width: 108 }}>{ar}</div>
              <div style={{ flex: 1, height: 7, background: C.line, borderRadius: 4, overflow: "hidden" }}>
                <div style={{ width: `${(v.ok / v.n) * 100}%`, height: "100%", background: v.ok / v.n >= 0.6 ? C.ok : C.ng }} />
              </div>
              <div style={{ fontFamily: F.mono, fontSize: 11, color: C.ink2, width: 44, textAlign: "right" }}>{v.ok}/{v.n}</div>
            </div>
          ))}
        </Card>
        <div style={{ marginTop: 14 }}>
          <Eyebrow>全問の解説（{wrong.length} 問が不正解）</Eyebrow>
          {items.map((q, k) => {
            const my = picks[k], right = my === q.a;
            return (
              <Card key={k} style={{ marginTop: 8, borderColor: right ? C.line : C.ng }}>
                <div style={{ fontFamily: F.mono, fontSize: 11, color: right ? C.ok : C.ng }}>
                  {isBq(k) ? `B-${k - sp.a + 1}` : `A-${k + 1}`}　{right ? "正解" : my === undefined ? "未解答" : "不正解"}
                </div>
                <div style={{ fontSize: 13.5, lineHeight: 1.9, whiteSpace: "pre-wrap", margin: "6px 0" }}>{q.q}</div>
                {FIGS[q.id] && <div>{FIGS[q.id]}</div>}
                <div style={{ display: "grid", gap: 4, margin: "6px 0" }}>
                  {q.ch.map((c, ci) => (
                    <div key={ci} style={{
                      fontSize: 12.5, padding: "5px 8px", borderRadius: 5,
                      background: ci === q.a ? "#E8F2FB" : ci === my ? "#FBEAEA" : "transparent",
                      border: `1px solid ${ci === q.a ? C.ok : ci === my ? C.ng : "transparent"}`,
                    }}>{ci + 1}　{c}</div>
                  ))}
                </div>
                <div style={{ fontSize: 12.5, lineHeight: 1.95, whiteSpace: "pre-wrap", color: C.ink2, borderTop: `1px solid ${C.line}`, paddingTop: 8 }}>{q.exp}</div>
              </Card>
            );
          })}
        </div>
        <div style={{ display: "grid", gap: 8, marginTop: 14 }}>
          <Btn tone="solid" full onClick={() => go({ name: "examPick", subject: sb.id })}>← 模試一覧へ</Btn>
          <Btn full onClick={() => go({ name: "modePick", subject: sb.id })}>{sb.short} メニューへ</Btn>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <div style={{ fontFamily: F.mono, fontSize: 11.5, color: C.ink2 }}>
          {sb.short} 模試 第{no}回　{isBq(idx) ? `B-${idx - sp.a + 1}` : `A-${idx + 1}`} / {items.length}
        </div>
        <div style={{ fontFamily: F.mono, fontSize: 14, color: left < 600 ? C.ng : C.ink }}>{mmss(left)}</div>
      </div>
      <div style={{ height: 5, background: C.line, borderRadius: 3, overflow: "hidden", marginBottom: 12 }}>
        <div style={{ width: `${((idx + 1) / items.length) * 100}%`, height: "100%", background: C.amber }} />
      </div>
      <Card>
        <div style={{ fontFamily: F.mono, fontSize: 10.5, color: C.amber, letterSpacing: ".12em" }}>
          {isBq(idx) ? "B 問題（1設問1点）" : "A 問題（5点）"}　{cur.area}
        </div>
        <div style={{ fontSize: 14, lineHeight: 2, whiteSpace: "pre-wrap", margin: "8px 0" }}>{cur.q}</div>
        {FIGS[cur.id] && <div>{FIGS[cur.id]}</div>}
        <div style={{ display: "grid", gap: 7, marginTop: 10 }}>
          {cur.ch.map((c, ci) => (
            <button key={ci} onClick={() => setPicks({ ...picks, [idx]: ci })}
              style={{
                textAlign: "left", padding: "10px 12px", borderRadius: 7, fontSize: 13.5, lineHeight: 1.8,
                border: `1.5px solid ${picks[idx] === ci ? C.amber : C.line}`,
                background: picks[idx] === ci ? "#F6F3EC" : C.card, color: C.ink,
              }}>
              <b style={{ fontFamily: F.mono, marginRight: 8, color: C.amber }}>{ci + 1}</b>{c}
            </button>
          ))}
        </div>
      </Card>
      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <Btn onClick={() => setIdx(Math.max(0, idx - 1))} style={{ flex: 1 }}>← 前</Btn>
        <Btn onClick={() => setIdx(Math.min(items.length - 1, idx + 1))} style={{ flex: 1 }}>次 →</Btn>
      </div>
      <div style={{ marginTop: 10, display: "grid", gridTemplateColumns: "repeat(10,1fr)", gap: 4 }}>
        {items.map((_, k) => (
          <button key={k} onClick={() => setIdx(k)} style={{
            padding: "6px 0", fontSize: 10.5, fontFamily: F.mono, borderRadius: 4,
            border: `1px solid ${k === idx ? C.amber : C.line}`,
            background: picks[k] !== undefined ? C.amber : C.card,
            color: picks[k] !== undefined ? "#fff" : C.ink2,
          }}>{k + 1}</button>
        ))}
      </div>
      <Btn tone="solid" full style={{ marginTop: 14 }} onClick={finish}>
        採点する（解答 {answered}/{items.length} 問）
      </Btn>
      <div style={{ fontSize: 11.5, color: C.ink2, textAlign: "center", marginTop: 6 }}>
        未解答の問題は 0 点として採点されます
      </div>
    </div>
  );
}


/* 出典コード（FK807 等）→ 令和8年7月期 のような表示名。
   F + 科目(K/A/B/Y) + 年(1桁:令和) + 期(01/02=1月期 第1/第2回, 07/08=7月期 第1/第2回) */
function examLabel(code) {
  const m = /^F[KABY](\d)(\d{2})$/.exec(code || "");
  if (!m) return null;
  const y = parseInt(m[1], 10), p = m[2];
  const mon = (p === "01" || p === "02") ? "1月期" : "7月期";
  const sess = (p === "02" || p === "08") ? "（第2回）" : "";
  return { label: `令和${y}年${mon}${sess}`, year: 2018 + y, period: p, sort: y * 100 + parseInt(p, 10) };
}
/* ドリル問題の q 先頭【FB401 A-1】や、追加過去問の year/period/no から回次情報を取る */
function examMeta(q) {
  if (q.year && q.period) {
    const y = parseInt(q.year.slice(1), 10);
    const mon = (q.period === "01" || q.period === "02") ? "1月期" : q.period === "07" || q.period === "08" ? "7月期" : q.period + "月期";
    return { label: `令和${y}年${mon}`, year: 2018 + y, period: q.period, sort: y * 100 + parseInt(q.period, 10), no: q.no || "" };
  }
  const m = /^【(F[KABY]\d{3})\s+([AB]-\d+)/.exec(q.q || "");
  if (!m) return null;
  const e = examLabel(m[1]);
  return e ? { ...e, no: m[2] } : null;
}
/* 科目ごとに回次でグループ化した過去問一覧（手書きの KAKOMON ＋ ドリル由来） */
function kakomonGroups(sid) {
  const g = {};
  (DRILL[sid] || []).forEach((q) => {
    const m = examMeta(q); if (!m) return;
    (g[m.label] = g[m.label] || { label: m.label, sort: m.sort, items: [] }).items.push({ q, no: m.no });
  });
  Object.values(g).forEach((x) => x.items.sort((a, b) => {
    const ka = a.no[0] + a.no.slice(2).padStart(2, "0"), kb = b.no[0] + b.no.slice(2).padStart(2, "0");
    return ka < kb ? -1 : 1;
  }));
  return Object.values(g).sort((a, b) => b.sort - a.sort);
}

function Kakomon({ subj, go, progress }) {
  const groups = useMemo(() => kakomonGroups(subj.id), [subj.id]);
  const [openG, setOpenG] = useState(groups.length ? groups[0].label : null);
  const [openQ, setOpenQ] = useState(null);
  const total = groups.reduce((a, g) => a + g.items.length, 0);
  const hand = (KAKOMON[subj.id] || []).length;
  return (
    <div>
      <Eyebrow>過去問 解説 — {subj.short}</Eyebrow>
      <h2 style={{ fontFamily: F.disp, fontSize: 20, margin: "0 0 4px" }}>{subj.name}</h2>
      <div style={{ fontSize: 12.5, color: C.ink2, marginBottom: 12 }}>
        {groups.length} 回次 ／ {total} 問。回次を開くと設問ごとの問題・正答・解説が読めます。
      </div>
      <Card style={{ marginBottom: 12 }}>
        <Eyebrow>年度別 試験問題・解答（公式PDF）</Eyebrow>
        <div style={{ display: "grid", gap: 6 }}>
          {YEARS.map((y) => (
            <a key={y.label} href={y.url} target="_blank" rel="noreferrer"
              style={{ display: "block", textDecoration: "none", border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 11px", background: "#fff" }}>
              <div style={{ fontSize: 13.5, color: C.ink }}>{y.label}　<span style={{ color: C.amber, fontFamily: F.mono, fontSize: 11 }}>問題／解答 →</span></div>
            </a>
          ))}
        </div>
        <Src>公益財団法人日本無線協会「試験問題と解答」{NICHIMU}</Src>
      </Card>
      <Eyebrow>回次別 設問解説</Eyebrow>
      <div style={{ display: "grid", gap: 8 }}>
        {groups.map((g) => {
          const isOpen = openG === g.label;
          const seen = g.items.filter(({ q }) => seenOf(progress, q.id).n > 0).length;
          return (
            <Card key={g.label} style={{ padding: 0, overflow: "hidden" }}>
              <button onClick={() => { setOpenG(isOpen ? null : g.label); setOpenQ(null); }}
                style={{ width: "100%", textAlign: "left", padding: "11px 13px", background: isOpen ? "#F6F3EC" : C.card, border: "none", borderBottom: isOpen ? `1px solid ${C.line}` : "none" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <span style={{ fontFamily: F.disp, fontSize: 16 }}>{g.label}</span>
                  <span style={{ fontFamily: F.mono, fontSize: 11, color: C.ink2 }}>{g.items.length} 問 ／ 着手 {seen}</span>
                </div>
              </button>
              {isOpen && (
                <div style={{ padding: "6px 10px 10px" }}>
                  {g.items.map(({ q, no }) => {
                    const qo = openQ === q.id;
                    const sn = seenOf(progress, q.id);
                    const pending = /順次追記/.test(q.exp || "");
                    return (
                      <div key={q.id} style={{ borderTop: `1px solid ${C.line}`, padding: "7px 0" }}>
                        <button onClick={() => setOpenQ(qo ? null : q.id)}
                          style={{ width: "100%", textAlign: "left", background: "none", border: "none", padding: 0, display: "flex", gap: 8, alignItems: "baseline" }}>
                          <span style={{ fontFamily: F.mono, fontSize: 11.5, color: C.amber, width: 40 }}>{no}</span>
                          <span style={{ flex: 1, fontSize: 13, lineHeight: 1.6, color: C.ink }}>
                            {(q.q || "").replace(/^【[^】]*】\s*/, "").slice(0, 46)}…
                          </span>
                          <span style={{ fontFamily: F.mono, fontSize: 10.5, color: sn.n ? (sn.ok / sn.n >= 0.6 ? C.ok : C.ng) : C.ink2, whiteSpace: "nowrap" }}>
                            {sn.n ? `${sn.n}回` : pending ? "解説準備中" : q.area}
                          </span>
                        </button>
                        {qo && (
                          <div style={{ marginTop: 8 }}>
                            <div style={{ fontSize: 13.5, lineHeight: 1.9, whiteSpace: "pre-wrap" }}>{q.q}</div>
                            {FIGS[q.id] && <div>{FIGS[q.id]}</div>}
                            <div style={{ display: "grid", gap: 4, margin: "8px 0" }}>
                              {q.ch.map((c, ci) => (
                                <div key={ci} style={{ fontSize: 12.5, padding: "5px 8px", borderRadius: 5, background: ci === q.a ? "#E8F2FB" : "transparent", border: `1px solid ${ci === q.a ? C.ok : "transparent"}` }}>
                                  {ci + 1}　{c}
                                </div>
                              ))}
                            </div>
                            <div style={{ fontSize: 12.5, lineHeight: 1.95, whiteSpace: "pre-wrap", color: C.ink2, borderTop: `1px solid ${C.line}`, paddingTop: 8 }}>{q.exp}</div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          );
        })}
      </div>
      <Btn full style={{ marginTop: 12 }} onClick={() => go({ name: "modePick", subject: subj.id })}>← {subj.short} メニューへ</Btn>
    </div>
  );
}

function Horei({ go }) {
  return (
    <div>
      <Eyebrow>電波法 条文</Eyebrow>
      <h2 style={{ fontFamily: F.disp, fontSize: 20, margin: "0 0 4px" }}>頻出条文（原文）</h2>
      <div style={{ fontSize: 12.5, color: C.ink2, marginBottom: 14, lineHeight: 1.8 }}>
        法令には著作権が及ばないため、条文をそのまま収録しています。改正の可能性があるため、直前期は e-Gov で最終確認してください。
      </div>
      <div style={{ display: "grid", gap: 10 }}>
        {HOREI.map((h) => (
          <Card key={h.no}>
            <div style={{ fontFamily: F.mono, fontSize: 11, color: C.amber }}>電波法 {h.no}</div>
            <div style={{ fontFamily: F.disp, fontSize: 16, margin: "3px 0 8px" }}>{h.title}</div>
            <div style={{ fontSize: 13.5, lineHeight: 2.0, whiteSpace: "pre-wrap", fontFamily: F.disp }}>{h.text}</div>
          </Card>
        ))}
      </div>
      <Card style={{ marginTop: 12 }}>
        <Src>
          電波法（昭和25年法律第131号）。e-Gov法令検索 <a href={EGOV} target="_blank" rel="noreferrer" style={{ color: C.amber }}>{EGOV}</a>
          。2026年12月2日に e-Gov 法令検索（法令API）の現行条文と照合済み。附則上の最新改正は令和8年法律第27号（第16次地方分権一括法・法102条の2第3項の字句削除、R8.6.3公布）。抜粋箇所は「（略）」を明示。
        </Src>
      </Card>
    </div>
  );
}

function SetPick({ subj, go, progress }) {
  const pool = DRILL[subj.id] || [];
  return (
    <div>
      <Eyebrow>ドリル演習 — {subj.short}</Eyebrow>
      <h2 style={{ fontFamily: F.disp, fontSize: 20, margin: "0 0 4px" }}>{subj.name}</h2>
      <div style={{ fontSize: 12.5, color: C.ink2, marginBottom: 14 }}>収録分野：{subj.areas.join("・")}</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 8 }}>
        {Array.from({ length: setsOf(subj.id) }).map((_, i) => {
          const n = i + 1;
          const qs = pool.filter((q) => q.set === n);
          const rec = progress[`${subj.id}:${n}`];
          const ready = qs.length > 0;
          return (
            <Btn key={n} full tone={ready ? "line" : "ghost"}
              onClick={() => ready && go({ name: "quiz", subject: subj.id, set: n })}
              style={{ opacity: ready ? 1 : 0.45, cursor: ready ? "pointer" : "default", padding: 12 }}>
              <div style={{ fontFamily: F.mono, fontSize: 11, color: C.teal }}>SET {String(n).padStart(2, "0")}</div>
              <div style={{ fontSize: 13, marginTop: 3 }}>{ready ? `${qs.length} 問` : "準備中"}</div>
              {rec && <div style={{ fontFamily: F.mono, fontSize: 12, color: rec.score >= 6 ? C.ok : C.ng, marginTop: 3 }}>{rec.score}/{rec.total} 正解</div>}
            </Btn>
          );
        })}
      </div>
    </div>
  );
}

function Quiz({ subj, setNo, go, progress, save }) {
  const qs = useMemo(() => (DRILL[subj.id] || []).filter((q) => q.set === setNo), [subj, setNo]);
  const [idx, setIdx] = useState(0);
  const [picks, setPicks] = useState({});
  const [done, setDone] = useState(false);
  const q = qs[idx];
  const picked = picks[q?.id];

  const finish = async (fp) => {
    const score = qs.filter((x) => fp[x.id] === x.a).length;
    setDone(true);
    let _p = { ...progress };
    qs.forEach((x, k) => { _p = markAnswer(_p, subj.id, x.id, picks[k] === x.a); });
    progress = _p;
    await save({ ...progress, [`${subj.id}:${setNo}`]: {
      score, total: qs.length,
      areas: qs.map((x) => ({ area: x.area, ok: fp[x.id] === x.a })),
      at: new Date().toISOString().slice(0, 10) } });
  };

  if (done) {
    const score = qs.filter((x) => picks[x.id] === x.a).length;
    return (
      <div>
        <Eyebrow>SET {String(setNo).padStart(2, "0")} — 解説</Eyebrow>
        <Card style={{ marginBottom: 14 }}>
          <div style={{ fontFamily: F.disp, fontSize: 30 }}>{score}<span style={{ fontSize: 17, color: C.ink2 }}> / {qs.length} 正解</span></div>
          <div style={{ fontSize: 13, color: score >= 6 ? C.ok : C.ng, marginTop: 4 }}>
            {score >= 6 ? "合格ラインの6割を確保。取りこぼした分野を下で潰す。" : "6割未満。解説を読んでから同じセットをもう一度。"}
          </div>
        </Card>
        {qs.map((x, i) => {
          const ok = picks[x.id] === x.a;
          return (
            <Card key={x.id} style={{ borderLeft: `4px solid ${ok ? C.ok : C.ng}`, marginBottom: 10 }}>
              <div style={{ fontFamily: F.mono, fontSize: 11, color: ok ? C.ok : C.ng }}>Q{i + 1} {ok ? "正解" : "不正解"}　／　{x.area}</div>
              <div style={{ fontSize: 14, lineHeight: 1.8, margin: "6px 0 0" }}>{x.q}</div>
              {FIGS[x.id]}
              <div style={{ fontSize: 13.5, color: C.teal, marginTop: 8 }}>正答：{x.a + 1}　{x.ch[x.a]}</div>
              {!ok && picks[x.id] !== undefined && (
                <div style={{ fontSize: 13, color: C.ng }}>あなたの解答：{picks[x.id] + 1}　{x.ch[picks[x.id]]}</div>
              )}
              <div style={{ fontSize: 13.5, lineHeight: 1.95, marginTop: 8, whiteSpace: "pre-wrap" }}>{x.exp}</div>
              <Src>{x.src}</Src>
            </Card>
          );
        })}
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <Btn full onClick={() => { setIdx(0); setPicks({}); setDone(false); }}>もう一度この10問</Btn>
          <Btn full tone="solid" onClick={() => go({ name: "setPick", subject: subj.id })}>セット一覧へ</Btn>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10 }}>
        <div style={{ fontFamily: F.mono, fontSize: 11, color: C.teal }}>{subj.short}　SET {String(setNo).padStart(2, "0")}　Q{idx + 1}/{qs.length}</div>
        <div style={{ fontFamily: F.mono, fontSize: 11, color: C.amber }}>{q.area}</div>
      </div>
      <Card>
        <div style={{ fontSize: 15, lineHeight: 1.9 }}>{q.q}</div>
        {FIGS[q.id]}
        <div style={{ display: "grid", gap: 8, marginTop: 14 }}>
          {q.ch.map((c, i) => {
            let bg = "#fff", bd = C.line, col = C.ink;
            if (picked !== undefined) {
              if (i === q.a) { bg = "#EAF5EF"; bd = C.ok; col = C.ok; }
              else if (picked === i) { bg = "#FBECEB"; bd = C.ng; col = C.ng; }
            }
            return (
              <button key={i} onClick={() => picked === undefined && setPicks({ ...picks, [q.id]: i })}
                style={{ background: bg, border: `1px solid ${bd}`, color: col, borderRadius: 9, padding: "11px 12px",
                  textAlign: "left", fontFamily: F.body, fontSize: 14, lineHeight: 1.7,
                  cursor: picked === undefined ? "pointer" : "default", display: "flex", gap: 10 }}>
                <span style={{ fontFamily: F.mono, fontSize: 12, opacity: 0.7 }}>{i + 1}</span><span>{c}</span>
              </button>
            );
          })}
        </div>
        {picked !== undefined && (
          <div style={{ marginTop: 14 }}>
            <div style={{ fontFamily: F.mono, fontSize: 12, color: picked === q.a ? C.ok : C.ng }}>
              {picked === q.a ? "正解" : `不正解 — 正答は ${q.a + 1}`}
            </div>
            <Btn tone="solid" full onClick={() => idx + 1 < qs.length ? setIdx(idx + 1) : finish(picks)}
              style={{ marginTop: 10, textAlign: "center" }}>
              {idx + 1 < qs.length ? "次の問題へ" : "10問の解説を開く"}
            </Btn>
          </div>
        )}
      </Card>
    </div>
  );
}


/* ---- 類似問題：パターン一覧（分野別） ---- */
function PatternPick({ subj, go, progress }) {
  const pats = PATTERNS[subj.id] || [];
  const byArea = {};
  pats.forEach((x) => { (byArea[x.area] = byArea[x.area] || []).push(x); });
  return (
    <div>
      <Eyebrow>類似問題 — {subj.short}</Eyebrow>
      <h2 style={{ fontFamily: F.disp, fontSize: 20, margin: "0 0 4px" }}>{subj.name}</h2>
      <div style={{ fontSize: 12.5, color: C.ink2, marginBottom: 14, lineHeight: 1.8 }}>
        1パターン＝同じ公式の数値違い4問。公式カードを見てから連続で解きます。
      </div>
      {Object.entries(byArea).map(([area, list]) => (
        <div key={area} style={{ marginBottom: 16 }}>
          <div style={{ fontFamily: F.mono, fontSize: 11, color: C.teal, marginBottom: 6 }}>{area}</div>
          <div style={{ display: "grid", gap: 8 }}>
            {list.map((pt) => (
              <Btn key={pt.id} full onClick={() => go({ name: "patternRun", subject: subj.id, pid: pt.id })}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontFamily: F.disp, fontSize: 16 }}>{pt.title}</div>
                    <div style={{ fontFamily: F.mono, fontSize: 11, color: C.ink2, marginTop: 4, lineHeight: 1.6 }}>{pt.formula}</div>
                  </div>
                  <FreqBadge level={pt.freq} />
                </div>
                <div style={{ fontSize: 11.5, color: C.ink2, marginTop: 6 }}>{pt.v.length} 問</div>
                {pt.hits && (
                  <div style={{ fontFamily: F.mono, fontSize: 10.5, color: C.ng, marginTop: 4 }}>実測 {pt.hits}</div>
                )}
                {progress && progress[`pat:${pt.id}`] && (
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, paddingTop: 8, borderTop: `1px dashed ${C.line}` }}>
                    <span style={{ fontFamily: F.mono, fontSize: 11,
                      color: progress[`pat:${pt.id}`].score === pt.v.length ? C.ok : C.ng }}>
                      前回 {progress[`pat:${pt.id}`].score}/{progress[`pat:${pt.id}`].total}
                    </span>
                    {progress[`pat:${pt.id}`].wrong.length > 0 && (
                      <span onClick={(e) => { e.stopPropagation(); go({ name: "patternRun", subject: subj.id, pid: pt.id, reviewOnly: true }); }}
                        style={{ fontSize: 11.5, color: "#fff", background: C.ng, borderRadius: 5, padding: "3px 9px", cursor: "pointer" }}>
                        間違えた {progress[`pat:${pt.id}`].wrong.length} 問だけ解き直す
                      </span>
                    )}
                  </div>
                )}
              </Btn>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---- 類似問題：連続演習 ---- */
function PatternRun({ subj, pid, go, progress, save, reviewOnly }) {
  const ptBase = (PATTERNS[subj.id] || []).find((x) => x.id === pid);
  const rec = progress && progress[`pat:${pid}`];
  const pt = useMemo(() => {
    if (!ptBase) return null;
    if (reviewOnly && rec && rec.wrong && rec.wrong.length) {
      return { ...ptBase, v: rec.wrong.map((k) => ptBase.v[k]).filter(Boolean) };
    }
    return ptBase;
  }, [ptBase, reviewOnly, rec]);
  const [i, setI] = useState(0);
  const [picks, setPicks] = useState({});
  const [showF, setShowF] = useState(true);
  if (!pt || !pt.v.length) return null;
  const q = pt.v[i];
  const picked = picks[i];
  const solved = Object.keys(picks).length;
  const correct = pt.v.filter((_, k) => picks[k] === pt.v[k].a).length;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <div style={{ fontFamily: F.mono, fontSize: 11, color: C.teal }}>
          {subj.short}　{pt.area}　{i + 1}/{pt.v.length}
          {reviewOnly && <span style={{ color: C.ng, marginLeft: 6 }}>復習モード</span>}
        </div>
        <FreqBadge level={pt.freq} small />
      </div>

      <div style={{ background: "#F6F3EC", border: `1px solid ${C.amber}`, borderRadius: 12, padding: 14, marginBottom: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontFamily: F.disp, fontSize: 17, color: C.amber }}>{pt.title}</div>
          <button onClick={() => setShowF(!showF)}
            style={{ background: "none", border: `1px solid ${C.amber}`, color: C.amber, borderRadius: 6,
              fontSize: 11, padding: "3px 8px", cursor: "pointer", fontFamily: F.body }}>
            {showF ? "公式を隠す" : "公式を見る"}
          </button>
        </div>
        {showF && (
          <>
            <div style={{ fontFamily: F.mono, fontSize: 12.5, lineHeight: 1.9, marginTop: 8, color: C.ink }}>{pt.formula}</div>
            <div style={{ fontSize: 12.5, lineHeight: 1.8, marginTop: 8, color: C.ink2 }}>{pt.tips}</div>
            {pt.hits && (
              <div style={{ fontFamily: F.mono, fontSize: 11, color: C.ng, marginTop: 8, lineHeight: 1.7 }}>
                実測出題回数：{pt.hits}
              </div>
            )}
            {pt.fig && PFIGS[pt.fig]}
          </>
        )}
      </div>

      <Card>
        <div style={{ fontSize: 15, lineHeight: 1.9 }}>{q.q}</div>
        <div style={{ display: "grid", gap: 8, marginTop: 14 }}>
          {q.ch.map((c, k) => {
            let bg = "#fff", bd = C.line, col = C.ink;
            if (picked !== undefined) {
              if (k === q.a) { bg = "#EAF5EF"; bd = C.ok; col = C.ok; }
              else if (picked === k) { bg = "#FBECEB"; bd = C.ng; col = C.ng; }
            }
            return (
              <button key={k} onClick={() => picked === undefined && setPicks({ ...picks, [i]: k })}
                style={{ background: bg, border: `1px solid ${bd}`, color: col, borderRadius: 9, padding: "11px 12px",
                  textAlign: "left", fontFamily: F.body, fontSize: 14, lineHeight: 1.7,
                  cursor: picked === undefined ? "pointer" : "default", display: "flex", gap: 10 }}>
                <span style={{ fontFamily: F.mono, fontSize: 12, opacity: 0.7 }}>{k + 1}</span><span>{c}</span>
              </button>
            );
          })}
        </div>
        {picked !== undefined && (
          <div style={{ marginTop: 14 }}>
            <div style={{ fontFamily: F.mono, fontSize: 12, color: picked === q.a ? C.ok : C.ng }}>
              {picked === q.a ? "正解" : `不正解 — 正答は ${q.a + 1}`}
            </div>
            <div style={{ fontSize: 13.5, lineHeight: 1.95, marginTop: 8, whiteSpace: "pre-wrap" }}>{q.w}</div>
            <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
              {i + 1 < pt.v.length ? (
                <Btn tone="amber" full onClick={() => setI(i + 1)} style={{ textAlign: "center" }}>
                  同じ公式で次の数値へ →
                </Btn>
              ) : (
                <Btn tone="solid" full style={{ textAlign: "center" }}
                  onClick={async () => {
                    if (save && !reviewOnly) {
                      const wrong = pt.v.map((_, k) => k).filter((k) => picks[k] !== pt.v[k].a);
                      await save({ ...progress, [`pat:${pid}`]: {
                        subj: subj.id, title: pt.title, score: correct, total: pt.v.length,
                        wrong, at: new Date().toISOString().slice(0, 10) } });
                    }
                    go({ name: "patternPick", subject: subj.id });
                  }}>
                  {correct}/{pt.v.length} 正解 — 記録してパターン一覧へ
                </Btn>
              )}
            </div>
          </div>
        )}
      </Card>

      <div style={{ display: "flex", gap: 6, marginTop: 12, justifyContent: "center" }}>
        {pt.v.map((_, k) => (
          <div key={k} style={{ width: 26, height: 5, borderRadius: 3,
            background: picks[k] === undefined ? "#DCE4EA" : picks[k] === pt.v[k].a ? C.ok : C.ng }} />
        ))}
      </div>
      {solved > 0 && (
        <div style={{ textAlign: "center", fontFamily: F.mono, fontSize: 11, color: C.ink2, marginTop: 6 }}>
          {correct} / {solved} 正解
        </div>
      )}
    </div>
  );
}


/* ---- 分析：次にやるべきこと（弱点から直接ジャンプ） ---- */
function TodoCard({ progress, go }) {
  const weak = useMemo(() => {
    const rows = [];
    Object.entries(progress || {}).forEach(([k, v]) => {
      if (!k.startsWith("pat:") || !v.wrong || !v.wrong.length) return;
      const pid = k.slice(4);
      const pt = (PATTERNS[v.subj] || []).find((x) => x.id === pid);
      if (!pt) return;
      rows.push({ pid, subj: v.subj, pt, wrong: v.wrong.length, total: v.total, at: v.at });
    });
    const order = { S: 0, A: 1, B: 2, C: 3, "-": 4 };
    return rows.sort((a, b) =>
      (b.wrong / b.total) - (a.wrong / a.total) || order[a.pt.freq] - order[b.pt.freq]).slice(0, 6);
  }, [progress]);

  const untouched = useMemo(() => {
    const rows = [];
    SUBJECTS.forEach((sj) => (PATTERNS[sj.id] || []).forEach((pt) => {
      if (pt.freq === "S" && !(progress || {})[`pat:${pt.id}`]) rows.push({ subj: sj, pt });
    }));
    return rows.slice(0, 4);
  }, [progress]);

  if (!weak.length && !untouched.length) return null;

  return (
    <Card style={{ marginBottom: 12, borderLeft: `4px solid ${C.amber}` }}>
      <Eyebrow>次にやるべきこと</Eyebrow>
      {weak.length > 0 && (
        <>
          <div style={{ fontSize: 12.5, color: C.ink2, lineHeight: 1.8, marginBottom: 8 }}>
            取りこぼしのあるパターン。間違えた問題だけを解き直せます。
          </div>
          {weak.map((w, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 0",
              borderBottom: i < weak.length - 1 ? `1px solid ${C.line}` : "none" }}>
              <FreqBadge level={w.pt.freq} small />
              <div style={{ flex: 1, fontSize: 13, lineHeight: 1.5 }}>
                {w.pt.title}
                <div style={{ fontFamily: F.mono, fontSize: 10.5, color: C.ng }}>{w.wrong}/{w.total} 誤答（{w.at}）</div>
              </div>
              <button onClick={() => go({ name: "patternRun", subject: w.subj, pid: w.pid, reviewOnly: true })}
                style={{ background: C.ng, color: "#fff", border: "none", borderRadius: 6,
                  fontSize: 11.5, padding: "5px 10px", cursor: "pointer", fontFamily: F.body, whiteSpace: "nowrap" }}>
                解き直す
              </button>
            </div>
          ))}
        </>
      )}
      {untouched.length > 0 && (
        <div style={{ marginTop: weak.length ? 14 : 0 }}>
          <div style={{ fontSize: 12.5, color: C.ink2, lineHeight: 1.8, marginBottom: 8 }}>
            まだ手を付けていない毎回級（S）のパターン。優先度が最も高いものです。
          </div>
          {untouched.map((u, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 0" }}>
              <span style={{ fontFamily: F.mono, fontSize: 10.5, color: C.teal, width: 34 }}>{u.subj.short}</span>
              <div style={{ flex: 1, fontSize: 13 }}>{u.pt.title}</div>
              <button onClick={() => go({ name: "patternRun", subject: u.subj.id, pid: u.pt.id })}
                style={{ background: C.amber, color: "#fff", border: "none", borderRadius: 6,
                  fontSize: 11.5, padding: "5px 10px", cursor: "pointer", fontFamily: F.body, whiteSpace: "nowrap" }}>
                やる
              </button>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

/* ---------- 分析 ---------- */
function Analysis({ progress, go }) {
  const stats = useMemo(() => {
    const bySubj = {};
    SUBJECTS.forEach((s) => { bySubj[s.id] = { areas: {}, ok: 0, n: 0 }; });
    Object.entries(progress).forEach(([k, v]) => {
      const sid = k.split(":")[0];
      if (!bySubj[sid] || !v.areas) return;
      v.areas.forEach(({ area, ok }) => {
        const a = bySubj[sid].areas[area] || { ok: 0, n: 0 };
        a.n++; if (ok) a.ok++;
        bySubj[sid].areas[area] = a;
        bySubj[sid].n++; if (ok) bySubj[sid].ok++;
      });
    });
    return bySubj;
  }, [progress]);

  const weak = useMemo(() => {
    const rows = [];
    SUBJECTS.forEach((s) => Object.entries(stats[s.id].areas).forEach(([area, a]) => {
      rows.push({ subj: s.short, area, rate: a.ok / a.n, n: a.n });
    }));
    return rows.sort((x, y) => x.rate - y.rate).slice(0, 5);
  }, [stats]);

  const anySolved = Object.keys(progress).length > 0;

  return (
    <div>
      <Eyebrow>分析</Eyebrow>
      <h2 style={{ fontFamily: F.disp, fontSize: 20, margin: "0 0 14px" }}>出題傾向と自分の位置</h2>

      <Card style={{ marginBottom: 12 }}>
        <Eyebrow>A問題の分野別 出題数の目安</Eyebrow>
        {SUBJECTS.map((s) => {
          const tot = s.mix.reduce((a, b) => a + b.n, 0);
          return (
            <div key={s.id} style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 13.5, marginBottom: 5 }}>{s.name}　<span style={{ fontFamily: F.mono, fontSize: 11, color: C.ink2 }}>A{tot}問</span></div>
              <div style={{ display: "flex", height: 16, borderRadius: 4, overflow: "hidden", border: `1px solid ${C.line}` }}>
                {s.mix.map((m, i) => (
                  <div key={m.a} title={m.a} style={{ flex: m.n, background: i % 2 ? C.teal : C.amber, opacity: 1 - i * 0.13 }} />
                ))}
              </div>
              <div style={{ fontSize: 11, color: C.ink2, marginTop: 4, lineHeight: 1.7 }}>
                {s.mix.map((m) => `${m.a} ${m.n}`).join("　/　")}
              </div>
            </div>
          );
        })}
        <Src>各回の公式問題（日本無線協会）における分野構成を集計した概算値。回次により±1〜2問の変動があります。</Src>
      </Card>

      <Card style={{ marginBottom: 12 }}>
        <Eyebrow>自分の分野別 正答率</Eyebrow>
        {!anySolved && <div style={{ fontSize: 13, color: C.ink2, lineHeight: 1.8 }}>まだデータがありません。ドリルを1セット解くとここに集計されます。</div>}
        {anySolved && SUBJECTS.map((s) => {
          const d = stats[s.id];
          if (!d.n) return null;
          return (
            <div key={s.id} style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 13.5 }}>{s.name}　
                <span style={{ fontFamily: F.mono, color: d.ok / d.n >= 0.6 ? C.ok : C.ng }}>
                  {Math.round((d.ok / d.n) * 100)}%
                </span>
                <span style={{ fontFamily: F.mono, fontSize: 11, color: C.ink2 }}>（{d.ok}/{d.n}）</span>
              </div>
              {Object.entries(d.areas).map(([area, a]) => (
                <div key={area} style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 5 }}>
                  <div style={{ fontSize: 11.5, width: 110, color: C.ink2 }}>{area}</div>
                  <div style={{ flex: 1, height: 8, background: "#DCE4EA", borderRadius: 4 }}>
                    <div style={{ width: `${(a.ok / a.n) * 100}%`, height: 8, borderRadius: 4, background: a.ok / a.n >= 0.6 ? C.ok : C.ng }} />
                  </div>
                  <div style={{ fontFamily: F.mono, fontSize: 11, width: 34, textAlign: "right" }}>{a.ok}/{a.n}</div>
                </div>
              ))}
            </div>
          );
        })}
      </Card>

      {weak.length > 0 && (
        <Card style={{ marginBottom: 12 }}>
          <Eyebrow>次に潰すべき分野</Eyebrow>
          {weak.map((w, i) => (
            <div key={i} style={{ display: "flex", justifyContent: "space-between", fontSize: 13.5, padding: "6px 0", borderBottom: i < weak.length - 1 ? `1px solid ${C.line}` : "none" }}>
              <span><span style={{ fontFamily: F.mono, fontSize: 11, color: C.teal }}>{w.subj}</span>　{w.area}</span>
              <span style={{ fontFamily: F.mono, color: w.rate >= 0.6 ? C.ok : C.ng }}>{Math.round(w.rate * 100)}%</span>
            </div>
          ))}
        </Card>
      )}

      <TodoCard progress={progress} go={go} />

      <Card style={{ marginBottom: 12 }}>
        <Eyebrow>実測：問番号スロットの固定性</Eyebrow>
        <div style={{ fontSize: 13, lineHeight: 1.9, marginBottom: 10 }}>
          令和8年7月期と令和8年1月期の基礎A問題を突き合わせたところ、<strong>問番号ごとに出題分野がほぼ固定</strong>されていることが分かりました。
        </div>
        {[["A-16", "15期中14回", "論理回路（真理値表・等価回路）"],
          ["A-6〜A-8", "15期すべて", "直列共振回路（f₀・Q・帯域幅）"],
          ["A-5", "15期すべて", "合成抵抗・最大電力・テブナン"],
          ["A-1〜A-4", "15期すべて", "磁気回路・電界・電磁力"],
          ["A-17/A-18", "8期", "指示計器・測定の誤差率"],
          ["A-13/A-15", "6期", "整流回路（倍電圧整流）"]].map(([no, a, b], i) => (
          <div key={i} style={{ display: "flex", gap: 8, fontSize: 12, padding: "5px 0", borderBottom: i < 5 ? `1px solid ${C.line}` : "none" }}>
            <span style={{ fontFamily: F.mono, color: C.amber, width: 46 }}>{no}</span>
            <span style={{ fontFamily: F.mono, color: C.ng, width: 52 }}>{a}</span>
            <span style={{ flex: 1, color: C.ink }}>{b}</span>
          </div>))}
        <div style={{ fontSize: 12.5, lineHeight: 1.85, marginTop: 10, color: C.ink }}>
          令和3年7月期第1回からの<strong>16期分すべて</strong>で検証したところ、論理回路は<strong>15期すべてで出題</strong>（うち14期は A-16 の同一スロット）、A-7（直列共振）・A-5（合成抵抗）・磁気回路も11期すべてで出題されていました。工学Bでも A-1 がマクスウェルの方程式で5回出題されています。
          <strong>直前期は「問番号ごとに何が出るか」を軸に総ざらいする</strong>のが最も効率的です。
        </div>
        <Src>令和8年7月期（FK807/FB807）と令和8年1月期（FK801/FB801）の設問を本アプリで突き合わせた実測結果。</Src>
      </Card>

      <Card style={{ marginBottom: 12, borderLeft: `4px solid ${C.ng}` }}>
        <Eyebrow>最重要：法改正で正誤が逆転する過去問</Eyebrow>
        <div style={{ fontSize: 13, lineHeight: 1.95 }}>
          「免許が効力を失ったときに免許人であった者が執るべき措置」は<strong>直近24期のうち11回</strong>出題され、
          いずれも「<strong>1箇月以内にその免許状を返納しなければならない</strong>」が<strong>正解肢</strong>でした
          （令和4年7月期第1回 A-1、同第2回 B-1/B-5、令和5年1月期第1回 B-2、令和5年7月期第2回 A-4、令和6年7月期 A-3、令和7年1月期 B-1、令和7年7月期 B-5）。
          <br /><br />
          しかし令和7年法律第27号（令和7年10月1日施行）で紙の免許状が廃止されたため、この選択肢は<strong>現行法ではすべて誤り</strong>になります。
          24期中11回という極めて高い頻度の論点がまるごと逆転するため、市販の過去問集をそのまま暗記すると確実に失点します。
          <br /><br />
          一方で選択肢オの「遅滞なく空中線の撤去その他の電波の発射を防止するために必要な措置を講じる」（法78条）は<strong>改正後も有効</strong>です。
          <br /><br />
          なお罰則の表記は、<strong>令和6年7月期 A-15・令和7年1月期 A-15 では「懲役」、令和7年7月期 A-2/B-4 では「拘禁刑」</strong>でした。
          令和7年6月1日の施行を境に、試験問題が正確に切り替わっています。<strong>法改正は施行日どおりに出題へ反映される</strong>という実証データです。
          免許状の廃止（令和7年10月1日施行）後の令和8年7月期（本アプリ収録の R8-07）では、法規20問にこの論点は出題されませんでした。次に出る際は新条文（免許記録）で問われます。
        </div>
        <Src>FY707 B-5・B-4 の設問と、電波法第24条・第78条・第110条（令和7年法律第27号による改正後）を照合した結果。</Src>
      </Card>

      <Card style={{ marginBottom: 12, borderLeft: `4px solid ${C.ng}` }}>
        <Eyebrow>実測：数値まで完全に同一の再出題（4例）</Eyebrow>
        <div style={{ fontSize: 13, lineHeight: 1.95, marginBottom: 10 }}>
          10期分（令和5年1月期第1回〜令和8年7月期）を突き合わせた結果、<strong>数値・図・選択肢まで同一の問題</strong>が40組見つかりました。
          <strong>3回以上出題されたもの</strong>が15件あり、倍電圧整流は6回、受信機入力電圧は4回。
          工学Bのマクスウェルの方程式は<strong>6回すべて A-1</strong>、基礎の論理回路は<strong>10期すべて A-16</strong> という完全な固定スロットも確認されました。
        </div>
        {[["工学A", "R07-01 A-1 → R08-07 A-1", "SFN回り込み（同じ A-1 スロット）"],
          ["工学A", "R07-01 A-20 → R08-07 A-20", "相互変調特性の測定（同じ A-20 スロット）"],
          ["工学B", "R07-07 A-10 → R08-07 A-9", "角すいホーン利得（14×24cm・6GHz・0.75/0.80）"],
          ["基礎", "R07-01 A-13 → R08-07 A-15", "倍電圧整流（巻数比280:560・100V）"],
          ["基礎", "R07-01 A-12 → R08-07 A-11", "MOS形FETの動作原理（図・選択肢とも同一）"],
          ["基礎", "R07-01 A-2 → R08-07 A-1", "電界分布から電位差（±40V/m・0.1〜0.4m）"],
          ["基礎", "R06-07 A-19 → R08-07 A-19", "リサジュー図形（同じ A-19 スロット・4期前）"],
          ["工学B", "R07-01 B-2 → R07-07 B-2", "TEM波（同じ B-2 スロット・連続する回）"],
          ["法規", "R07-01 B-1 → R07-07 B-5", "免許失効時の措置（選択肢ア〜オが同一）"],
          ["基礎", "R06-01 A-6 → R08-07 A-7", "皮相電力と力率（700√5・2/√5）"],
          ["基礎", "R06-01 A-7 → R08-07 A-8", "直列共振（2Ω・40/π²μF・4mH → 1250Hz・5π・250/π）"],
          ["工学A", "R06-07 A-19 → R08-07 A-19", "雑音電界強度測定器（同じ A-19 スロット）"],
          ["工学A", "R06-01 A-18 → R07-07 A-20", "AM受信機の近接周波数選択度"],
          ["工学A", "R06-01 B-4 → R07-07 A-18", "オシロスコープのプローブ補正"],
          ["基礎", "R05-07-2 A-13 → R07-01 A-13 → R08-07 A-15", "倍電圧整流（280:560）※3回出題"],
          ["基礎", "R05-07-2 A-19 → R06-01 A-19", "コイルの分布容量（457pF・112pF）"],
          ["基礎", "R05-07-2 B-4 → R08-07 A-12", "カスコード増幅回路"],
          ["基礎", "R05-07-1 A-3 → R08-07 A-5", "磁気回路の磁束（2μNIS/5l）※8期前"],
          ["基礎", "R05-01-2 A-2 → R07-01 A-2 → R08-07 A-1", "電界分布から電位差 ※3回"],
          ["基礎", "分布容量（数値違い）", "R05-01-2 A-17／R05-07-2 A-19／R06-01 A-19／R08-01 A-19 ※4回"],
          ["工学B", "R05-07-2 A-2 → R08-07 A-3", "線状アンテナの指向性 D(θ)"],
          ["工学A", "R05-07-2 A-8 → R08-07 A-7", "クワドラチャ検波器"],
          ["工学A", "R05-07-1 A-18 → R07-01 A-20 → R08-07 A-20", "相互変調特性の測定 ※3回"],
          ["工学A", "R05-07-1 A-19 → R06-07 A-19 → R08-07 A-19", "雑音電界強度測定器 ※3回"],
          ["工学A", "R05-07-1 B-4 → R07-07 B-5 → R08-07 A-17", "フラクショナルN型PLL ※3回"],
          ["工学A", "R05-07-1 A-10 → R08-07 A-9", "電流制限形保護回路"],
          ["工学A", "R05-07-1 A-8 → R07-07 A-7", "ニッケル水素蓄電池"]].map(([sj, ex, t], i) => (
          <div key={i} style={{ display: "flex", gap: 8, fontSize: 12, padding: "6px 0", borderBottom: i < 8 ? `1px solid ${C.line}` : "none" }}>
            <span style={{ fontFamily: F.mono, color: C.teal, width: 34 }}>{sj}</span>
            <span style={{ fontFamily: F.mono, color: C.ng, width: 150, fontSize: 10 }}>{ex}</span>
            <span style={{ flex: 1, color: C.ink }}>{t}</span>
          </div>))}
        <div style={{ fontSize: 13, lineHeight: 1.95, marginTop: 10 }}>
          いずれも<strong>3〜4期前（1年半〜2年前）</strong>からの再出題です。
          <br /><br />
          <br /><br />
          また、マクスウェルの方程式は令和7年7月期・令和8年1月期・令和8年7月期の<strong>3回連続でいずれも A-1</strong>、
          アンテナ利得の測定法も<strong>3回連続</strong>で出題されています。
          <br /><br />
          <strong>3〜4期前の問題は「本番でそのまま出る問題」</strong>と考えるべきです。
          直近1期を省くという学習法は、この実測とは整合しません。少なくとも直近4期、可能なら6期分を確保してください。
        </div>
        <Src>FK701/FK707/FK801/FK807 および FB707/FB801/FB807 の設問を本アプリで逐一比較した実測結果。</Src>
      </Card>

      <Card style={{ marginBottom: 12 }}>
        <Eyebrow>実測：ほぼ同一問題の再出題</Eyebrow>
        <div style={{ fontSize: 13, lineHeight: 1.9 }}>
          工学B 令和8年7月期 A-5 と 令和8年1月期 A-4 は、微小ダイポールと半波長ダイポールの電界強度比を問う問題で、
          与え条件（√5 = 2.24）まで一致していました。E₁ と E₂ の定義が入れ替わっているだけで、答えは互いに逆数（1.04 と 0.96）です。
          <br /><br />
          連続する回でこの水準の再出題があるため、<strong>「直近1期は出ないから省く」という学習法は取るべきではありません</strong>。
        </div>
        <Src>FB807 A-5 と FB801 A-4 の設問文を本アプリで比較した実測結果。</Src>
      </Card>

      <Card>
        <Eyebrow>推奨する学習順</Eyebrow>
        <div style={{ fontSize: 13.5, lineHeight: 1.95 }}>
          法規 → 基礎 → 工学A → 工学B。<br />
          法規は合格基準が60点と最も低く、条文の暗記で確実に得点できるため最初に固定するのが効率的。基礎は他3科目の計算土台になる。工学Aと工学Bは基礎の上に積むと定着が速い。
          科目合格は3年間有効なので、初回で法規＋基礎を確実に取り、次回で工学2科目に集中する二段構えも現実的な選択肢。
        </div>
        <Src>合格基準・科目合格の有効期間は日本無線協会「試験科目・合格基準等」による。学習順は本アプリの提案。</Src>
      </Card>
    </div>
  );
}
