/* =================================================================
 *  AI Gamble — 百家樂歷史數據分析平台
 *  純前端：所有資料儲存於 localStorage，不上傳任何伺服器。
 *  本工具僅供統計教學，不涉及賭博。
 * ================================================================= */

const STORE = {
  USERS: 'aig_users',
  CUR:   'aig_current',
  HIST:  'aig_history_',  // + username
  PLAN:  'aig_plan_',     // + username
  COUNT: 'aig_count_'     // + username
};

// 簡單雜湊 (僅供本地儲存避免明文，不是真正的密碼安全)
function hash(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) & 0xffffffff;
  return h.toString(36);
}

// ============== 啟動 ==============
document.addEventListener('DOMContentLoaded', () => {
  initAuth();
  initNav();
  initAnalyzer();
  initPlans();
  initMethodsLibrary();
  initAccount();

  // 是否已登入？
  const cur = localStorage.getItem(STORE.CUR);
  if (cur) showMain(cur);
  else     showAuth();
});

// ============== Auth ==============
function initAuth() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.auth-form').forEach(f => f.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(btn.dataset.tab + '-form').classList.add('active');
      setMsg('', '');
    });
  });

  document.getElementById('register-form').addEventListener('submit', e => {
    e.preventDefault();
    const u  = document.getElementById('reg-username').value.trim();
    const p1 = document.getElementById('reg-password').value;
    const p2 = document.getElementById('reg-password2').value;
    if (p1 !== p2) return setMsg('兩次密碼不一致', 'error');
    const users = JSON.parse(localStorage.getItem(STORE.USERS) || '{}');
    if (users[u]) return setMsg('此帳號已存在', 'error');
    users[u] = { pw: hash(p1), created: new Date().toISOString() };
    localStorage.setItem(STORE.USERS, JSON.stringify(users));
    setMsg('註冊成功！請切換到登入頁。', 'success');
    e.target.reset();
  });

  document.getElementById('login-form').addEventListener('submit', e => {
    e.preventDefault();
    const u = document.getElementById('login-username').value.trim();
    const p = document.getElementById('login-password').value;
    const users = JSON.parse(localStorage.getItem(STORE.USERS) || '{}');
    if (!users[u] || users[u].pw !== hash(p)) {
      return setMsg('帳號或密碼錯誤', 'error');
    }
    localStorage.setItem(STORE.CUR, u);
    setMsg('', '');
    e.target.reset();
    showMain(u);
  });

  document.getElementById('logout-btn').addEventListener('click', () => {
    localStorage.removeItem(STORE.CUR);
    showAuth();
  });
}
function setMsg(text, type) {
  const el = document.getElementById('auth-message');
  el.textContent = text;
  el.className = 'auth-message ' + (type || '');
}
function showAuth() {
  document.getElementById('auth-screen').classList.add('active');
  document.getElementById('main-screen').classList.remove('active');
}
function showMain(user) {
  document.getElementById('auth-screen').classList.remove('active');
  document.getElementById('main-screen').classList.add('active');
  document.getElementById('user-display').textContent = '👤 ' + user;
  loadHistory();
  refreshAnalyzer();
  refreshAccountPage();
  refreshPlanSelection();
}

// ============== Navigation ==============
function initNav() {
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('page-' + btn.dataset.page).classList.add('active');
    });
  });
}

// ============== Plans ==============
function initPlans() {
  document.querySelectorAll('.plan-card').forEach(card => {
    card.querySelector('.select-plan').addEventListener('click', () => {
      const u = localStorage.getItem(STORE.CUR);
      if (!u) return;
      const plan = card.dataset.plan;
      localStorage.setItem(STORE.PLAN + u, plan);
      refreshPlanSelection();
      refreshAccountPage();
      alert(`已選擇方案 NT$ ${plan}\n\n（模擬選擇 — 本平台為純分析教學，不處理實際付款。）`);
    });
  });
}
function refreshPlanSelection() {
  const u = localStorage.getItem(STORE.CUR);
  const plan = localStorage.getItem(STORE.PLAN + u);
  document.querySelectorAll('.plan-card').forEach(c => {
    c.classList.toggle('selected', c.dataset.plan === plan);
  });
}

// ============== Account ==============
function initAccount() {
  document.getElementById('reset-data-btn').addEventListener('click', () => {
    if (!confirm('確定要清除所有歷史紀錄嗎？此動作無法還原。')) return;
    const u = localStorage.getItem(STORE.CUR);
    localStorage.removeItem(STORE.HIST + u);
    localStorage.setItem(STORE.COUNT + u, '0');
    history = [];
    refreshAnalyzer();
    refreshAccountPage();
  });
}
function refreshAccountPage() {
  const u = localStorage.getItem(STORE.CUR);
  if (!u) return;
  const users = JSON.parse(localStorage.getItem(STORE.USERS) || '{}');
  document.getElementById('acc-username').textContent = u;
  document.getElementById('acc-created').textContent =
    users[u]?.created ? new Date(users[u].created).toLocaleString('zh-TW') : '-';
  const plan = localStorage.getItem(STORE.PLAN + u);
  document.getElementById('acc-plan').textContent = plan ? `NT$ ${plan}` : '尚未選擇';
  document.getElementById('acc-count').textContent = localStorage.getItem(STORE.COUNT + u) || '0';
}

// ============== Analyzer ==============
let history = []; // 每個元素: {r:'B'|'P'|'T', pair:null|'B'|'P'}

function initAnalyzer() {
  document.querySelectorAll('.input-btn').forEach(b => {
    b.addEventListener('click', () => {
      const v = b.dataset.val;
      if (v === 'BP') {
        // 莊對：當作莊+莊對標記
        history.push({ r: 'B', pair: 'B' });
      } else if (v === 'PP') {
        history.push({ r: 'P', pair: 'P' });
      } else {
        history.push({ r: v, pair: null });
      }
      saveHistory(); refreshAnalyzer();
    });
  });

  document.getElementById('undo-btn').addEventListener('click', () => {
    history.pop(); saveHistory(); refreshAnalyzer();
  });
  document.getElementById('clear-btn').addEventListener('click', () => {
    if (!confirm('清空所有紀錄？')) return;
    history = []; saveHistory(); refreshAnalyzer();
  });
  document.getElementById('sample-btn').addEventListener('click', () => {
    // 模擬一靴牌（用百家樂理論機率）
    history = generateSampleShoe(60);
    saveHistory(); refreshAnalyzer();
  });
  document.getElementById('bulk-btn').addEventListener('click', () => {
    const t = document.getElementById('bulk-input').value.toUpperCase();
    history = [];
    for (const ch of t) {
      if (ch === 'B' || ch === 'P' || ch === 'T') history.push({ r: ch, pair: null });
    }
    saveHistory(); refreshAnalyzer();
    document.getElementById('bulk-input').value = '';
  });
}
function saveHistory() {
  const u = localStorage.getItem(STORE.CUR);
  if (!u) return;
  localStorage.setItem(STORE.HIST + u, JSON.stringify(history));
  const c = parseInt(localStorage.getItem(STORE.COUNT + u) || '0', 10) + 1;
  localStorage.setItem(STORE.COUNT + u, c);
}
function loadHistory() {
  const u = localStorage.getItem(STORE.CUR);
  if (!u) { history = []; return; }
  const raw = localStorage.getItem(STORE.HIST + u);
  history = raw ? JSON.parse(raw) : [];
}
function refreshAnalyzer() {
  renderHistory();
  renderRoads();
  renderAnalysis();
  refreshAccountPage();
}

function renderHistory() {
  const box = document.getElementById('history-display');
  document.getElementById('history-count').textContent = `(${history.length} 局)`;
  box.innerHTML = history.map((h, i) =>
    `<div class="h-item ${h.r}${h.pair ? ' pair' : ''}" title="第${i+1}局">${h.r}</div>`
  ).join('') || '<span style="color:#8a93ab">尚無紀錄</span>';
}

// ===== 路單計算 =====
function buildBigRoad(seq) {
  // 過濾掉「和」（和不換列，附在前一格上但這裡簡化處理）
  const noTie = seq.filter(x => x.r !== 'T');
  const cols = []; // cols[i] = ['B','B',...]
  let curCol = -1, lastR = null;
  noTie.forEach(h => {
    if (h.r !== lastR) { cols.push([h.r]); curCol++; lastR = h.r; }
    else cols[curCol].push(h.r);
  });
  return cols;
}

// 衍生路 (大眼仔/小路/曱甴) 規則簡化版：
// 從第 n 列第 1 個（n>=offset）開始比較，若該列長度 >= 上一列長度 → 紅，否則 → 藍。
// 大眼仔 offset = 2，小路 offset = 3，曱甴 offset = 4。
function buildDerivedRoad(bigRoad, offset) {
  const out = []; // 每元素 'R' 或 'BL'
  for (let c = offset; c < bigRoad.length; c++) {
    const colLen = bigRoad[c].length;
    const prevLen = bigRoad[c-1] ? bigRoad[c-1].length : 0;
    const refLen  = bigRoad[c-offset] ? bigRoad[c-offset].length : 0;
    // 第一行：比較前列長度與參考列長度
    out.push(refLen >= colLen ? 'R' : 'BL');
    // 後續行（同列內延伸）：與正左方欄位是否存在比對
    for (let r = 1; r < colLen; r++) {
      const leftHas = bigRoad[c-offset] && bigRoad[c-offset].length > r;
      out.push(leftHas ? 'R' : 'BL');
    }
  }
  return out;
}

function renderRoads() {
  // 珠盤路：6 行 x N 列
  const bead = document.getElementById('bead-road');
  bead.innerHTML = '';
  bead.style.gridTemplateRows = 'repeat(6, 22px)';
  history.forEach(h => {
    const cell = document.createElement('div');
    cell.className = 'road-cell ' + h.r;
    cell.textContent = h.r;
    bead.appendChild(cell);
  });

  // 大路
  const big = document.getElementById('big-road');
  big.innerHTML = '';
  const bigRoad = buildBigRoad(history);
  bigRoad.forEach(col => {
    col.forEach(c => {
      const cell = document.createElement('div');
      cell.className = 'road-cell ' + c;
      cell.textContent = c;
      big.appendChild(cell);
    });
    // 補空格至 6 格
    for (let i = col.length; i < 6; i++) {
      const e = document.createElement('div'); e.className = 'road-cell empty'; big.appendChild(e);
    }
  });

  // 衍生路
  ['big-eye-road', 'small-road', 'cockroach-road'].forEach((id, idx) => {
    const offset = idx + 2;
    const board = document.getElementById(id);
    board.innerHTML = '';
    const arr = buildDerivedRoad(bigRoad, offset);
    arr.forEach(v => {
      const cell = document.createElement('div');
      cell.className = 'road-cell ' + v;
      board.appendChild(cell);
    });
  });
}

// ===== 分析計算 =====
function renderAnalysis() {
  const result = document.getElementById('analysis-result');
  const stats = document.getElementById('detail-stats');

  if (history.length < 5) {
    result.innerHTML = '<p class="empty-state">請先輸入至少 5 局歷史紀錄以開始分析。</p>';
    stats.innerHTML = '<p class="empty-state">尚無資料。</p>';
    return;
  }

  const a = analyze(history);

  // 推薦結果橫幅
  let bannerCls = 'recommend-banner';
  if (a.confidence < 30) bannerCls += ' danger';
  else if (a.confidence < 55) bannerCls += ' warn';

  result.innerHTML = `
    <div class="${bannerCls}">
      <h4>綜合建議（基於統計頻率，僅供研究參考）</h4>
      <div class="big">${a.recommendation}</div>
      <div style="margin-top:6px; color:var(--muted); font-size:12px">
        信心指數：${a.confidence.toFixed(0)} / 100　|　風險係數：${a.risk.toFixed(2)}
      </div>
    </div>
    <div class="prob-bar-row">
      <label><span>下一手 莊 (Banker)</span><span>${(a.pBanker*100).toFixed(2)}%</span></label>
      <div class="prob-bar"><div style="width:${a.pBanker*100}%; background: var(--red);"></div></div>
    </div>
    <div class="prob-bar-row">
      <label><span>下一手 閒 (Player)</span><span>${(a.pPlayer*100).toFixed(2)}%</span></label>
      <div class="prob-bar"><div style="width:${a.pPlayer*100}%; background: var(--blue);"></div></div>
    </div>
    <div class="prob-bar-row">
      <label><span>下一手 和 (Tie)</span><span>${(a.pTie*100).toFixed(2)}%</span></label>
      <div class="prob-bar"><div style="width:${a.pTie*100}%; background: var(--green);"></div></div>
    </div>
    <p style="font-size:12px; color:var(--muted); margin-top:14px; line-height:1.7">
      ※ 數學上每一局獨立，理論機率為莊 45.86% / 閒 44.62% / 和 9.52%。
      偏離理論值可能來自有限樣本誤差，並非「該開」或「該停」的證據。
    </p>
  `;

  // 詳細統計
  stats.innerHTML = `
    ${statBox('莊出現次數', a.cB, `${(a.cB/a.total*100).toFixed(1)}%`)}
    ${statBox('閒出現次數', a.cP, `${(a.cP/a.total*100).toFixed(1)}%`)}
    ${statBox('和出現次數', a.cT, `${(a.cT/a.total*100).toFixed(1)}%`)}
    ${statBox('莊對 / 閒對', a.cBP + ' / ' + a.cPP, '對子總數')}
    ${statBox('當前長龍 (連勝)', a.streak.len + ' (' + a.streak.r + ')', `本桌最長 ${a.maxStreak.len} (${a.maxStreak.r})`)}
    ${statBox('單跳次數', a.alternations, `跳莊閒切換`)}
    ${statBox('連續同邊次數', a.repeats, `延續上一局`)}
    ${statBox('莊閒比例 (排除和)', a.cB + ':' + a.cP, `偏差 ${a.deviation.toFixed(2)}σ`)}
    ${statBox('Markov 一階：上一手→莊', (a.markov.B*100).toFixed(1)+'%', '條件機率')}
    ${statBox('Markov 一階：上一手→閒', (a.markov.P*100).toFixed(1)+'%', '條件機率')}
    ${statBox('凱利建議下注比例', (a.kelly*100).toFixed(2)+'%', a.kelly <= 0 ? '無正期望，建議觀望' : '佔資金比例')}
    ${statBox('馬丁格爾爆倉風險', a.martingaleBust.toFixed(1)+'%', '連輸 7 次以上機率')}
    ${statBox('期望值 (平注莊)', (a.evBanker*100).toFixed(2)+'%', '抽水 5% 後')}
    ${statBox('期望值 (平注閒)', (a.evPlayer*100).toFixed(2)+'%', '無抽水')}
    ${statBox('蒙地卡羅 100 局淨勝', a.monteCarlo.toFixed(2), '單位 = 1 注')}
    ${statBox('熵值 (隨機程度)', a.entropy.toFixed(3), '越接近 1 越隨機')}
    ${statBox('變異數', a.variance.toFixed(3), '結果離散程度')}
  `;
}

function statBox(label, val, sub) {
  return `<div class="stat-box">
    <div class="stat-label">${label}</div>
    <div class="stat-val">${val}</div>
    <div class="stat-sub">${sub || ''}</div>
  </div>`;
}

// ===== 核心統計演算 =====
function analyze(seq) {
  const total = seq.length;
  let cB=0, cP=0, cT=0, cBP=0, cPP=0;
  seq.forEach(h => {
    if (h.r === 'B') cB++;
    else if (h.r === 'P') cP++;
    else cT++;
    if (h.pair === 'B') cBP++;
    if (h.pair === 'P') cPP++;
  });

  // 排除和的序列
  const noTie = seq.filter(h => h.r !== 'T');

  // 連勝（streak）
  let streak = { r: '', len: 0 };
  let maxStreak = { r: '', len: 0 };
  let cur = { r: '', len: 0 };
  noTie.forEach(h => {
    if (h.r === cur.r) cur.len++;
    else cur = { r: h.r, len: 1 };
    if (cur.len > maxStreak.len) maxStreak = { r: cur.r, len: cur.len };
  });
  streak = cur;

  // 跳 / 連
  let alternations = 0, repeats = 0;
  for (let i = 1; i < noTie.length; i++) {
    if (noTie[i].r === noTie[i-1].r) repeats++;
    else alternations++;
  }

  // Markov 一階：給定上一手，下一手機率
  // count[prev][next]
  const trans = { B: { B:0, P:0 }, P: { B:0, P:0 } };
  for (let i = 1; i < noTie.length; i++) {
    trans[noTie[i-1].r][noTie[i].r]++;
  }
  const lastSym = noTie.length ? noTie[noTie.length-1].r : null;
  let markov = { B: 0.5, P: 0.5 };
  if (lastSym && (trans[lastSym].B + trans[lastSym].P) > 0) {
    const tot = trans[lastSym].B + trans[lastSym].P;
    markov = { B: trans[lastSym].B / tot, P: trans[lastSym].P / tot };
  }

  // 標準差 / 偏差 (相對於理論值 50/50 排除和)
  const expected = noTie.length / 2;
  const sd = Math.sqrt(noTie.length * 0.5 * 0.5);
  const deviation = sd > 0 ? Math.abs(cB - expected) / sd : 0;

  // 路圖傾向：大眼仔/小路/曱甴最後 5 個的紅藍比
  const bigRoad = buildBigRoad(seq);
  const bigEye = buildDerivedRoad(bigRoad, 2);
  const small  = buildDerivedRoad(bigRoad, 3);
  const cockr  = buildDerivedRoad(bigRoad, 4);
  const lastN = arr => arr.slice(-5);
  const redRatio = a => a.length ? a.filter(x=>x==='R').length / a.length : 0.5;
  const roadHint =
    (redRatio(lastN(bigEye)) + redRatio(lastN(small)) + redRatio(lastN(cockr))) / 3;
  // roadHint > 0.5 → 路圖偏「紅 (跟前)」；< 0.5 → 偏「藍 (反向)」

  // 綜合機率：理論 + Markov + 路圖
  // 權重可調整（僅供示意）
  const theoryB = 0.4586, theoryP = 0.4462, theoryT = 0.0952;
  const empB = total ? cB/total : theoryB;
  const empP = total ? cP/total : theoryP;
  const empT = total ? cT/total : theoryT;

  // 結合：60% 理論、20% 經驗頻率、20% Markov（套用在排除和的部分）
  let pB = 0.6*theoryB + 0.2*empB + 0.2*(markov.B * (1-theoryT));
  let pP = 0.6*theoryP + 0.2*empP + 0.2*(markov.P * (1-theoryT));
  let pT = 0.6*theoryT + 0.4*empT;
  // 路圖微調（最多 ±3%）
  const adj = (roadHint - 0.5) * 0.06;
  if (lastSym === 'B') { pB += adj; pP -= adj; }
  if (lastSym === 'P') { pP += adj; pB -= adj; }

  // 正規化
  const sum = pB + pP + pT;
  pB/=sum; pP/=sum; pT/=sum;

  // 期望值（莊抽 5%、閒不抽、和賠 8）
  const evBanker = pB * 0.95 - pP;
  const evPlayer = pP - pB;

  // 凱利公式：取 max(evBanker, evPlayer) 大於 0 才建議
  // f* = (b*p - q) / b ; 對莊 b=0.95，對閒 b=1
  let kelly = 0;
  let pickEV = 0, pickSide = '';
  if (evBanker > evPlayer && evBanker > 0) {
    kelly = (0.95 * pB - (1-pB)) / 0.95;
    pickEV = evBanker; pickSide = '莊';
  } else if (evPlayer > 0) {
    kelly = (1 * pP - (1-pP)) / 1;
    pickEV = evPlayer; pickSide = '閒';
  }
  kelly = Math.max(0, Math.min(kelly, 0.25)); // 安全上限

  // 馬丁格爾連輸 7 次以上機率（粗略：用較高一邊勝率）
  const lossP = 1 - Math.max(pB*0.95+0.05, pP); // 保守
  const martingaleBust = Math.pow(lossP, 7) * 100;

  // 蒙地卡羅 100 局以最大優勢方平注
  let monteCarlo = 0;
  const winP = Math.max(pB, pP);
  const winSide = pB >= pP ? 'B' : 'P';
  for (let i = 0; i < 100; i++) {
    const r = Math.random();
    if (r < winP) monteCarlo += (winSide === 'B' ? 0.95 : 1);
    else if (r < winP + (winSide === 'B' ? pP : pB)) monteCarlo -= 1;
    // 否則和（不輸不贏）
  }

  // 熵 (排除和)
  function ent(p) { return p > 0 ? -p * Math.log2(p) : 0; }
  const tot2 = cB + cP || 1;
  const entropy = (ent(cB/tot2) + ent(cP/tot2));

  // 變異數
  const m = noTie.reduce((s,h) => s + (h.r === 'B' ? 1 : 0), 0) / (noTie.length || 1);
  const variance = noTie.reduce((s,h) => s + Math.pow((h.r==='B'?1:0) - m, 2), 0) / (noTie.length || 1);

  // 最終建議
  let recommendation, confidence;
  const diff = Math.abs(pB - pP);
  if (diff < 0.015 || pickEV <= 0) {
    recommendation = '⏸ 觀望（無顯著統計優勢）';
    confidence = 25 + diff * 1000;
  } else {
    recommendation = `傾向：${pickSide}（統計優勢 ${(diff*100).toFixed(1)}%）`;
    confidence = 50 + diff * 800;
  }
  if (streak.len >= 6) {
    recommendation += `　⚠ 已連 ${streak.len} 局 ${streak.r}，注意均值回歸風險`;
  }
  confidence = Math.max(0, Math.min(95, confidence));

  // 風險係數：deviation 越大越異常 + 長龍 + 樣本不足
  let risk = 1.0;
  if (total < 20) risk += 0.5;
  if (deviation > 2) risk += 0.4;
  if (streak.len >= 5) risk += 0.3;
  if (entropy < 0.85) risk += 0.2;

  return {
    total, cB, cP, cT, cBP, cPP,
    streak, maxStreak, alternations, repeats,
    deviation, markov, kelly, martingaleBust,
    evBanker, evPlayer, monteCarlo, entropy, variance,
    pBanker: pB, pPlayer: pP, pTie: pT,
    recommendation, confidence, risk
  };
}

// ===== 範例資料 =====
function generateSampleShoe(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const r = Math.random();
    let res;
    if (r < 0.4586) res = 'B';
    else if (r < 0.4586 + 0.4462) res = 'P';
    else res = 'T';
    const pair = (Math.random() < 0.075) ? (res === 'T' ? null : res) : null;
    out.push({ r: res, pair });
  }
  return out;
}

// ============== 分析方法庫 ==============
const METHODS = [
  // ===== 數學類 =====
  { tag: 'math', tagName: '數學統計', name: '理論機率法',
    desc: '百家樂理論機率為莊 45.86%、閒 44.62%、和 9.52%。每一局獨立、與過往無關。這是唯一被數學嚴格證明的事實。' },
  { tag: 'math', tagName: '數學統計', name: '凱利公式 (Kelly Criterion)',
    desc: '計算最佳下注比例 f* = (bp − q)/b，避免過度槓桿或保守。在百家樂上，僅當下注方有正期望值時才會給出正建議；扣除莊家抽水後通常為 0。' },
  { tag: 'math', tagName: '數學統計', name: '期望值法 (EV)',
    desc: '長期下注莊的期望值約 −1.06%、閒約 −1.24%、和約 −14.36%。EV 為負表示長期必輸，差異只是輸的速度。' },
  { tag: 'math', tagName: '數學統計', name: '蒙地卡羅模擬',
    desc: '隨機模擬 1000 至 10000 局結果分布，呈現破產機率與資金曲線。樣本越多越收斂於理論期望值。' },
  { tag: 'math', tagName: '數學統計', name: '標準差 / 信賴區間',
    desc: '計算莊閒實際出現次數偏離理論值幾個標準差。偏差 2σ 以內屬正常隨機波動，並非「該開」訊號。' },
  { tag: 'math', tagName: '數學統計', name: 'Markov 一階轉移',
    desc: '基於「上一局是 B/P」推算下一局條件機率。研究顯示百家樂相關性極弱（接近 0.5/0.5），實際無利用價值。' },
  { tag: 'math', tagName: '數學統計', name: '熵值 (Entropy)',
    desc: '衡量序列的隨機程度。理想百家樂結果熵值接近 1，若顯著偏低代表極端偏差，但不代表會回歸。' },

  // ===== 路圖類 =====
  { tag: 'pattern', tagName: '路圖辨識', name: '大路 (Big Road)',
    desc: '最常見的路圖。同邊連續延伸成豎列，換邊則開新列，最多 6 格。用於觀察「龍」（長連）與「跳」（單跳）。' },
  { tag: 'pattern', tagName: '路圖辨識', name: '珠盤路 (Bead Plate)',
    desc: '6×N 格依序填入每一局結果（含和），是最原始、未經過濾的紀錄。' },
  { tag: 'pattern', tagName: '路圖辨識', name: '大眼仔 (Big Eye Boy)',
    desc: '從大路第 2 列第 2 行開始衍生：規律則紅、不規律則藍。判斷「整齊度」。' },
  { tag: 'pattern', tagName: '路圖辨識', name: '小路 (Small Road)',
    desc: '從大路第 3 列第 2 行衍生，紅藍規則同大眼仔但相隔兩列。判斷「重複性」。' },
  { tag: 'pattern', tagName: '路圖辨識', name: '曱甴路 (Cockroach Pig)',
    desc: '從大路第 4 列第 2 行衍生。三條衍生路一致看好同邊，被部分玩家視為強訊號（無數學證據）。' },
  { tag: 'pattern', tagName: '路圖辨識', name: '單跳 / 雙跳辨識',
    desc: '識別 BPBPBP 或 BBPPBBPP 等規律。樣本足夠時通常會回歸 50/50，「規律」多為錯覺。' },
  { tag: 'pattern', tagName: '路圖辨識', name: '長龍識別',
    desc: '連續 6 局以上同邊稱為「長龍」。理論機率 (0.5)^6 ≈ 1.56%，每靴牌約 1～2 次出現屬正常。' },

  // ===== 投注法 =====
  { tag: 'pattern', tagName: '投注策略', name: '平注法 (Flat Bet)',
    desc: '固定每局下注金額。期望值為負但波動最小，最不易爆倉。長期仍會慢慢輸給莊家抽水。' },
  { tag: 'pattern', tagName: '投注策略', name: '跟長龍 (Follow the Streak)',
    desc: '當某邊連勝即跟投。短期可能盈利，但無法改變期望值；長龍結束時通常一次吃掉前面利潤。' },
  { tag: 'pattern', tagName: '投注策略', name: '反路 / 反跳',
    desc: '相信「該換邊了」而下反方向。屬「賭徒謬誤」變體，實際勝率不變。' },

  // ===== 玄學 / 迷思 =====
  { tag: 'myth', tagName: '玄學迷思', name: '馬丁格爾倍投法 (Martingale)',
    desc: '每輸一局即下注翻倍，贏一局即回本。理論看似必勝，但連輸 8 次即放大 256 倍，遇桌限或資金不足會瞬間爆倉。EV 仍為負。' },
  { tag: 'myth', tagName: '玄學迷思', name: '反馬丁格爾 (Paroli)',
    desc: '贏一局加倍、輸即回到底注。降低爆倉風險但放棄保本機會。仍無法改變長期期望值。' },
  { tag: 'myth', tagName: '玄學迷思', name: '達朗貝爾 (D\'Alembert)',
    desc: '每輸一局加 1 注、每贏一局減 1 注。比馬丁格爾溫和，但同樣不改變期望值。' },
  { tag: 'myth', tagName: '玄學迷思', name: '斐波那契投注 (Fibonacci)',
    desc: '依 1,1,2,3,5,8,13... 加注。輸了往後一格、贏了退兩格。屬於「負前進」系統，本質仍為賭徒謬誤。' },
  { tag: 'myth', tagName: '玄學迷思', name: '看牌路下注',
    desc: '依大眼/小路/曱甴三路同色才下注（「三星拱照」）。是一種過濾條件，但牌路是隨機產物，並無預測力。' },
  { tag: 'myth', tagName: '玄學迷思', name: '熱手謬誤 / 冷手謬誤',
    desc: '相信「莊熱了」或「閒該開了」。心理學上稱為 Hot-hand fallacy / Gambler\'s fallacy。每一局獨立，前面結果不影響後續。' },
  { tag: 'myth', tagName: '玄學迷思', name: '幸運數字 / 換椅子 / 拍桌',
    desc: '純民俗信仰，無任何統計支持。心理影響可能會讓人非理性提注或追單，反而增加風險。' },
  { tag: 'myth', tagName: '玄學迷思', name: '看「氣」/ 換靴重置',
    desc: '相信靴牌之間「氣場」不同。實際上每靴牌獨立洗牌，前一靴的結果完全不影響下一靴。' }
];

function initMethodsLibrary() {
  const list = document.getElementById('methods-list');
  list.innerHTML = METHODS.map(m => `
    <div class="method-card">
      <div class="method-tag ${m.tag}">${m.tagName}</div>
      <h3>${m.name}</h3>
      <p>${m.desc}</p>
    </div>
  `).join('');
}

// ============== Ambient Canvas Animation ==============
(function initAmbient() {
  const canvas = document.getElementById('ambient-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let W, H, particles = [];

  function resize() {
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }

  function Particle() {
    this.x = Math.random() * W;
    this.y = Math.random() * H;
    this.size = Math.random() * 1.2 + 0.3;
    this.speedX = (Math.random() - 0.5) * 0.3;
    this.speedY = (Math.random() - 0.5) * 0.3;
    this.opacity = Math.random() * 0.5 + 0.1;
    this.gold = Math.random() > 0.6;
  }
  Particle.prototype.update = function() {
    this.x += this.speedX;
    this.y += this.speedY;
    if (this.x < 0) this.x = W;
    if (this.x > W) this.x = 0;
    if (this.y < 0) this.y = H;
    if (this.y > H) this.y = 0;
  };
  Particle.prototype.draw = function() {
    ctx.globalAlpha = this.opacity;
    ctx.fillStyle = this.gold ? '#C9A84C' : '#ffffff';
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
    ctx.fill();
  };

  resize();
  window.addEventListener('resize', resize);
  for (let i = 0; i < 80; i++) particles.push(new Particle());

  (function loop() {
    ctx.clearRect(0, 0, W, H);
    particles.forEach(p => { p.update(); p.draw(); });
    requestAnimationFrame(loop);
  })();
})();

// ============== Account Initial Letter ==============
const _origShowMain = typeof showMain !== 'undefined' ? showMain : null;
if (_origShowMain) {
  window.showMain = function(user) {
    _origShowMain(user);
    const el = document.getElementById('account-initial');
    if (el && user) el.textContent = user.charAt(0).toUpperCase();
  };
}

// ============== Feature Category Tabs ==============
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.ft-cat-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.ft-cat-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.ft-category').forEach(c => c.style.display = 'none');
      btn.classList.add('active');
      const cat = document.getElementById('ft-cat-' + btn.dataset.cat);
      if (cat) cat.style.display = 'block';
    });
  });
});

// ============== Plans Subnav (show/hide based on page) ==============
(function() {
  const subnav = document.getElementById('plans-subnav');
  if (!subnav) return;

  // Show subnav only on plans page
  function updateSubnav() {
    const plansActive = document.getElementById('page-plans')?.classList.contains('active');
    if (subnav) subnav.style.display = plansActive ? 'flex' : 'none';
  }

  // Hook into nav clicks
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => setTimeout(updateSubnav, 10));
  });

  // Subnav tab switching (subnav version)
  subnav.querySelectorAll('.ft-cat-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      subnav.querySelectorAll('.ft-cat-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.ft-category').forEach(c => c.style.display = 'none');
      btn.classList.add('active');
      const cat = document.getElementById('ft-cat-' + btn.dataset.cat);
      if (cat) cat.style.display = 'block';
    });
  });

  updateSubnav();
})();

// ============== Preview Mode ==============
(function() {
  function updatePreviewMode() {
    const u = localStorage.getItem('aig_current');
    if (!u) return;
    const plan = localStorage.getItem('aig_plan_' + u);
    const banner = document.getElementById('preview-banner');
    const analyzerPage = document.getElementById('page-analyzer');

    // If no plan selected, show preview banner and lock analysis result + detail stats
    if (!plan) {
      if (banner) banner.style.display = 'flex';
      // Lock the analysis result and detail stats panels
      const lockTargets = ['analysis-result', 'detail-stats'];
      lockTargets.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.add('preview-locked');
      });
    } else {
      if (banner) banner.style.display = 'none';
      ['analysis-result', 'detail-stats'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.remove('preview-locked');
      });
    }
  }

  // Run on page nav to analyzer
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => setTimeout(updatePreviewMode, 20));
  });

  // Run on plan selection
  document.addEventListener('click', e => {
    if (e.target.classList.contains('select-plan')) {
      setTimeout(updatePreviewMode, 100);
    }
  });

  // Initial check after login
  const origShowMain2 = window.showMain;
  if (origShowMain2) {
    window.showMain = function(user) {
      origShowMain2(user);
      setTimeout(updatePreviewMode, 50);
    };
  }
})();

// ============== Feature Preview Bar ==============
(function() {
  document.querySelectorAll('.fpb-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const targetId = btn.dataset.target;

      // Determine which page the target belongs to
      const el = document.getElementById(targetId);
      if (!el) return;

      // Find the parent page
      const parentPage = el.closest('.page');
      if (!parentPage) return;
      const pageId = parentPage.id.replace('page-', '');

      // Navigate to that page
      document.querySelectorAll('.nav-btn').forEach(nb => nb.classList.remove('active'));
      document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
      const navBtn = document.querySelector(`.nav-btn[data-page="${pageId}"]`);
      if (navBtn) navBtn.classList.add('active');
      parentPage.classList.add('active');

      // Scroll to target element
      setTimeout(() => {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        // Brief highlight pulse
        el.style.transition = 'box-shadow 0.3s';
        el.style.boxShadow = '0 0 0 1px rgba(201,168,76,0.5)';
        setTimeout(() => { el.style.boxShadow = ''; }, 1200);
      }, 80);
    });
  });

  // Re-init inline category nav (in case JS ran before DOM ready for new buttons)
  document.querySelectorAll('.ft-category-nav .ft-cat-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.ft-category-nav .ft-cat-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.ft-category').forEach(c => c.style.display = 'none');
      btn.classList.add('active');
      const cat = document.getElementById('ft-cat-' + btn.dataset.cat);
      if (cat) cat.style.display = 'block';
    });
  });
})();

// ============== Nav Dropdown: feature preview items ==============
(function() {
  document.querySelectorAll('.nav-dropdown-item').forEach(item => {
    item.addEventListener('click', () => {
      const targetId = item.dataset.target;
      const pageId   = item.dataset.page;

      // Switch to target page
      document.querySelectorAll('.nav-btn').forEach(nb => nb.classList.remove('active'));
      document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
      const pageEl = document.getElementById('page-' + pageId);
      if (pageEl) pageEl.classList.add('active');
      const navBtn = document.querySelector(`.nav-btn[data-page="${pageId}"]`);
      if (navBtn) navBtn.classList.add('active');

      // Scroll to target
      setTimeout(() => {
        const el = document.getElementById(targetId);
        if (!el) return;
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.style.transition = 'box-shadow 0.3s';
        el.style.boxShadow = '0 0 0 1px rgba(201,168,76,0.6)';
        setTimeout(() => { el.style.boxShadow = ''; }, 1400);
      }, 80);

      // Close dropdown
      document.querySelectorAll('.nav-dropdown').forEach(d => d.classList.remove('open'));
    });
  });
})();

// ============== 稀缺性倒數計時 ==============
(function() {
  const el = document.getElementById('offer-countdown');
  if (!el) return;

  // Store end time in localStorage so it persists across refresh
  let endTime = localStorage.getItem('aig_offer_end');
  if (!endTime) {
    // 24 hours from first visit
    endTime = Date.now() + 24 * 60 * 60 * 1000;
    localStorage.setItem('aig_offer_end', endTime);
  }

  function update() {
    const remaining = Math.max(0, endTime - Date.now());
    if (remaining === 0) {
      // Reset for next 24h (creates perpetual urgency)
      endTime = Date.now() + 24 * 60 * 60 * 1000;
      localStorage.setItem('aig_offer_end', endTime);
    }
    const h = Math.floor(remaining / 3600000).toString().padStart(2, '0');
    const m = Math.floor((remaining % 3600000) / 60000).toString().padStart(2, '0');
    const s = Math.floor((remaining % 60000) / 1000).toString().padStart(2, '0');
    el.textContent = `${h}:${m}:${s}`;
  }

  update();
  setInterval(update, 1000);
})();

// ============== 社會認同：每日遞增人數 ==============
(function() {
  const el = document.querySelector('.sp-text strong');
  if (!el) return;

  const BASE = 1247;
  const BASE_DATE = new Date('2025-01-01').getTime();

  function getDailyCount() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const daysPassed = Math.floor((today.getTime() - BASE_DATE) / 86400000);
    // Each day adds a seeded pseudo-random between 3~10
    let total = BASE;
    for (let i = 0; i < daysPassed; i++) {
      // Simple seed: use day index to get consistent result
      const seed = (i * 2654435761) >>> 0;
      total += 3 + (seed % 8); // 3~10
    }
    return total.toLocaleString();
  }

  el.textContent = getDailyCount();
})();

// ============== 首月五折：限同一帳號一次 ==============
(function() {
  function checkOfferEligibility() {
    const u = localStorage.getItem('aig_current');
    const scarcityBar = document.querySelector('.scarcity-bar');
    if (!scarcityBar) return;

    if (!u) { scarcityBar.style.display = 'none'; return; }

    const used = localStorage.getItem('aig_offer_used_' + u);
    if (used) {
      // Already used: hide the offer bar entirely
      scarcityBar.style.display = 'none';
    } else {
      scarcityBar.style.display = 'inline-flex';
    }
  }

  // Mark offer as used when user selects a plan (first time)
  document.addEventListener('click', e => {
    if (e.target.classList.contains('select-plan')) {
      const u = localStorage.getItem('aig_current');
      if (u && !localStorage.getItem('aig_offer_used_' + u)) {
        localStorage.setItem('aig_offer_used_' + u, '1');
        checkOfferEligibility();
      }
    }
  });

  // Check on page load and on nav
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => setTimeout(checkOfferEligibility, 20));
  });

  // Hook into login
  const _prev = window.showMain;
  if (_prev) {
    window.showMain = function(user) {
      _prev(user);
      setTimeout(checkOfferEligibility, 50);
    };
  }

  checkOfferEligibility();
})();

// ============== 社會認同人數修正版 ==============
(function() {
  const el = document.querySelector('.sp-text strong');
  if (!el) return;

  const BASE_COUNT = 1247;
  // Use a fixed reference date close to launch
  const BASE_DATE = new Date('2025-05-01T00:00:00').getTime();

  function seededRandom(seed) {
    // Simple LCG
    let s = seed % 2147483647;
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  }

  function getDailyCount() {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const daysPassed = Math.max(0, Math.floor((now.getTime() - BASE_DATE) / 86400000));
    let total = BASE_COUNT;
    for (let i = 0; i < daysPassed; i++) {
      // 3~10 per day, seeded by day index so result is consistent
      total += 3 + Math.floor(seededRandom(i + 1) * 8);
    }
    return total.toLocaleString();
  }

  el.textContent = getDailyCount();
})();

// ============== 驗證方式切換 ==============
(function() {
  const typeBtns = document.querySelectorAll('.verify-type-btn');
  const emailGroup = document.getElementById('verify-email-group');
  const phoneGroup = document.getElementById('verify-phone-group');
  if (!typeBtns.length) return;

  typeBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      typeBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      if (btn.dataset.type === 'email') {
        emailGroup.style.display = 'block';
        phoneGroup.style.display = 'none';
      } else {
        emailGroup.style.display = 'none';
        phoneGroup.style.display = 'block';
      }
    });
  });

  // Send code button: show 60s countdown (UI only, no actual sending yet)
  function initSendBtn(btnId) {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    btn.addEventListener('click', () => {
      let sec = 60;
      btn.disabled = true;
      btn.textContent = `${sec}s 後重發`;
      const timer = setInterval(() => {
        sec--;
        btn.textContent = `${sec}s 後重發`;
        if (sec <= 0) {
          clearInterval(timer);
          btn.disabled = false;
          btn.textContent = '發送驗證碼';
        }
      }, 1000);
    });
  }

  initSendBtn('send-email-btn');
  initSendBtn('send-phone-btn');
})();

// ============== Plan Gate：根據方案鎖定功能 ==============
(function() {
  // Plan hierarchy: 0 = no plan, 2999, 6999, 9999, 29999
  const PLAN_LEVELS = { '0': 0, '2999': 1, '6999': 2, '9999': 3, '29999': 4 };
  const REQUIRED_LEVELS = { '2999': 1, '6999': 2, '9999': 3, '29999': 4 };
  const PLAN_NAMES = { '2999': '基礎方案', '6999': '進階方案', '9999': '專業方案', '29999': 'VIP 方案' };

  function getCurrentPlanLevel() {
    const u = localStorage.getItem('aig_current');
    if (!u) return 0;
    const plan = localStorage.getItem('aig_plan_' + u) || '0';
    return PLAN_LEVELS[plan] || 0;
  }

  function applyGates() {
    const userLevel = getCurrentPlanLevel();
    document.querySelectorAll('.plan-gate').forEach(el => {
      const required = el.dataset.required || '2999';
      const requiredLevel = REQUIRED_LEVELS[required] || 1;
      const planName = PLAN_NAMES[required] || '訂閱方案';

      if (userLevel < requiredLevel) {
        el.classList.add('locked');
        el.dataset.lockMsg = `需要${planName} · 點擊查看方案`;
        // Click on locked overlay navigates to plans
        el.addEventListener('click', function lockClick(e) {
          if (el.classList.contains('locked')) {
            document.querySelector('[data-page="plans"]')?.click();
          }
        }, { once: false });
      } else {
        el.classList.remove('locked');
        el.dataset.lockMsg = '';
      }
    });
  }

  // Run on plan selection
  document.addEventListener('click', e => {
    if (e.target.classList.contains('select-plan')) {
      const plan = e.target.dataset.plan;
      const u = localStorage.getItem('aig_current');
      if (u && plan) {
        localStorage.setItem('aig_plan_' + u, plan);
        setTimeout(applyGates, 100);
      }
    }
  });

  // Run on page nav
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => setTimeout(applyGates, 20));
  });

  // Run on login
  const _prevGate = window.showMain;
  if (_prevGate) {
    window.showMain = function(user) {
      _prevGate(user);
      setTimeout(applyGates, 60);
    };
  }

  applyGates();
})();