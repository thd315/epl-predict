// EPL 예측게임 앱
// 데이터는 각 게임의 구글 Apps Script(?api=1)에서 받아온다. 순위·뉴스 자동 업데이트와 채점은 그쪽에서 처리한다.
const GAMES = {
  a: {
    label: "1안 · 주현종·송찬·주하종",
    api: "https://script.google.com/macros/s/AKfycbyg5jE27H1NlkiPIHAIfCNpUvI-Azs-VrFNvP94JprEWlLkYdarAXLvFdRlQVorFDzHNA/exec?api=1",
    form: "https://docs.google.com/forms/d/e/1FAIpQLSedf7gzfiaGOnRmUez7JItZsYklhl9ek_lqRJCyV8bZIqFHEQ/viewform",
    footer: "EPL 친구 3인 예측 게임 · 1안"
  },
  b: {
    label: "2안 · 송찬·강창규·유승현",
    api: "https://script.google.com/macros/s/AKfycbyff5P-NG91DT4ce0fsk8afJaX3CzKMC6zs4se4FN7SbPFOxO5c4pEV5Q133TeWHLwlVA/exec?api=1",
    form: "https://docs.google.com/forms/d/e/1FAIpQLScOfxJgY7zaImQF6j4nDvYn5hKX8PwVBCjQu6TzkcUSpY7QjQ/viewform",
    footer: "EPL 친구 3인 예측 게임 · 2안"
  }
};
const TEAMS = ["아스널","애스턴 빌라","본머스","브렌트퍼드","브라이턴","첼시","코벤트리","크리스털","에버턴","풀럼","헐 시티","입스위치","리즈","리버풀","맨시티","맨유","뉴캐슬","노팅엄","선덜랜드","토트넘"];
const SEG_NAMES = {1:"1구간 (1~13R)", 2:"2구간 (14~26R)", 3:"3구간 (27~38R)"};
const $ = id => document.getElementById(id);
function store(k, v){ try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }

// ---- 게임 선택 (주소 ?g=a 또는 ?g=b 로 바로 열 수 있음) ----
let GAME = new URLSearchParams(location.search).get("g");
if (!GAMES[GAME]) GAME = store("eplGame");
if (!GAMES[GAME]) GAME = "b";
function renderGames(){
  $("games").innerHTML = Object.keys(GAMES).map(k => "<button data-g='" + k + "' class='" + (k === GAME ? "on" : "") + "'>" + escapeHtml(GAMES[k].label) + "</button>").join("");
  $("games").querySelectorAll("button").forEach(b => b.onclick = () => { if (b.dataset.g === GAME) return; GAME = b.dataset.g; store("eplGame", GAME); D = null; state.tableView = null; state.pickSeg = null; renderGames(); applyGame(); main(); });
}
function applyGame(){
  const g = GAMES[GAME];
  $("formLink").href = g.form;
  $("footer").textContent = g.footer + " · 채점 기준 (강등권 3점 + 유럽대항전 7점 + 득점순위 6점 + 도움순위 6점) × 3구간";
  const cached = store("eplData_" + GAME);
  if (cached) { try { D = JSON.parse(cached); render(); } catch (e) { D = null; } }
  if (!D) { $("content").style.display = "none"; $("loadingMsg").style.display = "block"; $("loadingMsg").textContent = "데이터를 불러오는 중입니다..."; }
}

// ---- 테마 ----
let THEME = store("eplTheme") || "dark";
function applyTheme(){ document.documentElement.setAttribute("data-theme", THEME); $("themeBtn").textContent = THEME === "light" ? "🌙 다크" : "☀️ 라이트"; document.querySelector("meta[name=theme-color]").content = THEME === "light" ? "#ECEBF2" : "#17122F"; }
$("themeBtn").onclick = () => { THEME = THEME === "light" ? "dark" : "light"; store("eplTheme", THEME); applyTheme(); };

// ---- 탭 ----
const state = { tab: "table", tableView: null, kingView: "g", pickSeg: null };
function showTab(t){ state.tab = t; document.querySelectorAll("#tabs button").forEach(x => x.classList.toggle("on", x.dataset.tab === t)); document.querySelectorAll(".tab").forEach(s => s.classList.toggle("on", s.id === "tab-" + t)); store("eplTab", t); if (t === "news") markNewsSeen(); }
document.querySelectorAll("#tabs button").forEach(b => b.onclick = () => showTab(b.dataset.tab));

function escapeHtml(s){ return String(s == null ? "" : s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;"); }
function normTeam(s){ return String(s || "").replace(/\s/g, ""); }
function canonTeam(s){ return TEAMS.find(t => normTeam(t) === normTeam(s)) || String(s); }
function teamColor(name){ let h = 0; for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360; return "hsl(" + h + ",55%,45%)"; }
function safeImg(u){ u = String(u || ""); return /^https:\/\/([a-z0-9-]+\.)*(football-data\.org|googleusercontent\.com)\//i.test(u) ? u : ""; }
let CREST = {};
function crest(team, size){
  const u = CREST[normTeam(team)], s = size || 20, col = teamColor(String(team));
  if (u) return "<span class='crest' style='width:" + s + "px;height:" + s + "px'><img src='" + escapeHtml(u) + "' alt='' loading='lazy' onerror=\"this.parentNode.style.background='" + col + "';this.remove()\"></span>";
  return "<span class='crest' style='width:" + s + "px;height:" + s + "px;background:" + col + "'>" + escapeHtml(String(team).replace(/\s/g, "").slice(0, 1)) + "</span>";
}
function kst(t){ const k = new Date(new Date(t).getTime() + 9 * 3600e3); const dow = "일월화수목금토"[k.getUTCDay()]; return (k.getUTCMonth() + 1) + "." + String(k.getUTCDate()).padStart(2, "0") + "(" + dow + ") " + String(k.getUTCHours()).padStart(2, "0") + ":" + String(k.getUTCMinutes()).padStart(2, "0"); }
function ago(t){ const m = Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 60000)); return m < 1 ? "방금" : (m < 60 ? m + "분 전" : (m < 1440 ? Math.floor(m / 60) + "시간 전" : Math.floor(m / 1440) + "일 전")); }

// ---- 선수 이름 판정 (표기 차이 보정, 성만 적은 경우는 한 명으로 특정될 때만 인정) ----
const PLAYER_VARIANTS = [["홀란드","홀란"],["체르키","셰르키"],["세르키","셰르키"],["쉐르키","셰르키"],["요케레시","요케레스"],["교케레스","요케레스"],["세슈코","셰슈코"],["셰스코","셰슈코"],["이사크","이삭"],["외데가르드","외데고르"],["외데고르드","외데고르"],["외데가르","외데고르"],["트로사드","트로사르"],["살라흐","살라"],["치아구","티아구"],["페르난드스","페르난데스"],["벤자민","베냐민"],["니콜라스","니콜라"],["데클란","데클런"],["에바니우송","이바니우송"]];
function normPlayer(name){ let s = String(name || "").replace(/[\s.\-·']/g, "").toLowerCase(); PLAYER_VARIANTS.forEach(v => { s = s.split(v[0]).join(v[1]); }); return s; }
function suffixMatch(a, b){ if (!a || !b) return false; if (a === b) return true; const s = a.length <= b.length ? a : b, l = a.length <= b.length ? b : a; return s.length >= 2 && l.endsWith(s); }
function playerHit(pick, rankList, allNames){ const p = normPlayer(pick); if (!p) return false; const c = rankList.map(normPlayer); if (c.indexOf(p) !== -1) return true; const m = Array.from(new Set(allNames.map(normPlayer).filter(x => suffixMatch(p, x)))); return m.length === 1 && c.indexOf(m[0]) !== -1; }
function playerSame(pick, name, allNames){ const p = normPlayer(pick), n = normPlayer(name); if (!p || !n) return false; if (p === n) return true; if (!suffixMatch(p, n)) return false; return Array.from(new Set(allNames.map(normPlayer).filter(x => suffixMatch(p, x)))).length === 1; }
function allRankNames(r){ return [].concat((r && r[0]) || [], (r && r[1]) || [], (r && r[2]) || []); }
function rankScore(picks, ranks){ const all = allRankNames(ranks), pts = [3, 2, 1]; let t = 0; for (let i = 0; i < 3; i++) if (picks[i] && playerHit(picks[i], (ranks && ranks[i]) || [], all)) t += pts[i]; return t; }
function teamScore(picks, actual, need){ if (picks.length > need) return {score: 0, over: true}; const set = new Set((actual || []).map(normTeam)); return {score: picks.filter(t => set.has(normTeam(t))).length, over: false}; }
function rankedList(list, key){ const arr = list.filter(p => p[key] > 0).slice().sort((a, b) => b[key] - a[key]); arr.forEach(p => { p._r = 1 + arr.filter(q => q[key] > p[key]).length; }); return arr; }
function liveRanks(list, key){ const out = [[], [], []]; rankedList(list, key).forEach(p => { if (p._r <= 3) out[p._r - 1].push(p.name); }); return out; }

// ---- 데이터 ----
let D = null, M = null, loading = false;
async function fetchData(game){
  const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const slow = setTimeout(() => { if (!D) $("loadingMsg").textContent = "조금 더 걸리고 있어요. 잠시만 기다려 주세요..."; }, 12000);
  const timer = setTimeout(() => { if (ctl) ctl.abort(); }, 90000);
  try {
    const r = await fetch(GAMES[game].api + "&t=" + Date.now(), ctl ? {signal: ctl.signal} : undefined);
    if (!r.ok) throw new Error("서버 응답 " + r.status);
    const d = await r.json();
    if (d && d.error) throw new Error(d.error);
    return d;
  } finally { clearTimeout(slow); clearTimeout(timer); }
}
async function main(){
  if (loading) return; loading = true;
  const game = GAME;
  try {
    const d = await fetchData(game);
    if (game !== GAME) return;
    D = d; store("eplData_" + game, JSON.stringify(d)); render();
  } catch (e) {
    if (game !== GAME) return;
    if (!D) { $("loadingMsg").innerHTML = "데이터를 불러오지 못했습니다.<br><button class='btn' id='retryBtn' style='margin-top:12px'>다시 시도</button><br><span style='font-size:11px'>" + escapeHtml((e && e.message) || e) + "</span>"; const b = $("retryBtn"); if (b) b.onclick = main; }
    else $("updatedTxt").textContent = (navigator.onLine === false ? "오프라인 · 마지막으로 받은 데이터입니다" : "갱신 실패 · 잠시 후 다시 시도해 주세요");
  } finally { loading = false; }
}
function deadlineText(s){ const v = D && D.deadlines && D.deadlines[s]; const m = v && String(v).match(/^\d{4}-(\d{2})-(\d{2})T(\d{2}):(\d{2})/); return m ? (Number(m[1]) + "월 " + Number(m[2]) + "일 " + m[3] + ":" + m[4]) : ""; }

function compute(){
  const P = D.participants, g = D.graded, L = D.live && D.live.table && D.live.table.length ? D.live : null;
  CREST = {};
  if (L) { L.table.forEach(r => { const u = safeImg(r.crest); if (u) CREST[normTeam(r.team)] = u; }); (L.scorers || []).forEach(s => { const u = safeImg(s.crest); if (u && !CREST[normTeam(s.team)]) CREST[normTeam(s.team)] = u; }); }
  const firsts = P.map(n => n.charAt(0));
  const rows = P.map((name, i) => {
    const segScores = {1:0, 2:0, 3:0}, segDetail = {1:null, 2:null, 3:null};
    [1,2,3].forEach(s => {
      const sub = (D.subs[name] || {})[s]; if (!sub) return;
      if (sub.hidden) { segDetail[s] = {hidden: true}; return; }
      const R = g[s] ? D.results[s] : null;
      if (R) { const a = teamScore(sub.relegation, R.relegation, 3), b = teamScore(sub.europe, R.europe, 7), c = rankScore(sub.scorerPicks, R.scorer), d = rankScore(sub.assistPicks, R.assist); segScores[s] = a.score + b.score + c + d; segDetail[s] = {rel: a.score, eur: b.score, sc: c, as: d, sub: sub}; }
      else segDetail[s] = {rel: 0, eur: 0, sc: 0, as: 0, sub: sub};
    });
    return {name, short: firsts.filter(f => f === firsts[i]).length > 1 ? name.slice(1) : name.charAt(0), segScores, segDetail, total: segScores[1] + segScores[2] + segScores[3]};
  });
  const visible = s => P.some(n => { const x = (D.subs[n] || {})[s]; return x && !x.hidden; });
  const liveSeg = [3,2,1].find(s => !g[s] && D.revealed[s] && visible(s)) || 0;
  const badgeSeg = liveSeg || [3,2,1].find(s => visible(s)) || 0;
  const liveR = L ? {relegation: L.table.filter(t => t.pos >= 18).map(t => t.team), europe: L.table.filter(t => t.pos <= 7).map(t => t.team), scorer: liveRanks(L.scorers || [], "g"), assist: liveRanks(L.scorers || [], "a")} : null;
  rows.forEach(r => {
    r.live = 0;
    if (liveSeg && liveR) { const sub = (D.subs[r.name] || {})[liveSeg]; if (sub && !sub.hidden) r.live = teamScore(sub.relegation, liveR.relegation, 3).score + teamScore(sub.europe, liveR.europe, 7).score + rankScore(sub.scorerPicks, liveR.scorer) + rankScore(sub.assistPicks, liveR.assist); }
    r.expected = r.total + r.live;
  });
  rows.forEach(r => { r.rank = 1 + rows.filter(x => x.total > r.total).length; r.mrank = 1 + rows.filter(x => x.expected > r.expected).length; });
  const byMedal = rows.slice().sort((a, b) => a.mrank - b.mrank || b.total - a.total || P.indexOf(a.name) - P.indexOf(b.name));
  const byRank = rows.slice().sort((a, b) => a.rank - b.rank || b.expected - a.expected || P.indexOf(a.name) - P.indexOf(b.name));
  const gradedSegs = [1,2,3].filter(s => g[s]);
  M = {P, g, L, rows, byMedal, byRank, liveSeg, badgeSeg, liveR, gradedSegs, lastGraded: gradedSegs.length ? gradedSegs[gradedSegs.length - 1] : 0};
}
function medalCls(k){ return k === 1 ? "gold" : (k === 2 ? "silver" : (k === 3 ? "bronze" : "plain")); }
function badge(r, hit, title){ return "<span class='bd " + medalCls(r.mrank) + (hit ? "" : " dim") + "'" + (title ? " title='" + escapeHtml(title) + "'" : "") + ">" + escapeHtml(r.short) + "</span>"; }

function renderHeader(){
  const L = M.L;
  $("updatedTxt").textContent = L ? "🔄 " + ago(L.at) + " 자동 업데이트" : "자동 순위 데이터 준비 중";
  if (L && L.matchday) { const md = L.matchday, seg = md <= 13 ? 1 : (md <= 26 ? 2 : 3); $("progTxt").textContent = md + "R / 38R 진행 중 · " + seg + "구간"; $("progBar").style.width = Math.min(100, md / 38 * 100) + "%"; $("progWrap").style.display = "block"; }
  else $("progWrap").style.display = "none";
  const now = Date.now(); let html = "";
  Object.keys(D.deadlines || {}).forEach(k => {
    const s = Number(k), t = new Date(D.deadlines[k]).getTime(); if (!t || t <= now) return;
    const missing = M.P.filter(n => !(D.subs[n] || {})[s]);
    html += s + "구간 마감 D-" + Math.ceil((t - now) / 864e5) + " (" + deadlineText(s) + ") · " + (missing.length ? "미제출: " + missing.map(escapeHtml).join(", ") : "전원 제출 완료");
  });
  $("deadlineBox").style.display = html ? "block" : "none"; $("deadlineBox").innerHTML = html;
  $("medalStrip").innerHTML = "<span>친구 실시간 순위</span>" + M.byMedal.map(r => "<span class='m'>" + badge(r, true, "") + escapeHtml(r.name) + " <b>" + r.mrank + "위</b> <span style='color:var(--sub)'>" + r.expected + "점</span></span>").join("");
}

function zoneOf(pos, inEur, inRel){ if (inRel) return "z-rel"; if (!inEur) return ""; return pos <= 4 ? "z-ucl" : (pos <= 6 ? "z-uel" : "z-uecl"); }
function badgesFor(team, seg, live){
  if (!seg) return "";
  const R = live ? M.liveR : D.results[seg], tn = normTeam(team);
  return M.byMedal.map(r => {
    const sub = (D.subs[r.name] || {})[seg]; if (!sub || sub.hidden) return "";
    const e = sub.europe.some(t => normTeam(t) === tn), l = sub.relegation.some(t => normTeam(t) === tn); if (!e && !l) return "";
    const hit = !!R && ((e && (R.europe || []).some(t => normTeam(t) === tn)) || (l && (R.relegation || []).some(t => normTeam(t) === tn)));
    return badge(r, hit, r.name + " · " + (e ? "유럽권" : "강등권") + " 예측" + (hit ? " (맞는 중)" : ""));
  }).join("");
}
function stRow(r, seg, live){
  let ch = "<span class='eq'>–</span>";
  if (live && r.prev) { const d = r.prev - r.pos; if (d > 0) ch = "<span class='up' title='" + r.prev + "위 → " + r.pos + "위'>▲" + d + "</span>"; else if (d < 0) ch = "<span class='dn' title='" + r.prev + "위 → " + r.pos + "위'>▼" + (-d) + "</span>"; }
  const info = r.info || {};
  let nx = "";
  if (info.next) { const n = info.next; nx = "<div class='nx'>" + (n.live ? "<span class='livetag'>● 진행 중</span> vs " : "다음 · ") + crest(n.opp, 14) + escapeHtml(n.opp) + (n.home ? " (홈)" : " (원정)") + (n.live ? "" : " · " + kst(n.t)) + "</div>"; }
  const f5 = (info.last || []).map(m => "<span class='fd " + m.r + "' title='" + escapeHtml((m.home ? "홈 " : "원정 ") + "vs " + m.opp + " " + m.s) + "'>" + ({W: "승", D: "무", L: "패"})[m.r] + "</span>").join("");
  const v = x => live ? x : "";
  const rk = r.pos <= 4 ? "챔피언스리그" : (r.pos <= 6 ? "유로파리그" : "컨퍼런스리그");
  return "<div class='st " + zoneOf(r.pos, r.inEur, r.inRel) + "' title='" + (r.inRel ? "강등권" : (r.inEur ? rk : "")) + "'><span class='pos'>" + r.pos + "</span><span>" + ch + "</span><span style='min-width:0'><div class='tm'>" + crest(r.team, 22) + "<span class='nm'>" + escapeHtml(r.team) + "</span></div>" + nx + "</span><span class='num'>" + v(r.p) + "</span><span class='num wdl'>" + v(r.w) + "</span><span class='num wdl'>" + v(r.d) + "</span><span class='num wdl'>" + v(r.l) + "</span><span class='num'>" + (live ? (r.gd > 0 ? "+" + r.gd : r.gd) : "") + "</span><span class='pts'>" + v(r.pts) + "</span><span class='f5'>" + f5 + "</span><span class='bds'>" + badgesFor(r.team, seg, live) + "</span></div>";
}
function renderTable(){
  const hasLive = !!M.L;
  if (!state.tableView || (state.tableView === "live" && !hasLive) || (state.tableView !== "live" && !M.g[state.tableView])) state.tableView = hasLive ? "live" : (M.lastGraded || null);
  $("segChips").innerHTML = (hasLive ? "<button class='chip" + (state.tableView === "live" ? " on" : "") + "' data-v='live'>실시간</button>" : "") +
    [1,2,3].map(s => M.g[s] ? "<button class='chip" + (state.tableView === s ? " on" : "") + "' data-v='" + s + "'>" + s + "구간 확정</button>" : "<button class='chip lock' title='" + ({1: "13R", 2: "26R", 3: "38R"})[s] + " 종료 후 채점 완료 시 공개됩니다'>🔒 " + s + "구간</button>").join("");
  $("segChips").querySelectorAll("button[data-v]").forEach(b => b.onclick = () => { state.tableView = b.dataset.v === "live" ? "live" : Number(b.dataset.v); renderTable(); });
  const hd = "<div class='st hd'><span>#</span><span></span><span>팀 · 다음 경기</span><span class='c'>경기</span><span class='c wdl'>승</span><span class='c wdl'>무</span><span class='c wdl'>패</span><span class='c'>득실</span><span class='c'>승점</span><span class='c'>최근 5경기</span><span style='text-align:right'>예측</span></div>";
  if (!state.tableView) { $("tableHead").textContent = "아직 표시할 순위가 없어요."; $("standings").innerHTML = ""; return; }
  let rows, seg, note;
  if (state.tableView === "live") {
    seg = M.badgeSeg;
    const prev = {}; if (M.lastGraded && D.results[M.lastGraded]) (D.results[M.lastGraded].standings || []).forEach((t, i) => { prev[normTeam(t)] = i + 1; });
    rows = M.L.table.map(r => ({pos: r.pos, team: r.team, p: r.p, w: r.w, d: r.d, l: r.l, gd: r.gd, pts: r.pts, info: (M.L.teams || {})[r.tla] || {}, prev: prev[normTeam(r.team)], inEur: r.pos <= 7, inRel: r.pos >= 18}));
    note = (M.L.matchday ? M.L.matchday + "R 기준 " : "") + "실시간 순위" + (M.lastGraded ? " · 변동은 " + M.lastGraded + "구간 확정 순위 대비" : "") + (seg ? " · 예측 배지는 " + seg + "구간 예측" : "");
  } else {
    seg = state.tableView; const R = D.results[seg];
    const eur = new Set((R.europe || []).map(normTeam)), rel = new Set((R.relegation || []).map(normTeam));
    rows = (R.standings || []).map((t, i) => ({pos: i + 1, team: canonTeam(t), inEur: eur.has(normTeam(t)), inRel: rel.has(normTeam(t)), info: null}));
    note = SEG_NAMES[seg] + " 확정 순위 · 예측 배지는 " + seg + "구간 예측";
  }
  $("tableHead").textContent = note;
  $("standings").innerHTML = hd + rows.map(r => stRow(r, seg, state.tableView === "live")).join("");
}

function renderFriends(){
  $("podium").innerHTML = M.byRank.map(r => "<div class='pd'><div class='rk " + medalCls(r.rank) + "'>" + r.rank + "</div><div><div class='nm'>" + escapeHtml(r.name) + "</div><div class='exp'>" + (M.liveSeg ? "실시간 예상 " + r.expected + "점 · " + r.mrank + "위" : "확정 점수 기준") + "</div></div><div class='tot'><b>" + r.total + "</b><span>확정 점수</span></div></div>").join("");
  const maxPer = 22 * Math.max(1, M.gradedSegs.length);
  $("friendBars").innerHTML = "<div class='note'>항목별 확정 점수<i class='lg k-rel'></i>강등<i class='lg k-eur'></i>유럽<i class='lg k-sc'></i>득점<i class='lg k-as'></i>도움</div>" + M.byRank.map(r => {
    const s = {rel: 0, eur: 0, sc: 0, as: 0};
    [1,2,3].forEach(k => { const d = r.segDetail[k]; if (M.g[k] && d && !d.hidden) { s.rel += d.rel; s.eur += d.eur; s.sc += d.sc; s.as += d.as; } });
    const w = x => (x / maxPer * 100) + "%";
    const segs = [1,2,3].filter(k => r.segDetail[k]).map(k => k + "구간 " + (M.g[k] ? r.segScores[k] + "점" : (k === M.liveSeg ? "진행 중 (지금 기준 " + r.live + "점)" : "대기"))).join(" · ");
    return "<div class='fb'><div class='fbh'><span>" + escapeHtml(r.name) + "</span><span>" + r.total + "점</span></div><div class='stack'><span class='k-rel' style='width:" + w(s.rel) + "'></span><span class='k-eur' style='width:" + w(s.eur) + "'></span><span class='k-sc' style='width:" + w(s.sc) + "'></span><span class='k-as' style='width:" + w(s.as) + "'></span></div><div class='segc'>강등 " + s.rel + " · 유럽 " + s.eur + " · 득점 " + s.sc + " · 도움 " + s.as + (segs ? "<br>" + segs : "") + "</div></div>";
  }).join("");
  const maxScore = Math.max(1, ...M.rows.map(r => r.total));
  $("marathonTrack").innerHTML = M.byRank.map(r => { const pct = Math.min(92, r.total / maxScore * 92); return "<div class='track'><div class='lane'></div><div class='finish'>🏁</div><div class='runner' style='left:" + pct + "%;transform:translateX(-" + pct + "%)'><div class='em'>🏃</div><span class='bd " + medalCls(r.rank) + "'>" + r.rank + "위 " + escapeHtml(r.name) + " " + r.total + "점</span></div></div>"; }).join("");
}

function renderKings(){
  const key = state.kingView;
  $("kingChips").innerHTML = ["g", "a"].map(k => "<button class='chip" + (key === k ? " on" : "") + "' data-k='" + k + "'>" + (k === "g" ? "득점" : "도움") + "</button>").join("");
  $("kingChips").querySelectorAll("button").forEach(b => b.onclick = () => { state.kingView = b.dataset.k; renderKings(); });
  const L = M.L;
  if (!L || !L.scorers) { $("kingNote").textContent = "자동 데이터를 기다리는 중입니다."; $("kingList").innerHTML = ""; return; }
  const ranked = rankedList(L.scorers, key), allNames = L.scorers.map(p => p.name), seg = M.badgeSeg;
  const picksOf = p => !seg ? "" : M.byMedal.map(r => {
    const sub = (D.subs[r.name] || {})[seg]; if (!sub || sub.hidden) return "";
    const arr = key === "g" ? sub.scorerPicks : sub.assistPicks;
    const i = arr.findIndex(x => x && playerSame(x, p.name, allNames)); if (i < 0) return "";
    const hit = p._r === i + 1;
    return badge(r, hit, r.name + " · " + (i + 1) + "위 예측" + (hit ? " (지금 맞는 중)" : ""));
  }).join("");
  const top = ranked.filter(p => p._r <= 10), extras = [];
  if (seg) M.byMedal.forEach(r => {
    const sub = (D.subs[r.name] || {})[seg]; if (!sub || sub.hidden) return;
    (key === "g" ? sub.scorerPicks : sub.assistPicks).forEach(x => {
      if (!x) return;
      const f = ranked.find(p => playerSame(x, p.name, allNames));
      if (f) { if (top.indexOf(f) < 0 && extras.indexOf(f) < 0) extras.push(f); }
      else if (!extras.some(e => e._pick && normPlayer(e.name) === normPlayer(x))) extras.push({name: x, team: "", g: 0, a: 0, _r: null, _pick: true});
    });
  });
  extras.sort((a, b) => (a._r || 999) - (b._r || 999));
  const row = p => {
    const tie = p._r && ranked.filter(q => q._r === p._r).length > 1;
    const v1 = key === "g" ? p.g : p.a, v2 = key === "g" ? p.a : p.g;
    return "<div class='kr'><span style='font-weight:800'>" + (p._r ? (tie ? "공동 " : "") + p._r : "–") + "</span><span style='min-width:0'><div class='pn'>" + escapeHtml(p.name) + "</div><div class='pt'>" + (p.team ? crest(p.team, 14) + escapeHtml(p.team) : "순위권 밖") + "</div></span><span class='c' style='font-weight:800'>" + (p._pick ? "–" : v1) + "</span><span class='num'>" + (p._pick ? "–" : v2) + "</span><span class='bds'>" + picksOf(p) + "</span></div>";
  };
  $("kingNote").textContent = (L.matchday ? L.matchday + "R 기준" : "실시간") + (key === "a" ? " · 도움은 득점 상위 100명의 기록으로 집계" : "") + (seg ? " · 예측 표시는 " + seg + "구간 예측" : "");
  $("kingList").innerHTML = "<div class='kr hd'><span>순위</span><span>선수 · 팀</span><span class='c'>" + (key === "g" ? "골" : "도움") + "</span><span class='c'>" + (key === "g" ? "도움" : "골") + "</span><span style='text-align:right'>예측한 친구</span></div>" + top.map(row).join("") + (extras.length ? "<div class='note' style='border-top:1px solid var(--line)'>친구가 예측한 다른 선수</div>" + extras.map(row).join("") : "");
}

function renderPicks(){
  const P = M.P;
  if (!state.pickSeg) state.pickSeg = M.liveSeg || M.lastGraded || 1;
  $("pickChips").innerHTML = [1,2,3].map(s => { const open = M.g[s] || D.revealed[s]; return "<button class='chip" + (state.pickSeg === s ? " on" : "") + (open ? "" : " lock") + "' data-s='" + s + "'>" + (open ? "" : "🔒 ") + s + "구간" + (M.g[s] ? " · 채점완료" : "") + "</button>"; }).join("");
  $("pickChips").querySelectorAll("button").forEach(b => b.onclick = () => { state.pickSeg = Number(b.dataset.s); renderPicks(); });
  const s = state.pickSeg;
  let html;
  if (!(M.g[s] || D.revealed[s])) {
    const n = P.length, dl = deadlineText(s);
    const msg = D.manual[s] === false ? "관리자 설정으로 비공개 중입니다." : (s > 1 && !M.g[s - 1] ? (s - 1) + "구간 채점이 끝난 뒤 공개됩니다." : "전원(" + n + "명) 제출 시 공개됩니다. (현재 " + D.counts[s] + "/" + n + "명 제출" + (dl ? " · 마감 " + dl : "") + ")");
    html = "<div class='lockmsg'>🔒 " + msg + "</div>";
  } else {
    const R = M.g[s] ? D.results[s] : null, live = !R && s === M.liveSeg ? M.liveR : null;
    const cols = M.byMedal, tmpl = "grid-template-columns:70px repeat(" + cols.length + ",minmax(0,1fr))";
    const teamCell = (picks, key) => picks.map(t => { const ref = R ? R[key] : (live ? live[key] : null); const inSet = ref && ref.some(x => normTeam(x) === normTeam(t)); const cls = R ? (inSet ? "hit" : "miss") : (inSet ? "now" : ""); return "<span class='pp " + cls + "'>" + crest(t, 14) + escapeHtml(t) + (R && inSet ? " ✓" : "") + "</span>"; }).join("");
    const kingCell = (picks, key) => picks.map((p, i) => { if (!p) return "<span class='pp miss'>" + (i + 1) + "위 미제출</span>"; const ref = R ? R[key] : (live ? live[key] : null); const ok = ref && playerHit(p, ref[i] || [], allRankNames(ref)); const cls = R ? (ok ? "hit" : "miss") : (ok ? "now" : ""); return "<span class='pp " + cls + "'>" + (i + 1) + "위 " + escapeHtml(p) + (R && ok ? " ✓" : "") + "</span>"; }).join("");
    const cell = (r, fn) => { const sub = (D.subs[r.name] || {})[s]; return "<div class='pc'>" + (!sub || sub.hidden ? "<span class='pp miss'>미제출</span>" : fn(sub)) + "</div>"; };
    html = "<div class='note'>" + (R ? "초록 = 적중 · 흐림 = 빗나감" : (live ? "점선 = 지금 순위 기준으로 맞는 중 (아직 확정 아님)" : "채점 대기 중")) + "</div>" +
      "<div class='pk' style='" + tmpl + "'><span></span>" + cols.map(r => "<span style='display:flex;align-items:center;gap:6px;font-weight:800;min-width:0'>" + badge(r, true, "") + "<span style='overflow:hidden;text-overflow:ellipsis;white-space:nowrap'>" + escapeHtml(r.name) + "</span></span>").join("") + "</div>" +
      [["강등권", sub => teamCell(sub.relegation, "relegation")], ["유럽 7팀", sub => teamCell(sub.europe, "europe")], ["득점 순위", sub => kingCell(sub.scorerPicks, "scorer")], ["도움 순위", sub => kingCell(sub.assistPicks, "assist")]]
        .map(x => "<div class='pk' style='" + tmpl + "'><span class='lb'>" + x[0] + "</span>" + cols.map(r => cell(r, x[1])).join("") + "</div>").join("") +
      "<div class='pk' style='" + tmpl + "'><span class='lb'>점수</span>" + cols.map(r => "<span style='font-weight:800;color:#3DBB6A'>" + (R ? r.segScores[s] + "점" : (live ? "지금 기준 " + r.live + "점" : "-")) + "</span>").join("") + "</div>";
  }
  $("pickTable").innerHTML = html;
  const dls = [1,2,3].filter(k => deadlineText(k)).map(k => k + "구간 " + deadlineText(k));
  $("submitBox").innerHTML = (dls.length ? "<div class='sub-row'><b>예측 마감</b> · " + dls.join(" · ") + "</div>" : "") + P.map(n => "<div class='sub-row'><b>" + escapeHtml(n) + "</b> · " + [1,2,3].map(k => k + "구간 " + ((D.subs[n] || {})[k] ? "<span class='ok'>제출</span>" : "<span class='no'>미제출</span>")).join(" · ") + "</div>").join("");
}

// ---- 뉴스 탭과 알림 ----
const NEWS_WORDS = ["부상","경질","이적","사임","결장","수술","퇴장","징계","선임"];
const TEAM_ALIAS = {"아스널":["아스널"],"맨시티":["맨시티","맨체스터 시티","맨체스터시티"],"맨유":["맨유","맨체스터 유나이티드","맨체스터유나이티드"],"리버풀":["리버풀"],"첼시":["첼시"],"토트넘":["토트넘"],"뉴캐슬":["뉴캐슬"],"애스턴 빌라":["애스턴 빌라","아스톤 빌라","애스턴빌라"],"브라이턴":["브라이턴","브라이튼"],"본머스":["본머스"],"브렌트퍼드":["브렌트퍼드","브렌트포드"],"크리스털":["크리스털","크리스탈"],"노팅엄":["노팅엄"],"에버턴":["에버턴","에버튼"],"풀럼":["풀럼"],"리즈":["리즈"],"선덜랜드":["선덜랜드"],"입스위치":["입스위치"],"헐 시티":["헐 시티","헐시티"],"코벤트리":["코벤트리","코번트리"]};
function hasWord(text, w){ const i = text.indexOf(w); if (i < 0) return false; const prev = i > 0 ? text.charAt(i - 1) : ""; return !/[가-힣]/.test(prev) || hasWord(text.slice(i + 1), w); }
function titleHasTeam(title, team){ return (TEAM_ALIAS[canonTeam(team)] || [canonTeam(team)]).some(a => hasWord(title, a)); }
function titleHasPlayer(title, pick){ const parts = String(pick || "").trim().split(/\s+/); const last = normPlayer(parts[parts.length - 1]); if (last.length < 2) return false; return normPlayer(title).indexOf(last) !== -1; }
function newsItems(){
  if (!D.news || !D.news.items) return [];
  return D.news.items.filter(n => /^https:\/\//.test(n.link)).map(n => {
    const words = NEWS_WORDS.filter(w => n.title.indexOf(w) !== -1), fr = []; let player = false;
    if (M.badgeSeg) M.byMedal.forEach(r => {
      const sub = (D.subs[r.name] || {})[M.badgeSeg]; if (!sub || sub.hidden) return;
      const p = [].concat(sub.scorerPicks, sub.assistPicks).filter(Boolean).some(x => titleHasPlayer(n.title, x));
      const t = [].concat(sub.relegation, sub.europe).some(x => titleHasTeam(n.title, x));
      if (p) player = true; if (p || t) fr.push(r);
    });
    return Object.assign({}, n, {words: words, friends: fr, important: words.length > 0 || player});
  });
}
let NEWS_SEEN = Number(store("eplNewsSeen") || 0), NEWS_TOASTED = Number(store("eplNewsToasted") || 0);
if (!NEWS_SEEN) NEWS_SEEN = Date.now() - 24 * 3600e3;
function markNewsSeen(){
  if (!D || !D.news || !D.news.items || !D.news.items.length) return;
  NEWS_SEEN = Math.max(NEWS_SEEN, ...D.news.items.map(n => n.t || 0));
  store("eplNewsSeen", String(NEWS_SEEN));
  $("newsBadge").style.display = "none";
}
let AC = null, unlocked = false, pendingDing = false;
function ding(){
  try {
    if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === "suspended") AC.resume();
    const t0 = AC.currentTime + 0.02;
    [[1318.5, 0], [1760, 0.15]].forEach(x => { const o = AC.createOscillator(), g = AC.createGain(); o.type = "sine"; o.frequency.value = x[0]; g.gain.setValueAtTime(0.0001, t0 + x[1]); g.gain.exponentialRampToValueAtTime(0.25, t0 + x[1] + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + x[1] + 0.5); o.connect(g); g.connect(AC.destination); o.start(t0 + x[1]); o.stop(t0 + x[1] + 0.55); });
  } catch (e) {}
}
["pointerdown", "touchstart", "keydown"].forEach(ev => window.addEventListener(ev, () => { if (unlocked) return; unlocked = true; if (pendingDing) { pendingDing = false; ding(); } }, {passive: true}));
let toastTimer = null;
function showToast(count, top){
  const el = $("newsToast");
  el.innerHTML = "<button class='x' aria-label='닫기'>×</button><div class='th'>📰 새 중요 뉴스 " + count + "건</div><div class='tt'>" + escapeHtml(top.title) + "</div>";
  el.classList.add("show");
  el.onclick = e => { el.classList.remove("show"); if (!(e.target && e.target.classList && e.target.classList.contains("x"))) showTab("news"); };
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), 9000);
  if (unlocked) ding(); else pendingDing = true;
}
function newsRow(n, big){
  const tags = (n.important ? "<span class='tag hot'>중요</span>" : "") + n.words.map(w => "<span class='tag'>" + escapeHtml(w) + "</span>").join("") + n.friends.map(r => badge(r, true, r.name + " 예측 관련")).join("");
  return "<a class='nw" + (big ? " big" : "") + "' href='" + escapeHtml(n.link) + "' target='_blank' rel='noopener'><div class='nt'>" + escapeHtml(n.title) + "</div><div class='nm'><span>" + escapeHtml(n.source || "") + " · " + ago(n.t) + "</span>" + tags + "</div></a>";
}
function renderNews(){
  const items = newsItems();
  if (!items.length) { $("newsTop").innerHTML = "<div class='lockmsg'>뉴스를 불러오는 중입니다. 잠시 후 다시 확인해 주세요.</div>"; $("newsList").innerHTML = ""; $("newsNote").textContent = ""; return; }
  const top = items.slice().sort((a, b) => (b.important - a.important) || (b.t - a.t)).slice(0, 3);
  const rest = items.filter(n => top.indexOf(n) < 0).slice(0, 15);
  $("newsNote").textContent = "구글 뉴스 · " + ago(D.news.at) + " 업데이트 · 제목을 누르면 기사로 이동해요";
  $("newsTop").innerHTML = top.map(n => newsRow(n, true)).join("");
  $("newsList").innerHTML = rest.map(n => newsRow(n, false)).join("");
  const fresh = items.filter(n => n.important && n.t > NEWS_SEEN).sort((a, b) => b.t - a.t);
  const b = $("newsBadge");
  if (state.tab === "news") { markNewsSeen(); return; }
  if (fresh.length) { b.textContent = fresh.length; b.style.display = "inline-flex"; } else b.style.display = "none";
  if (fresh.length && fresh[0].t > NEWS_TOASTED) {
    NEWS_TOASTED = fresh[0].t; store("eplNewsToasted", String(NEWS_TOASTED));
    showToast(fresh.length, fresh[0]);
  }
}

// ---- 홈 화면에 추가 안내 ----
let installEvt = null;
const standalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
function renderInstall(){
  const box = $("installBox");
  if (standalone || store("eplInstallHide")) { box.style.display = "none"; return; }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const inApp = /KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line\//i.test(navigator.userAgent);
  let msg, btn = "";
  if (inApp) msg = "📱 앱처럼 쓰려면 오른쪽 아래 ⋮ 메뉴에서 '다른 브라우저로 열기'를 누른 뒤 홈 화면에 추가하세요.";
  else if (installEvt) { msg = "📱 홈 화면에 추가하면 앱처럼 바로 열 수 있어요."; btn = "<button class='btn primary' id='installBtn'>홈 화면에 추가</button>"; }
  else if (ios) msg = "📱 사파리 아래쪽 공유 버튼 → '홈 화면에 추가'를 누르면 앱처럼 쓸 수 있어요.";
  else msg = "📱 브라우저 메뉴(⋮) → '홈 화면에 추가' 또는 '앱 설치'를 누르면 앱처럼 쓸 수 있어요.";
  box.innerHTML = "<span>" + msg + "</span><span style='display:flex;gap:6px'>" + btn + "<button class='btn' id='installHide'>닫기</button></span>";
  box.style.display = "flex";
  const ib = $("installBtn"); if (ib) ib.onclick = async () => { installEvt.prompt(); try { await installEvt.userChoice; } catch (e) {} installEvt = null; renderInstall(); };
  $("installHide").onclick = () => { store("eplInstallHide", "1"); renderInstall(); };
}
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvt = e; renderInstall(); });

function render(){
  compute(); renderHeader(); renderTable(); renderFriends(); renderKings(); renderPicks(); renderNews();
  $("loadingMsg").style.display = "none"; $("content").style.display = "block";
}

// ---- 시작 ----
applyTheme();
renderGames();
const savedTab = store("eplTab"); if (savedTab && $("tab-" + savedTab)) showTab(savedTab);
applyGame();
renderInstall();
$("refreshBtn").onclick = main;
main();
setInterval(() => { if (!document.hidden) main(); }, 5 * 60 * 1000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && D && M && M.L && Date.now() - new Date(M.L.at).getTime() > 5 * 60 * 1000) main(); });
if ("serviceWorker" in navigator) window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
