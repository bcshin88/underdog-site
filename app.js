/* Underdog 웹: 프론트 페이지, 기업 대시보드, 전체 리포트.
   데이터는 scripts/export_web.py 가 만든 web/data/*.json 을 읽는다. */

const app = document.getElementById("app");
const cache = {};

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function load(path) {
  if (!cache[path]) {
    cache[path] = fetch(path).then((r) => {
      if (!r.ok) throw new Error(path);
      return r.json();
    });
  }
  return cache[path];
}

/* ---------------- 검색 ---------------- */

/* 자주 쓰는 이름 → 상장사 이름 */
const ALIAS = { 네이버: "NAVER", 현대차: "현대자동차", 기아차: "기아", 기아자동차: "기아", 엘지전자: "LG전자", 엘지화학: "LG화학", 엘지: "LG", 삼전: "삼성전자", 하이닉스: "SK하이닉스", 하닉: "SK하이닉스", 에스케이하이닉스: "SK하이닉스",
  에스케이: "SK", 포스코: "POSCO홀딩스", 포스코홀딩스: "POSCO홀딩스", 케이비금융: "KB금융", 국민은행: "KB금융", 신한은행: "신한지주", kt: "케이티", ktng: "케이티앤지", "kt&g": "케이티앤지", 카뱅: "카카오뱅크", 엔씨: "엔씨소프트", 한전: "한국전력공사", 한국전력: "한국전력공사", 두산중공업: "두산에너빌리티", 엘지에너지솔루션: "LG에너지솔루션", 엘지엔솔: "LG에너지솔루션", 엔솔: "LG에너지솔루션", 에쓰오일: "S-Oil", 삼바: "삼성바이오로직스", 한화에어로: "한화에어로스페이스", 현대중공업: "HD현대중공업" };
const normName = (s) => s.toLowerCase().replace(/[\s·.㈜-]|\(주\)|주식회사/g, "");
/* 두 글자열이 몇 글자 다른가 (바꾸기·빼기·넣기) */
function editDist(a, b) {
  let p = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const c = [i];
    for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    p = c;
  }
  return p[b.length];
}
/* 이름이 정확히 같은 회사 → 흔한 별칭 → 앞이 같은 회사 → 들어 있는 회사. 없으면 비슷한 이름을 안내한다 */
function findCompanies(index, typed) {
  const q = normName(typed);
  if (!q) return { items: [], note: "" };
  const al = normName(ALIAS[q] || ""), rank = (c) => {
    const n = normName(c.n);
    return n === q || c.c === q ? 0 : al && n === al ? 1 : n.startsWith(q) || c.c.startsWith(q) ? 2 : n.includes(q) ? 3 : 9;
  };
  const hit = index.map((c, i) => [rank(c), i, c]).filter((x) => x[0] < 9).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 10).map((x) => x[2]);
  if (hit.length) return { items: hit, note: "" };
  const lim = q.length <= 2 ? 0 : q.length <= 4 ? 1 : 2;
  const near = index.map((c, i) => [Math.abs(normName(c.n).length - q.length) > lim ? 9 : editDist(q, normName(c.n)), i, c]).filter((x) => x[0] <= lim)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 4).map((x) => x[2]);
  return { items: near, note: near.length ? `'${typed.trim()}'와 똑같은 이름은 없습니다. 혹시 이 회사인가요?` : `'${typed.trim()}' 검색 결과가 없습니다. 정식 회사명이나 종목코드 6자리로 찾아보세요 (비상장사는 없습니다).` };
}

function mountSearch(el, big = false) {
  el.className = "search" + (big ? " big" : "");
  el.innerHTML = `<i class="ti ti-search s-ico" aria-hidden="true"></i><input type="search" placeholder="${big ? "회사명 또는 종목코드 (예: 삼성전자, 005930)" : "회사명·종목코드 검색"}" autocomplete="off" aria-label="기업 검색"><div class="results" role="listbox"></div>`;
  const input = el.querySelector("input");
  const box = el.querySelector(".results");
  let items = [], sel = -1;

  let note = "";
  const render = () => {
    box.innerHTML = (note ? `<p class="r-note" role="status">${esc(note)}</p>` : "") + items.map((c, i) =>
      `<a href="#/c/${c.c}" class="${i === sel ? "sel" : ""}" role="option"><span class="r-name">${esc(c.n)}</span><span class="r-meta">${c.c} · ${esc(c.i)}</span></a>`).join("");
    box.classList.toggle("on", items.length > 0 || !!note);
  };
  const clear = () => { input.value = ""; items = []; note = ""; sel = -1; render(); };
  input.addEventListener("input", async () => {
    if (!input.value.trim()) { items = []; note = ""; render(); return; }
    const typed = input.value, index = await load("data/index.json");
    if (input.value !== typed) return;  // 기다리는 사이 더 입력했으면 그 입력이 다시 찾는다
    ({ items, note } = findCompanies(index, typed));
    sel = -1;
    render();
  });
  input.addEventListener("keydown", (e) => {
    if (!items.length) return;
    if (e.key === "ArrowDown") { sel = Math.min(sel + 1, items.length - 1); render(); e.preventDefault(); }
    if (e.key === "ArrowUp") { sel = Math.max(sel - 1, 0); render(); e.preventDefault(); }
    if (e.key === "Enter") { if (note && sel < 0) return; const to = `#/c/${items[Math.max(sel, 0)].c}`; clear(); location.hash = to; }
    if (e.key === "Escape") { items = []; note = ""; render(); }
  });
  box.addEventListener("click", (e) => { if (e.target.closest("a")) clear(); });
  document.addEventListener("click", (e) => { if (!el.contains(e.target)) box.classList.remove("on"); });
}

/* ---------------- 프론트 페이지 ---------------- */

const POPULAR = [["005930", "삼성전자"], ["000660", "SK하이닉스"], ["005380", "현대자동차"], ["066570", "LG전자"], ["185750", "종근당"], ["035720", "카카오"]];

function dogRows(dogs) {
  return dogs.map((d, i) => `
    <tr><td><span class="rank-badge">${i + 1}</span><a href="#/c/${d.stock}">${esc(d.name)}</a></td>
    <td class="hide-m muted">${esc(d.industry)}</td>
    <td class="num">${d.revenue}</td>
    <td class="num">${d.then}<span class="arrow">→</span><b>${d.now}</b></td>
    <td class="num hide-m">${topPct(d.top_then)}<span class="arrow">→</span><b>${topPct(d.top_now)}</b></td></tr>`).join("");
}

const DOG_HEAD = `<thead><tr><th>기업</th><th class="hide-m">업종</th><th class="num">매출</th><th class="num">영업이익률 변화</th><th class="num hide-m">업종 내 위치</th></tr></thead>`;

async function home() {
  document.title = "Underdog · 상장사 하나를 10분 안에 파악하기";
  // 데이터를 기다리지 않고 틀부터 그린다. 숫자가 들어가는 칸은 받는 대로 채운다
  app.innerHTML = `
    <section class="hero2">
      <div>
        <span class="eyebrow" id="hero-eyebrow"><i class="ti ti-sparkles" aria-hidden="true"></i>사업보고서 · 상장사 분석</span>
        <h1>상장사 하나를<br>10분 안에 파악하기</h1>
        <p class="uses"><b>이럴 때 쓰세요</b><span>처음 보는 회사를 빠르게 파악할 때</span><span>협력사·거래처를 검토할 때</span><span>경쟁사 흐름을 볼 때</span></p>
        <p class="lead">회사 이름만 넣으면 사업보고서·국민연금 고용·수출 통계에서 찾은<br class="br-d"> <b>위험 신호, 눈에 띄는 숫자, 비슷한 회사와의 차이</b>를 먼저 보여 드립니다.<br class="br-d"> 3년 실행 과제는 참고용으로 덧붙입니다.</p>
        <div id="hero-search"></div>
        <div class="chips"><span class="chips-label">많이 찾는 기업</span>
          ${POPULAR.map(([c, n]) => `<a class="chip" href="#/c/${c}">${n}</a>`).join("")}
        </div>
      </div>
      <div id="hero-top"></div>
    </section>

    <section class="section" id="home-daily"></section>




    <section class="section" id="home-cases">
      <div class="section-head"><h2 class="h2i"><i class="ti ti-notebook" aria-hidden="true"></i>심층 분석 <span class="h-note">사업기획 보고서 형식 · 숫자 검수 후 게시</span></h2><a class="btn" href="#/cases">전체 보기 <i class="ti ti-chevron-right" aria-hidden="true"></i></a></div>
      <div class="case-l">${CASES.slice(0, 3).map(([slug, co, , title, sum]) => `<a class="case-c" href="#/cases/${slug}"><span class="muted small">${esc(co)}</span><b>${esc(title)}</b><p>${esc(sum)}</p></a>`).join("")}</div>
    </section>

    <section class="section" id="home-dogs">
      <div class="section-head"><h2 class="h2i"><i class="ti ti-trending-up" aria-hidden="true"></i>Underdog 기업</h2><a class="btn" href="#/underdogs">전체 보기 <i class="ti ti-chevron-right" aria-hidden="true"></i></a></div>
      <p class="muted small">불러오는 중…</p>
    </section>

    <section class="section">
      <div class="section-head"><h2 class="h2i"><i class="ti ti-news" aria-hidden="true"></i>데이터 브리핑</h2><a class="btn" href="#/news">전체 보기 <i class="ti ti-chevron-right" aria-hidden="true"></i></a></div>
      <div class="chips" style="margin-top:8px" id="home-briefs"></div>
    </section>

`;
  const byId = (id) => document.getElementById(id);
  Promise.all([load("data/meta.json"), load("data/underdogs.json")]).then(([meta, dogs]) => {
    if (!byId("hero-eyebrow")) return;  // 그사이 다른 페이지로 이동
    byId("hero-eyebrow").innerHTML = `<i class="ti ti-sparkles" aria-hidden="true"></i>${meta.year} 사업보고서${meta.quarter ? ` + ${meta.quarter}` : ""} · 상장사 ${meta.companies.toLocaleString()}곳 분석 · 갱신 ${esc(meta.generated || "")}`;
    const top = dogs[0];
    if (top) byId("hero-top").outerHTML = `<aside class="preview">
        <span class="preview-tag"><i class="ti ti-trophy" aria-hidden="true"></i>이번 사업연도 Underdog 1위</span>
        <h3>${esc(top.name)}</h3>
        <div class="p-ind">${esc(top.industry)}</div>
        <div class="p-big"><b>${top.now}</b><span class="muted">영업이익률 (3년 전 ${top.then})</span></div>
        <div class="p-rows">
          <div><span>업종 내 위치</span><b>${topPct(top.top_then)} → ${topPct(top.top_now)}</b></div>
          <div><span>매출</span><b>${top.revenue}</b></div>
        </div>
        <a class="p-link" href="#/c/${top.stock}">대시보드 보기 <i class="ti ti-arrow-right" aria-hidden="true"></i></a>
      </aside>`;
    byId("home-dogs").querySelector("p").outerHTML = `<p class="section-desc">3년 전 업종 안에서 영업이익률 하위권이었다가 ${meta.year}년 상위 25% 안으로 올라선 회사들입니다. (매출 1,000억 원 이상)</p>
      <table class="t">${DOG_HEAD}<tbody>${dogRows(dogs.slice(0, 6))}</tbody></table>`;
  }).catch(() => { const el = byId("home-dogs"); if (el) el.remove(); });
  mountSearch(document.getElementById("hero-search"), true);
  load("data/daily.json").then((dl) => { const el = document.getElementById("home-daily");
    if (!el) return;
    if (!dl.reports || !dl.reports.length) { el.remove(); return; }
    el.innerHTML = `<div class="section-head"><h2 class="h2i"><i class="ti ti-file-analytics" aria-hidden="true"></i>오늘의 리포트 <span class="h-note">${esc(dl.date)} · 포인트가 뚜렷한 ${dl.reports.length}곳</span></h2><a class="btn" href="#/daily">리포트 보기 <i class="ti ti-chevron-right" aria-hidden="true"></i></a></div>
      <div class="dr-mini">${dl.reports.map((r, i) => `<a class="card dr-m" href="#/daily?n=${i + 1}"><span class="muted small">${esc(r.industry)}</span><b>${esc(r.name)}</b><p>${esc(r.headline)}</p></a>`).join("")}</div>`;
  }).catch(() => { const el = document.getElementById("home-daily"); if (el) el.remove(); });
  load("data/briefs.json").then((bs) => { const el = document.getElementById("home-briefs");
    if (el) el.innerHTML = bs.map((b) => `<a class="chip" href="#/news">${esc(b.title)}</a>`).join(""); }).catch(() => {});
}

/* 오늘의 리포트: 매일 포인트가 뚜렷한 3곳 (daily.py). 문장은 대시보드의 핵심 발견·전략 방향·3년 과제를 옮긴 것 */
function dailyReport(r, i) {
  return `<article class="card dr finds" id="dr-${i + 1}">
    <div class="dr-h"><span class="dr-n">${i + 1}</span><div><span class="muted small">${esc(r.industry)} · ${esc(r.market)} · ${r.year} 사업보고서</span>
      <h2><a href="#/c/${r.stock}">${esc(r.name)}</a></h2><p class="dr-lead">${esc(r.headline)}</p></div></div>
    ${r.kpis.length ? `<div class="dr-k">${r.kpis.map((k) => `<div><span>${esc(k.label)}</span><b>${esc(k.value)}</b></div>`).join("")}</div>` : ""}
    ${r.note ? `<p class="muted small" style="margin:10px 0 0"><i class="ti ti-info-circle" aria-hidden="true"></i> ${esc(r.note)}</p>` : ""}
    <div class="sub">핵심 발견</div>
    <ol class="find-l">${r.findings.map((f) => `<li><i class="ti ${FIND_ICON[f.kind] || "ti-point"}" aria-hidden="true"></i><div><b>${esc(f.head)}</b><p>${esc(f.so || "")}</p></div><span class="find-k">${esc(f.kind || "")}</span></li>`).join("")}</ol>
    ${r.posture ? `<div class="sub">전략 방향</div><p><b>${esc(r.posture)}</b> — ${esc(r.move || "")}</p>` : ""}
    <div class="sub">3년 과제 (먼저 할 일)</div>
    <table class="t"><tbody>${r.themes.map((t, j) => `<tr><td class="muted" style="width:28px">${j + 1}</td><td><b>${esc(t.title)}</b>${t.act ? `<div class="small">${esc(t.act)}</div>` : ""}</td><td class="muted small">${esc(t.kpi || "")}</td></tr>`).join("")}</tbody></table>
    <div style="margin-top:12px"><a class="btn primary" href="#/c/${r.stock}"><i class="ti ti-layout-dashboard" aria-hidden="true"></i>대시보드에서 근거 보기</a></div>
  </article>`;
}

async function dailyPage() {
  document.title = "오늘의 리포트 · Underdog";
  let dl;
  try { dl = await load("data/daily.json"); } catch { app.innerHTML = `<div class="empty">오늘의 리포트가 아직 없습니다.</div>`; return; }
  const past = (dl.history || []).filter((h) => h.date !== dl.date && h.date >= (dl.show_since || ""));
  app.innerHTML = `<section class="section" style="border-top:0;padding-top:24px">
    <p><a class="btn" href="#/cases"><i class="ti ti-arrow-left" aria-hidden="true"></i>분석 목록</a></p>
    <h1 class="h2i" style="font-size:28px;margin-bottom:6px"><i class="ti ti-file-analytics" aria-hidden="true"></i>오늘의 리포트 <span class="h-note">${esc(dl.date)}</span></h1>
    <p class="section-desc">매일 공시 데이터에서 포인트가 가장 뚜렷한 상장사 ${dl.reports.length}곳을 골라 한 장으로 정리합니다. 모든 문장은 자동 계산한 숫자에서 나오며, 사람이 쓴 의견이 아닙니다. 고르는 기준: ${esc(dl.method || "")}.</p>
    ${dl.reports.map(dailyReport).join("")}
    ${past.length ? `<div class="section"><h2 class="h2i"><i class="ti ti-history" aria-hidden="true"></i>지난 리포트 <span class="h-note">최근 30일 · 숫자는 최신 데이터 기준 대시보드에서</span></h2>
      <div class="tscroll"><table class="t"><thead><tr><th>날짜</th><th>기업</th><th>포인트</th></tr></thead><tbody>
      ${past.flatMap((h) => h.items.map((it, j) => `<tr><td class="muted">${j ? "" : esc(h.date)}</td><td><a href="#/c/${it.stock}">${esc(it.name)}</a><div class="muted small">${esc(it.industry)}</div></td><td class="small">${esc(it.headline)}</td></tr>`)).join("")}
      </tbody></table></div></div>` : ""}
  </section>`;
  const n = new URLSearchParams(location.hash.split("?")[1] || "").get("n");
  if (n) { const el = document.getElementById(`dr-${n}`); if (el) el.scrollIntoView({ block: "start" }); }
}

async function underdogsPage() {
  const [meta, dogs] = await Promise.all([load("data/meta.json"), load("data/underdogs.json")]);
  document.title = "Underdog 기업 · Underdog";
  app.innerHTML = `<section class="section" style="border-top:0;padding-top:36px">
    <h1 class="h2i" style="font-size:28px;margin-bottom:8px"><i class="ti ti-trending-up" aria-hidden="true"></i>Underdog 기업</h1>
    <p class="section-desc">3년 전(${meta.year - 3}년) 업종 안에서 영업이익률 하위권이었다가 ${meta.year}년 상위 25% 안으로 올라선 회사들입니다. 순위만 오르고 이익률은 그대로인 경우를 빼기 위해 이익률이 3%p 이상 실제로 오른 회사만 넣었습니다. (매출 1,000억 원 이상, 비교 집단 15곳 이상)</p>
    <table class="t">${DOG_HEAD}<tbody>${dogRows(dogs)}</tbody></table>
  </section>`;
}

function methodPage() {
  document.title = "분석 방법 · Underdog";
  app.innerHTML = `<article class="method">
    <h1>분석 방법과 한계</h1>
    <p>Underdog는 공개 데이터만으로 기업을 외부에서 진단합니다. 사업기획·전략기획 관점의 가설이며, 회사 내부 사정은 반영되지 않습니다.</p>
    <h3><i class="ti ti-scale" aria-hidden="true"></i>비교 대상</h3>
    <p>같은 업종(표준산업분류 중분류)에서 매출 규모가 가장 비슷한 20곳과 비교합니다. 업종만 같고 규모가 수백 배 다르면 비용·자산 구조가 달라 비교가 의미 없기 때문입니다.</p>
    <h3><i class="ti ti-file-invoice" aria-hidden="true"></i>재무제표 기준</h3>
    <p>모든 지표는 <b>연결재무제표</b>(자회사 포함)를 기준으로 봅니다. 사업보고서 '사업의 내용'의 부문 매출과 기획·전략이 연결 기준이라, 한 화면 안에서 기준이 섞이지 않게 하기 위해서입니다. 연결을 공시하지 않는 회사만 별도재무제표로 봅니다. 매출·영업이익에는 <b>별도(본사 단독)</b> 실적을 함께 적고, 직원 1인당 매출처럼 본사 직원 수와 묶이는 지표는 별도 실적으로 계산합니다. 금융 자회사(할부금융 등)를 둔 회사는 연결 부채비율이 높게 나올 수 있습니다.</p>
    <h3><i class="ti ti-alert-triangle" aria-hidden="true"></i>약점 판정</h3>
    <p>비교 기업 중간값보다 5% 넘게 나쁘고, 유동비율·부채비율처럼 절대 기준이 있는 지표는 그 기준도 넘을 때만 약점으로 봅니다. 예를 들어 유동비율이 2배인 회사는 중간값보다 낮아도 약점이 아닙니다.</p>
    <h3><i class="ti ti-target-arrow" aria-hidden="true"></i>목표 설정</h3>
    <p>3년 목표는 대부분 비교 기업 중간값이고, 이미 중간값을 넘은 지표는 상위 25% 수준을 봅니다. 과거 같은 업종에서 지금의 당사와 비슷하거나 더 나빴던 회사 중 3년 안에 그 수준에 도달한 회사가 10% 미만이면 중간 수준으로 낮춥니다. 사례가 5% 미만이면 전략에서 빼고 '보류한 과제'로 둡니다.</p>
    <h3><i class="ti ti-list-check" aria-hidden="true"></i>체크리스트</h3>
    <p>전략마다 5개 점검 항목이 있습니다. 3개는 데이터로 자동 판정하고, 2개는 내부 자료가 필요해 '확인 필요'로 표시합니다. 자동 점검에서 주의 신호가 2개 이상이면 '근거 탄탄'입니다.</p>
    <h3><i class="ti ti-users" aria-hidden="true"></i>국민연금 고용 데이터</h3>
    <p>사업자등록번호 앞 6자리와 회사명으로 상장사와 연결했습니다. 연말 가입자 증감은 사업보고서 직원 수 증감과 80%가 같은 방향입니다. 가입자 수는 직원 수와 다를 수 있고(60세 이상 등 제외), 소득은 상한이 적용된 고지금액으로 추정해 실제보다 낮을 수 있습니다.</p>
    <h3><i class="ti ti-world" aria-hidden="true"></i>해외법인</h3>
    <p>사업보고서 '타법인 출자 현황'에서 경영참여 목적이거나 지분 20% 이상인 법인만 봅니다. 국가는 법인명으로 추정하며, 약어만 쓰는 법인은 '국가 미표기'입니다.</p>
    <h3><i class="ti ti-info-circle" aria-hidden="true"></i>알려진 한계</h3>
    <ul>
      <li>연결재무제표에는 금융 자회사가 포함되어, 할부금융 등을 둔 회사는 부채비율·차입금이 높게 나올 수 있습니다.</li>
      <li>같은 업종 코드 안에 사업 모델이 다른 회사가 섞일 수 있습니다.</li>
      <li>기대 효과는 다른 조건이 같다고 가정한 단순 계산입니다.</li>
    </ul>
    <h3><i class="ti ti-chart-dots" aria-hidden="true"></i>방문 통계</h3>
    <p>방문 수와 많이 본 페이지를 알기 위해 Google 애널리틱스를 씁니다. 쿠키로 브라우저를 구분하며, 이름·연락처 같은 개인 정보는 모으지 않습니다. 브라우저에서 쿠키를 막으면 기록되지 않습니다.</p>
    <h3><i class="ti ti-mail" aria-hidden="true"></i>문의와 오류 제보</h3>
    <p>숫자가 공시 원문과 다르거나 설명이 틀린 곳을 발견하면 <a href="mailto:theramgy@gmail.com">theramgy@gmail.com</a>으로 알려 주세요. 회사명과 페이지 주소를 함께 적어 주시면 빨리 확인할 수 있습니다.</p>
  </article>`;
}


const KEY_LABEL = { revenue: "매출액", operating_income: "영업이익", net_income: "당기순이익", assets: "자산총계",
  liabilities: "부채총계", equity: "자본총계", current_assets: "유동자산", current_liabilities: "유동부채" };

async function validationPage() {
  document.title = "검증 · Underdog";
  let v;
  try { v = await load("data/validation.json"); } catch { app.innerHTML = `<div class="empty">검증 데이터가 없습니다.</div>`; return; }
  const pct = (x, d = 1) => x == null ? "–" : `${(x * 100).toFixed(d)}%`;
  const m = v.bt_meta || {};
  const prim = (v.signals || []).filter((r) => r.outcome === "위험사건").sort((a, b) => b.lift - a.lift);
  const valid = prim.filter((r) => r.verdict === "유효");
  const yrs = String(m.origins || "").split(",").filter(Boolean);
  app.innerHTML = `<article class="method" style="max-width:900px">
    <h1 class="h2i"><i class="ti ti-shield-check" aria-hidden="true"></i>검증</h1>
    <p>이 사이트의 숫자와 경고 신호를 얼마나 믿을 수 있는지 공개합니다. 두 가지를 확인했습니다. 숫자가 맞는가, 그리고 신호가 실제로 맞았는가.</p>

    ${v.plan_bt ? `<h3><i class="ti ti-map-2" aria-hidden="true"></i>왜 매출을 예측하지 않나</h3>
    <p>${v.plan_bt.origins[0]}~${v.plan_bt.origins[v.plan_bt.origins.length - 1]}년 시점의 데이터만으로 3년 뒤 매출을 계산해 실제 매출과 비교했습니다 (${v.plan_bt.n.toLocaleString()}건). 해마다 기준이 섞이지 않게 모두 본사(별도) 매출끼리 비교했습니다.</p>
    <table class="t"><thead><tr><th>방법</th><th class="num">오차율 중간값</th><th class="num">오차 20% 이내</th><th class="num">증감 방향 적중</th></tr></thead><tbody>
      ${v.plan_bt.methods.map((r) => `<tr${r.key === v.plan_bt.best ? ' class="me"' : ""}><td>${r.label}${r.key === v.plan_bt.best ? " (가장 정확)" : ""}</td><td class="num">${pct(r.mape_median)}</td><td class="num">${pct(r.within_20)}</td><td class="num">${pct(r.direction)}</td></tr>`).join("")}
    </tbody></table>
    <p class="muted small">회사의 최근 성장률을 섞을수록 오히려 오차가 커졌고, 가장 나은 방법도 오차 중간값이 ${pct((v.plan_bt.methods.find((r) => r.key === v.plan_bt.best) || {}).mape_median)}였습니다. 그래서 이 사이트의 3년 계획은 매출 숫자를 예측하지 않고, 데이터가 가리키는 실행 과제 중심으로 씁니다.</p>` : ""}

    ${v.plausibility && v.plausibility.rules.length ? `<h3><i class="ti ti-shield-search" aria-hidden="true"></i>공시 원본의 입력 오류 거르기 (${v.plausibility.year}년)</h3>
    <p>공시 원본에도 단위 착오 같은 입력 오류가 있습니다. 전년 대비 약 1,000배 차이는 단위를 보정하고, 상식 범위 밖 값은 비교·순위에서 빼고, 사실일 수 있는 급변은 '확인 필요'로 표시합니다.</p>
    <table class="t"><thead><tr><th>지표</th><th>처리</th><th class="num">건수</th></tr></thead><tbody>
      ${v.plausibility.rules.map((r) => `<tr><td>${DQ_METRIC[r.metric] || r.metric}</td><td>${DQ_LABEL[r.level]}</td><td class="num">${r.n.toLocaleString()}</td></tr>`).join("")}
    </tbody></table>` : ""}

    <h3><i class="ti ti-database-search" aria-hidden="true"></i>1. 숫자가 맞는가</h3>
    <p>재무제표에서 뽑아낸 값을 DART의 별도 API('주요 계정')와 회사·연도·계정 단위로 전부 대조했습니다. 상대 오차 0.5% 이내를 일치로 봅니다. 두 API는 같은 공시 원본에서 나오므로, 이 결과는 <b>원본에서 숫자를 뽑아내는 과정에 오류가 없다</b>는 것을 보여 줍니다.</p>
    <table class="t"><thead><tr><th>계정</th><th class="num">대조 건수</th><th class="num">일치</th><th class="num">일치율</th></tr></thead><tbody>
      ${(v.reconcile || []).map((r) => `<tr><td>${KEY_LABEL[r.key] || r.key}</td><td class="num">${r.total.toLocaleString()}</td><td class="num">${r.matched.toLocaleString()}</td><td class="num"><b>${pct(r.rate, 2)}</b></td></tr>`).join("")}
    </tbody></table>
    <ul>
      <li>원본에서 비어 있던 핵심 계정 <b>${v.n_filled}칸</b>은 주요 계정 값으로 채웠습니다.</li>
      <li>회계 항등식(자산 = 부채 + 자본 등) 위반 <b>${v.n_consistency}건</b>: 대부분 지주회사의 지분법 이익 같은 회계 특성이고, 원본 이상은 따로 기록했습니다.</li>
      <li>다음 해 보고서에서 전년 숫자가 바뀐 <b>재작성 ${v.n_restatements.toLocaleString()}건 (${v.restated_companies}개사)</b>. 그래서 성장률은 항상 같은 보고서의 당기·전기 값으로 계산합니다.</li>
      ${v.nps_pairs ? `<li>국민연금 연말 가입자 증감과 사업보고서 직원 수 증감이 같은 방향인 비율: <b>${pct(v.nps_same_direction, 0)}</b> (${v.nps_pairs.toLocaleString()}개 회사·연도). 서로 독립된 두 기관 데이터의 교차 확인입니다.</li>` : ""}
    </ul>

    <h3><i class="ti ti-history" aria-hidden="true"></i>2. 신호가 맞았는가</h3>
    <p>${yrs.length ? `${yrs[0]}~${yrs[yrs.length - 1]}년의 ${yrs.length}개` : "과거"} 시점으로 돌아가, 그때 공개된 데이터만으로 신호를 계산한 뒤 이후 2년 동안 실제로 <b>영업적자 전환 또는 상장폐지</b>가 일어났는지 확인했습니다. 상장폐지된 회사도 포함해 살아남은 회사만 보는 착시(생존편향)를 막았습니다.</p>
    <div class="statbar" style="margin:12px 0">
      <div><b>${(m.n_obs || 0).toLocaleString()}건</b><span>검증 표본 (회사×시점)</span></div>
      <div><b>${(m.n_delisted || 0).toLocaleString()}건</b><span>그중 상장폐지 기업</span></div>
      <div><b>${pct(m.base_rate, 0)}</b><span>전체 위험 사건 발생률</span></div>
      <div><b>${valid.length} / ${prim.length}</b><span>효과가 확인된 신호</span></div>
    </div>
    <table class="t"><thead><tr><th>신호</th><th class="num">신호 뜬 회사</th><th class="num">위험 사건 발생</th><th class="num">나머지</th><th class="num">배수</th><th>판정</th></tr></thead><tbody>
      ${prim.map((r) => `<tr><td>${esc(r.signal)}</td><td class="num">${r.n_signal.toLocaleString()}</td><td class="num"><b>${pct(r.rate_signal, 0)}</b></td><td class="num">${pct(r.rate_other, 0)}</td><td class="num"><b>${r.lift.toFixed(2)}배</b></td><td><span class="badge ${r.verdict === "유효" ? "strong" : "weak"}">${r.verdict}</span></td></tr>`).join("")}
    </tbody></table>
    <p class="muted small">판정 기준: 배수 1.2 이상, 신호 표본 30건 이상, 계산할 수 있는 모든 시점에서 배수 1.0 이상(인력 신호는 자료가 있는 2021년부터). 효과가 확인된 신호만 '근거 탄탄' 판정에 쓰고, 체크리스트에 과거 적중률을 함께 보여 줍니다.</p>

    ${v.ml ? `<h3><i class="ti ti-chart-arrows" aria-hidden="true"></i>3. 위험 예측 모델</h3>
    <p>신호 10개와 재무 특성 12개로 '2년 안에 영업적자 전환 또는 상장폐지'를 예측했습니다. <b>${v.ml.train_origins.join("·")}년 시점으로 학습하고 ${v.ml.test_origin}년 시점으로 시험</b>해 미래 정보가 섞이지 않게 했습니다 (시험 표본 ${v.ml.n_test.toLocaleString()}곳, 실제 발생률 ${pct(v.ml.test_base_rate, 0)}).</p>
    <table class="t"><thead><tr><th>모델</th><th class="num">PR-AUC</th><th class="num">ROC-AUC</th><th class="num">위험 상위 10% 적중률</th></tr></thead><tbody>
      ${v.ml.results.map((r) => `<tr${r.model === v.ml.best ? ' style="font-weight:700"' : ""}><td>${esc(r.model)}${r.model === v.ml.best ? " ✓" : ""}</td><td class="num">${r.pr_auc.toFixed(2)}</td><td class="num">${r.roc_auc.toFixed(2)}</td><td class="num">${pct(r.top10_rate, 0)}</td></tr>`).join("")}
    </tbody></table>
    <p class="muted small">확률 보정 (예측 → 실제): ${v.ml.calibration.map((c) => `${pct(c.pred, 0)} → ${pct(c.actual, 0)}`).join(" · ")}. 높은 구간에서 과대 예측하는 경향이 있어, 화면에는 확률 대신 위험 순위만 보여 줍니다.</p>
    ${v.ml.perm_importance ? `<p class="muted small">예측에 중요한 특성 (빼면 성능이 떨어지는 순): ${v.ml.perm_importance.slice(0, 6).map((x) => esc(x.feature)).join(", ")}</p>` : ""}` : ""}

    <h3><i class="ti ti-bulb" aria-hidden="true"></i>무엇을 배웠나</h3>
    <ul>
      <li><b>현금과 이자 부담이 가장 확실한 경고</b>입니다. 장부상 이익보다 현금이 실제로 들어오는지, 이익으로 이자를 감당할 수 있는지가 앞으로의 적자를 더 잘 예고했습니다.</li>
      <li><b>재고·외상값·판관비 증가는 단독으로는 약한 신호</b>였습니다. 성장 중인 회사에서도 함께 늘기 때문으로 보입니다. 체크리스트에는 남겨 두되 판정 근거로는 약하게 씁니다.</li>
      <li><b>영업이익률이 3년 연속 떨어진 회사는 오히려 덜 나빠졌습니다.</b> 이미 바닥을 친 뒤 회복하는 흐름(평균 회귀)으로 보입니다.</li>
      <li><b>인력 신호도 통했습니다.</b> 퇴사율이 업계보다 높은 회사(특히 중대형사)와 1년 새 고용이 10% 넘게 늘거나 준 회사는 이후 적자 전환이 더 잦았습니다. 반면 '퇴사↑ 채용↓' 조합(이탈형)은 예고력이 없어 확인할 질문으로만 씁니다.</li>
    </ul>
    <h3><i class="ti ti-info-circle" aria-hidden="true"></i>한계</h3>
    <ul>
      <li>검증 시점은 ${yrs.length}개지만 뒤 2년을 겹쳐 보므로 서로 완전히 독립된 시험은 아닙니다. 경기 국면이 다른 시기에도 같은 결과가 나올지는 더 확인이 필요합니다.</li>
      <li>2020년까지는 별도, 2021년부터는 연결 재무제표가 주로 쓰여 그 사이 2년 변화에는 기준 차이가 섞일 수 있습니다. 기준을 맞춘 회사만 다시 계산해도 효과가 큰 두 신호(이자 부담, 잉여현금 적자)의 판정은 같았습니다.</li>
      <li>신호는 2년 변화 기준으로 검증했습니다. 체크리스트의 3년 기준과 기간이 조금 다릅니다.</li>
      <li>해외법인 신호는 아직 검증하지 않았습니다.</li>
    </ul>
  </article>`;
}


/* ---------------- 공통: 관심기업 (이 브라우저에만 저장) ---------------- */

const WATCH_KEY = "underdog_watch";
const getWatch = () => { try { return JSON.parse(localStorage.getItem(WATCH_KEY) || "[]"); } catch { return []; } };
const isWatched = (c) => getWatch().includes(c);
function toggleWatch(c) {
  const w = getWatch();
  const next = w.includes(c) ? w.filter((x) => x !== c) : [...w, c];
  localStorage.setItem(WATCH_KEY, JSON.stringify(next));
  document.querySelectorAll(`[data-watch="${c}"]`).forEach((b) => setStar(b, next.includes(c)));
  return next.includes(c);
}
function setStar(btn, on) {
  btn.classList.toggle("on", on);
  btn.innerHTML = `<i class="ti ${on ? "ti-star-filled" : "ti-star"}" aria-hidden="true"></i>${btn.dataset.label ? (on ? " 관심기업" : " 관심기업 추가") : ""}`;
  btn.setAttribute("aria-pressed", on ? "true" : "false");
}
/* 공유: 검색·미리보기가 되는 회사별 주소(c/<종목>/)를 복사하거나 휴대폰 공유 창을 연다 */
function siteRoot() { return new URL(".", document.baseURI).href; }
function shareBtn(d) {
  return `<button class="btn" type="button" data-share="${d.stock}" data-name="${esc(d.name)}"><i class="ti ti-share" aria-hidden="true"></i>공유</button>`;
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-share]"); if (!b) return;
  const url = `${siteRoot()}c/${b.dataset.share}/`;
  try {
    if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ title: `${b.dataset.name} · Underdog`, url });
    else { await navigator.clipboard.writeText(url); b.innerHTML = `<i class="ti ti-check" aria-hidden="true"></i>주소 복사됨`; }
  } catch { /* 취소 */ }
});

function starBtn(c, label = false) {
  return `<button class="star${label ? " btn" : ""}" data-watch="${c}" ${label ? 'data-label="1"' : ""} aria-label="관심기업 저장" type="button"></button>`;
}
function bindStars(root = document) {
  root.querySelectorAll("[data-watch]").forEach((b) => {
    setStar(b, isWatched(b.dataset.watch));
    b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); toggleWatch(b.dataset.watch); };
  });
}

const fmtPct = (v, d = 1, sign = false) => v == null ? "–" : `${sign && v > 0 ? "+" : ""}${(v * 100).toFixed(d)}%`;
const fmtWon = (v) => v == null ? "–" : compact(v, "won") + "원";
const fmtNum = (v) => v == null ? "–" : Math.round(v).toLocaleString();

function hashQuery() {
  const q = location.hash.split("?")[1] || "";
  return Object.fromEntries(new URLSearchParams(q));
}

/* ---------------- 조건검색·랭킹 ---------------- */

const PRESETS = {
  salary: { label: "연봉 상위", icon: "ti-wallet", sort: "sal", desc: true, f: { emp: 100 }, note: "직원 100명 이상, 사업보고서 1인 평균 급여" },
  hiring: { label: "고용 증가", icon: "ti-user-plus", sort: "ng", desc: true, f: { emp: 100 }, note: "직원 100명 이상, 국민연금 가입자 최근 1년 변화" },
  margin: { label: "영업이익률 상위", icon: "ti-percentage", sort: "om", desc: true, f: { rev: 1000 }, note: "매출 1,000억 원 이상" },
  growth: { label: "매출 성장", icon: "ti-trending-up", sort: "g", desc: true, f: { rev: 1000 }, note: "매출 1,000억 원 이상, 전년 대비" },
  cash: { label: "현금 탄탄", icon: "ti-coins", sort: "cv", desc: true, f: { rev: 500, om: 0 }, note: "흑자 기업 중 영업이익 대비 영업현금이 많은 순" },
  risk: { label: "검증된 위험 신호", icon: "ti-alert-triangle", sort: "sig", desc: true, f: {}, note: "과거 데이터로 예고력이 확인된 신호에 걸린 개수" },
  turnover: { label: "퇴사율 높은 곳", icon: "ti-door-exit", sort: "lr", desc: true, f: { emp: 100 }, note: "직원 100명 이상, 국민연금 연간 상실률(퇴사율 근사)" },
  mlrisk: { label: "모델 위험 순위", icon: "ti-chart-arrows", sort: "rk", desc: true, f: { rev: 300 }, note: "매출 300억 원 이상, 위험 예측 모델의 2년 내 적자 전환·상장폐지 위험 순위 (확률 아님)" },
  qgrowth: { label: "최근 분기 성장", icon: "ti-calendar-stats", sort: "qg", desc: true, f: { rev: 1000 }, note: "매출 1,000억 원 이상, 최근 분기보고서 누적 매출의 전년 같은 기간 대비 증가율" },
  qloss: { label: "분기 적자 전환", icon: "ti-trending-down", sort: "rev", desc: true, f: { ql: 1 }, note: "작년 같은 기간 영업흑자에서 올해 누적 영업적자로 바뀐 회사 (최근 분기보고서)" },
  overseas: { label: "해외법인 적자 비중", icon: "ti-world", sort: "ovl", desc: true, f: { ov: 3 }, note: "해외법인 3곳 이상, 손익 공시 법인 중 적자 비율" },
};

const COLS = [
  ["rev", "매출", (r) => fmtWon(r.rev)], ["g", "매출 증가율", (r) => fmtPct(r.g)], ["om", "영업이익률", (r) => fmtPct(r.om)],
  ["dr", "부채비율", (r) => fmtPct(r.dr, 0)], ["sal", "평균 급여", (r) => fmtWon(r.sal)], ["emp", "직원", (r) => fmtNum(r.emp)],
  ["ng", "1년 고용", (r) => fmtPct(r.ng)], ["sig", "검증 신호", (r) => r.sig ? `<span class="bad-t">${r.sig}</span>` : `<span class="muted">–</span>`],
];
const EXTRA_COL = { cv: ["cv", "현금 전환", (r) => r.cv == null ? "–" : r.cv.toFixed(2) + "배"],
  lr: ["lr", "상실률", (r) => fmtPct(r.lr)], qg: ["qg", "분기 누적 매출↑", (r) => fmtPct(r.qg)], rk: ["rk", "위험 순위", (r) => r.rk == null ? "–" : `상위 ${Math.max(1, Math.round(100 - r.rk))}%`], ovl: ["ovl", "해외 적자", (r) => r.ovl == null ? "–" : r.ovl + "%"] };

/* 감사의견 거르기. au 가 없으면 '적정'이 아니라 '정보 없음'이다. ws: 비적정·계속기업 불확실성·회생·부도 가운데 하나라도 있음 (audit.py warning) */
const AUDIT_F = { ok: ["적정", (r) => r.au === "적정"], clean: ["적정 · 존속 위험 없음", (r) => r.au === "적정" && !r.ws], bad: ["적정 아님 (한정·부적정·의견거절)", (r) => !!r.au && r.au !== "적정"],
  risk: ["존속 위험 있음 (회생·부도 등 포함)", (r) => !!r.ws], na: ["정보 없음", (r) => !r.au] };
const riskTag = (r) => r.ws ? ` <span class="rk-tag" title="감사의견 비적정, 계속기업 불확실성, 회생·부도 가운데 하나 이상">존속 위험</span>` : "";

async function screenPage() {
  const rows = await load("data/screener.json");
  const q = hashQuery();
  const preset = PRESETS[q.p] || null;
  document.title = `${preset ? preset.label : "조건검색"} · Underdog`;
  const state = {
    sort: q.s || (preset ? preset.sort : "rev"), desc: q.d ? q.d === "1" : (preset ? preset.desc : true),
    f: { ind: q.ind || "", mkt: q.mkt || "", rev: +q.rev || 0, om: q.om !== undefined ? +q.om : null, dr: q.dr ? +q.dr : null,
         sal: +q.sal || 0, emp: +q.emp || 0, au: AUDIT_F[q.au] ? q.au : "", ng: q.ng !== undefined ? +q.ng : null, ov: +q.ov || 0, ...(preset && !q.custom ? preset.f : {}) },
  };
  const inds = [...new Set(rows.map((r) => r.i))].sort();
  const extra = EXTRA_COL[state.sort];
  const cols = extra ? [...COLS.slice(0, 7), extra, COLS[7]] : COLS;

  const pass = (r) => {
    const f = state.f;
    if (f.ind && r.i !== f.ind) return false;
    if (f.mkt && r.m !== f.mkt) return false;
    if (f.rev && !(r.rev >= f.rev * 1e8)) return false;
    if (f.om != null && !(r.om >= f.om / 100)) return false;
    if (f.dr != null && !(r.dr <= f.dr / 100)) return false;
    if (f.sal && !(r.sal >= f.sal * 1e4)) return false;
    if (f.emp && !(r.emp >= f.emp)) return false;
    if (f.ng != null && !(r.ng >= f.ng / 100)) return false;
    if (f.ov && !(r.ov >= f.ov)) return false;
    if (f.ql && !r.ql) return false;
    if (f.au && !AUDIT_F[f.au][1](r)) return false;
    return true;
  };
  // 정렬 기준 지표에 '확인 필요'·'제외' 표시가 붙은 회사는 랭킹에서 뺀다 (공시 입력 오류가 1위에 오르지 않게)
  const flagged = (r) => r.fl && r.fl[state.sort] && r.fl[state.sort] !== "fixed";
  // 감사의견으로 거를 때는 위험한 회사를 놓치지 않는 것이 먼저라, 빼지 않고 맨 뒤에 둔다
  const keepAll = !!state.f.au, unranked = (r) => r[state.sort] == null || flagged(r), hit = rows.filter(pass);
  const nFlagged = keepAll ? 0 : hit.filter((r) => r[state.sort] != null && flagged(r)).length;
  const list = [...hit.filter((r) => !unranked(r)).sort((a, b) => (state.desc ? b[state.sort] - a[state.sort] : a[state.sort] - b[state.sort])), ...(keepAll ? hit.filter(unranked) : [])];

  app.innerHTML = `<section class="section" style="border-top:0;padding-top:32px">
    <h1 class="h2i" style="font-size:28px;margin-bottom:6px"><i class="ti ti-filter" aria-hidden="true"></i>조건검색 · 랭킹</h1>
    <p class="section-desc">${preset ? `<b>${preset.label}</b> · ${preset.note}` : "조건을 골라 상장사를 거르고, 열 이름을 눌러 정렬하세요."}</p>
    <div class="chips" style="margin:0 0 16px">${Object.entries(PRESETS).map(([k, p]) =>
      `<a class="chip${q.p === k ? " chip-on" : ""}" href="#/screen?p=${k}"><i class="ti ${p.icon}" aria-hidden="true"></i>${p.label}</a>`).join("")}</div>
    <form class="filters" id="filters">
      <label>업종<select name="ind"><option value="">전체</option>${inds.map((i) => `<option${i === state.f.ind ? " selected" : ""}>${esc(i)}</option>`).join("")}</select></label>
      <label>시장<select name="mkt"><option value="">전체</option>${["유가증권", "코스닥", "코넥스"].map((m) => `<option${m === state.f.mkt ? " selected" : ""}>${m}</option>`).join("")}</select></label>
      <label>매출 (억 원 이상)<input name="rev" type="number" min="0" value="${state.f.rev || ""}" placeholder="1000"></label>
      <label>영업이익률 (% 이상)<input name="om" type="number" value="${state.f.om ?? ""}" placeholder="5"></label>
      <label>부채비율 (% 이하)<input name="dr" type="number" min="0" value="${state.f.dr ?? ""}" placeholder="100"></label>
      <label>평균 급여 (만 원 이상)<input name="sal" type="number" min="0" value="${state.f.sal || ""}" placeholder="7000"></label>
      <label>직원 (명 이상)<input name="emp" type="number" min="0" value="${state.f.emp || ""}" placeholder="100"></label>
      <label>1년 고용 변화 (% 이상)<input name="ng" type="number" value="${state.f.ng ?? ""}" placeholder="0"></label>
      <label>감사의견<select name="au"><option value="">전체</option>${Object.entries(AUDIT_F).map(([k, [l]]) => `<option value="${k}"${k === state.f.au ? " selected" : ""}>${l}</option>`).join("")}</select></label>
      <div class="filter-actions"><button class="btn primary" type="submit"><i class="ti ti-search" aria-hidden="true"></i>적용</button><a class="btn" href="#/screen">초기화</a></div>
    </form>
    <div class="tools"><p class="muted small">${list.length.toLocaleString()}곳 · 상위 100곳 표시 · 금액은 연결 기준 (연결이 없는 회사는 별도)${nFlagged ? ` · 이 지표에 '확인 필요' 표시가 붙은 ${nFlagged}곳은 랭킹에서 뺐습니다` : ""}</p>${xlsBtn(`엑셀 내려받기 (${list.length.toLocaleString()}곳)`)}</div>
    <div class="tscroll"><table class="t">
      <thead><tr><th style="width:44px">#</th><th>기업</th>${cols.map(([k, label]) =>
        `<th class="num sortable" data-k="${k}">${label}${state.sort === k ? (state.desc ? " ↓" : " ↑") : ""}</th>`).join("")}</tr></thead>
      <tbody>${list.slice(0, 100).map((r, i) => `<tr>
        <td class="muted">${i + 1}</td>
        <td class="nm">${starBtn(r.c)}<a href="#/c/${r.c}">${esc(r.n)}</a>${r.ud ? ` <span class="ud-tag" title="Underdog 기업">UD</span>` : ""}${riskTag(r)}<div class="muted small">${esc(r.i)}</div></td>
        ${cols.map(([k, , f]) => `<td class="num">${f(r)}${r.fl && r.fl[k] ? ` <i class="ti ${r.fl[k] === "fixed" ? "ti-adjustments" : "ti-alert-triangle"} dqi" title="${DQ_LABEL[r.fl[k]]}" aria-label="${DQ_LABEL[r.fl[k]]}"></i>` : ""}</td>`).join("")}</tr>`).join("")}
      </tbody></table></div>
  </section>`;

  const toHash = (over = {}) => {
    const fd = Object.fromEntries(new FormData(document.getElementById("filters")));
    const p = new URLSearchParams({ custom: "1", s: state.sort, d: state.desc ? "1" : "0", ...fd, ...over });
    [...p.keys()].forEach((k) => { if (p.get(k) === "") p.delete(k); });
    return `#/screen?${p}`;
  };
  bindXls(app, () => screenSheets(list, state, preset));
  document.getElementById("filters").onsubmit = (e) => { e.preventDefault(); location.hash = toHash(); };
  app.querySelectorAll(".sortable").forEach((th) => th.onclick = () => {
    const k = th.dataset.k;
    location.hash = toHash({ s: k, d: state.sort === k ? (state.desc ? "0" : "1") : "1", ...(q.p && !q.custom ? { p: "" } : {}) });
  });
  bindStars(app);
}

/* ---------------- 3사 비교 ---------------- */

async function comparePage() {
  const codes = (hashQuery().c || "").split(",").filter((c) => /^\d{6}$/.test(c)).slice(0, 3);
  document.title = "기업 비교 · Underdog";
  const [rows, ...cos] = await Promise.all([load("data/screener.json"), ...codes.map((c) => load(`data/c/${c}.json`).catch(() => null))]);
  const by = Object.fromEntries(rows.map((r) => [r.c, r]));
  const items = codes.map((c, i) => ({ c, s: by[c], d: cos[i] })).filter((x) => x.s && x.d);
  const setCodes = (list) => { location.hash = `#/compare?c=${list.join(",")}`; };
  const metric = (label, f, better) => {
    const vals = items.map((x) => f(x));
    const nums = vals.map((v) => v.n);
    const best = better && nums.some((v) => v != null) ? (better === "high" ? Math.max(...nums.filter((v) => v != null)) : Math.min(...nums.filter((v) => v != null))) : null;
    return `<tr><td class="muted">${label}</td>${vals.map((v) => `<td class="num${best != null && v.n === best && items.length > 1 ? " best" : ""}">${v.t}</td>`).join("")}</tr>`;
  };
  const kpiSeries = (x, key) => (x.d.kpis.find((k) => k.key === key) || {});
  app.innerHTML = `<section class="section" style="border-top:0;padding-top:32px">
    <h1 class="h2i" style="font-size:28px;margin-bottom:6px"><i class="ti ti-arrows-diff" aria-hidden="true"></i>기업 비교</h1>
    <p class="section-desc">최대 3곳을 나란히 놓고 같은 기준으로 비교합니다. 굵은 글씨는 세 곳 중 가장 좋은 값입니다.</p>
    <div class="cmp-add">
      ${items.map((x) => `<span class="chip chip-on">${esc(x.s.n)}<button type="button" class="chip-x" data-rm="${x.c}" aria-label="${esc(x.s.n)} 빼기"><i class="ti ti-x" aria-hidden="true"></i></button></span>`).join("")}
      ${items.length < 3 ? `<div class="search" id="cmp-search" style="max-width:280px;flex:1"></div>` : ""}
      ${items.length ? xlsBtn() : ""}
    </div>
    ${items.length ? `<div class="tscroll"><table class="t cmp">
      <thead><tr><th></th>${items.map((x) => `<th class="num"><a href="#/c/${x.c}">${esc(x.s.n)}</a><div class="muted small" style="font-weight:400">${esc(x.s.i)}</div></th>`).join("")}</tr></thead>
      <tbody>
        ${metric("감사의견", (x) => ({ n: null, t: `${x.s.au || "정보 없음"}${riskTag(x.s)}` }), null)}
        ${metric("매출", (x) => ({ n: x.s.rev, t: fmtWon(x.s.rev) }), null)}
        ${metric("매출 증가율", (x) => ({ n: x.s.g, t: fmtPct(x.s.g) }), "high")}
        ${metric("영업이익률", (x) => ({ n: x.s.om, t: fmtPct(x.s.om) }), "high")}
        ${metric("ROE", (x) => ({ n: x.s.roe, t: fmtPct(x.s.roe) }), "high")}
        ${metric("부채비율", (x) => ({ n: x.s.dr, t: fmtPct(x.s.dr, 0) }), "low")}
        ${metric("영업현금 전환율", (x) => ({ n: x.s.cv, t: x.s.cv == null ? "–" : x.s.cv.toFixed(2) + "배" }), "high")}
        ${metric("직원 수", (x) => ({ n: x.s.emp, t: fmtNum(x.s.emp) + "명" }), null)}
        ${metric("평균 급여", (x) => ({ n: x.s.sal, t: fmtWon(x.s.sal) }), "high")}
        ${metric("1년 고용 변화", (x) => ({ n: x.s.ng, t: fmtPct(x.s.ng) }), "high")}
        ${metric("퇴사율 근사", (x) => ({ n: x.s.lr, t: fmtPct(x.s.lr) }), "low")}
        ${metric("인력 흐름 유형", (x) => ({ n: null, t: x.s.wf || "–" }), null)}
        ${metric("약점 수", (x) => ({ n: x.s.wk, t: `${x.s.wk}개` }), "low")}
        ${metric("검증된 위험 신호", (x) => ({ n: x.s.sig, t: `${x.s.sig}개` }), "low")}
        ${metric("해외법인 (적자 비중)", (x) => ({ n: null, t: x.s.ov ? `${x.s.ov}곳 (${x.s.ovl ?? "–"}%)` : "–" }), null)}
        <tr><td class="muted">매출 추이</td>${items.map((x) => { const k = kpiSeries(x, "revenue"); return `<td>${chart(k.series || [], (k.years || []).map((y) => `'${String(y).slice(2)}`), "won")}</td>`; }).join("")}</tr>
        <tr><td class="muted">영업이익률 추이</td>${items.map((x) => { const k = kpiSeries(x, "operating_margin"); return `<td>${chart(k.series || [], (k.years || []).map((y) => `'${String(y).slice(2)}`), "pct")}</td>`; }).join("")}</tr>
        <tr><td class="muted">강점</td>${items.map((x) => `<td class="small">${x.d.strengths.slice(0, 3).map((s) => esc(s.label)).join(", ") || "–"}</td>`).join("")}</tr>
        <tr><td class="muted">약점</td>${items.map((x) => `<td class="small">${x.d.weaknesses.slice(0, 3).map((s) => esc(s.label)).join(", ") || "–"}</td>`).join("")}</tr>
      </tbody></table></div>` : `<div class="empty">비교할 기업을 검색해 추가하세요.</div>`}
  </section>`;
  app.querySelectorAll("[data-rm]").forEach((b) => b.onclick = () => setCodes(items.map((x) => x.c).filter((c) => c !== b.dataset.rm)));
  const box = document.getElementById("cmp-search");
  bindXls(app, () => compareSheets(items));
  if (box) mountPicker(box, (c) => { if (!items.some((x) => x.c === c)) setCodes([...items.map((x) => x.c), c]); }, (c) => by[c]);
}

/* 검색해서 고르기 (이동 대신 콜백). ok: 고를 수 있는 회사인지 (금융사는 재무 구조가 달라 비교 목록에 없다) */
function mountPicker(el, onPick, ok = () => true) {
  el.className = "search pick";
  el.innerHTML = `<input type="search" placeholder="비교할 기업 추가" autocomplete="off" aria-label="비교할 기업 검색"><div class="results"></div>`;
  const input = el.querySelector("input"), box = el.querySelector(".results");
  input.addEventListener("input", async () => {
    const q = input.value.trim().toLowerCase();
    if (!q) { box.classList.remove("on"); return; }
    const index = await load("data/index.json");
    const items = index.filter((c) => (c.n.toLowerCase().includes(q) || c.c.startsWith(q)) && ok(c.c)).slice(0, 8);
    box.innerHTML = items.map((c) => `<a href="#" data-c="${c.c}"><span class="r-name">${esc(c.n)}</span><span class="r-meta">${c.c}</span></a>`).join("");
    box.classList.toggle("on", items.length > 0);
    box.querySelectorAll("a").forEach((a) => a.onclick = (e) => { e.preventDefault(); onPick(a.dataset.c); });
  });
}

/* ---------------- 관심기업 ---------------- */

async function watchPage() {
  document.title = "관심기업 · Underdog";
  const w = getWatch();
  const rows = await load("data/screener.json");
  const by = Object.fromEntries(rows.map((r) => [r.c, r]));
  if (w.some((c) => !by[c])) {  // 금융사는 조건검색 목록에 없어 검색 목록(index)에서 이름·업권만 가져온다
    try { (await load("data/index.json")).forEach((r) => { if (!by[r.c] && w.includes(r.c)) by[r.c] = { ...r, fin: 1 }; }); } catch { /* 목록이 없으면 건너뜀 */ }
  }
  const items = w.map((c) => by[c]).filter(Boolean);
  // 지난 방문 이후 변화: 방문할 때마다 이 브라우저에 숫자를 남겨 두고 다음 방문 때 비교한다 (서버로 보내지 않음)
  const meta = await load("data/meta.json").catch(() => ({}));
  let disc = [];
  try { disc = await load("data/disclosures.json"); } catch { /* 없으면 공시 변화는 건너뜀 */ }
  const seen = getSeen();
  const since = (r) => {
    const o = seen.rows[r.c], out = [];
    if (!o) return seen.date ? '<span class="muted">이번에 처음 기록 — 다음 방문부터 비교</span>' : "";
    disc.filter((x) => x.stock === r.c && x.date > (o.d || "")).slice(0, 2).forEach((x) => out.push(`<a href="${x.url}" target="_blank" rel="noopener">공시 ${esc(x.label)} (${x.date.slice(5)})</a>`));
    if (r.qg != null && o.qg != null && Math.abs(r.qg - o.qg) >= 0.005) out.push(`분기 누적 매출 ${fmtPct(o.qg, 1, true)} → <b>${fmtPct(r.qg, 1, true)}</b>`);
    if (r.ql && !o.ql) out.push('<span class="bad-t">분기 적자 전환</span>');
    if (!r.ql && o.ql) out.push('<span class="good-t">분기 흑자 전환</span>');
    if (r.ng != null && o.ng != null && Math.abs(r.ng - o.ng) >= 0.02) out.push(`고용 1년 ${fmtPct(o.ng, 1, true)} → <b>${fmtPct(r.ng, 1, true)}</b>`);
    if ((r.sig || 0) > (o.sig || 0)) out.push(`<span class="bad-t">위험 신호 ${o.sig || 0} → ${r.sig}개</span>`);
    return out.join(" · ");
  };
  const sinceCol = items.map((r) => [r.c, since(r)]);
  const nChanged = sinceCol.filter(([c, t]) => t && seen.rows[c] && !t.includes("처음 기록")).length;
  const changes = (r) => {
    const out = [];
    if (r.ng != null && Math.abs(r.ng) >= 0.05) out.push(`<span class="${r.ng > 0 ? "good-t" : "bad-t"}">고용 ${r.ng > 0 ? "+" : ""}${(r.ng * 100).toFixed(1)}% (1년)</span>`);
    if (r.sig) out.push(`<span class="bad-t">검증된 위험 신호 ${r.sig}개</span>`);
    if (r.wf && r.wf !== "보통") out.push(`인력 ${r.wf}`);
    if (r.g != null && Math.abs(r.g) >= 0.2) out.push(`매출 ${r.g > 0 ? "+" : ""}${(r.g * 100).toFixed(0)}%`);
    if (r.fin) return '<span class="muted">금융사 — 업권 비교는 기업 화면에서</span>';
    return out.join(" · ") || '<span class="muted">특이 사항 없음</span>';
  };
  app.innerHTML = `<section class="section" style="border-top:0;padding-top:32px">
    <h1 class="h2i" style="font-size:28px;margin-bottom:6px"><i class="ti ti-star" aria-hidden="true"></i>관심기업</h1>
    <p class="section-desc">별표를 누른 기업이 여기에 모입니다. 이 브라우저에만 저장되며 서버로 보내지 않습니다. 들어올 때마다 숫자를 기록해 두고, 다음에 오면 그 사이 새 공시·분기 실적·고용 변화를 보여 줍니다.</p>
    ${items.length && seen.date ? `<p class="watch-since"><i class="ti ti-bell" aria-hidden="true"></i>지난 방문(${esc(seen.date)}) 이후 <b>${nChanged}곳</b>에 변화가 있습니다.</p>` : ""}
    ${items.length ? `<div style="margin:0 0 12px"><a class="btn" href="#/compare?c=${items.filter((r) => !r.fin).slice(0, 3).map((r) => r.c).join(",")}"><i class="ti ti-arrows-diff" aria-hidden="true"></i>앞의 3곳 비교</a></div>
    <div class="tscroll"><table class="t"><thead><tr><th>기업</th><th class="num">매출</th><th class="num">영업이익률</th><th class="num">부채비율</th><th class="num">직원</th><th>눈여겨볼 점</th><th>지난 방문 이후</th></tr></thead><tbody>
      ${items.map((r) => `<tr><td>${starBtn(r.c)}<a href="#/c/${r.c}">${esc(r.n)}</a><div class="muted small">${esc(r.i)}</div></td>
        <td class="num">${fmtWon(r.rev)}</td><td class="num">${fmtPct(r.om)}</td><td class="num">${fmtPct(r.dr, 0)}</td><td class="num">${fmtNum(r.emp)}</td><td class="small">${changes(r)}</td><td class="small">${sinceCol.find(([c]) => c === r.c)[1] || '<span class="muted">변화 없음</span>'}</td></tr>`).join("")}
    </tbody></table></div>` : `<div class="empty"><p>아직 관심기업이 없습니다.</p><p><a class="btn" href="#/screen?p=hiring">고용이 늘고 있는 기업 보기</a></p></div>`}
  </section>`;
  bindStars(app);
  saveSeen(items, meta.generated);
  updateWatchBadge(0);
}

/* 지난 방문 기록 (관심기업 화면) */
const SEEN_KEY = "underdog_watch_seen";
function getSeen() { try { return JSON.parse(localStorage.getItem(SEEN_KEY)) || { date: null, rows: {} }; } catch { return { date: null, rows: {} }; } }
function saveSeen(items, generated) {
  const t = new Date(), today = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;  // 이 기기의 날짜
  const rows = {};
  items.forEach((r) => { rows[r.c] = { d: today, qg: r.qg ?? null, ql: !!r.ql, ng: r.ng ?? null, sig: r.sig || 0 }; });
  localStorage.setItem(SEEN_KEY, JSON.stringify({ date: today, data: generated || null, rows }));
}
/* 상단 메뉴 '관심기업'에 지난 방문 이후 새 공시가 난 회사 수 */
function updateWatchBadge(n) {
  const a = document.querySelector('.nav a[data-nav="watch"]'); if (!a) return;
  let b = a.querySelector(".nav-badge");
  if (!n) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement("span"); b.className = "nav-badge"; a.appendChild(b); }
  b.textContent = n; b.title = `지난 방문 이후 새 공시가 난 관심기업 ${n}곳`;
}
async function checkWatchBadge() {
  const w = getWatch(), seen = getSeen();
  if (!w.length || !seen.date) return;
  try {
    const disc = await load("data/disclosures.json");
    const n = new Set(disc.filter((x) => w.includes(x.stock) && x.date > ((seen.rows[x.stock] || {}).d || seen.date)).map((x) => x.stock)).size;
    updateWatchBadge(n);
  } catch { /* 없으면 표시하지 않음 */ }
}


/* ---------------- 공시·타임라인·이상징후 ---------------- */

const CAT_STYLE = { "조달": "c-fund", "주주환원": "c-good", "위험": "c-risk", "구조": "c-struct", "주식": "c-stock", "투자": "c-invest" };
const CAT_ICON = { "조달": "ti-cash-banknote", "주주환원": "ti-gift", "위험": "ti-alert-octagon", "구조": "ti-building", "주식": "ti-chart-pie", "투자": "ti-shopping-cart" };

function discItem(x, withCompany = false) {
  return `<li class="disc">
    <span class="disc-cat ${CAT_STYLE[x.cat] || ""}"><i class="ti ${CAT_ICON[x.cat] || "ti-file"}" aria-hidden="true"></i>${esc(x.label)}</span>
    <div class="disc-main">
      ${withCompany ? `<a class="disc-co" href="#/c/${x.stock}">${esc(x.name)}</a>` : ""}
      <span class="disc-text">${esc(x.text) || '<span class="muted">세부 금액 정보 없음</span>'}</span>
    </div>
    <span class="disc-date">${x.date}</span>
    <a class="disc-link" href="${x.url}" target="_blank" rel="noopener" aria-label="공시 원문"><i class="ti ti-external-link" aria-hidden="true"></i></a>
  </li>`;
}

function discSection(d) {
  const sig = d.disc_signal || {};
  const flags = [];
  if (sig.n_funding >= 3) flags.push(`<span class="bad-t">최근 1년 자금 조달 공시 ${sig.n_funding}건 — 외부 자금 의존이 높을 수 있습니다</span>`);
  if (sig.n_risk) flags.push(`<span class="bad-t">소송·회생 등 위험 공시 ${sig.n_risk}건</span>`);
  if (sig.max_dilution >= 0.1) flags.push(`<span class="bad-t">최대 ${(sig.max_dilution * 100).toFixed(1)}% 지분 희석 가능 공시</span>`);
  if (sig.n_buyback) flags.push(`<span class="good-t">자기주식 취득 ${sig.n_buyback}건 (주주환원)</span>`);
  // 공시 목록은 아래 타임라인에 들어 있다. 여기서는 1년치를 모아 본 신호만 (없으면 숨김)
  if (!flags.length) return "";
  return `<div class="section">
    <h2 class="h2i" data-tab="공시"><i class="ti ti-file-description" aria-hidden="true"></i>공시 신호 <span class="h-note">최근 1년 주요사항보고서</span></h2>
    <div class="flags">${flags.map((f) => `<div>${f}</div>`).join("")}</div>
  </div>`;
}

/* 기업 변화 타임라인: 공시 + 고용 급변 + 연간 실적 */
function timelineSection(d) {
  const ev = [];
  (d.disclosures || []).forEach((x) => ev.push({ date: x.date, kind: x.cat === "위험" ? "risk" : "disc", title: x.label, text: x.text }));
  const n = d.nps;
  if (n && !n.partial && n.series && n.series_ym) {
    for (let i = 3; i < n.series.length; i++) {
      const a = n.series[i - 3], b = n.series[i];
      if (a >= 30 && Math.abs(b / a - 1) >= 0.1) {
        ev.push({ date: `${n.series_ym[i]}-01`, kind: b > a ? "up" : "down", title: b > a ? "고용 급증" : "고용 급감",
                  text: `국민연금 가입자 3개월 새 ${a.toLocaleString()} → ${b.toLocaleString()}명 (${b > a ? "+" : ""}${((b / a - 1) * 100).toFixed(0)}%)` });
        i += 2;  // 같은 흐름을 연달아 쓰지 않는다
      }
    }
  }
  const rev = d.kpis.find((k) => k.key === "revenue"), oi = d.kpis.find((k) => k.key === "operating_income");
  if (rev && oi) rev.years.forEach((y, i) => {
    if (i === 0) return;
    const g = rev.series[i - 1] ? rev.series[i] / rev.series[i - 1] - 1 : null;
    const loss = oi.series[i] < 0, wasLoss = oi.series[i - 1] < 0;
    ev.push({ date: `${y + 1}-03-31`, kind: loss && !wasLoss ? "risk" : !loss && wasLoss ? "up" : "fy",
              title: `${y} 사업보고서`, text: `매출 ${compact(rev.series[i], "won")}원${g == null ? "" : ` (${g >= 0 ? "+" : ""}${(g * 100).toFixed(0)}%)`}, 영업${loss ? "손실" : "이익"} ${compact(Math.abs(oi.series[i]), "won")}원${loss && !wasLoss ? " · 적자 전환" : !loss && wasLoss ? " · 흑자 전환" : ""}` });
  });
  ev.sort((a, b) => b.date.localeCompare(a.date));
  if (!ev.length) return "";
  return `<div class="section">
    <h2 class="h2i" data-tab="타임라인"><i class="ti ti-timeline" aria-hidden="true"></i>기업 변화 타임라인</h2>
    <p class="section-desc">공시, 고용 급변(국민연금 3개월 ±10% 이상), 연간 실적을 시간순으로 모았습니다. 사업보고서는 이듬해 3월 말 공시 기준으로 놓았습니다.</p>
    <ol class="tl">${ev.slice(0, 18).map((e) => `<li class="tl-${e.kind}"><span class="tl-date">${e.date.slice(0, 7)}</span><div><b>${esc(e.title)}</b><div class="muted small">${esc(e.text || "")}</div></div></li>`).join("")}</ol>
  </div>`;
}

async function disclosuresPage() {
  document.title = "주요 공시 · Underdog";
  let list = [];
  try { list = await load("data/disclosures.json"); } catch {}
  const cat = hashQuery().cat || "";
  const cats = [...new Set(list.map((x) => x.cat))];
  const shown = list.filter((x) => !cat || x.cat === cat);
  app.innerHTML = `<section class="section" style="border-top:0;padding-top:32px">
    <h1 class="h2i" style="font-size:28px;margin-bottom:6px"><i class="ti ti-file-description" aria-hidden="true"></i>최근 주요 공시</h1>
    <p class="section-desc">분석 대상 상장사의 주요사항보고서(DART)입니다. 자금 조달은 자기자본 대비 규모와 지분 희석 가능성을 함께 계산했습니다.</p>
    <div class="chips" style="margin:0 0 14px"><a class="chip${cat ? "" : " chip-on"}" href="#/disclosures">전체</a>${cats.map((c) =>
      `<a class="chip${c === cat ? " chip-on" : ""}" href="#/disclosures?cat=${encodeURIComponent(c)}"><i class="ti ${CAT_ICON[c] || "ti-file"}" aria-hidden="true"></i>${esc(c)}</a>`).join("")}</div>
    ${shown.length ? `<ul class="disc-list">${shown.slice(0, 200).map((x) => discItem(x, true)).join("")}</ul>` : `<div class="empty">공시 데이터가 없습니다.</div>`}
  </section>`;
}

async function alertsPage() {
  document.title = "이상징후 · Underdog";
  const rows = await load("data/screener.json");
  const groups = [
    { title: "검증된 위험 신호가 2개 이상", icon: "ti-alert-triangle", desc: "과거 데이터로 적자 전환 예고력이 확인된 신호(이자 부담, 잉여현금 적자, 이익≠현금) 중 2개 이상에 해당",
      list: rows.filter((r) => r.sig >= 2).sort((a, b) => b.sig - a.sig || b.rev - a.rev) },
    { title: "반복 자금 조달", icon: "ti-cash-banknote", desc: "최근 1년 유상증자·전환사채 등 자금 조달 공시 3건 이상",
      list: rows.filter((r) => r.nf >= 3).sort((a, b) => b.nf - a.nf) },
    { title: "소송·회생·부도 등 위험 공시", icon: "ti-alert-octagon", desc: "최근 1년 위험 분류 공시가 있는 회사",
      list: rows.filter((r) => r.nr >= 1).sort((a, b) => b.nr - a.nr) },
    { title: "인력 이탈형", icon: "ti-door-exit", desc: "퇴사율 근사가 비교 기업보다 높고 채용이 따라가지 못하는 회사 (직원 100명 이상)",
      list: rows.filter((r) => r.wf === "이탈형" && r.emp >= 100).sort((a, b) => b.lr - a.lr) },
  ];
  app.innerHTML = `<section class="section" style="border-top:0;padding-top:32px">
    <h1 class="h2i" style="font-size:28px;margin-bottom:6px"><i class="ti ti-radar" aria-hidden="true"></i>이상징후</h1>
    <p class="section-desc">데이터에서 확인할 만한 신호가 나타난 회사들입니다. 신호는 판정이 아니라 <b>확인할 질문</b>입니다.</p>
    ${groups.map((g) => `<div class="card" style="margin-bottom:16px">
      <h3 class="h2i"><i class="ti ${g.icon}" aria-hidden="true"></i>${g.title} <span class="muted" style="font-weight:400">${g.list.length}곳</span></h3>
      <p class="muted small" style="margin:-4px 0 8px">${g.desc}</p>
      <div class="tscroll"><table class="t"><tbody>${g.list.slice(0, 15).map((r) => `<tr><td>${starBtn(r.c)}<a href="#/c/${r.c}">${esc(r.n)}</a> <span class="muted small">${esc(r.i)}</span></td>
        <td class="num">${fmtWon(r.rev)}</td><td class="num">영업이익률 ${fmtPct(r.om)}</td><td class="num small">${g.icon === "ti-cash-banknote" ? `조달 ${r.nf}건` : g.icon === "ti-alert-octagon" ? `위험 ${r.nr}건` : g.icon === "ti-door-exit" ? `상실률 ${fmtPct(r.lr)}` : `신호 ${r.sig}개`}</td></tr>`).join("")}</tbody></table></div>
      ${g.list.length > 15 ? `<p class="muted small">외 ${g.list.length - 15}곳 · <a href="#/screen?p=risk">조건검색에서 더 보기</a></p>` : ""}
    </div>`).join("")}
  </section>`;
  bindStars(app);
}


/* ---------------- 데이터 브리핑 ---------------- */

async function newsPage() {
  document.title = "데이터 브리핑 · Underdog";
  let briefs = [];
  try { briefs = await load("data/briefs.json"); } catch {}
  app.innerHTML = `<section class="section" style="border-top:0;padding-top:32px;max-width:900px">
    <h1 class="h2i" style="font-size:28px;margin-bottom:6px"><i class="ti ti-news" aria-hidden="true"></i>데이터 브리핑</h1>
    <p class="section-desc">다른 매체 기사를 옮기지 않고, 이 사이트가 직접 계산한 데이터로만 만든 짧은 기사입니다. 모든 기사에 기준일, 산출 방식, 대상 범위, 한계를 적습니다.</p>
    ${briefs.map((b) => `<article class="card brief" id="${b.id}">
      <div class="muted small">${b.date} 기준</div>
      <h3 style="font-size:20px;margin:4px 0 6px">${esc(b.title)}</h3>
      <p style="margin:0 0 10px">${esc(b.lead)}</p>
      ${b.rows.length ? `<div class="tscroll"><table class="t"><thead><tr>${b.cols.map((c, i) => `<th${i ? ' class="num"' : ""}>${c}</th>`).join("")}</tr></thead><tbody>
        ${b.rows.map((r, i) => `<tr>${r.map((v, j) => j === 0 || (b.id === "disclosures" && j === 1) ? `<td>${(b.id === "disclosures" ? j === 1 : j === 0) && b.codes[i] ? `<a href="#/c/${b.codes[i]}">${esc(v)}</a>` : esc(v)}</td>` : `<td class="num">${esc(v)}</td>`).join("")}</tr>`).join("")}
      </tbody></table></div>` : `<p><a class="btn" href="${b.link}">목록 보기 <i class="ti ti-chevron-right" aria-hidden="true"></i></a></p>`}
      <dl class="brief-meta"><dt>산출 방식</dt><dd>${esc(b.method)}</dd><dt>대상</dt><dd>${esc(b.scope)}</dd><dt>한계</dt><dd>${esc(b.limit)}</dd></dl>
    </article>`).join("") || `<div class="empty">브리핑 데이터가 없습니다.</div>`}
  </section>`;
}

/* ---------------- 면접·이직 체크리스트 ---------------- */

function interviewSection(d) {
  const q = [];
  const w = d.workforce, n = d.nps, sig = d.disc_signal || {}, o = d.overseas;
  if (w && w.type === "이탈형") q.push(["인력", "최근 퇴사가 늘어난 이유는 무엇인가요? 지원하는 팀도 영향을 받았나요?", `퇴사율 근사 ${(w.lost * 100).toFixed(0)}% (비교 기업 중간값 ${(w.lost_med * 100).toFixed(0)}%)`]);
  if (w && w.type === "회전형") q.push(["인력", "입사 1년 안에 그만두는 비율은 어느 정도인가요? 온보딩은 어떻게 하나요?", `입·퇴사가 모두 비교 기업보다 많음`]);
  if (w && w.type === "확장형") q.push(["인력", "이번 채용은 신규 사업 확대인가요, 기존 인원 보충인가요?", `취득률 ${(w.new * 100).toFixed(0)}%로 채용 중심`]);
  if (n && n.chg_12m != null && n.chg_12m <= -5) q.push(["인력", "최근 1년 인원이 줄었는데, 조직 개편이나 사업 조정이 있었나요?", `국민연금 가입자 1년 ${n.chg_12m}%`]);
  (d.weaknesses || []).slice(0, 2).forEach((x) => {
    const m = { "재고 보유일수": "재고 관리나 판매 부진으로 업무 압박이 있는 부서가 있나요?", "영업이익률": "수익성 개선을 위해 회사가 올해 중점적으로 하는 일은 무엇인가요?",
      "매출 성장률": "앞으로 성장을 이끌 사업이나 제품은 무엇인가요?", "판매관리비율": "비용 절감 계획이 있다면 어떤 부서에 영향이 있나요?",
      "부채비율": "차입금 상환 계획이 투자나 채용에 영향을 주고 있나요?", "매출채권 회수일수": "대금 회수가 늦은 거래처 관리를 어느 부서가 맡나요?",
      "이자보상배율": "이자 부담 때문에 투자나 채용이 늦춰진 적이 있나요?", "유동비율": "단기 자금 사정은 어떻게 관리하고 있나요?" }[x.label];
    if (m) q.push(["재무", m, `${x.label} ${x.value} (비교 기업 중간값 ${x.median})`]);
  });
  if (sig.n_funding >= 3) q.push(["자금", "최근 자금 조달이 잦았는데, 조달한 돈은 주로 어디에 쓰이고 있나요?", `최근 1년 조달 공시 ${sig.n_funding}건`]);
  if (sig.n_risk) q.push(["위험", "공시된 소송이나 분쟁이 사업 운영에 영향을 주고 있나요?", `위험 공시 ${sig.n_risk}건`]);
  if (o && o.loss_share > 50) q.push(["해외", "적자 해외법인에 대한 개선 계획이나 철수 검토가 있나요? 해외 파견 가능성은요?", `해외법인 적자 비중 ${o.loss_share}%`]);
  if (!q.length) q.push(["일반", "앞으로 3년 동안 회사가 가장 크게 바꾸려는 것은 무엇인가요?", "뚜렷한 위험 신호가 없어 일반 질문을 제안합니다"]);
  return `<div class="section">
    <h2 class="h2i" data-tab="면접 질문"><i class="ti ti-message-question" aria-hidden="true"></i>면접·이직 체크리스트</h2>
    <p class="section-desc">이 회사의 데이터에서 나온 신호를 바탕으로, 면접에서 물어볼 만한 질문입니다. 신호는 판정이 아니라 확인할 거리입니다.</p>
    <table class="t"><tbody>${q.slice(0, 7).map(([cat, question, why]) => `<tr><td style="width:64px"><span class="st ask">${cat}</span></td><td>${esc(question)}<div class="muted small">근거: ${esc(why)}</div></td></tr>`).join("")}</tbody></table>
  </div>`;
}


/* ---------------- 관련 기사 ---------------- */

const NEWS_IC = { "수주·계약": "ti-file-certificate", "투자·증설": "ti-building-factory-2", "제품·R&D": "ti-flask", "제휴·M&A": "ti-affiliate", "해외": "ti-world", "실적": "ti-chart-bar" };

function overseasHighlight(h) {
  if (!h) return "";
  const ni = (v) => v == null ? "손익 미공시" : `<span class="${v < 0 ? "bad-t" : "good-t"}">${fmtWon(v)}</span>`;
  const row = (x) => `<li><b>${esc(x.name)}</b> <span class="muted">${esc(x.country || "")}${x.year ? ` · ${x.year}년~` : ""}</span><span class="ohl-v">${x.assets != null ? `자산 ${fmtWon(x.assets)} · ` : ""}${ni(x.ni)}</span></li>`;
  const block = (title, ic, list) => list.length ? `<div class="ohl-b"><div class="ohl-h"><i class="ti ${ic}" aria-hidden="true"></i>${title}</div><ul>${list.map(row).join("")}</ul></div>` : "";
  return `<div class="ohl">
    <div class="ohl-top"><span class="ohl-tag"><i class="ti ti-world" aria-hidden="true"></i>해외 자회사 근황</span>
      <b>${esc(h.summary)}</b>
      <span class="muted small">해외법인 ${h.n}곳${h.n_countries ? ` · 국가 확인 ${h.n_countries}개국` : ""}${h.top_country ? ` · 최다 ${esc(h.top_country[0])} ${h.top_country[1]}곳` : ""}</span></div>
    <div class="ohl-grid">
      ${block("최근 2년 신설·투자", "ti-sparkles", h.new)}
      ${block(`설립 3년 넘은 적자 법인`, "ti-alert-triangle", h.old_loss)}
      ${block("자산 상위 법인", "ti-building", h.top)}
    </div>
    ${!h.news.length && h.name ? `<div class="ohl-h" style="margin-top:10px"><i class="ti ti-news" aria-hidden="true"></i>해외 자회사 관련 기사 찾아보기</div>${newsLinks(h.name, [["해외", "해외법인 OR 현지법인 OR 법인 설립"]])}` : ""}
    ${h.news.length ? `<div class="ohl-h" style="margin-top:10px"><i class="ti ti-news" aria-hidden="true"></i>해외 관련 최근 기사</div><ul class="ohl-news">${h.news.map((n) => `<li><a href="${n.link}" target="_blank" rel="noopener">${esc(n.title)}</a> <span class="muted small">${esc(n.source || "")} · ${esc(n.date || "")}</span></li>`).join("")}</ul>` : ""}
    <p class="muted small" style="margin:8px 0 0">출처: 사업보고서 '타법인 출자 현황'(최초 취득 연도·법인별 자산·순손익, 각 법인의 최근 사업연도). 자세한 표는 <a href="#" data-go="risk">공시·리스크</a> 탭.</p>
  </div>`;
}

/* 뉴스 검색 바로가기: 기사를 가져와 싣지 않고, 회사·주제별 검색 결과(구글 뉴스·네이버 뉴스)로 보낸다 */
const NEWS_LINK_TOPICS = [["수주·계약", "수주 OR 공급계약"], ["투자·증설", "투자 OR 증설 OR 공장"], ["제품·R&D", "신제품 OR 출시 OR 개발"],
  ["제휴·M&A", "인수 OR 제휴 OR MOU"], ["해외", "해외법인 OR 수출 OR 현지"], ["실적", "실적 OR 영업이익"]];

function newsLinks(name, topics = NEWS_LINK_TOPICS) {
  const q = (t) => `"${name}" ${t}`;
  const g = (t) => `https://news.google.com/search?q=${encodeURIComponent(q(t) + " when:1y")}&hl=ko&gl=KR&ceid=KR:ko`;
  const n = (t) => `https://search.naver.com/search.naver?where=news&sort=1&query=${encodeURIComponent(`"${name}" ${t.replace(/ OR /g, " | ")}`)}`;
  return `<div class="nlinks">${topics.map(([label, t]) => `<div class="nlink"><span class="news-tag"><i class="ti ${NEWS_IC[label] || "ti-news"}" aria-hidden="true"></i>${label}</span>
      <a href="${g(t)}" target="_blank" rel="noopener">구글 뉴스 <i class="ti ti-external-link" aria-hidden="true"></i></a>
      <a href="${n(t)}" target="_blank" rel="noopener">네이버 뉴스 <i class="ti ti-external-link" aria-hidden="true"></i></a></div>`).join("")}</div>`;
}

function newsSection(d) {
  if (!d.news || !d.news.length) {
    return `<div class="section">
    <h2 class="h2i"><i class="ti ti-news" aria-hidden="true"></i>사업 뉴스 찾아보기 <span class="h-note">주제별 최근 1년 기사 검색으로 바로 이동</span></h2>
    ${newsLinks(d.name)}
    <p class="muted small">기사를 이 사이트에 옮겨 싣지 않고, 회사명과 주제어로 구글 뉴스(최근 1년)·네이버 뉴스(최신순) 검색 결과를 엽니다.</p>
  </div>`;
  }
  return `<div class="section">
    <h2 class="h2i"><i class="ti ti-news" aria-hidden="true"></i>최근 1년 사업 뉴스 <span class="h-note">수주·투자·제품·제휴·해외·실적 관련만</span></h2>
    <ul class="news">${d.news.map((n) => `<li>
      <span class="news-tag"><i class="ti ${NEWS_IC[n.topic] || "ti-news"}" aria-hidden="true"></i>${esc(n.topic || "기사")}</span>
      <a href="${n.link}" target="_blank" rel="noopener">${esc(n.title)}</a>
      <span class="news-meta">${esc(n.source || "")} · ${esc(n.date || "")}</span></li>`).join("")}</ul>
    <p class="muted small">${d.news[0].via ? "Google 뉴스" : "네이버 뉴스"} 검색에서 제목에 회사명이 있는 사업 기사만 고르고 주가·시황 기사는 뺐습니다. 제목·언론사·날짜와 원문 링크만 보여 주며, 같은 이름의 다른 대상 기사가 섞일 수 있습니다.</p>
    <details class="assume"><summary>주제별로 더 찾아보기</summary>${newsLinks(d.name)}</details>
  </div>`;
}

/* ---------------- 대시보드 ---------------- */

/* 작은 추이 그래프: 아래 연도 축, 왼쪽 위·아래 최댓값·최솟값 기준선 */
function compact(v, kind) {
  if (v == null || isNaN(v)) return "–";
  const a = Math.abs(v), sg = v < 0 ? "-" : "";
  const num = (x, d) => (+x.toFixed(d)).toLocaleString(undefined, { maximumFractionDigits: d });  // 1.0 → 1, 1000 → 1,000
  if (kind === "pct") return `${num(v * 100, 1)}%`;
  if (kind === "num") return `${sg}${num(a, a >= 100 ? 0 : 2)}`;
  if (kind === "usd") return a >= 1e8 ? `${sg}${num(a / 1e8, a >= 1e10 ? 0 : 1)}억$` : `${sg}${num(a / 1e6, 0)}백만$`;
  if (kind === "people") return a >= 10000 ? `${sg}${num(a / 10000, 1)}만명` : `${sg}${num(a, 0)}명`;
  if (a >= 1e12) return `${sg}${num(a / 1e12, a >= 1e13 ? 0 : 1)}조`;
  if (a >= 1e8) return `${sg}${num(a / 1e8, a >= 1e10 ? 0 : 1)}억`;
  if (a >= 1e4) return `${sg}${num(a / 1e4, 0)}만`;
  return v === 0 ? "0" : `${sg}${num(a, 0)}`;
}

/* 보기 좋은 눈금: 1·2·2.5·5 × 10^n 간격으로 약 count개 */
function niceTicks(lo, hi, count = 5) {
  const span = hi - lo || Math.abs(hi) || 1;
  const mag = Math.pow(10, Math.floor(Math.log10(span / (count - 1))));
  // 1·2·2.5·5 × 10^n 후보 중 눈금 수가 count에 가장 가까운 간격
  let best = null;
  for (const m of [0.5, 1, 2, 2.5, 5, 10]) {
    const step = m * mag;
    const start = Math.floor(lo / step + 1e-9) * step, end = Math.ceil(hi / step - 1e-9) * step;
    const k = Math.round((end - start) / step) + 1;
    const score = Math.abs(k - count) + (k < 3 ? 10 : 0);
    if (!best || score < best.score) best = { step, start, k, score };
  }
  return Array.from({ length: best.k }, (_, i) => +(best.start + i * best.step).toPrecision(12));
}

/* 추이 그래프. opts.alt = 두 번째 선(예: 별도 실적), opts.labels = 점마다 값 표시(세로축 숫자 대신),
   opts.names = 범례 이름 [첫 선, 둘째 선] — 범례는 그래프 오른쪽에 둔다 */
function chart(series, xlabels, kind, opts = {}) {
  const ok = (v) => v !== null && v !== undefined && !isNaN(v);
  const pts = series.map((v, i) => [i, v]).filter(([, v]) => ok(v));
  if (pts.length < 2) return "";
  const alt = (opts.alt || []).map((v, i) => [i, v]).filter(([, v]) => ok(v));
  const two = alt.length >= 2, lab = !!opts.labels;
  const names = opts.names || ["연결", "별도"];
  const W = opts.width || 260, H = opts.height || (lab ? 138 : 124);
  const L = lab ? 16 : 52, R = two ? 50 : lab ? 16 : 6, T = lab ? 16 : 8, B = lab ? 30 : 18;
  const n = series.length - 1 || 1;
  const vals = pts.map(([, v]) => v).concat(two ? alt.map(([, v]) => v) : []);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi === lo) { hi += Math.abs(hi) * 0.1 || 1; lo -= Math.abs(lo) * 0.1 || 1; }
  const ticks = niceTicks(lo, hi, 5);
  const y0 = ticks[0], y1 = ticks[ticks.length - 1];
  const x = (i) => L + (i / n) * (W - L - R);
  const y = (v) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  const path = (ps) => ps.map(([i, v], k) => `${k ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const [li, lv] = pts[pts.length - 1];
  const grid = ticks.map((t) => `
    <line x1="${L}" x2="${W - R}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}" class="${t === 0 && y0 < 0 ? "c-zero" : "c-grid"}"/>
    ${lab ? "" : `<text x="${L - 4}" y="${(y(t) + 3).toFixed(1)}" class="c-y" text-anchor="end">${compact(t, kind)}</text>`}`).join("");
  const anchor = (i) => i === 0 ? "start" : i === n ? "end" : "middle";
  const ax = (i) => x(i) + (i === 0 ? -4 : i === n ? 4 : 0);
  const xt = (opts.ticks || xlabels.map((t, i) => [i, t])).map(([i, t]) =>
    `<text x="${ax(i)}" y="${H - 3}" class="c-x" text-anchor="${anchor(i)}">${t}</text>`).join("");
  // 점 값: 두 선이 있으면 같은 시점에서 위에 있는 선은 위쪽, 아래 있는 선은 아래쪽에 적는다
  const altAt = Object.fromEntries(alt.map(([i, v]) => [i, v]));
  const mainAt = Object.fromEntries(pts.map(([i, v]) => [i, v]));
  const labels = !lab ? "" : [[pts, mainAt, altAt, "c-vl"], [two ? alt : [], altAt, mainAt, "c-vl c-vl2"]].map(([ps, me, other, cls]) =>
    ps.map(([i, v]) => {
      const below = two && ok(other[i]) && v < other[i];
      return `<text x="${ax(i)}" y="${(y(v) + (below ? 12 : -5)).toFixed(1)}" class="${cls}" text-anchor="${anchor(i)}">${compact(v, kind)}</text>`;
    }).join("")).join("");
  const legend = !two ? "" : [[names[0], "c-line"], [names[1], "c-line2"]].map(([nm, cls], k) => {
    const ly = T + 2 + k * 16;
    return `<line x1="${W - R + 10}" x2="${W - R + 22}" y1="${ly}" y2="${ly}" class="${cls}"/><text x="${W - R + 26}" y="${ly + 4}" class="c-lg">${nm}</text>`;
  }).join("");
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="추이 그래프${two ? ` (${names.join("·")})` : ""}">
    ${grid}
    ${two ? `<path d="${path(alt)}" class="c-line2"/>` : ""}
    <path d="${path(pts)}" class="c-line"/>
    <circle cx="${x(li)}" cy="${y(lv)}" r="2.6" class="c-dot"/>
    ${labels}${legend}
    ${xt}
  </svg>`;
}

const KPI_KIND = { revenue: "won", revenue_growth: "pct", operating_income: "won", operating_margin: "pct",
  debt_ratio: "pct", cfo: "won", employees: "people", avg_salary: "won", roic: "pct", roe: "pct", assets: "won", liabilities: "won", equity: "won", gross_margin: "pct", sga_ratio: "pct", revenue_per_employee: "won" };

const KPI_ICON = { revenue: "ti-cash", revenue_growth: "ti-trending-up", operating_income: "ti-coin", operating_margin: "ti-percentage",
  debt_ratio: "ti-scale", cfo: "ti-arrows-exchange", employees: "ti-users", avg_salary: "ti-wallet", roic: "ti-chart-arrows", sga_ratio: "ti-receipt", revenue_per_employee: "ti-user-dollar", assets: "ti-building-bank", roe: "ti-chart-line",
  net_income: "ti-coin", roa: "ti-chart-arrows", cir: "ti-receipt", credit_cost: "ti-shield-half", fee_share: "ti-chart-pie", ins_result: "ti-umbrella",
  inv_result: "ti-chart-candle", equity_ratio: "ti-scale", ni_per_employee: "ti-user-dollar" };

/* 핵심 지표 6칸 (3×2): 금액(막대)과 비율·단가(점)를 한 칸에 묶는다. [막대 지표, 점 지표, 점 이름] */
const KPI_GROUPS = [["revenue", "revenue_growth", "증가율"], ["operating_income", "operating_margin", "이익률"], ["segments"], ["cost"],
  ["employees", "avg_salary", "평균 급여"], ["balance"], ["perhead"], ["export"]];

/* 비용 구조 칸: 매출을 100%로 두고 아래부터 매출원가율 · 판관비율 · 영업이익률을 쌓는다 (5년).
   영업이익률은 100% − 원가율 − 판관비율 (기타영업손익이 있으면 실제 영업이익률과 조금 다르다).
   원가 + 판관비가 100%를 넘는 해(영업적자)는 넘친 만큼이 100% 선 위로 올라간다 */
/* opex: 매출원가·판관비를 나누지 않고 '영업비용' 한 줄로 공시하는 회사 (서비스·소프트웨어 등).
   이때 gm 자리에 영업이익률, sga 자리에 0 을 넣어 '영업비용 = 매출 − 영업이익' 한 층으로 그린다 */
function costCard(gm, sga, fallback, opex = false) {
  const ok = (v) => v !== null && v !== undefined && !isNaN(v);
  if (!gm || !sga) return fallback ? kpiCard(fallback) : "";
  const n = Math.min(gm.series.length, sga.series.length);
  const idx = [...Array(n).keys()].filter((i) => ok(gm.series[i]) && ok(sga.series[i]));
  if (idx.length < 2) return fallback ? kpiCard(fallback) : "";
  const cogs = (i) => 1 - gm.series[i], sg = (i) => sga.series[i], op = (i) => 1 - cogs(i) - sg(i);
  const { W, H } = KF, L = 6, R = 6, T = 10, pw = W - L - R;
  const top = Math.max(1, ...idx.map((i) => cogs(i) + sg(i)));
  const x = (k) => L + pw * k / (idx.length - 1), y = (v) => KF.TOP + (1 - v / top) * (KF.BASE - KF.TOP);
  const area = (lo, hi, cls) => {
    const up = idx.map((i, k) => `${x(k).toFixed(1)},${y(hi(i)).toFixed(1)}`);
    const dn = idx.map((i, k) => `${x(k).toFixed(1)},${y(lo(i)).toFixed(1)}`).reverse();
    return `<polygon points="${up.concat(dn).join(" ")}" class="${cls}"/>`;
  };
  const areas = area(() => 0, cogs, "cs-cogs") + area(cogs, (i) => cogs(i) + sg(i), "cs-sga")
    + area((i) => cogs(i) + sg(i), (i) => Math.max(cogs(i) + sg(i), 1), "cs-op");
  const loss = idx.some((i) => op(i) < 0) ? area(() => 1, (i) => Math.max(1, cogs(i) + sg(i)), "cs-loss") : "";
  const one = top > 1 ? `<line x1="${L}" x2="${L + pw}" y1="${y(1).toFixed(1)}" y2="${y(1).toFixed(1)}" class="c-zero"/><text x="${L + 2}" y="${(y(1) - 2).toFixed(1)}" class="c-x">100%</text>` : "";
  const last = idx[idx.length - 1], first = idx[0];
  const pc = (v) => `${(v * 100).toFixed(0)}%`;
  const rows = opex ? [["영업이익", op(last), "cs-op"], ["영업비용", cogs(last), "cs-cogs"]]
    : [["영업이익", op(last), "cs-op"], ["판관비", sg(last), "cs-sga"], ["원가", cogs(last), "cs-cogs"]];
  const legend = legendRow(rows.map(([t, v, cls]) => [`${t} ${pc(v)}`, op(last) < 0 && cls === "cs-op" ? "cs-loss" : cls]));
  const xt = idx.map((i, k) => `<text x="${x(k).toFixed(1)}" y="${KF.XL}" class="c-x" text-anchor="${k === 0 ? "start" : k === idx.length - 1 ? "end" : "middle"}">'${String(gm.years[i]).slice(2)}</text>`).join("");
  const chart = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="매출 대비 원가·판관비·영업이익 비중 추이">${areas}${loss}${one}${legend}${xt}</svg>`;
  const dc = cogs(last) - cogs(first), ds = sg(last) - sg(first);
  const big = opex ? ["영업비용률", dc] : Math.abs(dc) >= Math.abs(ds) ? ["원가율", dc] : ["판관비율", ds];
  const yrs = gm.years[last] - gm.years[first];
  return `<div class="kpi"><div class="k-label"><i class="ti ti-chart-area" aria-hidden="true"></i>비용 구조 <span class="muted small">매출 = 100%</span></div>
    <div class="k-value">${opex ? `영업비용 ${pc(cogs(last))} <span class="k-alt">통합 공시</span>` : `원가 ${pc(cogs(last))} <span class="k-alt">판관비 ${pc(sg(last))}</span>`}</div>
    <div class="k-delta">${yrs}년 전보다 ${big[0]} <b class="${big[1] > 0 ? "bad-t" : "good-t"}">${big[1] >= 0 ? "+" : ""}${(big[1] * 100).toFixed(1)}%p</b></div>${chart}</div>`;
}

/* 핵심 지표 그래프 공통 틀: 모든 칸이 같은 높이에서 시작하고 같은 바닥선에서 끝난다 */
const KF = { W: 260, H: 150, TOP: 28, BASE: 126, XL: 145 };

/* 범례: 그래프 오른쪽에 두면 그래프 폭이 좁아져서, 맨 위 한 줄에 가로로 작게 놓는다.
   items = [[이름, 모양]], 모양: bar(칸 색 class), line(점선+점), alt(점선 네모), 그 밖의 문자열은 그 class 의 네모 */
function legendRow(items, x0 = 6) {
  let x = x0;
  const tw = (t) => [...String(t)].reduce((w, ch) => w + (/[가-힣]/.test(ch) ? 10.5 : 6), 0);
  return items.map(([name, kind]) => {
    const sw = kind === "line"
      ? `<line x1="${x}" x2="${x + 12}" y1="6" y2="6" class="cb-line"/><circle cx="${x + 6}" cy="6" r="2.3" class="cb-dot"/>`
      : `<rect x="${x + 1}" y="1.5" width="9" height="9" rx="${kind === "cb-alt" ? 0 : 2}" class="${kind}"/>`;
    const out = `${sw}<text x="${x + 15}" y="10" class="c-lg">${name}</text>`;
    x += 15 + tw(name) + 10;
    return out;
  }).join("");
}

/* 묶음 막대: 항목마다 재작년·작년·올해 막대 3개. groups = [{name, vals: [재작년, 작년, 올해]}].
   막대 위 금액은 항목마다 올해 값만 적는다 (9개를 다 적으면 글자가 겹친다). 범례(연도)는 오른쪽 */
function groupBars(groups, yrs, label) {
  const { W, H } = KF, L = 6, R = 6, T = 14, pw = W - L - R;
  const vals = groups.flatMap((g) => g.vals).filter((v) => v > 0);
  if (!vals.length) return "";
  const hi = Math.max(...vals);
  const gw = pw / groups.length, bw = Math.min(14, gw / 4.2);
  const y = (v) => KF.TOP + (1 - v / hi) * (KF.BASE - KF.TOP);
  const base = KF.BASE;
  const bars = groups.map((g, gi) => g.vals.map((v, j) => {
    const x = L + gi * gw + gw / 2 + (j - 1) * (bw + 2) - bw / 2;
    if (!(v > 0)) return "";
    return `<rect x="${x.toFixed(1)}" y="${y(v).toFixed(1)}" width="${bw.toFixed(1)}" height="${(base - y(v)).toFixed(1)}" rx="1.5" class="sg-y${j}"><title>${esc(g.name)} ${yrs[j]}: ${compact(v, "won")}원</title></rect>`;
  }).join("") + (g.vals[2] > 0 ? `<text x="${(L + gi * gw + gw / 2 + bw + 2).toFixed(1)}" y="${(y(g.vals[2]) - 3).toFixed(1)}" class="c-vl cb-vl" text-anchor="middle">${compact(g.vals[2], "won")}</text>` : "")
    + `<text x="${(L + gi * gw + gw / 2).toFixed(1)}" y="${KF.XL}" class="c-x" text-anchor="middle">${esc(g.name.length > 7 ? g.name.slice(0, 6) + "…" : g.name)}</text>`).join("");
  const legend = legendRow(yrs.map((t, j) => [t, `sg-y${j}`]).filter(([t]) => t));
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">
    <line x1="${L}" x2="${W - R}" y1="${base}" y2="${base}" class="c-zero"/>${bars}${legend}</svg>`;
}

/* 부문·제품별 매출 칸: 매출이 큰 부문 3개를 재작년·작년·올해 막대 3개씩 나란히 비교한다 */
function segmentCard(b, year, fallback) {
  const named = ((b && b.segments) || []).filter((s) => !/기타/.test(s.name) && s.values && s.values[0] > 0);
  if (named.length < 2) return productCard(b) || (fallback ? kpiCard(fallback) : "");
  const top = named.slice().sort((x, y) => y.values[0] - x.values[0]).slice(0, 3);
  const yrs = [year - 2, year - 1, year].map((y) => `'${String(y).slice(2)}`);
  // values: [올해, 작년, 재작년] → 왼쪽부터 재작년·작년·올해
  const chart = groupBars(top.map((s) => ({ name: s.name, vals: [s.values[2], s.values[1], s.values[0]] })), yrs, "부문별 매출 3개년 비교");
  const main = top[0];
  const fast = named.filter((s) => s.growth != null).sort((x, y) => y.growth - x.growth)[0];
  const warn = b.basis === "불일치" ? `<span class="dqf dqf-review" title="원문 표의 매출 합계가 재무제표와 15% 넘게 다릅니다"><i class="ti ti-alert-triangle" aria-hidden="true"></i>참고용</span>` : "";
  return `<div class="kpi"><div class="k-label"><i class="ti ti-chart-pie" aria-hidden="true"></i>부문·제품별 매출${warn}</div>
    <div class="k-value">${esc(main.name)} <span class="k-alt">비중 ${fmtPct(main.share, 0)}</span></div>
    <div class="k-delta">${fast ? `가장 빨리 큼: ${esc(fast.name)} <b class="${fast.growth >= 0 ? "good-t" : "bad-t"}">${fmtPct(fast.growth, 1, true)}</b>` : "사업보고서 원문 표 기준"}</div>${chart}</div>`;
}

/* 부문 표가 한 줄뿐인 회사(예: 식품 한 부문)는 제품 표로 같은 칸을 채운다. 핵심 발견의 '제품 비중'과 같은 출처 */
function productCard(b) {
  const ps = ((b && b.products) || []).filter((p) => !/기타/.test(p.name) && p.share > 0).slice(0, 4);
  if (ps.length < (b.seg_hidden ? 1 : 2)) return "";
  const max = Math.max(...ps.map((p) => p.share));
  return `<div class="kpi"><div class="k-label"><i class="ti ti-chart-pie" aria-hidden="true"></i>제품별 매출 비중</div>
    <div class="k-value">${esc(ps[0].name)} <span class="k-alt">비중 ${fmtPct(ps[0].share, 0)}</span></div>
    <div class="k-delta">사업보고서 주요 제품 표 기준</div>
    <div class="pbars">${ps.map((p) => `<div><span>${esc(p.name)}</span><i style="width:${Math.round(p.share / max * 100)}%"></i><b>${fmtPct(p.share, 0)}</b></div>`).join("")}</div></div>`;
}

/* 재무상태 칸: 자산·부채·자본을 재작년·작년·올해 막대로. 큰 숫자는 부채비율 */
function balanceCard(by, fallback) {
  const a = by.assets, l = by.liabilities, e = by.equity, dr = by.debt_ratio;
  const last3 = (k) => (k && k.series ? k.series.slice(-3) : []);
  if (!a || last3(a).filter((v) => v > 0).length < 2) return "";
  const yrs = [null, null, null].concat(a.years.map((y) => `'${String(y).slice(2)}`)).slice(-3);  // 막대 자리는 3칸 고정: 2년치만 있으면 연도도 앞을 비워 맞춘다
  const pad = (v) => [null, null, null].concat(v).slice(-3);
  const chart = groupBars([["자산", a], ["부채", l], ["자본", e]].map(([n, k]) => ({ name: n, vals: pad(last3(k)) })), yrs, "자산·부채·자본 3개년 비교");
  const [cls, delta] = dr ? kpiDelta(dr) : ["", ""];
  const neg = e && e.series[e.series.length - 1] < 0;
  return `<div class="kpi"><div class="k-label"><i class="ti ti-building-bank" aria-hidden="true"></i>재무상태 · 부채비율${kpiFlag(dr)}</div>
    <div class="k-value">${dr ? dr.value : "–"} <span class="k-alt">자산 ${a.value}</span></div>
    <div class="k-delta">${neg ? `<b class="bad-t">자본잠식</b>` : `<span class="${cls}">${delta}</span>`}</div>${chart}</div>`;
}

/* 인당 매출과 비용 칸: 1인당 매출(뒤, 연한 영역) 위에 1인당 판관비(앞, 진한 영역)를 겹친다.
   1인당 판관비 = 1인당 매출 × 판관비율. 두 영역 사이 간격이 한 사람이 판관비를 빼고 남기는 몫 */
function perHeadCard(rpe, sga, fallback, opex = false) {
  const cname = opex ? "영업비용" : "판관비";  // opex: sga 자리에 영업비용률(1 − 영업이익률)
  const ok = (v) => v !== null && v !== undefined && !isNaN(v);
  if (!rpe || !sga) return fallback ? kpiCard(fallback) : "";
  const idx = [...Array(Math.min(rpe.series.length, sga.series.length)).keys()].filter((i) => ok(rpe.series[i]) && ok(sga.series[i]) && rpe.series[i] > 0);
  if (idx.length < 2) return fallback ? kpiCard(fallback) : "";
  const r = (i) => rpe.series[i], c = (i) => rpe.series[i] * sga.series[i];
  const { W, H } = KF, L = 6, R = 6, T = 18, pw = W - L - R;
  const hi = Math.max(...idx.map(r));
  const x = (k) => L + pw * k / (idx.length - 1), y = (v) => KF.TOP + (1 - v / hi) * (KF.BASE - KF.TOP);
  const area = (f, cls) => `<polygon points="${idx.map((i, k) => `${x(k).toFixed(1)},${y(f(i)).toFixed(1)}`).concat([`${x(idx.length - 1).toFixed(1)},${y(0).toFixed(1)}`, `${x(0).toFixed(1)},${y(0).toFixed(1)}`]).join(" ")}" class="${cls}"/>`;
  const f = idx[0], l = idx[idx.length - 1], n = idx.length - 1;
  const lab = (k, v, cls, anchor) => `<text x="${x(k).toFixed(1)}" y="${(y(v) - 4).toFixed(1)}" class="c-vl cb-vl ${cls}" text-anchor="${anchor}">${compact(v, "won")}</text>`;
  const pk = idx.reduce((m, i, k) => (r(i) > r(idx[m]) ? k : m), 0);
  const labels = lab(0, r(f), "", "start") + lab(n, r(l), "", "end") + (pk > 0 && pk < n ? lab(pk, r(idx[pk]), "", "middle") : "")
    + lab(0, c(f), "ph-c", "start") + lab(n, c(l), "ph-c", "end");
  const legend = legendRow([["인당 매출", "ph-rev"], [`인당 ${cname}`, "ph-sga"]]);
  const xt = idx.map((i, k) => `<text x="${x(k).toFixed(1)}" y="${KF.XL}" class="c-x" text-anchor="${k === 0 ? "start" : k === n ? "end" : "middle"}">'${String(rpe.years[i]).slice(2)}</text>`).join("");
  const chart = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="1인당 매출과 1인당 ${cname} 추이">${area(r, "ph-rev")}${area(c, "ph-sga")}<line x1="${L}" x2="${L + pw}" y1="${y(0)}" y2="${y(0)}" class="c-zero"/>${labels}${legend}${xt}</svg>`;
  const [cls, delta] = kpiDelta(rpe);
  return `<div class="kpi"><div class="k-label"><i class="ti ti-user-dollar" aria-hidden="true"></i>인당 매출 · ${cname}${kpiFlag(rpe)}</div>
    <div class="k-value">${rpe.value} <span class="k-alt">${cname} ${compact(c(l), "won")}원</span></div>
    <div class="k-delta"><span class="${cls}">${delta}</span></div>${chart}</div>`;
}

/* 막대(금액) + 점(비율) 그래프. 막대 위에 금액, 점은 마지막 값만 적는다. 범례는 오른쪽.
   두 값은 단위가 달라 각자의 영역에 그린다: 점은 위쪽 띠, 막대는 그 아래 (서로 겹치지 않게) */
function comboChart(bars, dots, xlabels, kb, kd, names, alt) {
  const ok = (v) => v !== null && v !== undefined && !isNaN(v);
  const n = Math.max(bars.length, dots.length);
  if (n < 2 || bars.filter(ok).length < 2) return "";
  const { W, H } = KF, L = 6, R = 6, T = KF.TOP - 4, pw = W - L - R, ph = KF.BASE - T;
  const DOT_H = 30, BAR_T = T + DOT_H + 16;  // 점 띠 높이, 막대 영역 시작 (막대 금액 글자 자리 포함)
  const bw = Math.min(26, pw / n * 0.55);
  const cx = (i) => L + pw * (i + 0.5) / n;
  const bv = bars.filter(ok), lo = Math.min(0, ...bv), hi = Math.max(0, ...bv) || 1;
  const by = (v) => BAR_T + (1 - (v - lo) / (hi - lo)) * (T + ph - BAR_T);
  const base = by(0);
  const dv = dots.filter(ok);
  let dlo = Math.min(...dv), dhi = Math.max(...dv);
  if (dhi === dlo) { dhi += Math.abs(dhi) * 0.1 || 0.01; dlo -= Math.abs(dlo) * 0.1 || 0.01; }
  const dy = (v) => T + 4 + (1 - (v - dlo) / (dhi - dlo)) * (DOT_H - 4);
  const rects = bars.map((v, i) => !ok(v) ? "" : `<rect x="${(cx(i) - bw / 2).toFixed(1)}" y="${Math.min(by(v), base).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, Math.abs(base - by(v))).toFixed(1)}" rx="2" class="${v < 0 ? "cb-bar neg" : "cb-bar"}"/>
    <text x="${cx(i).toFixed(1)}" y="${(v < 0 ? base - 3 : by(v) - 3).toFixed(1)}" class="c-vl cb-vl" text-anchor="middle">${kb === "people" ? compact(v, kb).replace("명", "") : compact(v, kb)}</text>`).join("");
  // 별도(본사 단독) 실적: 같은 막대 안에 점선 테두리로 (연결 막대보다 작으면 안쪽에 들어간다)
  const altSvg = !alt || alt.filter(ok).length < 2 ? "" : alt.map((v, i) => !ok(v) || v <= 0 || !ok(bars[i]) ? "" : `<rect x="${(cx(i) - bw / 2 + 2).toFixed(1)}" y="${by(v).toFixed(1)}" width="${(bw - 4).toFixed(1)}" height="${Math.max(1, base - by(v)).toFixed(1)}" class="cb-alt"><title>별도 ${compact(v, kb)}</title></rect>`).join("");
  const dp = dots.map((v, i) => [i, v]).filter(([, v]) => ok(v));
  const path = dp.map(([i, v], k) => `${k ? "L" : "M"}${cx(i).toFixed(1)},${dy(v).toFixed(1)}`).join("");
  const [li, lv] = dp.length ? dp[dp.length - 1] : [null, null];
  const dotsSvg = dp.length < 2 ? "" : `<path d="${path}" class="cb-line"/>${dp.map(([i, v]) => `<circle cx="${cx(i).toFixed(1)}" cy="${dy(v).toFixed(1)}" r="2.8" class="cb-dot"><title>${compact(v, kd)}</title></circle>`).join("")}
    <text x="${(cx(li) + 6).toFixed(1)}" y="${(dy(lv) - 5).toFixed(1)}" text-anchor="end" class="c-vl c-vl2">${compact(lv, kd)}</text>`;
  const xt = xlabels.map((t, i) => `<text x="${cx(i).toFixed(1)}" y="${KF.XL}" class="c-x" text-anchor="middle">${t}</text>`).join("");
  const legend = legendRow([[names[0], "cb-bar"], [names[1], "line"]].concat(alt && alt.filter(ok).length >= 2 ? [["별도", "cb-alt"]] : []));
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${names.join("·")} 추이">
    <line x1="${L}" x2="${W - R}" y1="${base.toFixed(1)}" y2="${base.toFixed(1)}" class="c-zero"/>${rects}${altSvg}${dotsSvg}${legend}${xt}</svg>`;
}

function kpiDelta(k) {
  if (k.key === "revenue_growth") return ["", `전년 ${k.prev}`];  // 증가율의 증감(%p)은 헷갈려서 전년 값을 보여 준다
  if (k.delta !== null && k.delta !== undefined) {
    const up = k.delta >= 0;
    return [up === k.up_good ? "good" : "bad", `전년 대비 ${up ? "+" : ""}${(k.delta * 100).toFixed(1)}%`];
  }
  if (k.delta_pp !== null && k.delta_pp !== undefined) {
    const up = k.delta_pp >= 0;
    return [up === k.up_good ? "good" : "bad", `전년 대비 ${up ? "+" : ""}${k.delta_pp.toFixed(1)}%p`];
  }
  return ["", "전년 비교 불가"];
}

function kpiFlag(k) {
  return k && k.flag ? `<span class="dqf dqf-${k.flag.level}" title="${esc(k.flag.note)}"><i class="ti ${k.flag.level === "fixed" ? "ti-adjustments" : "ti-alert-triangle"}" aria-hidden="true"></i>${DQ_LABEL[k.flag.level]}</span>` : "";
}

/* 묶음 칸: 큰 숫자 = 금액, 아래 줄 = 점 지표의 현재 값과 금액의 전년 대비 */
function kpiCombo(m, s, sname) {
  if (!s) return kpiCard(m);
  const [cls, delta] = kpiDelta(m);
  const xl = m.years.map((yr) => `'${String(yr).slice(2)}`);
  return `<div class="kpi"><div class="k-label"><i class="ti ${KPI_ICON[m.key] || "ti-point"}" aria-hidden="true"></i>${m.label} · ${sname}${kpiFlag(m)}${kpiFlag(s)}</div>
    <div class="k-value">${m.value}${m.alt ? ` <span class="k-alt">${m.alt}</span>` : ""}</div>
    <div class="k-delta"><span class="${cls}">${delta}</span> · ${sname} <b class="k-sub">${s.value}</b></div>
    ${comboChart(m.series, s.series, xl, KPI_KIND[m.key] || "won", KPI_KIND[s.key] || "pct", [m.label, sname], m.alt_series)}</div>`;
}

/* 수출 · 시장 대비 칸: 회사 수출(매출 × 수출 비중, 달러 환산)과 업종 관련 품목의 한국 수출(관세청)을
   재작년 = 100 지수로 같은 눈금에 그린다. 회사 = 막대, 시장 = 점선. 수출 비중이 없으면 업종 수출 5년만 보여 준다 */
function exportCard(ev, m) {
  // 시장 이름: 회사 주요 제품이 품목(예: 화장품 HS 3304)에 맞으면 그 품목, 아니면 업종 관련 품목 전체
  const mname = m && m.label && m.label !== "업종 관련 품목" ? `${m.label} 수출` : "업종 수출";
  const usd = (v) => v >= 1e8 ? `${Math.round(v / 1e8).toLocaleString()}억 달러` : `${Math.round(v / 1e6).toLocaleString()}백만 달러`;
  const sg = (v) => `<b class="${v >= 0 ? "good-t" : "bad-t"}">${v >= 0 ? "+" : ""}${(v * 100).toFixed(1)}%</b>`;
  const { W, H } = KF, L = 6, R = 6, pw = W - L - R;
  if (ev) {
    const n = ev.years.length, vals = [...ev.company_idx, ...ev.market_idx].filter((v) => v != null);
    const hi = Math.max(...vals) * 1.05;
    const cx = (i) => L + pw * (i + 0.5) / n, y = (v) => KF.TOP + (1 - v / hi) * (KF.BASE - KF.TOP), bw = Math.min(26, pw / n * 0.5);
    const bars = ev.company_idx.map((v, i) => v == null ? "" : `<rect x="${(cx(i) - bw / 2).toFixed(1)}" y="${y(v).toFixed(1)}" width="${bw.toFixed(1)}" height="${(KF.BASE - y(v)).toFixed(1)}" rx="2" class="cb-bar"><title>회사 수출 ${usd(ev.company[i])}</title></rect>
      <text x="${cx(i).toFixed(1)}" y="${(y(v) - 3).toFixed(1)}" class="c-vl cb-vl" text-anchor="middle">${Math.round(v)}</text>`).join("");
    const mp = ev.market_idx.map((v, i) => [i, v]).filter(([, v]) => v != null);
    const line = `<path d="${mp.map(([i, v], k) => `${k ? "L" : "M"}${cx(i).toFixed(1)},${y(v).toFixed(1)}`).join("")}" class="cb-line"/>`
      + mp.map(([i, v]) => `<circle cx="${cx(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="2.8" class="cb-dot"><title>${mname} ${usd(ev.market[i])}</title></circle>`).join("")
      + (mp.length ? `<text x="${(cx(mp[mp.length - 1][0]) + 5).toFixed(1)}" y="${(y(mp[mp.length - 1][1]) + 4).toFixed(1)}" class="c-vl c-vl2">${Math.round(mp[mp.length - 1][1])}</text>` : "");
    const xt = ev.years.map((yr, i) => `<text x="${cx(i).toFixed(1)}" y="${KF.XL}" class="c-x" text-anchor="middle">'${String(yr).slice(2)}</text>`).join("");
    const legend = legendRow([["회사 수출", "cb-bar"], [mname, "line"], [`'${String(ev.years[0]).slice(2)} = 100`, "none"]]);
    const chart = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="회사 수출과 ${mname} 지수 비교"><line x1="${L}" x2="${L + pw}" y1="${KF.BASE}" y2="${KF.BASE}" class="c-zero"/>${bars}${line}${legend}${xt}</svg>`;
    const gp = ev.gap * 100;
    return `<div class="kpi"><div class="k-label"><i class="ti ti-ship" aria-hidden="true"></i>수출 · 시장 대비 <span class="muted small">관세청</span></div>
      <div class="k-value">${gp >= 0 ? "+" : ""}${gp.toFixed(1)}%p <span class="k-alt">${ev.verdict}</span></div>
      <div class="k-delta">회사 수출 ${sg(ev.comp_g)} · ${mname} ${sg(ev.mkt_g)}</div>${chart}</div>`;
  }
  if (m && m.series) {
    const pts = String(m.series).split(",").map((p) => p.split(":").map(Number));
    const k = { key: "market_export", label: `${mname} 시장`, value: usd(m.export_last), series: pts.map((p) => p[1]), years: pts.map((p) => p[0]),
      delta: m.export_growth, up_good: true, prev: "" };
    const xl = k.years.map((yr) => `'${String(yr).slice(2)}`);
    return `<div class="kpi"><div class="k-label"><i class="ti ti-ship" aria-hidden="true"></i>${mname} 시장 <span class="muted small">관세청</span></div>
      <div class="k-value">${k.value}</div>
      <div class="k-delta">전년 대비 ${sg(m.export_growth)} · 회사 수출 비중 자료 없음</div>${chart(k.series, xl, "usd", { labels: true })}</div>`;
  }
  return "";
}

/* 자료가 없는 칸: 다른 지표로 바꾸지 않고 자리를 지킨다 (6칸 고정) */
function emptyCard(icon, label, note) {
  return `<div class="kpi"><div class="k-label"><i class="ti ${icon}" aria-hidden="true"></i>${label}</div>
    <div class="k-value muted">–</div><div class="k-delta muted">${note}</div></div>`;
}

/* 핵심 지표 8칸 고정: 매출·증가율, 영업이익·이익률, 부문별 매출, 비용 구조 / 직원·급여, 재무상태, 인당 매출·판관비, 수출·시장 대비 */
function kpiGrid(d) {
  const by = Object.fromEntries((d.kpis || []).map((k) => [k.key, k]));
  const has = (k) => k && (k.series || []).some((v) => v !== null && v !== undefined);
  // 매출원가·판관비를 따로 공시하지 않는 회사(영업비용 방식)는 영업이익률로 '영업비용 = 매출 − 영업이익'을 쓴다
  const opex = !(has(by.gross_margin) && has(by.sga_ratio)) && has(by.operating_margin);
  const om = by.operating_margin;
  const opexRatio = opex ? { ...om, series: om.series.map((v) => v == null ? null : 1 - v) } : null;
  const zeros = opex ? { ...om, series: om.series.map((v) => v == null ? null : 0) } : null;
  const sgaLike = opex ? opexRatio : by.sga_ratio;
  const headOk = has(by.revenue_per_employee) && has(sgaLike);
  return KPI_GROUPS.map(([a, b, nm]) => a === "cost"
      ? ((opex ? costCard(om, zeros, null, true) : costCard(by.gross_margin, by.sga_ratio)) || emptyCard("ti-chart-area", "비용 구조", "매출원가·판관비 자료가 없습니다"))
    : a === "export" ? (exportCard(d.export_vs, d.market_data) || emptyCard("ti-ship", "수출 · 시장 대비", "업종 수출 자료가 없습니다 (서비스·금융 등)"))
    : a === "segments"
      ? (segmentCard(d.biz, d.year) || emptyCard("ti-chart-pie", "부문·제품별 매출", d.biz && d.biz.seg_hidden ? "부문별 매출 표에서 주력 부문을 확실히 읽지 못해 숨겼습니다. 공시 원문을 확인하세요" : "사업보고서에 부문별 매출 표가 없습니다"))
    : a === "balance" ? (balanceCard(by) || emptyCard("ti-building-bank", "재무상태 · 부채비율", "재무상태표 자료가 없습니다"))
    : a === "perhead" ? (headOk ? perHeadCard(by.revenue_per_employee, sgaLike, null, opex) : "")
        || emptyCard("ti-user-dollar", "인당 매출 · 판관비", "직원 수 자료가 없습니다")
    : by[a] ? kpiCombo(by[a], b && by[b], nm) : "").join("");
}

function kpiCard(k) {
  let delta = "", cls = "";
  if (k.key === "revenue_growth") {
    delta = `전년 ${k.prev}`;  // 증가율의 증감(%p)은 오히려 헷갈려서 전년 값을 그대로 보여 준다
  } else if (k.delta !== null && k.delta !== undefined) {
    const up = k.delta >= 0;
    cls = up === k.up_good ? "good" : "bad";
    delta = `전년 대비 ${up ? "+" : ""}${(k.delta * 100).toFixed(1)}%`;
  } else if (k.delta_pp !== null && k.delta_pp !== undefined) {
    const up = k.delta_pp >= 0;
    cls = up === k.up_good ? "good" : "bad";
    delta = `전년 대비 ${up ? "+" : ""}${k.delta_pp.toFixed(1)}%p`;
  } else {
    delta = "전년 비교 불가";
  }
  const xl = k.years.map((yr) => `'${String(yr).slice(2)}`);
  const fl = k.flag ? `<span class="dqf dqf-${k.flag.level}" title="${esc(k.flag.note)}"><i class="ti ${k.flag.level === "fixed" ? "ti-adjustments" : "ti-alert-triangle"}" aria-hidden="true"></i>${DQ_LABEL[k.flag.level]}</span>` : "";
  return `<div class="kpi"><div class="k-label"><i class="ti ${KPI_ICON[k.key] || "ti-point"}" aria-hidden="true"></i>${k.label}${fl}</div><div class="k-value">${k.value}${k.alt ? ` <span class="k-alt">${k.alt}</span>` : ""}</div>
    <div class="k-delta ${cls}">${delta}</div>${chart(k.series, xl, k.kind || KPI_KIND[k.key] || "won", { labels: true })}</div>`;
}

const DQ_LABEL = { fixed: "보정됨", invalid: "제외", review: "확인 필요" };
const DQ_METRIC = { avg_salary: "평균 급여", revenue_growth: "매출 증가율", operating_margin: "영업이익률", debt_ratio: "부채비율", employees: "직원 수" };

function dqNote(d) {
  if (!d.dq || !d.dq.length) return "";
  return `<div class="dqbox"><b><i class="ti ti-shield-search" aria-hidden="true"></i>데이터 확인</b><ul>${d.dq.map((f) => `<li><span class="dqf dqf-${f.level}">${DQ_LABEL[f.level]}</span> ${esc(f.note)}</li>`).join("")}</ul>
    <p class="muted small">공시 원본에도 입력 오류가 있습니다. 단위 착오가 분명한 값은 보정하고, 상식 범위 밖 값은 비교·순위에서 뺐으며, 사실일 수 있는 급변은 '확인 필요'로 남겼습니다.</p></div>`;
}


function auditCard(a, dart) {
  if (!a) return `<div class="section">
    <h2 class="h2i"><i class="ti ti-file-certificate" aria-hidden="true"></i>회계 신호</h2>
    <p><b>감사의견 자료가 없습니다.</b> 문제가 없다는 뜻이 아닙니다. 금융감독원 자료에 이 회사의 감사의견이 비어 있어 확인하지 못했으니 ${dart ? `<a href="${esc(dart)}" target="_blank" rel="noopener">사업보고서 원문</a>` : "사업보고서 원문"}의 '감사인의 감사의견'을 직접 보세요.</p></div>`;
  const known = /적정|한정|거절/.test(a.opinion || "");
  const lv = { high: "bad", mid: "warn", low: "info" };
  return `<div class="section">
    <h2 class="h2i"><i class="ti ti-file-certificate" aria-hidden="true"></i>회계 신호 <span class="h-note">감사보고서·정기공시 기준</span></h2>
    ${a.flags.length ? `<ul class="aflags">${a.flags.map(([l, t]) => `<li class="af-${lv[l] || "info"}"><i class="ti ${l === "high" ? "ti-alert-octagon" : l === "mid" ? "ti-alert-triangle" : "ti-info-circle"}" aria-hidden="true"></i>${esc(t)}</li>`).join("")}</ul>`
      : known ? `<p class="aok"><i class="ti ti-circle-check" aria-hidden="true"></i>감사의견 적정, 계속기업·감사인 변경${a.corrections == null ? "" : "·정정"} 관련 신호 없음</p>` : `<p><b>감사의견을 확인하지 못했습니다.</b> 문제가 없다는 뜻이 아니니 사업보고서 원문을 보세요.</p>`}
    <dl class="adl">
      <div><dt>감사인</dt><dd>${esc(a.auditor || "–")}${a.auditor_changed ? ` <span class="muted small">(전기 ${esc(a.prev_auditor)})</span>` : ""}</dd></div>
      <div><dt>감사의견</dt><dd>${esc(a.opinion || "–")}${a.opinions && a.opinions.length > 1 ? ` <span class="muted small">(최근 ${a.opinions.length}년: ${a.opinions.map(esc).join(" · ")})</span>` : ""}</dd></div>
      <div><dt>정기보고서 정정</dt><dd>${a.corrections == null ? "자료 없음" : `최근 1년 ${a.corrections}건`}</dd></div>
      ${a.emphasis ? `<div><dt>강조사항</dt><dd>${esc(a.emphasis)}</dd></div>` : ""}
    </dl>
    ${a.kam && a.kam.length ? `<div class="sub">핵심감사사항 (감사인이 중점적으로 본 항목)</div><ol class="needs">${a.kam.map((k) => `<li>${esc(k)}</li>`).join("")}</ol>` : ""}
    <p class="muted small">핵심감사사항은 감사인이 특히 주의 깊게 본 회계 영역으로, 문제가 있다는 뜻은 아닙니다. 사업·재무 분석에서 같은 영역의 숫자를 한 번 더 확인하는 데 씁니다.</p>
  </div>`;
}

function overseasBlock(o) {
  if (!o) return "";
  const head = `해외법인 <b>${o.n}곳</b>` + (o.n_known ? ` · 손익 공시 ${o.n_known}곳 중 적자 <b class="${o.loss_share > 50 ? "bad-t" : ""}">${o.n_loss}곳 (${o.loss_share}%)</b>` : "")
    + ` · 순손익 합계 <b class="${o.net_negative ? "bad-t" : "good-t"}">${o.net_income}</b> · 자산 합계 <b>${o.assets}</b>`;
  const ctry = o.countries.map(([k, v]) => `${esc(k)} ${v}`).join(" · ");
  return `<div class="section">
    <h2 class="h2i" data-tab="해외법인"><i class="ti ti-world" aria-hidden="true"></i>해외 법인</h2>
    <p class="section-desc">${head}</p>
    <p class="muted small" style="margin-top:-8px">국가(이름으로 추정): ${ctry}</p>
    <div class="two">
      <div class="card"><h3>자산 상위 해외법인</h3>
        <table class="t"><thead><tr><th>법인</th><th class="num">지분</th><th class="num">자산</th><th class="num">순손익</th></tr></thead><tbody>
        ${o.top.map((t) => `<tr><td>${esc(t.name)}<div class="muted small">${esc(t.country)}</div></td><td class="num">${t.share || "–"}</td><td class="num">${t.assets}</td><td class="num ${t.loss ? "bad-t" : ""}">${t.ni}</td></tr>`).join("")}
        </tbody></table></div>
      <div class="card"><h3>해외 사업 점검</h3>
        <table class="t"><tbody>${o.checks.map((c) => `
          <tr><td style="width:84px"><span class="st ${STATUS[c.status] || "ask"}">${c.status}</span></td><td>${esc(c.question)}<div class="muted small">${esc(c.detail)}</div></td></tr>`).join("")}
        </tbody></table></div>
    </div>
    <p class="muted small">출처: 사업보고서 '타법인 출자 현황' (경영참여 목적 또는 지분 20% 이상). 법인별 재무는 각 법인의 최근 사업연도 기준이며, 순손익은 법인 전체 금액입니다.</p>
  </div>`;
}

/* 고용 기간 단위: 월별 국민연금 데이터를 분기·반기·연으로 묶는다 */
const EMP_UNITS = {
  m: { label: "월", len: 1, rows: 12, key: (y, m) => `${y}-${String(m).padStart(2, "0")}`, name: (y, m) => `${y}.${String(m).padStart(2, "0")}` },
  q: { label: "분기", len: 3, rows: 8, key: (y, m) => `${y}Q${Math.ceil(m / 3)}`, name: (y, m) => `${y} ${Math.ceil(m / 3)}분기` },
  h: { label: "반기", len: 6, rows: 6, key: (y, m) => `${y}H${m <= 6 ? 1 : 2}`, name: (y, m) => `${y} ${m <= 6 ? "상" : "하"}반기` },
  y: { label: "연", len: 12, rows: 6, key: (y) => `${y}`, name: (y) => `${y}년` },
};

function empPeriods(h, unit) {
  const u = EMP_UNITS[unit], out = [], byYm = new Map(h.ym.map((ym, i) => [ym, i]));
  h.ym.forEach((ym, i) => {
    const y = +ym.slice(0, 4), m = +ym.slice(5, 7), k = u.key(y, m);
    let p = out[out.length - 1];
    if (!p || p.key !== k) { p = { key: k, name: u.name(y, m), months: 0, sum_s: 0, n: 0, l: 0 }; out.push(p); }
    p.months += 1; p.sum_s += h.s[i]; p.n += h.n[i]; p.l += h.l[i]; p.end = h.s[i]; p.endYm = ym;
  });
  out.forEach((p, i) => {
    p.partial = p.months < u.len;
    const avg = p.sum_s / p.months;
    p.newRate = avg ? p.n / avg : null; p.lostRate = avg ? p.l / avg : null;
    p.chg = i > 0 && out[i - 1].end ? p.end / out[i - 1].end - 1 : null;
    const y = +p.endYm.slice(0, 4), ago = byYm.get(`${y - 1}${p.endYm.slice(4)}`);
    p.yoy = ago != null && h.s[ago] ? p.end / h.s[ago] - 1 : null;
  });
  // 맨 앞의 덜 찬 기간(예: 2020년 12월만 있는 4분기)은 빼고, 맨 뒤의 진행 중인 기간은 표시만 한다
  if (out.length > 1 && out[0].partial) out.shift();
  return out;
}

function empView(h, unit) {
  const ps = empPeriods(h, unit), u = EMP_UNITS[unit];
  const pct = (v) => v == null ? "–" : `${(v * 100).toFixed(1)}%`;
  const sg = (v) => v == null ? "–" : Math.abs(v) < 0.0005 ? "0.0%" : `<span class="${v > 0 ? "good-t" : "bad-t"}">${v > 0 ? "+" : ""}${(v * 100).toFixed(1)}%</span>`;
  const first = (p) => unit === "m" ? p.endYm.endsWith("-01") : unit === "q" ? p.key.endsWith("Q1") : unit === "h" ? p.key.endsWith("H1") : true;
  const ticks = ps.map((p, i) => [i, p]).filter(([, p]) => first(p)).map(([i, p]) => [i, p.endYm.slice(0, 4)]);
  const rows = ps.slice(-u.rows).reverse();
  const lastMonth = (p) => `${+p.endYm.slice(5, 7)}월까지`;
  return `${chart(ps.map((p) => p.end), [], "people", { width: 1000, height: 150, ticks })}
    <div class="tscroll"><table class="t emp-t"><thead><tr><th>기간</th><th class="num">기말 가입자</th><th class="num">직전 ${u.label} 대비</th><th class="num">1년 전 대비</th>
      <th class="num">입사율 근사</th><th class="num">퇴사율 근사</th></tr></thead><tbody>
      ${rows.map((p) => `<tr><td>${p.name}${p.partial ? ` <span class="muted small">(${lastMonth(p)})</span>` : ""}</td><td class="num">${p.end.toLocaleString()}명</td>
        <td class="num">${sg(p.chg)}</td><td class="num">${sg(p.yoy)}</td><td class="num">${pct(p.newRate)}</td><td class="num">${pct(p.lostRate)}</td></tr>`).join("")}
    </tbody></table></div>
    <p class="muted small" style="margin:6px 0 0">입사율·퇴사율 근사 = 기간 중 취득·상실 합계 ÷ 기간 평균 가입자 (${u.label} 단위라 연간 값보다 작습니다). 계절 영향을 피하려면 '1년 전 대비'를 보세요.</p>`;
}

function bindEmp(root, n) {
  const box = root.querySelector(".emp-period");
  if (!box || !n || !n.hist) return;
  const draw = (unit) => {
    box.querySelectorAll(".seg button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.unit === unit)));
    box.querySelector(".emp-view").innerHTML = empView(n.hist, unit);
  };
  box.querySelector(".seg").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) draw(b.dataset.unit); });
  draw(box.dataset.unit);
}

/* 고용: 국민연금 하나의 출처에서 '인원 추이(월)'와 '입사·퇴사(연)' 두 질문을 한 섹션으로 */
function employmentSection(n, w) {
  if (!n && !w) return "";
  if (n && n.partial) return `<div class="section">
    <h2 class="h2i" data-tab="고용"><i class="ti ti-users" aria-hidden="true"></i>고용</h2>
    <p class="section-desc"><b>국민연금 자료로는 이 회사의 고용 흐름을 알 수 없습니다.</b> 이름이 맞는 사업장의 가입자가 사업보고서 직원 수의 ${n.cover}%라서, ${n.cover < 100 ? "일부 사업장만 잡힌" : "일용직이나 다른 사업장이 섞인"} 것으로 보입니다. 인원 증감과 퇴사율은 보여 주지 않고 순위에서도 뺐습니다.</p>
    <p class="muted small">참고: 맞춰진 사업장 가입자 ${n.subscribers} (${n.ym}). 회사 전체 직원 수는 개요의 '직원 수'(사업보고서)를 보세요.</p>
  </div>`;
  const pct = (v) => v == null ? "–" : `${(v * 100).toFixed(1)}%`;
  const sgn = (v, unit = "%") => v == null ? "–" : `<b class="${v > 0 ? "good-t" : v < 0 ? "bad-t" : ""}">${v > 0 ? "+" : ""}${v}${unit}</b>`;
  // 한 줄 결론: 인원 방향 + 퇴사율 수준
  const dir = n && n.chg_12m != null ? (n.chg_12m >= 10 ? "1년 새 크게 늘었고" : n.chg_12m > 1 ? "1년 새 늘었고" : n.chg_12m <= -10 ? "1년 새 크게 줄었고" : n.chg_12m < -1 ? "1년 새 줄었고" : "1년 동안 거의 그대로이고") : "";
  const churn = w && w.lost != null && w.lost_med != null ? (w.lost > 1.3 * w.lost_med ? "퇴사율은 비교 기업보다 높습니다" : w.lost < 0.77 * w.lost_med ? "퇴사율은 비교 기업보다 낮습니다" : "퇴사율은 비교 기업과 비슷합니다") : "";
  const lead = dir || churn ? `인원은 ${dir || "추이를 알 수 없고"}${dir ? "," : ""} ${churn || "퇴사율은 비교할 데이터가 없습니다"}.` : "";
  const ticks = n ? (n.series_ym || []).map((ym, i) => [i, ym]).filter(([, ym]) => ym.endsWith("-01")).map(([i, ym]) => [i, ym.slice(0, 4)]) : [];
  const trend = n ? `<div class="emp-block">
      <div class="emp-h">인원 추이 <span class="muted">월별 가입자 · ${n.ym} 기준</span></div>
      <div class="emp-stats">
        <div><span>가입자</span><b>${n.subscribers}</b></div>
        <div><span>6개월 변화</span>${sgn(n.chg_6m)}</div>
        <div><span>1년 변화</span>${sgn(n.chg_12m)}</div>
        <div><span>추정 월소득</span><b>${n.income}</b></div>
        ${n.vs_dart == null ? "" : `<div><span>사업보고서 직원 수 대비</span><b>${n.vs_dart}%</b></div>`}
      </div>
      ${n.hist && n.hist.ym.length >= 6 ? `<div class="emp-period" data-unit="q">
        <div class="seg" role="tablist" aria-label="기간 단위">${Object.entries(EMP_UNITS).map(([k, u]) => `<button type="button" role="tab" data-unit="${k}" aria-selected="${k === "q"}">${u.label}</button>`).join("")}</div>
        <div class="emp-view"></div>
      </div>` : (n.series && n.series.length >= 3 ? chart(n.series, [], "people", { width: 1000, height: 150, ticks }) : "")}
    </div>` : "";
  const flow = w ? `<div class="emp-block">
      <div class="emp-h">입사·퇴사 수준 <span class="muted">연간 퇴사율 근사를 비교 기업과 비교</span><span class="badge ${WF_BADGE[w.type] || "weak"}" style="margin-left:auto">${w.type}</span></div>
      <p style="margin:0 0 10px">${esc(w.text)} ${w.lost_med != null ? `<span class="muted">퇴사율 근사 ${pct(w.lost)} (비교 기업 중간값 ${pct(w.lost_med)}) · 입사율 근사 ${pct(w.new)} (중간값 ${pct(w.new_med)})</span>` : ""}</p>
      ${w.notes.length ? `<ul class="wf-notes">${w.notes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
      <div class="wf-valid" data-lost="${w.lost ?? ""}" data-lostmed="${w.lost_med ?? ""}"></div>
      ${w.questions.length ? `<div class="sub">확인할 질문</div><ol class="needs">${w.questions.map((q) => `<li>${esc(q)}</li>`).join("")}</ol>` : ""}
    </div>` : "";
  return `<div class="section">
    <h2 class="h2i" data-tab="고용"><i class="ti ti-users" aria-hidden="true"></i>고용</h2>
    <p class="section-desc">${lead ? `<b>${lead}</b> ` : ""}국민연금 가입 사업장 데이터(본사 기준)로 사업보고서보다 빠르게 봅니다.</p>
    ${trend}${flow}
    <p class="muted small">가입자는 직원 수와 다를 수 있고(60세 이상 등 제외), 소득은 상한(월 659만 원)이 적용된 고지금액이라 실제보다 낮을 수 있습니다. 상실에는 퇴사 외에 계열사 전출, 60세 도달, 납부 예외가 포함됩니다. 유형은 가설이며 원인을 단정하지 않습니다.</p>
  </div>`;
}

const WF_BADGE = { "회전형": "some", "이탈형": "weak-bad", "확장형": "strong", "정체형": "weak", "보통": "weak" };

function swList(items, kind) {
  if (!items.length) return `<p class="muted small">해당 없음</p>`;
  return `<ul class="sw">${items.map((d) => `
    <li><div class="sw-top"><span class="sw-name"><span class="dot ${kind}"></span>${d.label}</span><span class="sw-val">${d.value}</span></div>
    <div class="sw-sub">${d.plain} · 비교 기업 중간값 ${d.median} · ${d.total}곳 중 ${d.rank}위</div></li>`).join("")}</ul>`;
}

const STATUS = { "주의": "warn", "양호": "ok", "확인 필요": "ask", "데이터 부족": "ask" };


function consultTop(c) {
  if (!c) return "";
  return `<div class="cs">
    <div class="cs-pos"><span class="cs-tag">전략 방향</span><b>${esc(c.posture)}</b><p>${esc(c.why)}</p><p class="cs-move"><i class="ti ti-arrow-right" aria-hidden="true"></i>${esc(c.move)}</p></div>
    ${c.value.length ? `<div class="cs-val"><span class="cs-tag">과제에 걸린 금액</span>${c.value.map((v) => `<div><b>${v.amount}</b><span>${esc(v.kind)} · ${esc(v.text)}</span></div>`).join("")}</div>` : ""}
  </div>
`;
}


function profileCard(d) {
  const p = d.profile;
  if (!p) return "";
  const host = p.homepage && /[a-z0-9]\.[a-z]/i.test(p.homepage) ? p.homepage.replace(/^https?:\/\//, "").replace(/\/$/, "") : null;  // "-" 같은 빈 값은 숨김
  const facts = [
    p.ceo && ["ti-user", "대표", esc(p.ceo)],
    p.address && ["ti-map-pin", "본사", esc(p.address)],
    p.est_date && ["ti-calendar", "설립", p.est_date],
    host && ["ti-world-www", "홈페이지", `<a href="${esc(p.homepage)}" target="_blank" rel="noopener">${esc(host)}</a>`],
  ].filter(Boolean);
  const biz = p.business
    ? `<p class="pf-biz">${esc(p.business)}</p><p class="pf-src">출처: ${d.year} 사업보고서 'II. 사업의 내용 – 1. 사업의 개요'에서 옮김</p>`
    : (() => {
        const k = (key) => (d.kpis.find((x) => x.key === key) || {}).value;
        const rev = k("revenue"), emp = k("employees");
        const size = [rev && rev !== "–" ? `매출 ${rev}` : "", emp && emp !== "–" ? `직원 ${emp}` : ""].filter(Boolean).join(", ");
        return `<p class="pf-biz">${esc(d.industry)} 업종의 ${d.market} 상장사로${size ? `, ${d.year}년 ${size} 규모입니다` : "입니다"}.</p>
          <p class="pf-src">사업보고서의 '사업의 개요'에서 소개 문장을 찾지 못해 업종과 규모만 적었습니다.</p>`;
      })();
  return `<div class="pf">
    <div class="pf-main"><div class="pf-h"><i class="ti ti-building" aria-hidden="true"></i>회사 개요${p.name_eng ? ` <span class="muted">${esc(p.name_eng)}</span>` : ""}</div>${biz}</div>
    <dl class="pf-facts">${facts.map(([ic, k, v]) => `<div><dt><i class="ti ${ic}" aria-hidden="true"></i>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
  </div>`;
}

/* 조기 경보: 빨강(위험)·노랑(주의) 신호. 하나만으로 결론 내리지 않고, 겹칠수록 먼저 확인한다 */
function alertsBox(d) {
  const list = d.alerts;
  if (!list) return "";
  // 자료가 없어 보지 못한 항목을 '문제없음'에 넣지 않는다
  const seen = [["고용", d.nps && d.nps.chg_12m != null], ["채권·재고·현금흐름·부채", !(d.gap && d.gap.kind === "short")], ["분기 실적", d.quarter], ["감사의견", d.audit && /적정|한정|거절/.test(d.audit.opinion || "")], ["위험 순위", d.risk]];
  const yes = seen.filter(([, v]) => v).map(([k]) => k).join("·"), no = seen.filter(([, v]) => !v).map(([k]) => k).join("·");
  const miss = `${no ? `자료가 없어 확인하지 못한 항목: ${no}. ` : ""}${d.disc_asof ? `공시는 ${d.disc_asof}까지 반영했습니다. ` : ""}거래정지·관리종목 여부는 따로 확인하지 않으니 거래소 공시(KIND)를 보세요.`;
  if (!list.length) return `<div class="alerts ok"><i class="ti ti-circle-check" aria-hidden="true"></i><b>조기 경보</b><span class="muted">확인한 항목에는 눈에 띄는 변화가 없습니다 (${yes})${miss ? `. ${miss}` : ""}</span></div>`;
  const red = list.filter((a) => a.level === "red").length;
  return `<div class="alerts"><div class="alerts-h"><i class="ti ti-alert-octagon" aria-hidden="true"></i><b>조기 경보</b>
      <span class="muted">위험 ${red}건 · 주의 ${list.length - red}건 · 여러 개가 겹칠수록 먼저 확인</span></div>
    <ul>${list.map((a) => `<li class="al-${a.level}"><span class="al-dot"></span><b>${esc(a.title)}</b><span>${esc(a.detail)}</span></li>`).join("")}</ul>${miss ? `<p class="muted small" style="margin:8px 0 0">${miss}</p>` : ""}</div>`;
}

/* 시나리오 시뮬레이터: 매출·원가율·판관비율·인원을 바꾸면 영업이익·이익률·인당 실적이 어떻게 바뀌는지 바로 계산한다.
   영업이익 = 매출 × (1 − 원가율) − 판관비 + 기타 영업손익. '판관비는 고정비'를 켜면 판관비 금액이 그대로라 매출이 변하면 비율이 바뀐다 */
const SIM_SLIDERS = [
  ["s-rev", "매출", -30, 30, 1, "%"], ["s-cogs", "원가율", -5, 5, 0.5, "%p"],
  ["s-sga", "판관비율", -5, 5, 0.5, "%p"], ["s-emp", "인원", -20, 20, 1, "%"],
];
const SIM_PRESETS = [
  ["불황", "매출 −10%", { "s-rev": -10 }], ["원가 상승", "원가율 +2%p", { "s-cogs": 2 }],
  ["성장", "매출 +20% · 인원 +10%", { "s-rev": 20, "s-emp": 10 }], ["효율화", "판관비율 −1%p · 인원 −5%", { "s-sga": -1, "s-emp": -5 }],
];
function simSection(d) {
  const by = Object.fromEntries((d.kpis || []).map((k) => [k.key, k]));
  const last = (k) => { const v = by[k] && by[k].series ? by[k].series[by[k].series.length - 1] : null; return v == null || isNaN(v) ? null : v; };
  const R = last("revenue"), E = last("employees"), OP = last("operating_income");
  let gm = last("gross_margin"), sr = last("sga_ratio");
  // 영업비용 방식 공시(원가·판관비 구분 없음): 영업비용 전체를 '원가' 자리에 두고 판관비는 0
  const opex = (gm == null || sr == null) && OP != null && R;
  if (opex) { gm = OP / R; sr = 0; }
  if (!R || gm == null || sr == null) return "";
  // 실제 영업이익과 맞추기 위해 차이(경상연구개발비·기타영업손익 등)를 고정 금액으로 둔다
  const other = OP != null ? OP - R * (gm - sr) : 0;
  const base = JSON.stringify({ R, cogs: 1 - gm, sr, E, other, opex: !!opex });
  const sl = ([id, label, min, max, step, unit]) => `<label class="sim-in">
      <span class="sim-top"><span>${label}</span><b data-for="${id}">0${unit}</b></span>
      <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="0" data-unit="${unit}">
      <span class="sim-scale"><i>${min}${unit}</i><i>0</i><i>+${max}${unit}</i></span></label>`;
  // 필요한 사람만 열어 보도록 기본은 접어 둔다
  return `<details class="section sim" data-base='${base}'>
    <summary class="sim-sum"><i class="ti ti-adjustments-horizontal" aria-hidden="true"></i><span><b>시나리오 시뮬레이터</b>
      <span class="h-note">매출·원가율·판관비율·인원을 바꾸면 ${d.year}년 영업이익이 얼마나 달라지는지 계산</span></span>
      <span class="sim-open">열기 <i class="ti ti-chevron-down" aria-hidden="true"></i></span></summary>
    <div class="sim-presets"><span class="chips-label">예시</span>${SIM_PRESETS.map(([n, desc0], i) => { const desc = opex ? desc0.replace("원가율", "영업비용률").replace("판관비율 −1%p", "영업비용률 −1%p") : desc0; return `<button type="button" class="chip sim-p" data-p="${i}"><b>${opex ? n.replace("원가", "비용") : n}</b><span class="muted">${desc}</span></button>`; }).join("")}</div>
    <div class="sim-grid">
      <div class="sim-ctl">
        ${SIM_SLIDERS.filter((s) => (E || s[0] !== "s-emp") && !(opex && s[0] === "s-sga")).map((s) => opex && s[0] === "s-cogs" ? sl([s[0], "영업비용률", ...s.slice(2)]) : sl(s)).join("")}
        ${opex ? `<p class="muted small" style="margin:0">이 회사는 원가·판관비를 나누지 않고 '영업비용' 한 줄로 공시해서 영업비용률로 계산합니다.</p>` : `<label class="sim-chk"><input type="checkbox" id="s-fixed"> 판관비는 고정비로 보기 <span class="muted">(매출이 변해도 금액 유지)</span></label>`}
        <button type="button" class="btn sim-reset"><i class="ti ti-refresh" aria-hidden="true"></i> 처음으로</button>
      </div>
      <div class="sim-out"></div>
    </div>
  </details>`;
}

function bindSim(root) {
  const box = root.querySelector(".sim");
  if (!box) return;
  const b = JSON.parse(box.dataset.base);
  const val = (id) => { const el = box.querySelector("#" + id); return el ? +el.value : 0; };
  const won = (v) => { if (v == null || isNaN(v)) return "–"; const a = Math.abs(v); const t = (x) => x.toFixed(2).replace(/\.?0+$/, ""); return a >= 1e12 && a < 1e14 ? `${t(v / 1e12)}조원` : a >= 1e8 && a < 1e10 ? `${t(v / 1e8)}억원` : `${compact(v, "won")}원`; };
  const pc = (v) => v == null || isNaN(v) ? "–" : `${(v * 100).toFixed(1)}%`;
  const delta = (a, c, kind, good = true) => {
    if (a == null || c == null || isNaN(a) || isNaN(c)) return `<span class="sim-d">–</span>`;
    const d = kind === "pp" ? (c - a) * 100 : a !== 0 ? (c - a) / Math.abs(a) * 100 : 0;
    if (Math.abs(d) < 0.05) return `<span class="sim-d">변화 없음</span>`;
    const cls = (d > 0) === good ? "up" : "down";
    return `<span class="sim-d ${cls}">${d > 0 ? "▲" : "▼"} ${Math.abs(d).toFixed(1)}${kind === "pp" ? "%p" : "%"}</span>`;
  };
  const draw = () => {
    box.querySelectorAll("input[type=range]").forEach((el) => {
      const v = +el.value; box.querySelector(`[data-for="${el.id}"]`).textContent = `${v > 0 ? "+" : ""}${v}${el.dataset.unit}`;
      box.querySelector(`[data-for="${el.id}"]`).classList.toggle("on", v !== 0);
      const p = (v - +el.min) / (+el.max - +el.min) * 100, z = -+el.min / (+el.max - +el.min) * 100;
      el.style.setProperty("--a", `${Math.min(p, z)}%`); el.style.setProperty("--b", `${Math.max(p, z)}%`);
    });
    const R1 = b.R * (1 + val("s-rev") / 100);
    const cogs1 = b.cogs + val("s-cogs") / 100;
    const sga0 = b.R * b.sr;
    const fixedEl = box.querySelector("#s-fixed");
    const sga1 = fixedEl && fixedEl.checked ? sga0 * (1 + val("s-sga") / 100 / b.sr) : R1 * (b.sr + val("s-sga") / 100);
    const op0 = b.R * (1 - b.cogs - b.sr) + b.other, op1 = R1 * (1 - cogs1) - sga1 + b.other;
    const E1 = b.E ? b.E * (1 + val("s-emp") / 100) : null;
    const be0 = (sga0 - b.other) / (1 - b.cogs), be = (1 - cogs1) > 0 ? (sga1 - b.other) / (1 - cogs1) : null;  // 손익분기 매출 (판관비·기타 비용을 고정으로 볼 때)
    const card = (label, a, c, fmt, kind) => `<div class="sim-card"><div class="sim-l">${label}</div><div class="sim-v">${fmt(c)}</div>
      <div class="sim-was">현재 ${fmt(a)} ${delta(a, c, kind)}</div></div>`;
    const row = (label, a, c, fmt, kind, good) => `<tr><td>${label}</td><td class="num muted">${fmt(a)}</td><td class="num"><b>${fmt(c)}</b></td><td class="num">${delta(a, c, kind, good)}</td></tr>`;
    box.querySelector(".sim-out").innerHTML = `<div class="sim-cards">
        ${card("매출", b.R, R1, won, "pct")}${card("영업이익", op0, op1, won, "pct")}${card("영업이익률", op0 / b.R, op1 / R1, pc, "pp")}
      </div>
      <table class="t sim-t"><thead><tr><th></th><th class="num">현재</th><th class="num">시나리오</th><th class="num">변화</th></tr></thead><tbody>
        ${b.opex ? row("영업비용", b.R * b.cogs, R1 * cogs1, won, "pct", false) : row("판관비", sga0, sga1, won, "pct", false)}
        ${b.E ? row("인당 매출", b.R / b.E, R1 / E1, won, "pct", true) + row("인당 영업이익", op0 / b.E, op1 / E1, won, "pct", true) : ""}
        ${b.opex ? "" : row("손익분기 매출", be0, be, won, "pct", false)}
        ${Math.abs(b.other) >= b.R * 0.005 ? `<tr><td>기타 영업손익 <span class="muted small">고정</span></td><td class="num muted">${won(b.other)}</td><td class="num">${won(b.other)}</td><td></td></tr>` : ""}
      </tbody></table>
      <p class="muted small">${b.opex ? "영업이익 = 매출 × (1 − 영업비용률). 영업비용률은 매출이 변해도 그대로라고 보고, 슬라이더로 바꿉니다." : `영업이익 = 매출 × (1 − 원가율) − 판관비 + 기타 영업손익. 기타 영업손익(연구개발비 등 원가·판관비 밖의 비용)은 실제 영업이익에 맞춘 고정 금액입니다. 손익분기 매출은 판관비·기타 비용을 고정으로 볼 때 영업이익이 0이 되는 매출입니다.`}</p>`;
  };
  const reset = () => { box.querySelectorAll("input[type=range]").forEach((el) => { el.value = 0; }); const f = box.querySelector("#s-fixed"); if (f) f.checked = false; };
  box.addEventListener("input", draw);
  box.querySelector(".sim-reset").addEventListener("click", () => { reset(); box.querySelectorAll(".sim-p").forEach((x) => x.classList.remove("chip-on")); draw(); });
  box.querySelectorAll(".sim-p").forEach((btn) => btn.addEventListener("click", () => {
    reset(); const p = SIM_PRESETS[+btn.dataset.p][2];
    // 영업비용 방식 회사는 판관비 슬라이더가 없어 영업비용률(원가 자리)로 옮긴다
    Object.entries(p).forEach(([id, v]) => { const el = box.querySelector("#" + (b.opex && id === "s-sga" ? "s-cogs" : id)); if (el) el.value = v; });
    box.querySelectorAll(".sim-p").forEach((x) => x.classList.toggle("chip-on", x === btn)); draw();
  }));
  draw();
}

/* 과제 우선순위: 점수 = 효과×2 + 시급성 − 난이도 (각 1~3).
   시급성 = 가장 이른 실행 시점, 난이도 = 담당 조직 수·기간, 효과 = 과제 유형. 전략 과제 카드의 '우선 n순위' 태그에 쓴다 */
const PRIO_EFFECT = [[/적자|점유율|수익성|저수익|원가|감소 대응/, 3], [/성장|확대|견인|수주|가동/, 2]];
function prioDefaults(t) {
  const whens = t.actions.map((a) => a.when || "");
  const urg = whens.some((w) => w.startsWith("0~")) ? 3 : whens.some((w) => w.startsWith("6~")) ? 2 : 1;
  const owners = (t.owner || "").split(/[·,]/).filter((x) => x.trim()).length;
  const long = whens.some((w) => w.startsWith("18~"));
  const diff = Math.min(3, Math.max(1, owners + (long ? 1 : 0)));
  // 효과: 과제가 걸린 매출 비중이 있으면 그것으로 (40% 이상 3, 15% 이상 2, 그 밖 1). 적자 부문은 비중이 작아도 2.
  // 비중이 없는 과제는 제목 키워드로 (점유율·원가 3, 성장·수주 2). '소규모 … 점검'은 1
  const shares = [...(t.why || "").matchAll(/(?:비중|매출의) (\d+)%/g)].map((m) => +m[1]);
  let eff;
  if (/소규모|효율 점검/.test(t.title)) eff = 1;
  else if (shares.length) {
    const sum = shares.reduce((x, y) => x + y, 0);
    eff = Math.max(sum >= 40 ? 3 : sum >= 15 ? 2 : 1, /적자/.test(t.title) ? 2 : 1);
  } else eff = (PRIO_EFFECT.find(([re]) => re.test(t.title + t.why)) || [null, 1])[1];
  return { eff, diff, urg };
}

/* 가치사슬 후보: 원가 절감 공급사 후보 · 추가 영업 고객군 후보 (업종 연결 추정, 실제 거래 확인 필요) */
function chainSection(c) {
  if (!c || (!c.suppliers.length && !c.customers.length)) return "";
  const tbl = (rows, cols) => rows.length ? `<div class="tscroll"><table class="t"><thead><tr><th>회사</th><th>주요 제품</th><th class="num">매출</th>${cols.map(([h]) => `<th class="num">${h}</th>`).join("")}</tr></thead><tbody>
    ${rows.map((r) => `<tr><td><a href="#/c/${r.stock}">${esc(r.name)}</a></td><td class="muted small">${esc(r.products || r.industry)}</td><td class="num">${fmtWon(r.revenue)}</td>${cols.map(([, f]) => `<td class="num">${f(r)}</td>`).join("")}</tr>`).join("")}
    </tbody></table></div>` : `<p class="muted small">조건에 맞는 상장사가 없습니다.</p>`;
  const pct = (v, sign) => v == null ? "–" : fmtPct(v, 1, sign);
  // 공시 숫자가 아니라 업종표·주요 제품 글귀로 짐작한 칸이라 접어 두고 '추정' 표시를 단다 (확실한 숫자와 같은 무게로 보이지 않게)
  const names = [...c.suppliers, ...c.customers].slice(0, 4).map((r) => r.name).join(", ");
  return `<details class="section est">
    <summary><h2 class="h2i"><i class="ti ti-arrows-left-right" aria-hidden="true"></i>연결 후보 <span class="est-b">추정</span> <span class="h-note">${esc(names)} 등 · 펼쳐 보기</span></h2></summary>
    <p class="muted small" style="margin:4px 0 12px">${esc(c.basis)} 기준으로 짐작한 후보입니다. 실제 거래 관계를 확인한 목록이 아니며, 공급·고객 관계는 공시로 확인되지 않습니다.</p>
    <div class="grid2">
      <div><div class="sub"><i class="ti ti-truck-delivery" aria-hidden="true"></i> 원가 절감 · 대체 공급사 후보 <span class="muted small">흑자, 부채비율 200% 이하, 규모 순</span></div>
        ${tbl(c.suppliers, [["영업이익률", (r) => pct(r.margin)], ["부채비율", (r) => pct(r.debt)]])}</div>
      <div><div class="sub"><i class="ti ti-target-arrow" aria-hidden="true"></i> 추가 영업 · 고객군 후보 <span class="muted small">${c.kind === "hire" ? "직원이 많고 고용이 늘고 있는 곳 (채용 수요)" : "매출이 늘고 있는 곳, 규모·성장 순"}</span></div>
        ${c.kind === "hire"
          ? tbl(c.customers, [["직원 수", (r) => `${(r.employees || 0).toLocaleString()}명`], ["고용 증가", (r) => `<span class="good-t">${pct(r.hire_growth, true)}</span>`]])
          : tbl(c.customers, [["매출 증가율", (r) => `<span class="good-t">${pct(r.growth, true)}</span>`], ["설비투자/매출", (r) => pct(r.capex_ratio)]])}</div>
    </div>
  </details>`;
}

/* 핵심 발견: 이 회사에만 해당하는 숫자 가운데 가장 이례적인 3가지 (planning.findings) */
const FIND_ICON = { 시장: "ti-ship", 사업: "ti-chart-pie", 수익성: "ti-coin", 생산: "ti-building-factory-2", 수주: "ti-clipboard-list",
  "최근 실적": "ti-calendar-stats", 인력: "ti-users", 제품: "ti-package", 성장: "ti-trending-up",
  비용: "ti-receipt", 건전성: "ti-shield-half", "이익 구성": "ti-chart-pie", 생산성: "ti-user-dollar",
  "이자 마진": "ti-percentage", 조달: "ti-building-bank", "위험 선호": "ti-chart-candle", "보험 본업": "ti-umbrella" };
/* 업종 내 위치: '상위 89%'는 읽기 어렵다 → 50을 넘으면 '하위 11%' */
const topPct = (t) => t == null ? "–" : t > 50 ? `하위 ${Math.max(1, 100 - t)}%` : `상위 ${t}%`;
/* 한눈에: 처음 10초 안에 읽을 3줄. 국면(전략 방향) · 가장 이례적인 숫자 · 먼저 물을 것. 숫자는 핵심 발견 1번과 같은 것 */
function glanceCard(d) {
  const c = d.consult || {}, f = (d.findings || [])[0];
  if (!c.posture && !f) return "";
  const w = d.warn;
  const ask = c.ask || (c.questions || [])[0];
  const row = (k, v) => v ? `<div class="gl-r"><span class="gl-k">${k}</span><div>${v}</div></div>` : "";
  return `<div class="card glance${w ? (w.stop ? " gl-stop" : " gl-warn") : ""}" aria-label="한눈에">
    ${row(`<i class="ti ti-alert-octagon" aria-hidden="true"></i> ${w && w.stop ? "위험" : "주의"}`, w ? w.items.map((x) => `<b>${esc(x.title)}</b> — ${esc(x.text)}`).join("<br>") + ` <a href="#" data-go="risk">자세히</a>` : "")}
    ${row(`<i class="ti ti-info-circle" aria-hidden="true"></i> 읽기 전에`, d.gap ? `<b>${esc(d.gap.title)}</b> — ${esc(d.gap.text)}.` : "")}
    ${row("국면", c.posture ? `<b>${esc(c.posture)}</b>${c.move ? ` — ${esc(c.move)}` : ""}` : "")}
    ${row("눈에 띄는 숫자", f ? `<b>${esc(f.head)}</b> — ${esc((f.so || "").split(" — ")[0])}` : "")}
    ${row("먼저 물을 것", ask ? esc(ask) : "")}
  </div>`;
}
function findingsBox(fs, skip = 0) {
  fs = (fs || []).slice(skip);
  if (!fs.length) return "";
  return `<div class="section finds"><h2 class="h2i"><i class="ti ti-bulb" aria-hidden="true"></i>${skip ? "다른 발견" : "핵심 발견"} <span class="h-note">이 회사 숫자 중 ${skip ? "그다음으로 " : "가장 "}눈에 띄는 ${fs.length}가지</span></h2>
    <ol class="find-l">${fs.map((f) => `<li><i class="ti ${FIND_ICON[f.kind] || "ti-point"}" aria-hidden="true"></i><div><b>${esc(f.head)}</b><p>${esc(f.so)}</p></div><span class="find-k">${esc(f.kind)}</span></li>`).join("")}</ol></div>`;
}

function planSection(p) {
  if (!p) return "";
  if (p.none) return `<div class="section plan"><h2 class="h2i"><i class="ti ti-map-2" aria-hidden="true"></i>앞으로 3년 과제</h2><p class="muted">같은 업권 중간값보다 뒤처진 지표가 없어 과제를 세우지 않았습니다.</p></div>`;
  if (!p.themes.length) return `<div class="section plan"><h2 class="h2i"><i class="ti ti-map-2" aria-hidden="true"></i>앞으로 3년 과제</h2><p class="muted">연간 숫자와 올해 숫자를 이어서 볼 수 없어 과제를 세우지 않았습니다. 다음 사업보고서가 나오면 다시 만듭니다.</p></div>`;
  const roles = p.segment_level && p.segments.length ? `<div class="chips2" style="margin-bottom:14px">${p.segments.map((l) => `<span class="pchip"><span class="role r-${(l.role || "").replace(/\s/g, "")}">${l.role}</span> <b>${esc(l.name)}</b> ${fmtPct(l.share)}${l.growth != null ? ` · ${fmtPct(l.growth, 1, true)}` : ""}</span>`).join("")}</div>` : "";
  // 같은 점수는 같은 순위
  // 우선순위 점수 높은 순으로 보여 주고 번호를 다시 매긴다 (같은 점수는 원래 순서)
  // ranked: 이미 중요한 순서로 정해진 계획 (refine.py) → 순서를 바꾸지 않는다. 리포트·오늘의 리포트와 같은 1순위가 보여야 한다
  const ordered = p.themes.map((t) => { const d = prioDefaults(t); return { t, s: p.ranked ? 0 : d.eff * 2 + d.urg - d.diff }; })
    .map((x, k) => ({ ...x, k })).sort((a, b) => b.s - a.s || a.k - b.k);
  const sorted = ordered.map((x) => x.t), sc = ordered.map((x) => x.s);
  const rk = (i) => 1 + sc.filter((v) => v > sc[i]).length;
  const goal = (t) => t.goal && t.title.includes("→") ? `<p class="muted small">목표 기준: ${esc(t.goal.basis)}</p>` : t.goal ? `<p class="goal"><span>${esc(t.goal.label)}</span> ${esc(t.goal.now)} <i class="ti ti-arrow-right" aria-label="목표"></i> <b>${esc(t.goal.target)}</b> <span class="muted small">기준: ${esc(t.goal.basis)}</span></p>` : "";
  const tag = (i) => p.ranked || sorted.length < 2 ? "" : `<span class="prio-tag${rk(i) === 1 ? " on" : ""}" title="효과×2 + 시급성 − 난이도 = ${sc[i]}점">우선 ${rk(i)}순위</span>`;
  const tlMap = {};
  sorted.forEach((t, i) => t.actions.forEach((x, j) => { (tlMap[x.when] = tlMap[x.when] || []).push(`${i + 1}-${j + 1}. ${x.act}`); }));
  const whenOrder = [...Object.keys(p.timeline || {}), ...Object.keys(tlMap)].filter((w, k, arr) => arr.indexOf(w) === k);
  const themes = sorted.map((t, i) => `<div class="theme">
      <div class="theme-h"><span class="theme-n">${i + 1}</span><div><b>${esc(t.title)}</b>${tag(i)}<p>${esc(t.why)}</p>${goal(t)}</div><span class="muted small theme-o">${esc(t.owner)}</span></div>
      <table class="t theme-t"><tbody>${t.actions.map((x, j) => `<tr><td class="muted" style="width:40px">${i + 1}-${j + 1}</td><td>${esc(x.act)}</td><td class="muted small">${esc(x.kpi)}</td><td class="num" style="white-space:nowrap">${x.when}</td></tr>`).join("")}</tbody></table>
    </div>`).join("");
  const tl = whenOrder.filter((w) => (tlMap[w] || []).length).map((w) => `<li><b>${w}</b><span>${tlMap[w].map(esc).join(" / ")}</span></li>`).join("");
  return `<div class="section plan">
    <h2 class="h2i"><i class="ti ti-map-2" aria-hidden="true"></i>앞으로 3년, 과제 ${p.themes.length}가지 <span class="h-note">참고용 · 중요한 순서</span></h2>
    <p class="muted small" style="margin:-4px 0 10px">공개 자료만 보고 밖에서 세운 가설입니다. 회사의 실제 계획이 아니며, 담당과 시점은 일반적인 예시입니다.</p>
    ${themes}
    ${tl ? `<details class="assume"><summary>시점별로 보기</summary><ol class="p100" style="margin-top:8px">${tl}</ol></details>` : ""}
    <p class="muted small" style="margin-top:8px">매출 숫자는 예측하지 않습니다. 과거 데이터로 시험해 보니 가장 나은 방법도 크게 빗나갔습니다 (<a href="#/validation">검증</a>).</p>
  </div>`;
}

function marketLine(m) {
  if (!m || !m.export_last) return "";
  const usd = (v) => v >= 1e8 ? `${Math.round(v / 1e8).toLocaleString()}억 달러` : `${Math.round(v / 1e6).toLocaleString()}백만 달러`;
  const sg = (v) => v == null ? "" : `<b class="${v > 0 ? "good-t" : v < 0 ? "bad-t" : ""}">${v > 0 ? "+" : ""}${(v * 100).toFixed(1)}%</b>`;
  return `<p class="mkt"><i class="ti ti-ship" aria-hidden="true"></i><span><b>수출 시장</b> (관세청, ${m.label && m.label !== "업종 관련 품목" ? `${esc(m.label)} HS ${String(m.hs_codes || "").replace(/,/g, "·")}` : "업종 관련 품목"}) · ${m.last_year}년 ${usd(m.export_last)}, 전년 대비 ${sg(m.export_growth)}${m.export_cagr3 != null ? ` · 3년 연평균 ${sg(m.export_cagr3)}` : ""}${m.ytd_growth != null ? ` · ${m.ytd_year}년 1~${m.ytd_month}월 누적 ${sg(m.ytd_growth)}` : ""}</span></p>`;
}

function bizSection(b, m) {
  if (!b || (!(b.segments || []).length && !(b.products || []).length && !(b.utilization || []).length)) {
    return m && m.export_last ? `<div class="section"><h2 class="h2i" data-tab="사업 구성"><i class="ti ti-chart-pie" aria-hidden="true"></i>시장</h2>${marketLine(m)}</div>` : "";
  }
  const per = (b.periods || []).map((p) => p.replace(/금\s*액\s*/, "").trim());
  const g = (v) => v == null ? "–" : `<span class="${v > 0.005 ? "good-t" : v < -0.005 ? "bad-t" : ""}">${v > 0 ? "+" : ""}${(v * 100).toFixed(1)}%</span>`;
  const ex = b.export_share && b.export_share[0] != null
    ? `수출 비중 <b>${fmtPct(b.export_share[0])}</b>${b.export_share.length > 2 && b.export_share[2] != null ? ` (${per[2] || "2년 전"} ${fmtPct(b.export_share[2])})` : ""}` : "";
  const bl = b.backlog ? `수주잔고 <b>${fmtWon(b.backlog)}</b>${b.backlog_years ? ` · 최근 매출의 <b>${b.backlog_years.toFixed(1)}년치</b>` : ""}` : "";
  const warn = b.basis === "불일치" ? `<p class="muted small"><i class="ti ti-alert-circle" aria-hidden="true"></i> 원문 표의 매출 합계가 재무제표와 15% 넘게 달라 참고용으로만 보세요.</p>`
    : b.basis === "근사" ? `<p class="muted small"><i class="ti ti-info-circle" aria-hidden="true"></i> 원문 표의 매출 합계가 재무제표와 5~15% 다릅니다 (부문 간 거래를 빼기 전 금액 등).</p>` : "";
  const gross = b.gross === "over" ? `<p class="muted small"><i class="ti ti-info-circle" aria-hidden="true"></i> 부문 간 내부거래를 빼기 전 금액이라 비중을 더하면 100%를 넘습니다.</p>`
    : b.gross === "sum" ? `<p class="muted small"><i class="ti ti-info-circle" aria-hidden="true"></i> 부문 간 내부거래가 커서, 회사 매출이 아니라 부문 매출을 모두 더한 금액을 100%로 보고 비중을 계산했습니다.</p>` : "";
  const seg = b.segments.length ? `<div class="tscroll"><table class="t"><thead><tr><th>${b.segments.length > 1 ? "부문·품목" : "구분"}</th>${per.slice(0, 3).reverse().map((p) => `<th class="num">${esc(p)}</th>`).join("")}<th class="num">비중</th><th class="num">전년 대비</th></tr></thead><tbody>
    ${b.segments.map((s) => `<tr><td>${esc(s.name)}</td>${s.values.slice(0, 3).reverse().map((v) => `<td class="num">${fmtWon(v)}</td>`).join("")}<td class="num">${fmtPct(s.share)}</td><td class="num">${g(s.growth)}</td></tr>`).join("")}
    </tbody></table></div>` : "";
  const prods = b.products.length ? `<div class="sub">주요 제품 (매출 상위)</div><div class="chips2">${b.products.map((p) => `<span class="pchip"><b>${esc(p.name)}</b>${p.share == null ? "" : ` ${fmtPct(p.share)}`}${p.growth != null ? ` · ${g(p.growth)}` : ""}</span>`).join("")}</div>` : "";
  const util = b.utilization.length ? `<div class="sub">가동률</div><div class="chips2">${b.utilization.map((u) => `<span class="pchip ${u.rate >= 0.95 ? "hot" : u.rate < 0.7 ? "cold" : ""}"><b>${esc(u.name.split(" · ").slice(0, 2).join(" · "))}</b> ${fmtPct(u.rate)}${u.rate >= 0.95 ? " · 병목" : u.rate < 0.7 ? " · 여유" : ""}</span>`).join("")}</div>${b.utilization.some((u) => u.rate > 1) ? `<p class="muted small" style="margin:6px 0 0">100%가 넘는 값은 오류가 아닙니다. 회사가 정한 생산능력(예: 하루 8시간, 1교대)보다 더 많이 돌렸다는 뜻이라 회사끼리 바로 비교하기는 어렵습니다.</p>` : ""}` : "";
  const reg = b.regions.length ? `<div class="sub">지역별 매출</div><div class="chips2">${b.regions.map((r) => `<span class="pchip"><b>${esc(r.name)}</b> ${fmtPct(r.share)}${r.growth != null ? ` · ${g(r.growth)}` : ""}</span>`).join("")}</div>` : "";
  return `<div class="section">
    <h2 class="h2i" data-tab="사업 구성"><i class="ti ti-chart-pie" aria-hidden="true"></i>사업 구성</h2>
    <p class="section-desc">사업보고서 'II. 사업의 내용'에서 뽑은 숫자${(b.basis === "연결" || b.basis === "별도") ? ` (${b.basis} 기준${b.segments.length && !b.seg_part ? ", 재무제표 매출과 검산 일치" : ""})` : ""}${b.seg_hidden ? ". 부문별 표는 주력 부문을 확실히 읽지 못해 숨겼습니다" : b.seg_part === "일부" ? ". 부문 표에 일부 부문이 빠져 있어 비중을 더해도 100%가 안 됩니다" : b.seg_part === "초과" ? ". 부문끼리 사고판 금액이 들어 있어 비중을 더하면 100%를 넘습니다" : ""}. ${[ex, bl].filter(Boolean).join(" · ")}</p>
    ${marketLine(m)}${warn}${seg}${gross}${prods}${reg}${util}
  </div>`;
}

/* 부문별 수익성: 재무제표 주석의 영업부문 공시. 가로 = 매출 성장률, 세로 = 이익률, 원 크기 = 매출.
   점선은 부문 합계의 성장률·이익률(가중 평균) — 네 칸으로 '성장·고수익' 등 위치를 나눈다 */
function profitSection(p) {
  if (!p || !p.segments || p.segments.length < 2) return "";
  const segs = p.segments.filter((s) => s.revenue > 0);
  const pts = segs.filter((s) => s.growth != null && s.margin != null);
  const g = (v) => v == null ? "–" : `<span class="${v > 0.005 ? "good-t" : v < -0.005 ? "bad-t" : ""}">${v > 0 ? "+" : ""}${(v * 100).toFixed(1)}%</span>`;
  const mlabel = p.metric === "매출총이익" ? "매출총이익률" : "영업이익률";
  let plot = "";
  if (pts.length >= 2) {
    const W = 640, H = 280, L = 48, R = 16, T = 16, B = 34;
    const gx = pts.map((s) => s.growth).concat([p.avg_growth ?? 0, 0]), my = pts.map((s) => s.margin).concat([p.avg_margin ?? 0, 0]);
    const pad = (lo, hi) => { const d = (hi - lo) || 0.1; return [lo - d * 0.18, hi + d * 0.18]; };
    const [x0, x1] = pad(Math.min(...gx), Math.max(...gx)), [y0, y1] = pad(Math.min(...my), Math.max(...my));
    const x = (v) => L + (v - x0) / (x1 - x0) * (W - L - R), y = (v) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
    const rmax = Math.max(...pts.map((s) => s.revenue));
    const pc = (v) => `${(v * 100).toFixed(0)}%`;
    const avgX = p.avg_growth != null ? `<line x1="${x(p.avg_growth)}" x2="${x(p.avg_growth)}" y1="${T}" y2="${H - B}" class="q-avg"/>` : "";
    const avgY = p.avg_margin != null ? `<line x1="${L}" x2="${W - R}" y1="${y(p.avg_margin)}" y2="${y(p.avg_margin)}" class="q-avg"/>` : "";
    const zero = y0 < 0 && y1 > 0 ? `<line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" class="c-zero"/>` : "";
    const corner = [["성장·고수익", W - R - 4, T + 12, "end"], ["정체·고수익", L + 4, T + 12, "start"],
      ["성장·저수익", W - R - 4, H - B - 6, "end"], ["정체·저수익", L + 4, H - B - 6, "start"]]
      .map(([t, cx, cy, an]) => `<text x="${cx}" y="${cy}" class="q-corner" text-anchor="${an}">${t}</text>`).join("");
    // 이름표 자리: 원 위·아래·오른쪽·왼쪽 중 다른 이름표·원·모서리 글자와 겹치지 않는 첫 자리 (큰 부문부터)
    const tw = (t) => [...String(t)].reduce((w, ch) => w + (/[가-힣]/.test(ch) ? 12.5 : 7), 0);
    const geo = pts.map((s) => ({ s, cx: x(s.growth), cy: y(s.margin), r: 6 + 18 * Math.sqrt(s.revenue / rmax) }));
    const boxes = [[L, T, L + 80, T + 16], [W - R - 80, T, W - R, T + 16], [L, H - B - 18, L + 80, H - B], [W - R - 80, H - B - 18, W - R, H - B]];
    const hit = (b) => boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])
      || geo.some((g) => { const nx = Math.max(b[0], Math.min(g.cx, b[2])), ny = Math.max(b[1], Math.min(g.cy, b[3])); return (nx - g.cx) ** 2 + (ny - g.cy) ** 2 < (g.r - 2) ** 2; })
      || b[0] < L || b[2] > W - R || b[1] < T || b[3] > H - B;
    const place = {};
    geo.slice().sort((a, b) => b.r - a.r).forEach((g) => {
      const w = tw(g.s.name), h = 14;
      const cand = [[g.cx - w / 2, g.cy - g.r - 4 - h], [g.cx - w / 2, g.cy + g.r + 4], [g.cx + g.r + 5, g.cy - h / 2], [g.cx - g.r - 5 - w, g.cy - h / 2],
        [g.cx - w / 2, g.cy - g.r - 18 - h], [g.cx - w / 2, g.cy + g.r + 18]];
      const pick = cand.map(([bx, by]) => [bx, by, bx + w, by + h]).find((b) => !hit(b)) || [g.cx - w / 2, g.cy - g.r - 4 - h, g.cx + w / 2, g.cy - g.r - 4];
      boxes.push(pick);
      place[g.s.name] = pick;
    });
    const dots = geo.map(({ s, cx, cy, r }) => {
      const cls = s.op < 0 ? "q-dot loss" : s.quad === "성장·고수익" ? "q-dot star" : "q-dot";
      return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" class="${cls}"><title>${esc(s.name)}: 성장 ${pc(s.growth)}, ${mlabel} ${(s.margin * 100).toFixed(1)}%</title></circle>`;
    }).join("") + geo.map(({ s }) => { const b = place[s.name];
      return `<text x="${b[0].toFixed(1)}" y="${(b[3] - 3).toFixed(1)}" class="q-name">${esc(s.name)}</text>`; }).join("");
    plot = `<svg class="qplot" viewBox="0 0 ${W} ${H}" role="img" aria-label="부문별 성장률과 이익률">
      <rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" class="q-bg"/>${zero}${avgX}${avgY}${corner}${dots}
      <text x="${(L + W - R) / 2}" y="${H - 6}" class="c-x" text-anchor="middle">매출 성장률 (전년 대비) →</text>
      <text x="12" y="${(T + H - B) / 2}" class="c-x" text-anchor="middle" transform="rotate(-90 12 ${(T + H - B) / 2})">${mlabel} →</text>
    </svg>`;
  }
  const note = p.reliable ? `부문 이익 합계가 회사 영업이익과 맞습니다 (${(p.op_ratio * 100).toFixed(0)}%).`
    : p.metric === "매출총이익" ? "이 회사는 부문별 영업이익 대신 매출총이익을 공시해, 이익률은 매출총이익률입니다."
    : `부문 이익 합계가 회사 영업이익의 ${p.op_ratio != null ? (p.op_ratio * 100).toFixed(0) + "%" : "–"}로, 부문 이익의 정의가 달라 참고용으로만 보세요.`;
  return `<div class="section">
    <h2 class="h2i" data-tab="부문 수익성"><i class="ti ti-chart-dots-3" aria-hidden="true"></i>부문별 수익성 <span class="h-note">성장 × 이익률</span></h2>
    <p class="section-desc">재무제표 주석의 영업부문 공시에서 읽은 부문별 매출과 ${p.metric}. 점선은 부문 합계의 평균 성장률(${p.avg_growth != null ? fmtPct(p.avg_growth, 1, true) : "–"})과 평균 이익률(${p.avg_margin != null ? fmtPct(p.avg_margin) : "–"})입니다. ${note}</p>
    ${plot}
    <div class="tscroll"><table class="t"><thead><tr><th>부문</th><th class="num">매출</th><th class="num">비중</th><th class="num">매출 성장</th><th class="num">${p.metric}</th><th class="num">${mlabel}</th><th class="hide-m">위치</th></tr></thead><tbody>
      ${segs.map((s) => `<tr><td>${esc(s.name)}</td><td class="num">${fmtWon(s.revenue)}</td><td class="num">${fmtPct(s.share)}</td><td class="num">${g(s.growth)}</td>
        <td class="num ${s.op < 0 ? "bad-t" : ""}">${s.op == null ? "–" : fmtWon(s.op)}</td><td class="num">${s.margin == null ? "–" : `${(s.margin * 100).toFixed(1)}%`}</td><td class="hide-m muted">${esc(s.quad || "–")}</td></tr>`).join("")}
    </tbody></table></div>
  </div>`;
}

/* 분기 보고서 이름 → 실제 누적 기간 ('2026년 3분기' 는 1~9월 누적이라 연간 매출과 바로 비교하면 안 된다) */
function qPeriod(label) {
  const m = String(label || "").match(/(\d{4})년\s*(1분기|반기|3분기)/);
  return m ? `${m[1]}년 1~${{ "1분기": 3, "반기": 6, "3분기": 9 }[m[2]]}월` : String(label || "");
}

function quarterSection(q) {
  if (!q) return "";
  const pp = (a, b) => a == null || b == null ? "" : `${(a - b) * 100 >= 0 ? "+" : ""}${((a - b) * 100).toFixed(1)}%p`;
  const cls = (v) => v == null ? "" : v > 0 ? "good-t" : v < 0 ? "bad-t" : "";
  const flag = q.turn_loss ? `<span class="badge weak-bad">적자 전환</span>` : q.turn_profit ? `<span class="badge strong">흑자 전환</span>` : "";
  return `<div class="qtr" data-tab="최근 실적">
    <div class="qtr-h"><i class="ti ti-calendar-stats" aria-hidden="true"></i><b>최근 실적</b><span class="muted">${qPeriod(q.label)} 누적 (${q.label} 보고서, 연간 아님) · 전년 같은 기간 대비 · ${q.fs}</span>${flag}
      ${q.dart ? `<a class="muted qtr-link" href="${q.dart}" target="_blank" rel="noopener">원문 <i class="ti ti-external-link" aria-hidden="true"></i></a>` : ""}</div>
    <div class="qtr-grid">
      <div><span>매출 (${qPeriod(q.label).replace(/^\d{4}년\s*/, "")})</span><b>${q.revenue}</b><em class="${cls(q.growth)}">${q.growth == null ? `전년 ${q.revenue_prev}` : fmtPct(q.growth, 1, true)}</em></div>
      <div><span>영업이익</span><b class="${q.op && q.op.startsWith("-") ? "bad-t" : ""}">${q.op}</b><em class="${cls(q.op_chg)}">${q.op_chg == null ? `전년 ${q.op_prev}` : fmtPct(q.op_chg, 1, true)}</em></div>
      <div><span>영업이익률</span><b>${fmtPct(q.margin)}</b><em class="${cls(q.margin != null && q.margin_prev != null ? q.margin - q.margin_prev : null)}">${pp(q.margin, q.margin_prev) || "–"}</em></div>
      <div><span>최근 12개월 매출 (연간 비교용)</span><b>${q.ttm_revenue}</b><em>영업이익 ${q.ttm_op}</em></div>
    </div>
  </div>`;
}

const PANELS = [["overview", "개요"], ["biz", "사업·경쟁"], ["people", "고용·인력"], ["risk", "공시·리스크"], ["plan", "기획·전략(참고)"]];

/* 기업 페이지 탭: 한 번에 한 패널만 보여 준다. 선택은 주소(#/c/코드?t=탭)에 남겨 새로고침·공유해도 유지 */
function bindPanels(root, code) {
  const want = hashQuery().t;
  const keys = PANELS.map(([k]) => k);
  const show = (k, push) => {
    root.querySelectorAll(".panel").forEach((p) => { p.hidden = p.dataset.panel !== k; });
    root.querySelectorAll(".ptabs a").forEach((a) => a.classList.toggle("on", a.dataset.panel === k));
    if (push) history.replaceState(null, "", `#/c/${code}${k === "overview" ? "" : `?t=${k}`}`);
  };
  // 패널 안의 바로가기 (예: 개요의 '비교 기업 중 순위' → 사업·경쟁 탭의 강점과 약점)
  root.addEventListener("click", (e) => {
    const g = e.target.closest("[data-go]"); if (!g) return; e.preventDefault();
    show(g.dataset.go, true);
    const el = g.dataset.target && document.getElementById(g.dataset.target);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  root.querySelector(".ptabs").addEventListener("click", (e) => {
    const a = e.target.closest("a"); if (!a) return; e.preventDefault();
    show(a.dataset.panel, true);
    const top = root.querySelector(".ptabs").getBoundingClientRect().top + window.scrollY - (parseInt(getComputedStyle(document.documentElement).getPropertyValue("--top-h")) || 60);
    if (window.scrollY > top) window.scrollTo({ top });
  });
  show(keys.includes(want) ? want : "overview", false);
}

/* 금융사(은행·보험·증권 등) 대시보드: 부채비율 대신 ROE·비용효율·건전성과 업권별 전문 지표를 같은 업권끼리 비교한다 */
const FIN_DEF = {
  은행: "순이자마진(근사) = 순이자이익 ÷ 평균 대출채권 · 신용손실비용률 = 충당금 전입액 ÷ 평균 대출채권 · 예대율 = 대출채권 ÷ 예수부채 (기업은행처럼 채권으로 조달하는 은행은 100%를 넘습니다).",
  금융지주: "순이자마진(근사) = 순이자이익 ÷ 평균 대출채권 (대출이 총자산의 30% 미만인 지주는 계산하지 않음) · 신용손실비용률 = 충당금 전입액 ÷ 평균 대출채권.",
  "카드·캐피탈": "순이자마진(근사) = 순이자이익 ÷ 평균 상각후원가 금융자산(카드·할부·대출채권) · 조달 금리 = 이자비용 ÷ 평균 사채·차입금 · 신용손실비용률 = 충당금 전입액 ÷ 평균 상각후원가 자산.",
  증권: "수수료 이익 비중 = 순수수료 ÷ (순수수료 + 순이자) · 자기매매 자산 비중 = 당기손익-공정가치 금융자산 ÷ 총자산 · 레버리지 = 총자산 ÷ 자본.",
  보험: "보험비용률 = 보험서비스비용 ÷ 보험수익 (IFRS17, 낮을수록 본업 마진이 두터움) · 보험손익 비중 = 보험손익 ÷ (보험손익 + 투자손익) · 운용이익률 = 투자손익 ÷ 평균 총자산.",
  벤처캐피탈: "영업수익 대비 순이익 = 순이익 ÷ 영업수익 (관리보수 + 투자 회수 이익). 회수 시점에 따라 해마다 크게 바뀝니다.",
};
function finCompany(d, code) {
  const cmpRows = (d.compare || []).map((c) => `<tr><td>${esc(c.label)}</td><td class="num"><b>${c.me}</b></td><td class="num">${c.med}</td>
    <td class="num">${c.better == null ? "–" : c.better ? `<span style="color:var(--good);font-weight:600">앞섬</span>` : `<span style="color:var(--bad);font-weight:600">뒤처짐</span>`}</td></tr>`).join("");
  app.innerHTML = `
    <div class="co-head">
      <div><nav class="crumb" aria-label="위치"><a href="#/">홈</a><i class="ti ti-chevron-right" aria-hidden="true"></i><span>${esc(d.industry)}</span></nav>
        <h1>${esc(d.name)} <span class="mk">${d.market}</span></h1>
        <div class="co-meta"><span>${d.stock}</span><span>${d.year} 사업보고서 · ${d.fs}재무제표</span></div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${starBtn(d.stock, true)}
        ${shareBtn(d)}
        ${xlsBtn("엑셀")}
        ${d.dart ? `<a class="btn" href="${d.dart}" target="_blank" rel="noopener"><i class="ti ti-external-link" aria-hidden="true"></i>공시 원문</a>` : ""}
      </div>
    </div>
    <div class="card fin-note"><i class="ti ti-building-bank" aria-hidden="true"></i><div><b>금융사 · ${esc(d.fin_kind)}</b>
      <p>${esc(d.kind_note)} 금융사는 예금·보험금처럼 고객 돈이 부채로 잡혀 부채비율로 판단하지 않고, 같은 업권 ${d.peer_n}곳과 수익성·비용·건전성을 비교합니다. 금융사는 연간 실적만 다루며, 분기 실적과 감사의견은 아직 제공하지 않습니다.</p></div></div>
    ${d.profile && d.profile.business ? `<div class="section"><h2 class="h2i"><i class="ti ti-building" aria-hidden="true"></i>회사 소개</h2><p class="pf-biz">${esc(d.profile.business)}</p><p class="pf-src">출처: ${d.year} 사업보고서 'II. 사업의 내용 – 1. 사업의 개요'에서 옮김</p></div>` : ""}
    ${findingsBox(d.findings)}
    <h2 class="h2i"><i class="ti ti-chart-dots" aria-hidden="true"></i>핵심 지표 <span class="h-note">${d.year} 사업보고서 · 연도별 추이</span></h2>
    <div class="kpis k8">${(d.kpis || []).map(kpiCard).join("")}</div>
    <details class="assume"><summary>지표 정의</summary><p class="muted small" style="margin-top:6px">${d.fs}재무제표 기준. ROE = 지배주주 순이익 ÷ 평균 지배주주 자본 · 비용효율(CIR) = 일반관리비 ÷ 충당금 적립 전 영업이익(낮을수록 효율적) · ${FIN_DEF[d.fin_kind] || ""} 직원 수·평균 급여는 본사 기준입니다.</p></details>
    ${cmpRows ? `<div class="section"><h2 class="h2i"><i class="ti ti-scale" aria-hidden="true"></i>${esc(d.fin_kind)} 업권 비교 <span class="h-note">같은 업권 ${d.peer_n}곳의 중간값과 비교</span></h2>
      <div class="tscroll"><table class="t"><thead><tr><th>지표</th><th class="num">${esc(d.name)}</th><th class="num">업권 중간값</th><th class="num">판단</th></tr></thead><tbody>${cmpRows}</tbody></table></div></div>` : ""}
    <div class="section">
      <h2 class="h2i"><i class="ti ti-building-community" aria-hidden="true"></i>같은 업권 회사 <span class="h-note">총자산 순 (최대 12곳)</span></h2>
      <div class="tscroll"><table class="t">
        <thead><tr><th>기업</th><th class="num">총자산</th><th class="num">순이익</th><th class="num">ROE</th><th class="num hide-m">비용효율</th></tr></thead>
        <tbody>${(d.peers || []).map((p) => `<tr class="${p.me ? "me" : ""}"><td>${p.me ? esc(p.name) : `<a href="#/c/${p.stock}">${esc(p.name)}</a>`}</td>
          <td class="num">${p.assets}</td><td class="num">${p.ni}</td><td class="num">${p.roe}</td><td class="num hide-m">${p.cir}</td></tr>`).join("")}</tbody>
      </table></div>
    </div>
    ${planSection(d.plan)}
    ${newsSection(d)}
    <p class="muted small">금융사 3년 과제는 같은 업권 중간값과 벌어진 지표에서 고릅니다. 공시 재무제표로 계산한 근사치라 회사가 직접 밝히는 수치(예: 공시 NIM)와 다를 수 있습니다.</p>`;
  bindXls(app, () => companySheets(d));
  bindStars(app);
}

/* 주소가 틀렸거나 분석 대상에서 빠진 종목: 빈 화면 대신 갈 곳을 준다 */
function noCompany(code) {
  document.title = "기업을 찾을 수 없음 · Underdog";
  app.innerHTML = `<div class="empty"><h1 style="font-size:20px;margin:0 0 8px">'${esc(code || "")}' 종목을 찾을 수 없습니다</h1>
    <p>종목코드가 틀렸거나, 상장 폐지·스팩처럼 분석 대상이 아닌 회사일 수 있습니다. 위 검색창에서 회사명으로 찾아보세요.</p>
    <p style="margin-top:14px"><a class="btn" href="#/">홈으로</a> <a class="btn" href="#/screen">조건검색</a></p></div>`;
}

async function company(code) {
  let d;
  try { d = await load(`data/c/${code}.json`); }
  catch { return noCompany(code); }
  document.title = `${d.name} · Underdog`;
  if (d.kind === "fin") return finCompany(d, code);
  app.innerHTML = `
    <div class="co-head">
      <div><nav class="crumb" aria-label="위치"><a href="#/">홈</a><i class="ti ti-chevron-right" aria-hidden="true"></i><a href="#/screen?ind=${encodeURIComponent(d.industry)}">${esc(d.industry)}</a></nav>
        <h1>${esc(d.name)} <span class="mk">${d.market}</span></h1>
        <div class="co-meta"><span>${d.stock}</span><span>${d.year} 사업보고서 · ${d.fs}재무제표</span></div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${starBtn(d.stock, true)}
        ${shareBtn(d)}
        ${xlsBtn("엑셀")}
        <a class="btn" href="#/compare?c=${d.stock}"><i class="ti ti-arrows-diff" aria-hidden="true"></i>비교</a>
        ${d.dart ? `<a class="btn" href="${d.dart}" target="_blank" rel="noopener"><i class="ti ti-external-link" aria-hidden="true"></i>공시 원문</a>` : ""}
        ${(() => { const cs = CASES.find((x) => x[2] === d.stock); return cs ? `<a class="btn" href="#/cases/${cs[0]}"><i class="ti ti-notebook" aria-hidden="true"></i>분석 보기</a>` : ""; })()}
        <a class="btn primary" href="#/c/${d.stock}/report"><i class="ti ti-file-text" aria-hidden="true"></i>전체 리포트</a>
      </div>
    </div>
    ${glanceCard(d)}
    <nav class="subnav ptabs" aria-label="기업 페이지 메뉴"><div class="subnav-in">${PANELS.map(([k, label]) => `<a href="#" data-panel="${k}">${label}</a>`).join("")}</div></nav>

    <section class="panel" data-panel="overview">
      ${findingsBox(d.findings, glanceCard(d) && d.findings && d.findings.length ? 1 : 0)}
      ${alertsBox(d)}
      ${quarterSection(d.quarter)}
      ${profileCard(d)}
      <h2 class="h2i"><i class="ti ti-chart-dots" aria-hidden="true"></i>핵심 지표 <span class="h-note">${d.year} 사업보고서 · 5년 추이</span></h2>
      <div class="kpis k8">${kpiGrid(d)}</div>
      ${d.fx ? `<p class="muted small"><i class="ti ti-currency-dollar" aria-hidden="true"></i> ${esc(d.fx)}</p>` : ""}
      ${dqNote(d)}
      <p class="muted small">${d.fs}재무제표 기준${d.fs === "연결" ? " (자회사 포함, 사업 구성·기획·전략과 같은 기준). '별도'는 본사 단독 실적" : ""}. 직원 수·평균 급여는 국내 본사 기준(사업보고서 직원 현황)입니다.</p>
    </section>

    <section class="panel" data-panel="plan">
      ${consultTop(d.consult)}
      ${planSection(d.plan)}
      ${simSection(d)}
      ${chainSection(d.chain)}
    </section>

    <section class="panel" data-panel="biz">
      ${bizSection(d.biz, d.market_data) || `<p class="muted" style="margin:8px 0 24px">사업보고서 원문의 부문·제품 표는 원문 수집이 끝나면 표시됩니다.</p>`}
      ${profitSection(d.biz && d.biz.profit)}
      ${overseasHighlight(d.overseas_hl && { ...d.overseas_hl, name: d.name })}
      ${newsSection(d)}
      <div class="section">
        <h2 class="h2i" id="sec-sw"><i class="ti ti-scale" aria-hidden="true"></i>강점과 약점 <span class="h-note">비교 기업 ${d.peer_n}곳 · 매출 ${d.peer_range}</span></h2>
        <div class="two">
          <div class="card"><h3 class="h2i"><i class="ti ti-thumb-up" aria-hidden="true" style="color:var(--good)"></i>강점</h3>${swList(d.strengths, "good")}</div>
          <div class="card"><h3 class="h2i"><i class="ti ti-alert-triangle" aria-hidden="true" style="color:var(--bad)"></i>약점</h3>${swList(d.weaknesses, "bad")}</div>
        </div>
      </div>
      <div class="section">
        <h2 class="h2i"><i class="ti ti-building-community" aria-hidden="true"></i>비교 기업 <span class="h-note">가장 가까운 8곳</span></h2>
        <p class="muted small" style="margin:-4px 0 8px">한국거래소 주요 제품으로 묶은 사업 유형(예: 웹툰·웹소설)이 같은 회사를 먼저, 그다음 같은 중분류 안에서 업종 코드가 더 많이 같고 매출 규모가 비슷한 회사 순으로 ${d.peer_n}곳을 골랐습니다${d.peer_basis ? ` (${esc(d.peer_basis)})` : ""}. 업종 코드가 한 단계 덜 같으면 매출이 1.5~2배 더 차이 나는 것과 비슷하게 멀다고 봅니다.</p>
        <div id="peer-pick"></div>
        <div class="tscroll" id="peer-auto"><table class="t">
          <thead><tr><th>기업</th><th class="hide-m">업종 일치</th><th class="num">매출</th><th class="num">매출 증가율</th><th class="num">영업이익률</th><th class="num hide-m">부채비율</th></tr></thead>
          <tbody>${[...d.peers].sort((a, b) => (b.me ? 1 : 0) - (a.me ? 1 : 0)).map((p) => `
            <tr class="${p.me ? "me" : ""}"><td>${p.me ? esc(p.name) : `<a href="#/c/${p.stock}">${esc(p.name)}</a>`}</td>
            <td class="hide-m muted">${p.me ? "–" : esc(p.match || "")}</td><td class="num">${p.revenue}</td><td class="num">${p.growth}</td><td class="num">${p.margin}</td><td class="num hide-m">${p.debt}</td></tr>`).join("")}
          </tbody>
        </table></div>
      </div>
    </section>

    <section class="panel" data-panel="people">
      ${employmentSection(d.nps, d.workforce) || `<p class="muted" style="margin:8px 0 24px">국민연금 고용 데이터와 매칭되지 않은 회사입니다.</p>`}
      ${interviewSection(d)}
    </section>

    <section class="panel" data-panel="risk">
      ${auditCard(d.audit, d.dart)}
      ${discSection(d)}
      ${overseasBlock(d.overseas)}
      ${timelineSection(d)}
    </section>`;
  app.querySelectorAll(".strat-head").forEach((h) => {
    const toggle = () => h.parentElement.classList.toggle("open");
    h.addEventListener("click", toggle);
    h.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } });
  });
  const first = app.querySelector(".strat");
  if (first) first.classList.add("open");
  bindStars(app);
  bindEmp(app, d.nps);
  bindPanels(app, code);
  bindXls(app, () => companySheets(d));
  bindPeers(d);
  bindSim(app);
  // 인력 신호의 과거 검증 결과 (검증 페이지 데이터에서)
  const wv = app.querySelector(".wf-valid");
  if (wv) load("data/validation.json").then((v) => {
    const sig = (name) => (v.signals || []).find((r) => r.outcome === "위험사건" && r.signal === name);
    const lost = +wv.dataset.lost, med = +wv.dataset.lostmed, out = [];
    const high = sig("퇴사율 높음"), surge = sig("고용 급증");
    if (high && lost > 1.3 * med) out.push(`<span class="vbadge"><i class="ti ti-shield-check" aria-hidden="true"></i>검증된 신호</span> 퇴사율이 업계 평균보다 높은 회사의 ${Math.round(high.rate_signal * 100)}%가 2년 안에 적자 전환·상장폐지 (나머지 ${Math.round(high.rate_other * 100)}%, ${high.lift.toFixed(1)}배). 중대형 회사에서 특히 뚜렷했습니다.`);
    if (surge && d.nps && d.nps.chg_12m != null && d.nps.chg_12m >= 10) out.push(`<span class="vbadge"><i class="ti ti-shield-check" aria-hidden="true"></i>검증된 신호</span> 1년 새 고용이 10% 넘게 늘어난 회사의 ${Math.round(surge.rate_signal * 100)}%가 2년 안에 적자 전환·상장폐지 (나머지 ${Math.round(surge.rate_other * 100)}%). 빠른 확장의 비용 부담을 확인할 필요가 있습니다.`);
    wv.innerHTML = out.map((x) => `<p class="small" style="margin:4px 0">${x}</p>`).join("");
  }).catch(() => {});
}

/* ---------------- 비교 기업 직접 고르기 ---------------- */
/* 자동으로 고른 회사에서 빼거나 다른 회사를 넣으면 중간값과 순위를 그 자리에서 다시 계산한다. 고른 목록은 이 브라우저에만 저장한다. */
const PEER_KEY = "underdog_peers";
const getPeers = () => { try { return JSON.parse(localStorage.getItem(PEER_KEY) || "{}"); } catch { return {}; } };
const PEER_COLS = [["rev", "매출", fmtWon, 1], ["g", "매출 증가율", fmtPct, 1], ["om", "영업이익률", fmtPct, 1], ["roe", "ROE", fmtPct, 1], ["dr", "부채비율", (v) => fmtPct(v, 0), -1],
  ["cv", "영업현금 전환율", (v) => v == null ? "–" : `${v.toFixed(2)}배`, 1], ["sal", "평균 급여", fmtWon, 1], ["ng", "1년 고용 변화", fmtPct, 1]];
const usable = (r, k) => r[k] != null && !(r.fl && r.fl[k] && r.fl[k] !== "fixed");  // '확인 필요'·'제외' 표시가 붙은 값은 중간값과 순위에 넣지 않는다
const median = (a) => { const s = a.filter((v) => v != null).sort((x, y) => x - y), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : null; };
/* 중간값은 비교 기업만으로, 순위는 이 회사까지 넣어 센다 (사이트의 다른 순위와 같은 방식). 매출은 순위를 매기지 않는다 */
function peerStats(me, peers) {
  return PEER_COLS.map(([k, label, f, dir]) => {
    const ps = peers.filter((r) => usable(r, k)), v = me[k];
    return { k, label, f, v, med: median(ps.map((r) => r[k])), rank: v == null || k === "rev" || !ps.length ? null : 1 + ps.filter((r) => (r[k] - v) * dir > 0).length, total: ps.length + 1 };
  });
}
async function bindPeers(d) {
  const box = document.getElementById("peer-pick");
  if (!box) return;
  let rows;
  try { rows = await load("data/screener.json"); } catch { return; }
  const by = Object.fromEntries(rows.map((r) => [r.c, r])), me = by[d.stock];
  const auto = d.peers.filter((p) => !p.me && by[p.stock]).map((p) => p.stock);
  if (!me || !box.isConnected) return;
  const read = () => { const s = getPeers()[d.stock]; return s ? s.filter((c) => by[c] && c !== d.stock) : null; };
  const write = (list) => { const all = getPeers(); if (list) all[d.stock] = list; else delete all[d.stock]; try { localStorage.setItem(PEER_KEY, JSON.stringify(all)); } catch { /* 저장이 막힌 브라우저 */ } draw(list); };
  const draw = (saved) => {
    const mine = saved || auto, on = !!saved, st = peerStats(me, mine.map((c) => by[c]));
    box.innerHTML = `<div class="cmp-add">${mine.map((c) => `<span class="chip chip-on">${esc(by[c].n)}<button type="button" class="chip-x" data-rm="${c}" aria-label="${esc(by[c].n)} 빼기"><i class="ti ti-x" aria-hidden="true"></i></button></span>`).join("")}
        ${mine.length < 20 ? `<div id="peer-add"></div>` : ""}${on ? `<button type="button" class="btn" id="peer-reset"><i class="ti ti-refresh" aria-hidden="true"></i>처음 목록으로</button>` : ""}</div>
      ${on ? (mine.length ? `<div class="tscroll"><table class="t">
        <thead><tr><th>내가 고른 ${mine.length}곳</th>${st.map((s) => `<th class="num">${s.label}</th>`).join("")}</tr></thead><tbody>
        <tr class="me"><td>${esc(me.n)}</td>${st.map((s) => `<td class="num">${s.f(s.v)}</td>`).join("")}</tr>
        <tr><td><b>중간값</b></td>${st.map((s) => `<td class="num"><b>${s.f(s.med)}</b></td>`).join("")}</tr>
        <tr><td class="muted">${esc(me.n)} 순위</td>${st.map((s) => `<td class="num">${s.rank ? `${s.total}곳 중 ${s.rank}위` : "–"}</td>`).join("")}</tr>
        ${mine.map((c) => `<tr><td><a href="#/c/${c}">${esc(by[c].n)}</a>${riskTag(by[c])}</td>${PEER_COLS.map(([k, , f]) => `<td class="num">${f(by[c][k])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
        <p class="muted small">이 표만 직접 고른 회사로 계산합니다. 위의 강점·약점과 리포트는 자동으로 고른 ${d.peer_n}곳 기준 그대로입니다. 고른 목록은 이 브라우저에만 저장됩니다.</p>` : `<div class="empty">비교할 회사를 넣어 주세요.</div>`)
        : `<p class="muted small" style="margin:0 0 8px">회사를 빼거나 넣으면 중간값과 순위를 바로 다시 계산합니다.</p>`}`;
    document.getElementById("peer-auto").hidden = on;
    const add = document.getElementById("peer-add"), reset = document.getElementById("peer-reset");
    if (add) mountPicker(add, (c) => { if (!mine.includes(c)) write([...mine, c]); }, (c) => by[c] && c !== d.stock);
    if (reset) reset.onclick = () => write(null);
    box.querySelectorAll("[data-rm]").forEach((b) => b.onclick = () => write(mine.filter((c) => c !== b.dataset.rm)));
  };
  draw(read());
}

/* ---------------- 엑셀 내려받기 ---------------- */

function xlsBtn(label = "엑셀 내려받기") { return `<button class="btn" type="button" data-xls><i class="ti ti-file-spreadsheet" aria-hidden="true"></i>${label}</button>`; }
function bindXls(root, make) {
  const b = root.querySelector("[data-xls]");
  if (!b) return;
  b.onclick = async () => {
    const was = b.innerHTML;
    b.disabled = true;
    try {
      if (!window.UnderdogXlsx) await new Promise((ok, no) => { document.head.append(Object.assign(document.createElement("script"), { src: "xlsx.js?v=1", onload: ok, onerror: no })); });
      const { file, sheets } = await make();
      await window.UnderdogXlsx.save(file, sheets);
      b.innerHTML = was;
    } catch { b.innerHTML = `<i class="ti ti-alert-triangle" aria-hidden="true"></i>다시 눌러 주세요`; }
    b.disabled = false;
  };
}
const eok = (v) => v == null ? null : v / 1e8, man = (v) => v == null ? null : v / 1e4;
/* 조건검색 한 줄 → 엑셀 한 줄. 제목에 단위를 적는다 */
const X_COLS = [
  ["종목코드", 10, "text", (r) => r.c], ["회사", 20, "text", (r) => r.n], ["시장", 10, "text", (r) => r.m], ["업종", 26, "text", (r) => r.i], ["재무제표", 9, "text", (r) => r.fs],
  ["매출 (억원)", 13, "dec", (r) => eok(r.rev)], ["매출 증가율", 12, "pct", (r) => r.g], ["영업이익률", 12, "pct", (r) => r.om], ["ROE", 10, "pct", (r) => r.roe], ["부채비율", 10, "pct", (r) => r.dr],
  ["영업현금 전환율 (배)", 18, "dec", (r) => r.cv], ["잉여현금흐름 (억원)", 18, "dec", (r) => eok(r.fcf)], ["올해 누적 매출 증가율", 19, "pct", (r) => r.qg], ["올해 누적 영업이익률", 19, "pct", (r) => r.qm],
  ["직원 수 (명)", 12, "int", (r) => r.emp], ["평균 급여 (만원)", 15, "int", (r) => man(r.sal)], ["1년 고용 변화", 13, "pct", (r) => r.ng], ["퇴사율 근사", 12, "pct", (r) => r.lr], ["인력 흐름 유형", 14, "text", (r) => r.wf],
  ["약점 수", 9, "int", (r) => r.wk], ["검증된 위험 신호 수", 18, "int", (r) => r.sig], ["해외법인 수", 11, "int", (r) => r.ov], ["해외법인 적자 비중", 17, "pct", (r) => r.ovl == null ? null : r.ovl / 100],
  ["감사의견", 11, "text", (r) => r.au || "정보 없음"], ["존속 위험", 10, "text", (r) => r.ws ? "있음" : ""],
  ["확인이 필요한 숫자", 24, "text", (r) => Object.entries(r.fl || {}).map(([k, l]) => `${(X_FL[k] || k)}: ${DQ_LABEL[l] || l}`).join(", ")],
];
const X_FL = { rev: "매출", g: "매출 증가율", om: "영업이익률", roe: "ROE", dr: "부채비율", cv: "영업현금 전환율", sal: "평균 급여", emp: "직원 수", eg: "직원 증감" };
const X_KEY = { "매출 (억원)": "rev", "매출 증가율": "g", "영업이익률": "om", "ROE": "roe", "부채비율": "dr", "영업현금 전환율 (배)": "cv", "평균 급여 (만원)": "sal" };
const xCols = (a) => a.map(([h, w, f]) => ({ h, w, f }));
async function aboutSheet(lines) {
  const m = await load("data/meta.json").catch(() => ({}));
  return { name: "안내", cols: [{ h: "항목", w: 18 }, { h: "내용", w: 100 }], rows: [...lines, ["출처", m.source || "금융감독원 OpenDART"], ["기준", `${m.year}년 사업보고서${m.quarter ? `, 올해 누적은 ${m.quarter}까지` : ""}`],
    ["데이터 갱신일", m.generated || ""], ["금액", "연결재무제표 기준 (연결이 없는 회사는 별도). 외화로 공시하는 회사는 그해 평균 환율로 원화로 바꾼 값"], ["직원·급여", "사업보고서의 국내 본사 기준. 고용 변화와 퇴사율은 국민연금 가입자 기준"],
    ["빈 칸", "공시에 없거나, 계산할 수 없거나, 믿기 어려워 뺀 값"], ["주의", "공시를 자동으로 읽은 값이라 원문과 다를 수 있습니다. 투자 권유가 아닙니다."], ["주소", siteRoot()]] };
}
async function screenSheets(list, state, preset) {
  const f = state.f, on = (v) => v !== "" && v != null && v !== false;
  const cond = [["업종", f.ind], ["시장", f.mkt], ["매출 (억원 이상)", f.rev || ""], ["영업이익률 (% 이상)", f.om], ["부채비율 (% 이하)", f.dr], ["평균 급여 (만원 이상)", f.sal || ""], ["직원 (명 이상)", f.emp || ""],
    ["1년 고용 변화 (% 이상)", f.ng], ["해외법인 (곳 이상)", f.ov || ""], ["올해 적자 전환", f.ql ? "예" : ""], ["감사의견", f.au && AUDIT_F[f.au][0]]].filter(([, v]) => on(v)).map(([k, v]) => `${k} ${v}`).join(", ") || "없음";
  const key = [...COLS, ...Object.values(EXTRA_COL)].find(([k]) => k === state.sort);
  return { file: `Underdog_${preset && !hashQuery().custom ? preset.label : "조건검색"}_${list.length}곳.xlsx`, sheets: [
    { name: "기업 목록", filter: true, cols: [{ h: "순위", w: 7, f: "int" }, ...xCols(X_COLS)], rows: list.map((r, i) => [i + 1, ...X_COLS.map((x) => x[3](r))]) },
    await aboutSheet([["고른 조건", cond], ["정렬", `${key ? key[1] : state.sort} ${state.desc ? "높은" : "낮은"} 순 (이 값이 없거나 확인이 필요한 회사는 ${f.au ? "맨 뒤에 두었습니다" : "뺐습니다"})`]])] };
}
async function compareSheets(items) {
  const ks = items.flatMap((x) => kpiRows(x.d).map((r) => [x.s.n, ...r])), years = kpiYears(items.map((x) => x.d));
  return { file: `Underdog_비교_${items.map((x) => x.s.n).join("_")}.xlsx`, sheets: [
    { name: "비교", filter: true, cols: xCols(X_COLS), rows: items.map((x) => [...X_COLS.map((c) => c[3](x.s))]) },
    { name: "연도별 지표", filter: true, cols: [{ h: "회사", w: 20 }, { h: "지표", w: 20 }, { h: "단위", w: 8 }, ...years.map((y) => ({ h: `${y}년`, w: 14, f: "dec" }))], rows: ks.map(([n, l, u, s]) => [n, l, u, ...years.map((y) => s[y] ?? null)]) },
    await aboutSheet([["비교한 회사", items.map((x) => `${x.s.n} (${x.c})`).join(", ")], ...items.filter((x) => x.d.gap).map((x) => ["읽기 전에", `${x.s.n}, ${x.d.gap.title}: ${x.d.gap.text}`])])] };
}
/* 연도별 지표: 한 표 안에 억원·%·명이 섞이므로 단위 칸을 따로 두고, %는 숫자 그대로(12.3) 넣는다 */
const K_UNIT = { revenue_growth: "%", operating_margin: "%", debt_ratio: "%", gross_margin: "%", sga_ratio: "%", roe: "%", employees: "명", avg_salary: "만원", revenue_per_employee: "만원" };
function kpiRows(d) {
  return (d.kpis || []).filter((k) => (k.series || []).some((v) => v != null)).map((k) => {
    const u = K_UNIT[k.key] || (k.kind === "pct" ? "%" : k.kind === "people" ? "명" : k.kind === "x" || k.kind === "ratio" ? "배" : k.kind === "num" ? "" : "억원");
    const c = { "%": 100, "만원": 1e-4, "억원": 1e-8 }[u] || 1;
    return [k.label, u, Object.fromEntries((k.years || []).map((y, i) => [y, k.series[i] == null ? null : k.series[i] * c]))];
  });
}
const kpiYears = (ds) => [...new Set(ds.flatMap((d) => (d.kpis || []).flatMap((k) => k.years || [])))].sort();
async function companySheets(d) {
  const years = kpiYears([d]), fin = d.kind === "fin", c = d.consult || {}, sheets = [];
  const n = d.nps && d.nps.partial ? [["고용", `국민연금 가입자가 사업보고서 직원 수의 ${d.nps.cover}%라서 회사 전체로 볼 수 없어 고용 변화와 퇴사율은 비웠습니다`]] : [];
  const sum = [...(d.gap ? [["읽기 전에", `${d.gap.title}: ${d.gap.text}`]] : []), ...((d.warn || {}).items || []).map((x) => ["위험", `${x.title}: ${x.text}`]), ...(c.posture ? [["국면", c.posture], ["국면 근거", c.why], ["방향", c.move]] : []),
    ...(d.findings || []).map((f) => ["눈에 띄는 숫자", `${f.head} — ${f.so || ""}`]), ...(c.ask ? [["먼저 물을 것", c.ask]] : []), ...n];
  if (sum.length) sheets.push({ name: "요약", cols: [{ h: "항목", w: 16 }, { h: "내용", w: 110 }], rows: sum });
  sheets.push({ name: "연도별 지표", cols: [{ h: "지표", w: 22 }, { h: "단위", w: 8 }, ...years.map((y) => ({ h: `${y}년`, w: 14, f: "dec" }))], rows: kpiRows(d).map(([l, u, s]) => [l, u, ...years.map((y) => s[y] ?? null)]) });
  if (fin) {
    if ((d.compare || []).length) sheets.push({ name: "업권 비교", cols: [{ h: "지표", w: 24 }, { h: d.name, w: 16 }, { h: "업권 중간값", w: 16 }, { h: "판단", w: 10 }], rows: d.compare.map((x) => [x.label, x.me, x.med, x.better == null ? "" : x.better ? "앞섬" : "뒤처짐"]) });
  } else {
    const by = Object.fromEntries((await load("data/screener.json")).map((r) => [r.c, r])), own = getPeers()[d.stock];
    const codes = (own || d.peers.filter((p) => !p.me).map((p) => p.stock)).filter((x) => by[x] && x !== d.stock);
    if (by[d.stock]) {
      const ps = codes.map((x) => by[x]), row = (tag, get) => [tag, ...X_COLS.map((x, i) => get(x, i))];
      const med = X_COLS.map(([h, , t, f]) => ["pct", "dec", "int"].includes(t) && !/수$|신호/.test(h) ? median(ps.filter((p) => !X_KEY[h] || usable(p, X_KEY[h])).map(f)) : null);
      sheets.push({ name: "비교 기업", note: own ? "직접 고른 비교 기업입니다." : `자동으로 고른 ${d.peer_n}곳 가운데 가장 가까운 ${ps.length}곳입니다. 강점과 약점은 ${d.peer_n}곳 전체 기준이라 이 표의 중간값과 다를 수 있습니다.`,
        cols: [{ h: "구분", w: 10 }, ...xCols(X_COLS)], rows: [row("이 회사", (x) => x[3](by[d.stock])), row("중간값", (x, i) => x[0] === "회사" ? `비교 기업 ${ps.length}곳` : med[i]), ...ps.map((p) => row("비교 기업", (x) => x[3](p)))] });
    }
    const sw = [...(d.strengths || []).map((s) => ["강점", s]), ...(d.weaknesses || []).map((s) => ["약점", s])];
    if (sw.length) sheets.push({ name: "강점과 약점", cols: [{ h: "구분", w: 8 }, { h: "지표", w: 20 }, { h: "이 회사", w: 12 }, { h: "비교 기업 중간값", w: 17 }, { h: "순위", w: 8, f: "int" }, { h: "비교한 회사 수", w: 15, f: "int" }, { h: "뜻", w: 60 }], rows: sw.map(([k, s]) => [k, s.label, s.value, s.median, s.rank, s.total, s.plain]) });
    const seg = (d.biz || {}).segments || [];
    if (seg.length) sheets.push({ name: "사업 구성", ...(d.biz.gross ? { note: d.biz.gross === "sum" ? "부문 간 내부거래가 커서 부문 매출을 모두 더한 금액을 100%로 보고 비중을 계산했습니다." : "부문 간 내부거래를 빼기 전 금액이라 비중을 더하면 100%를 넘습니다." } : {}), cols: [{ h: "부문·품목", w: 30 }, ...(d.biz.periods || []).slice(0, 3).map((p) => ({ h: `${p.replace(/금\s*액\s*/, "").trim()} (억원)`, w: 18, f: "dec" })), { h: "비중", w: 10, f: "pct" }, { h: "전년 대비", w: 11, f: "pct" }], rows: seg.map((s) => [s.name, ...(d.biz.periods || []).slice(0, 3).map((_, i) => eok(s.values[i])), s.share, s.growth]) });
  }
  if (((d.plan || {}).themes || []).length) sheets.push({ name: "3년 과제 (참고)", cols: [{ h: "순서", w: 7, f: "int" }, { h: "과제", w: 40 }, { h: "근거", w: 60 }, { h: "할 일", w: 60 }, { h: "성과 지표", w: 44 }, { h: "시점", w: 12 }, { h: "담당 (예시)", w: 18 }],
    rows: d.plan.themes.flatMap((t, i) => t.actions.map((a, j) => [i + 1, j ? "" : t.title, j ? "" : t.why, a.act, a.kpi, a.when, t.owner])) });
  sheets.push(await aboutSheet([["회사", `${d.name} (${d.stock}, ${d.market}, ${d.industry})`], ["재무제표", `${d.year}년 사업보고서 · ${d.fs}재무제표`], ...(d.fx ? [["환율", d.fx]] : []), ...(d.dart ? [["공시 원문", d.dart]] : [])]));
  return { file: `Underdog_${d.name}_${d.stock}.xlsx`, sheets };
}

async function reportPage(code) {
  let d;
  try { d = await load(`data/c/${code}.json`); }
  catch { return noCompany(code); }
  document.title = `${d.name} 리포트 · Underdog`;
  const html = window.marked ? marked.parse(d.report_md) : `<pre>${esc(d.report_md)}</pre>`;
  app.innerHTML = `<div class="report"><p><a class="btn" href="#/c/${d.stock}"><i class="ti ti-arrow-left" aria-hidden="true"></i>대시보드</a></p>${html}</div>`;
}

/* ---------------- 사례 분석 ---------------- */
// 사이트 데이터로 찾은 발견을 기획 보고서 형식(질문 → 숫자 → 분석 → 가설 → 권고)으로 정리한 문서. 원문은 web/cases/*.md
const CASES = [
  ["intops", "인탑스", "049070", "순현금 799억원인데 영업이익은 3년 만에 1,420억원에서 -113억원이 됐다", "2025 영업이익 -113억원(이익률 -1.9%), IT디바이스 -153억원. 매출총이익률 18.7%→6.4%, 부채비율 15.4%. 2026년 1~9월 영업이익 23.3억원."],
  ["kwangdong-pharm", "광동제약", "009290", "매출 1.66조원에 영업이익률은 1.9%, 식품공장은 132%로 돌아갑니다", "2025 영업이익률 1.9%(비교 중간값 6.2%, 21곳 중 18위), 매출총이익률 18.1%(중간값 44.6%). 식품공장 가동률 132%, 수출은 별도 매출의 1.4%."],
  ["youngpoong", "영풍", "000670", "2025년 제련부문 적자 2,656억원, 2026년 1~9월 회사 전체 영업손실은 220억원으로 줄었는데 무엇이 바뀐 걸까", "2025 영업손실 2,597억원(영업이익률 -8.9%), 제련 -2,656억원, 석포제련소 가동률 46%. 2026년 1~9월 매출 +30.1%, 영업손실 220억원."],
  ["daewoo-ec", "대우건설", "047040", "수주잔고는 6.3년치인데, 2025년 영업손실 8,154억원은 어디서 왔나", "2025 영업손실 8,154억원(영업이익률 -10.1%), 토목 -5,919억원. 부채비율 284.5%, 수주잔고 50.6조원. 2026년 1~9월 영업이익 6,711억원."],
  ["chabiotech", "차바이오텍", "085660", "매출은 4년 만에 1.7배가 됐는데, 영업손실과 부채비율 215%는 어디서 오나", "2025 매출 1.27조원(+21.4%), 영업손실 488억원, 부채비율 214.8%(21곳 중 21위). 2026년 1~9월 매출 -2.2%, 영업손실 831억원."],
  ["sk-hynix", "SK하이닉스", "000660", "영업이익이 삼성전자 전체를 넘었는데, 재고 136일은 왜 21곳 중 21위일까", "2025 매출 97.1조원(+46.8%), 영업이익률 48.6%(비교 중간값 3.5%). 2026년 1~9월 영업이익률 76.7%. 재고 보유일수 136일(21곳 중 21위)."],
  ["korea-zinc", "고려아연", "010130", "금·은이 매출을 키웠는데, 영업현금은 왜 -6,282억원일까", "2025 매출 +37.6%(16.6조원), 영업이익률 7.4%. 은·금이 별도 매출 증가분의 94%, 영업현금흐름 -6,282억원, 재고 154일(21곳 중 21위)."],
  ["posco-future-m", "포스코퓨처엠", "003670", "이차전지 소재가 매출의 54%인데, 줄어든 만큼 이익도 줄었다", "2025 매출 2.94조원(2023년 대비 -38%), 에너지소재 영업손실 369억원. 2026년 1~9월 영업이익 1,265억원(+49.6%)."],
  ["daekyo", "대교", "019680", "적자 폭을 줄여 왔는데, 2026년 3분기에 다시 적자로 돌아섰다", "2025 영업손실 34.0억원(2022년 -500억원), 2026년 1~9월 -86.7억원으로 적자 전환. 매출총이익률 20.3% vs 비교 중간값 47.4%."],
  ["lotte-chemical", "롯데케미칼", "011170", "적자는 4년째인데, 줄여야 할 곳은 국내 기초화학인가 해외 법인인가", "2025 영업손실 9,431억원(-5.1%), 기초화학 -8,577억원. 해외 3개 법인 순손실 합계 약 1.5조원, 순차입금 7.5조원."],
  ["lb-semicon", "LB세미콘", "061970", "흑자 전환은 했는데, 2025년의 원가 적자와 순차입금은 그대로입니다", "2025 영업손실 398억원(매출총이익률 -0.8%), 2026년 1~9월 영업이익 231억원으로 전환. 순차입금은 EBITDA의 5.1배."],
  ["hanwha-aerospace", "한화에어로스페이스", "012450", "매출의 절반이 된 해양, 이익은 방산이 낸다", "해양 매출 14.6조원(이익률 7.7%) vs 방산 10.4조원(21.9%). 영업이익률 15.4% → 11.6%, 2026년 1~9월 매출 증가 +15.4%."],
  ["samsung-sdi", "삼성SDI", "006400", "흑자 전환은 했는데, 가동률 50%의 설비는 누가 채우나", "2025 영업손실 1.7조원, 2026년 1~9월 영업이익 4,560억원으로 전환. 에너지솔루션 가동률 50%, 적자 해외법인이 해외 자산의 70%."],
  ["s-oil", "S-Oil", "010950", "정유는 적자, 윤활이 이익을 떠받쳤는데 올해의 흑자는 어디서 왔나", "윤활 영업이익 5,785억원이 전체(2,356억원)의 2.5배, 정유 -1,951억원. 2026년 1~9월 영업이익은 3.6조원."],
  ["nongshim", "농심", "004370", "K-라면 수출 붐, 농심의 몫은 어디로 갔나", "한국 라면 수출 +49% 속 농심 수출 점유율 17.6% → 13.5%. 이익률 격차 17%p 중 16%p는 가격에서."],
  ["hd-hhi", "HD현대중공업", "329180", "일감은 3년치, 병목은 엔진", "수주잔고 3.2년치, 가장 남는 엔진기계(이익률 17.9%)는 가동률 112%, 해양 설비는 49%만 가동."],
  ["kolmar", "한국콜마", "161890", "K-뷰티는 크는데 북미 공장은 비어 있다", "화장품 수출 +28%(2026년 1~9월), 북미 공장 가동률 12~23%, 북미 법인 손실 약 200억원."],
];

async function casesPage() {
  document.title = "분석 · Underdog";
  let dl = null;
  try { dl = await load("data/daily.json"); } catch { /* 아직 없으면 심층 분석만 */ }
  const daily = dl && dl.reports && dl.reports.length ? `<div class="section-head" style="margin-top:8px"><h2 class="h2i"><i class="ti ti-file-analytics" aria-hidden="true"></i>오늘의 리포트 <span class="h-note">${esc(dl.date)} · 매일 3곳 자동 작성</span></h2><a class="btn" href="#/daily">전체 보기 <i class="ti ti-chevron-right" aria-hidden="true"></i></a></div>
    <div class="case-l">${dl.reports.map((r, i) => `<a class="case-c" href="#/daily?n=${i + 1}"><span class="muted small">${esc(r.name)} · ${esc(r.industry)}</span><b>${esc(r.headline)}</b><p>${esc(r.findings.slice(1).map((f) => f.head).join(" · "))}</p></a>`).join("")}</div>
    <h2 class="h2i" style="margin-top:28px"><i class="ti ti-notebook" aria-hidden="true"></i>심층 분석 <span class="h-note">사업기획 보고서 형식 · 검수 후 게시</span></h2>` : "";
  app.innerHTML = `<article class="method" style="max-width:900px">
    <div class="section-head"><h1>분석</h1><a class="btn" href="feed.xml" title="RSS 리더에 이 주소를 넣으면 새 리포트·분석을 받아 볼 수 있습니다"><i class="ti ti-rss" aria-hidden="true"></i>RSS 구독</a></div>
    <p class="muted">Underdog이 공시·통계에서 찾은 숫자를 사업기획 보고서 형식(질문 → 핵심 숫자 → 분석 → 가설과 확인할 것 → 권고)으로 정리했습니다. 공개 데이터로 본 외부 시각이며, 권고는 검증 전 가설입니다.</p>
    ${daily}
    <div class="case-l">${CASES.map(([slug, co, , title, sum]) => `<a class="case-c" href="#/cases/${slug}"><span class="muted small">${esc(co)}</span><b>${esc(title)}</b><p>${esc(sum)}</p></a>`).join("")}</div>
  </article>`;
}

async function casePage(slug) {
  const c = CASES.find((x) => x[0] === slug);
  if (!c) { app.innerHTML = `<div class="empty">해당 사례가 없습니다.</div>`; return; }
  document.title = `${c[1]} 사례 · Underdog`;
  let md;
  try { const r = await fetch(`cases/${slug}.md?v=1`); if (!r.ok) throw 0; md = await r.text(); }
  catch { app.innerHTML = `<div class="empty">사례 문서를 불러오지 못했습니다.</div>`; return; }
  const html = window.marked ? marked.parse(md) : `<pre>${esc(md)}</pre>`;
  app.innerHTML = `<div class="report"><p style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn" href="#/cases"><i class="ti ti-arrow-left" aria-hidden="true"></i>분석 목록</a><a class="btn" href="#/c/${c[2]}"><i class="ti ti-layout-dashboard" aria-hidden="true"></i>${esc(c[1])} 대시보드</a></p>${html}</div>`;
}

/* ---------------- 라우터 ---------------- */

const GROUPS = {
  insight: [["/news", "브리핑", "ti-news"], ["/disclosures", "공시", "ti-file-description"], ["/alerts", "이상징후", "ti-radar"], ["/underdogs", "Underdog 기업", "ti-trending-up"]],
  about: [["/method", "분석 방법", "ti-book-2"], ["/validation", "검증", "ti-shield-check"]],
};

async function route() {
  // 검색·공유용 정적 페이지(c/<종목>/)로 들어오면 주소의 # 대신 경로로 회사를 연다
  const pm = location.pathname.match(/\/c\/(\d{6})\/?(?:index\.html)?$/);
  const h = (location.hash.replace(/^#/, "") || (pm ? `/c/${pm[1]}` : "") || "/").split("?")[0];
  // 방문 통계(GA4): # 뒤 화면을 경로로 바꿔 한 번씩 기록한다 (페이지 제목이 바뀐 뒤에 보냄)
  const base = location.pathname.replace(/c\/\d{6}\/?(?:index\.html)?$/, "").replace(/index\.html$/, "");
  setTimeout(() => { if (window.gtag) gtag("event", "page_view", { page_location: location.origin + base + h.replace(/^\//, ""), page_title: document.title }); }, 300);
  // 상단 검색창은 첫 화면에서도 보인다 (첫 화면 본문에도 큰 검색창이 있다)
  const group = Object.keys(GROUPS).find((g) => GROUPS[g].some(([path]) => h === path));
  const navKey = h === "/" ? "home" : h.startsWith("/screen") || h.startsWith("/compare") ? "screen" : h.startsWith("/watch") ? "watch" : h.startsWith("/cases") || h === "/daily" ? "cases" : group || "";
  document.querySelectorAll(".nav a").forEach((a) => a.classList.toggle("on", a.dataset.nav === navKey));
  const m = h.match(/^\/c\/(\d{6})(\/report)?$/);
  window.scrollTo(0, 0);
  const pages = { "/underdogs": underdogsPage, "/method": methodPage, "/validation": validationPage, "/screen": screenPage,
    "/compare": comparePage, "/watch": watchPage, "/disclosures": disclosuresPage, "/alerts": alertsPage, "/news": newsPage, "/cases": casesPage, "/daily": dailyPage };
  if (m) return m[2] ? reportPage(m[1]) : company(m[1]);
  const cm = h.match(/^\/cases\/([a-z0-9-]+)$/);
  if (cm) return casePage(cm[1]);
  await (pages[h] || home)();
  if (group) {  // 묶음 메뉴의 하위 탭
    const bar = document.createElement("nav");
    bar.className = "subnav grp"; bar.setAttribute("aria-label", "하위 메뉴");
    bar.innerHTML = `<div class="subnav-in">${GROUPS[group].map(([path, label, ic]) => `<a href="#${path}" class="${path === h ? "on" : ""}"><i class="ti ${ic}" aria-hidden="true"></i> ${label}</a>`).join("")}</div>`;
    app.prepend(bar);
  }
}

mountSearch(document.getElementById("top-search"));
// 좁은 화면의 돋보기 버튼: 상단 검색창을 열고 닫는다. 페이지를 옮기면 닫는다
(() => {
  const btn = document.getElementById("s-toggle"), top = btn && btn.closest("header");
  if (!btn || !top) return;
  const set = (on) => { top.classList.toggle("s-open", on); btn.setAttribute("aria-expanded", on ? "true" : "false"); };
  btn.addEventListener("click", () => { const on = !top.classList.contains("s-open"); set(on); if (on) { const i = document.querySelector("#top-search input"); if (i) i.focus(); } });
  window.addEventListener("hashchange", () => set(false));
})();
const setTopH = () => document.documentElement.style.setProperty("--top-h", `${document.querySelector(".top").offsetHeight}px`);
window.addEventListener("resize", setTopH); setTopH();
window.addEventListener("hashchange", route);
route();
checkWatchBadge();
