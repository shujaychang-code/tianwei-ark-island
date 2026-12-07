/* ==========================================================================
   田尾方舟-國家植物園計畫｜KOL 互動理解引擎 (Vanilla JS, Zero Dependencies)
   ========================================================================== */

(function () {
  'use strict';

  const D = window.ARK_DATA;
  const islandById = Object.fromEntries(D.islands.map(i => [i.id, i]));

  const appState = {
    revealedMyths: new Set(),
    pickedMythOpt: {},
    compareMode: 'before', // 'before' | 'after'
    cardOverrides: {},     // per-card override
    activeSandbox: 'gov',  // 'gov' | 'finance' | 'stakeholders'
    activeGovId: D.govScenarios[0].id,
    fin: { gov: 30, rev: 40, esg: 30 },
    activeStakeId: 'ark',
    activeKolId: D.kolTracks[0].id,
    openQaIdx: 0,
    vaultTab: 'themes',    // 'themes' | 'synergies'
    vaultFlora: new Set(),
    vaultQuery: '',
    openVaultIds: new Set(['ark-core']),
    milestones: new Set()  // 'myth', 'compare', 'gov', 'finance', 'stake', 'kol'
  };

  // ========================================================================
  // UTILITIES: Toast, Copy, Progress, Safe Escape
  // ========================================================================
  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2800);
  }

  function copyText(text, okMsg = '已複製到剪貼簿！') {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast(okMsg)).catch(() => fallbackCopy(text, okMsg));
    } else {
      fallbackCopy(text, okMsg);
    }
  }

  function fallbackCopy(text, okMsg) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast(okMsg);
    } catch {
      showToast('請長按選取文字手動複製');
    }
    document.body.removeChild(ta);
  }

  function markMilestone(key) {
    const prevSize = appState.milestones.size;
    appState.milestones.add(key);
    updateProgressUI();
    if (prevSize < 6 && appState.milestones.size === 6) {
      showToast('🎉 已完成 100% 核心概念解鎖！現在可以直接帶走發文與報導素材');
    }
  }

  function updateProgressUI() {
    const pct = Math.round((appState.milestones.size / 6) * 100);
    const pctEl = document.getElementById('progressPct');
    const chipFill = document.getElementById('progressChipFill');
    const topFill = document.getElementById('topProgressFill');
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (chipFill) chipFill.style.width = `${pct}%`;
    if (topFill) topFill.style.width = `${pct}%`;
  }

  // ========================================================================
  // STAGE 1: 100 問精華入口 (Quiz + TOP 10 Accordion + 8-Category Gateway)
  // ========================================================================
  const FAQ = window.FAQ_DATA || null;
  const FAQ_PAGE_URL = 'https://shujaychang-code.github.io/tianwei-ark-island/faq100.html';
  const faqById = FAQ ? Object.fromEntries(FAQ.items.map(i => [i.id, i])) : {};
  const homeQuiz = { deck: [], picks: [], idx: 0, answers: [], lastRefs: [], round: 0 };
  const openHubFaqIds = new Set();

  function escHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function shuffleArr(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function startHomeQuiz(shouldScroll) {
    if (!FAQ || !document.getElementById('homeQuizBody')) return;
    if (homeQuiz.deck.length < 5) {
      const prev = new Set(homeQuiz.lastRefs);
      const inDeck = new Set(homeQuiz.deck.map(q => q.ref));
      const pool = shuffleArr(FAQ.quiz).filter(q => !inDeck.has(q.ref));
      const fresh = pool.filter(q => !prev.has(q.ref));
      const recent = pool.filter(q => prev.has(q.ref));
      homeQuiz.deck = homeQuiz.deck.concat(fresh, recent);
    }
    homeQuiz.picks = homeQuiz.deck.splice(0, 5);
    homeQuiz.lastRefs = homeQuiz.picks.map(q => q.ref);
    homeQuiz.round++;
    homeQuiz.idx = 0;
    homeQuiz.answers = [];
    renderHomeQuiz();
    if (shouldScroll) {
      const box = document.getElementById('homeQuizBox');
      if (box) requestAnimationFrame(() => box.scrollIntoView({ behavior: 'smooth', block: 'start' }));
      showToast(`✨ 已進入第 ${homeQuiz.round} 輪全新 5 題！`);
    }
  }

  function renderHomeQuizDots() {
    const dots = document.getElementById('homeQuizDots');
    if (!dots) return;
    let html = '';
    for (let i = 0; i < 5; i++) {
      let cls = 'hub-quiz-dot';
      if (i < homeQuiz.answers.length) cls += homeQuiz.answers[i] ? ' is-right' : ' is-wrong';
      else if (i === homeQuiz.idx) cls += ' is-current';
      html += `<span class="${cls}"></span>`;
    }
    dots.innerHTML = html;
  }

  function renderHomeQuiz() {
    const body = document.getElementById('homeQuizBody');
    if (!body || !FAQ) return;
    renderHomeQuizDots();

    if (homeQuiz.idx >= 5) {
      const score = homeQuiz.answers.filter(Boolean).length;
      const pct = Math.round((score / 5) * 100);
      const msg =
        pct === 100
          ? '🌳 全部猜對！你對田尾方舟的規劃已經非常熟悉了。'
          : pct >= 60
          ? '🌿 猜對大半！看看下方尖銳 TOP 10 或進完整 100 問補齊細節。'
          : '🌱 很多細節沒看過規劃本來就猜不到——下面尖銳 TOP 10 與完整 100 問一次幫你講清楚。';
      const rem = homeQuiz.deck.length;
      const nextLabel =
        rem >= 5
          ? `🔄 再測 5 題（還有 ${rem} 題未測）`
          : `🔄 ${FAQ.quiz.length} 題全破！重新洗牌再測 5 題`;
      body.innerHTML = `
        <div class="hub-quiz-card hub-quiz-result">
          <div class="hub-quiz-score">${score}<small> / 5</small></div>
          <p style="font-weight:700;margin:8px 0 14px;">猜對 ${score} / 5 題　${msg}</p>
          <div class="hub-quiz-foot" style="justify-content:center;">
            <button type="button" class="btn btn-primary btn-sm" data-home-quiz-restart>${nextLabel}</button>
            <a href="faq100.html" class="btn btn-secondary btn-sm">前往完整 100 問 →</a>
          </div>
        </div>
      `;
      return;
    }

    const q = homeQuiz.picks[homeQuiz.idx];
    const roundTag = homeQuiz.round > 1 ? `第 ${homeQuiz.round} 輪・` : '';
    body.innerHTML = `
      <div class="hub-quiz-card">
        <div class="hub-quiz-step">${roundTag}第 ${homeQuiz.idx + 1} / 5 題｜是對還是錯？</div>
        <p class="hub-quiz-st">「${escHtml(q.st)}」</p>
        <div class="hub-quiz-actions">
          <button type="button" class="hub-quiz-btn" data-home-quiz-ans="true">⭕ 對</button>
          <button type="button" class="hub-quiz-btn" data-home-quiz-ans="false">❌ 錯</button>
        </div>
        <div id="homeQuizFeedback"></div>
      </div>
    `;
  }

  function answerHomeQuiz(val) {
    if (!FAQ || homeQuiz.answers.length > homeQuiz.idx) return;
    const q = homeQuiz.picks[homeQuiz.idx];
    const right = val === q.ans;
    homeQuiz.answers.push(right);
    markMilestone('myth');

    const body = document.getElementById('homeQuizBody');
    if (body) {
      body.querySelectorAll('[data-home-quiz-ans]').forEach(btn => {
        btn.disabled = true;
        if ((btn.dataset.homeQuizAns === 'true') === val) btn.classList.add('is-picked');
      });
    }

    const ref = faqById[q.ref];
    const fb = document.getElementById('homeQuizFeedback');
    const last = homeQuiz.idx === 4;
    if (fb) {
      fb.innerHTML = `
        <div class="hub-quiz-fb ${right ? 'is-right' : 'is-wrong'}">
          <p class="hub-quiz-verdict">${right ? '✅ 答對了！' : '🤔 差一點！'}正確答案是「${q.ans ? '對' : '錯'}」</p>
          ${ref ? `<p>${escHtml(ref.s)}</p>` : ''}
          <div class="hub-quiz-foot">
            <button type="button" class="btn btn-primary btn-sm" data-home-quiz-next>${last ? '看我的成績 →' : '下一題 →'}</button>
            ${ref ? `<a class="btn btn-ghost btn-sm" href="faq100.html#${ref.id}">看完整解答 ${ref.id} ↗</a>` : ''}
          </div>
        </div>
      `;
    }
    renderHomeQuizDots();
  }

  const HUB_CHEV =
    '<svg class="hub-faq-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

  function renderHomeFaqHub() {
    if (!FAQ) return;
    const grid = document.getElementById('homeTop10Grid');
    if (grid) {
      const topItems = FAQ.items.filter(it => it.top);
      const renderItem = it => {
        const open = openHubFaqIds.has(it.id);
        return `
          <article class="hub-faq-item ${open ? 'is-open' : ''}">
            <button type="button" class="hub-faq-q" data-hub-faq-toggle="${it.id}" aria-expanded="${open}">
              <span class="hub-faq-id">${it.id}</span>
              <span class="hub-faq-qtext">${escHtml(it.q)}</span>
              ${HUB_CHEV}
            </button>
            <div class="hub-faq-body">
              <p class="hub-faq-short"><span class="hub-faq-badge">白話</span><span>${escHtml(it.s)}</span></p>
              <p class="hub-faq-ans">${escHtml(it.a)}</p>
              <p class="hub-faq-basis"><strong>依據：</strong>${escHtml(it.b)}</p>
              <div class="hub-faq-actions">
                <a href="faq100.html#${it.id}" class="btn btn-secondary btn-sm">在 100 問中查看 ↗</a>
              </div>
            </div>
          </article>
        `;
      };
      const half = Math.ceil(topItems.length / 2);
      grid.innerHTML =
        `<div class="hub-top-col">${topItems.slice(0, half).map(renderItem).join('')}</div>` +
        `<div class="hub-top-col">${topItems.slice(half).map(renderItem).join('')}</div>`;
    }

    const catsEl = document.getElementById('homeFaqCats');
    if (catsEl && !catsEl.dataset.rendered) {
      catsEl.innerHTML = FAQ.categories
        .map((c, idx) => {
          const n = FAQ.items.filter(it => it.cat === c.id).length;
          const num = String(idx + 1).padStart(2, '0');
          return `<a class="hub-cat-card" href="faq100.html#cat-${c.id}">` +
            `<div class="hub-cat-top">` +
              `<span class="hub-cat-icon" aria-hidden="true">${c.icon}</span>` +
              `<span class="hub-cat-meta"><span class="hub-cat-idx">${num}</span><span class="hub-cat-count">${n} 題 ›</span></span>` +
            `</div>` +
            `<div class="hub-cat-name">${escHtml(c.name)}</div>` +
          `</a>`;
        })
        .join('');
      catsEl.dataset.rendered = '1';
    }
  }

  function renderMyths() {
    const grid = document.getElementById('mythGrid');
    if (!grid) return;
    const countEl = document.getElementById('mythCount');
    if (countEl) {
      countEl.textContent = `已揭曉 ${appState.revealedMyths.size} / ${D.myths.length} 個關鍵真相`;
    }
  }

  // ========================================================================
  // STAGE 2: BEFORE VS AFTER PARADIGM SHIFT
  // ========================================================================
  function renderComparisons() {
    const grid = document.getElementById('compareGrid');
    if (!grid) return;

    document.querySelectorAll('[data-compare-global]').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.compareGlobal === appState.compareMode);
    });

    grid.innerHTML = D.comparisons.map(c => {
      const mode = appState.cardOverrides[c.id] || appState.compareMode;
      const isAfter = mode === 'after';
      return `
        <article class="compare-card" data-state="${mode}">
          <div class="compare-head">
            <span class="compare-domain">${c.domain}</span>
            <span class="compare-badge">${isAfter ? c.afterBadge : c.beforeBadge}</span>
          </div>
          <h3 class="compare-headline">${isAfter ? c.afterTitle : c.beforeTitle}</h3>
          <p class="compare-text">${isAfter ? c.afterText : c.beforeText}</p>
          <div class="compare-metric-row">
            <span class="compare-metric">${isAfter ? c.afterMetric : c.beforeMetric}</span>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn btn-secondary btn-sm" data-flip-compare="${c.id}">
                ${isAfter ? '← 看現況痛點' : '看方舟解方 →'}
              </button>
              <button type="button" class="btn btn-ghost btn-sm" data-open-vault="${c.vaultId}">查證</button>
            </div>
          </div>
        </article>
      `;
    }).join('');
  }

  function setGlobalCompare(mode) {
    appState.compareMode = mode;
    appState.cardOverrides = {};
    markMilestone('compare');
    renderComparisons();
  }

  function flipSingleCompare(id) {
    const cur = appState.cardOverrides[id] || appState.compareMode;
    appState.cardOverrides[id] = cur === 'before' ? 'after' : 'before';
    markMilestone('compare');
    renderComparisons();
  }

  // ========================================================================
  // STAGE 3: THREE INTERACTIVE MECHANISM SANDBOXES
  // ========================================================================
  function setSandbox(tab) {
    appState.activeSandbox = tab;
    document.querySelectorAll('[data-sandbox-tab]').forEach(btn => {
      const active = btn.dataset.sandboxTab === tab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    document.querySelectorAll('[data-sandbox-panel]').forEach(p => {
      p.classList.toggle('is-active', p.dataset.sandboxPanel === tab);
    });
    if (tab === 'gov') markMilestone('gov');
    if (tab === 'finance') markMilestone('finance');
    if (tab === 'stakeholders') markMilestone('stake');
  }

  // --- Sandbox A: Governance Stress Test ---
  function renderGovSandbox() {
    const pills = document.getElementById('govScenarioPills');
    const stage = document.getElementById('govResultStage');
    if (!pills || !stage) return;

    const sc = D.govScenarios.find(s => s.id === appState.activeGovId) || D.govScenarios[0];

    pills.innerHTML = D.govScenarios.map(s => `
      <button type="button" class="scenario-btn ${s.id === sc.id ? 'is-active' : ''}" data-gov-pick="${s.id}">
        <span class="scenario-idx">${s.index}</span>
        <span>${s.title}</span>
      </button>
    `).join('');

    stage.innerHTML = `
      <p style="margin:0 0 16px;padding:12px 14px;border-radius:10px;background:var(--surface-warm);border:1px solid var(--line);font-size:0.9rem;color:var(--ink);">
        <strong>測試情境：</strong>${sc.prompt}
      </p>
      <div class="gov-trio">
        <div class="gov-col">
          <div class="gov-col-head">
            <span class="gov-col-name">🏛️ 傳統公務機關</span>
            <span class="gov-status gov-status--${sc.public.tone}">${sc.public.status}</span>
          </div>
          <p class="gov-outcome">${sc.public.text}</p>
          <div class="gov-clause" style="color:var(--clay);">${sc.public.note}</div>
        </div>
        <div class="gov-col">
          <div class="gov-col-head">
            <span class="gov-col-name">🏢 純民間 OT 委外</span>
            <span class="gov-status gov-status--${sc.ot.tone}">${sc.ot.status}</span>
          </div>
          <p class="gov-outcome">${sc.ot.text}</p>
          <div class="gov-clause" style="color:var(--amber);">${sc.ot.note}</div>
        </div>
        <div class="gov-col gov-col--winner">
          <div class="gov-col-head">
            <span class="gov-col-name">🌿 田尾方舟：行政法人＋PPP</span>
            <span class="gov-status gov-status--${sc.ark.tone}">${sc.ark.status}</span>
          </div>
          <p class="gov-outcome">${sc.ark.text}</p>
          <div class="gov-clause">${sc.ark.note}</div>
        </div>
      </div>
      <div style="margin-top:16px;display:flex;justify-content:flex-end;">
        <button type="button" class="btn btn-secondary btn-sm" data-open-vault="${sc.vaultId}">🔍 查證《自治條例》與制度細項</button>
      </div>
    `;
  }

  // --- Sandbox B: Financial Golden Triangle Simulator ---
  function updateFinanceSliders(changedKey, newVal) {
    const val = Math.max(0, Math.min(100, Number(newVal)));
    const keys = ['gov', 'rev', 'esg'];
    const others = keys.filter(k => k !== changedKey);
    const remain = 100 - val;
    const otherSum = appState.fin[others[0]] + appState.fin[others[1]];

    appState.fin[changedKey] = val;
    if (otherSum === 0) {
      appState.fin[others[0]] = Math.round(remain / 2);
      appState.fin[others[1]] = remain - appState.fin[others[0]];
    } else {
      appState.fin[others[0]] = Math.round((appState.fin[others[0]] / otherSum) * remain);
      appState.fin[others[1]] = remain - appState.fin[others[0]];
    }

    markMilestone('finance');
    renderFinanceSandbox();
  }

  function applyFinancePreset(presetKey) {
    const p = D.financePresets[presetKey];
    if (!p) return;
    appState.fin = { gov: p.gov, rev: p.rev, esg: p.esg };
    markMilestone('finance');
    renderFinanceSandbox();
  }

  function renderFinanceSandbox() {
    const { gov, rev, esg } = appState.fin;

    const setEl = (id, text) => { const e = document.getElementById(id); if (e) e.textContent = text; };
    const setVal = (id, val) => { const e = document.getElementById(id); if (e) e.value = val; };

    setEl('pctGov', `${gov}%`);
    setEl('pctRev', `${rev}%`);
    setEl('pctEsg', `${esg}%`);
    setVal('rangeGov', gov);
    setVal('rangeRev', rev);
    setVal('rangeEsg', esg);

    const segG = document.getElementById('segGov');
    const segR = document.getElementById('segRev');
    const segE = document.getElementById('segEsg');
    if (segG) segG.style.width = `${gov}%`;
    if (segR) segR.style.width = `${rev}%`;
    if (segE) segE.style.width = `${esg}%`;

    // Highlight matching preset button
    document.querySelectorAll('[data-fin-preset]').forEach(btn => {
      const p = D.financePresets[btn.dataset.finPreset];
      const match = p && p.gov === gov && p.rev === rev && p.esg === esg;
      btn.classList.toggle('btn-primary', match);
      btn.classList.toggle('btn-secondary', !match);
    });

    // Compute 4 intuitive policy metrics (0–100)
    // 1. 保種科研穩定度：需要政府保底 (>=20%) + ESG 支持，過低會被短利綁架
    const conservationScore = Math.min(
      100,
      Math.round((gov >= 20 ? 55 : gov * 2.4) + Math.min(35, esg * 1.2) + (rev <= 60 ? 10 : 0))
    );
    // 2. 抗政治預算波動韌性：越不單靠政府，越穩健
    const resilienceScore = Math.min(100, Math.round(100 - Math.max(0, gov - 35) * 1.45 - (esg < 15 ? 18 : 0)));
    // 3. 在地花農回饋與溢價：靠前店後廠自籌 (rev) + 企業生態給付 (esg)
    const farmerScore = Math.min(100, Math.round(rev * 1.25 + esg * 1.1 + (gov > 70 ? -15 : 10)));
    // 4. 整體財務黃金三角平衡度（越接近 30/40/30 越穩）
    const dist = Math.abs(gov - 30) + Math.abs(rev - 40) + Math.abs(esg - 30);
    const balanceScore = Math.max(18, Math.min(98, Math.round(98 - dist * 0.85)));

    let diagTitle = '';
    let diagBody = '';
    if (gov >= 65) {
      diagTitle = '⚠️ 高風險：重演傳統 6 大植物園「預算依賴」困境';
      diagBody =
        '政府公帑占比過高，只要遇到縣府財源緊縮或政黨輪替，保種與維護立刻陷入停擺；且缺乏市場導購與 ESG 企業活水，易遭外界批評為「燒錢蚊子館」。';
    } else if (rev >= 70 && gov < 15) {
      diagTitle = '⚠️ 失衡風險：淪為純商業 OT，瀕危保種恐遭犧牲';
      diagBody =
        '政府科研保底太低、過度仰賴門票與商營收益，經營團隊將被迫只種吸睛外來種、拉高票價，放棄高成本的 989 種台灣原生受脅植物保種使命。';
    } else if (esg >= 60) {
      diagTitle = '⚠️ 企業偏重：須防範單一贊助商影響公共獨立性';
      diagBody =
        '企業 ESG 資金雖豐沛，但仍須維持政府保底預算與前店後廠自籌造血，才能守住行政法人公共獨立性與在地花農的商業連結。';
    } else if (balanceScore >= 76) {
      diagTitle = '✅ 黃金三角穩態：公益保種、在地獲利、企業 ESG 三贏！';
      diagBody =
        '政府 20–35% 穩住基礎科研、前店後廠與療癒教育創造 35–45% 高自償現金流、上市櫃企業透過 115 年 E14/E15 注入 25–35% 永續活水，再疊加第 31 條法定免稅盾牌，徹底脫離虧損循環！';
    } else {
      diagTitle = '⚖️ 過渡型結構：已脫離單一補助，可再微調三支柱平衡';
      diagBody =
        '這組比例已比傳統公務體制更有彈性；建議讓「政府保底」維持在 25–35% 之間，同時放大「前店後廠自籌」與「企業 ESG 認養」，達到最高永續韌性。';
    }

    setEl('finDiagTitle', diagTitle);
    setEl('finDiagBody', diagBody);

    const meters = [
      { id: 'mCons', val: Math.max(10, conservationScore) },
      { id: 'mRes', val: Math.max(10, resilienceScore) },
      { id: 'mFarm', val: Math.max(10, farmerScore) },
      { id: 'mBal', val: Math.max(10, balanceScore) }
    ];
    meters.forEach(m => {
      const fill = document.getElementById(m.id + 'Fill');
      const num = document.getElementById(m.id + 'Val');
      if (num) num.textContent = `${m.val} / 100`;
      if (fill) {
        fill.style.width = `${m.val}%`;
        fill.style.backgroundColor = m.val >= 75 ? '#1a5c46' : (m.val >= 45 ? '#b4731e' : '#b54733');
      }
    });
  }

  // --- Sandbox C: Five-Party Value Flow Network ---
  function renderStakeholders() {
    const svg = document.getElementById('stakeSvg');
    const pills = document.getElementById('stakePills');
    const detail = document.getElementById('stakeDetail');
    if (!svg || !detail) return;

    const active = D.stakeholders.find(s => s.id === appState.activeStakeId) || D.stakeholders[1];
    const byId = Object.fromEntries(D.stakeholders.map(s => [s.id, s]));

    // Build all edges from flows
    const edges = [];
    D.stakeholders.forEach(src => {
      src.flows.forEach(f => {
        edges.push({ from: src.id, to: f.to, label: f.label });
      });
    });

    const linesSvg = edges.map(e => {
      const a = byId[e.from];
      const b = byId[e.to];
      const isOut = e.from === active.id;
      const isIn = e.to === active.id;
      const lit = isOut || isIn;
      const stroke = isOut ? active.color : (isIn ? '#b4731e' : 'rgba(22,38,32,0.16)');
      const width = lit ? 3 : 1.4;
      const dash = isIn ? '6 4' : 'none';
      return `<line x1="${a.cx}" y1="${a.cy}" x2="${b.cx}" y2="${b.cy}" stroke="${stroke}" stroke-width="${width}" stroke-dasharray="${dash}" stroke-linecap="round" />`;
    }).join('');

    const nodesSvg = D.stakeholders.map(s => {
      const isSel = s.id === active.id;
      const r = isSel ? 38 : 34;
      return `
        <g class="stake-node" data-stake-pick="${s.id}" role="button" tabindex="0" aria-label="${s.short}">
          <circle cx="${s.cx}" cy="${s.cy}" r="${r + 6}" fill="${isSel ? 'rgba(26,92,70,0.14)' : 'transparent'}" />
          <circle cx="${s.cx}" cy="${s.cy}" r="${r}" fill="${isSel ? s.color : '#ffffff'}" stroke="${s.color}" stroke-width="${isSel ? 3 : 2}" />
          <text x="${s.cx}" y="${s.cy + 4}" text-anchor="middle" font-size="${isSel ? 12 : 11.5}" font-weight="800" fill="${isSel ? '#ffffff' : '#162620'}">${s.short}</text>
        </g>
      `;
    }).join('');

    svg.innerHTML = `${linesSvg}${nodesSvg}`;

    if (pills) {
      pills.innerHTML = D.stakeholders.map(s => `
        <button type="button" class="filter-chip ${s.id === active.id ? 'is-active' : ''}" data-stake-pick="${s.id}">
          ${s.short}
        </button>
      `).join('');
    }

    const incoming = edges.filter(e => e.to === active.id);

    detail.innerHTML = `
      <div>
        <div class="mono" style="font-size:0.74rem;font-weight:700;color:var(--amber);margin-bottom:4px;">五方共榮節點解析</div>
        <h3 class="stake-role-title">${active.title}</h3>
        <p class="stake-tagline">${active.tagline}</p>
      </div>
      <div class="stake-io-grid">
        <div class="stake-io-box">
          <div class="stake-io-label">投入什麼（GIVES）</div>
          <ul>${active.gives.map(g => `<li>${g}</li>`).join('')}</ul>
        </div>
        <div class="stake-io-box">
          <div class="stake-io-label" style="color:var(--forest-mid);">獲得什麼（GETS）</div>
          <ul>${active.gets.map(g => `<li>${g}</li>`).join('')}</ul>
        </div>
      </div>
      <div class="stake-io-box">
        <div class="stake-io-label">關鍵價值流動方向</div>
        <ul>
          ${active.flows.map(f => `<li><strong>輸出給「${byId[f.to].short}」：</strong>${f.label}</li>`).join('')}
          ${incoming.map(f => `<li><strong>來自「${byId[f.from].short}」：</strong>${f.label}</li>`).join('')}
        </ul>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
        <span style="font-size:0.78rem;font-weight:700;color:var(--ink-muted);">對應查證主題：</span>
        ${active.vaultIds.map(id => {
          const isl = islandById[id];
          return `<button type="button" class="btn btn-secondary btn-sm" data-open-vault="${id}">${isl.num} ${isl.short} ↗</button>`;
        }).join('')}
      </div>
    `;
  }

  // ========================================================================
  // STAGE 4: PLAIN-LANGUAGE GLOSSARY & 4-PHASE ROADMAP
  // ========================================================================
  function renderGlossaryAndRoadmap() {
    const gGrid = document.getElementById('glossaryGrid');
    if (gGrid) {
      gGrid.innerHTML = D.glossary.map(g => `
        <article class="gloss-card">
          <div class="gloss-top">
            <span class="gloss-term">${g.term}</span>
            <span class="gloss-code">${g.code}</span>
          </div>
          <p class="gloss-metaphor">${g.metaphor}</p>
          <p class="gloss-why">${g.why}</p>
          <div style="margin-top:auto;padding-top:8px;">
            <button type="button" class="btn btn-ghost btn-sm" style="padding:4px 0;color:var(--forest-mid);" data-open-vault="${g.vaultId}">查證對應計畫細節 ↗</button>
          </div>
        </article>
      `).join('');
    }

    const rGrid = document.getElementById('roadmapGrid');
    if (rGrid) {
      rGrid.innerHTML = D.phases.map(p => `
        <div class="phase-card">
          <div class="phase-step">PHASE 0${p.phase}｜${p.period}</div>
          <div class="phase-name">${p.title}</div>
          <p class="phase-desc">${p.desc}</p>
          <div style="margin-top:auto;padding-top:8px;display:flex;flex-wrap:wrap;gap:4px;">
            ${p.vaultIds.slice(0, 3).map(id => {
              const isl = islandById[id];
              return `<button type="button" class="filter-chip" style="font-size:0.72rem;padding:3px 7px;" data-open-vault="${id}">${isl.num} ${isl.short}</button>`;
            }).join('')}
          </div>
        </div>
      `).join('');
    }
  }

  // ========================================================================
  // STAGE 5: KOL ANGLE GENERATOR & CONTENT TOOLKIT
  // ========================================================================
  function renderKolToolkit() {
    const sel = document.getElementById('kolSelector');
    const board = document.getElementById('kolBoard');
    if (!sel || !board) return;

    const track = D.kolTracks.find(t => t.id === appState.activeKolId) || D.kolTracks[0];

    sel.innerHTML = D.kolTracks.map(t => `
      <button type="button" class="kol-chip ${t.id === track.id ? 'is-active' : ''}" data-kol-pick="${t.id}">
        ${t.label}
      </button>
    `).join('');

    board.innerHTML = `
      <div class="kol-board-head">
        <div>
          <div class="mono" style="font-size:0.74rem;font-weight:700;color:var(--amber);margin-bottom:4px;">TOPIC BRIEF｜${track.label}</div>
          <h3 class="kol-board-title">${track.title}</h3>
          <p class="kol-board-sub">${track.sub}</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary btn-sm" id="btnCopyKolScript">📋 複製專題大綱</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btnShareKolTrack">📤 分享此專題摘要</button>
        </div>
      </div>

      <div class="kol-two-col">
        <div>
          <div class="kol-block-label">🎯 核心切入觀點（點擊複製）</div>
          <div class="hook-list">
            ${track.hooks.map((h, i) => `
              <div class="hook-item">
                <span>${h}</span>
                <button type="button" class="btn btn-secondary btn-sm" style="flex-shrink:0;" data-copy-hook="${i}">複製</button>
              </div>
            `).join('')}
          </div>
        </div>

        <div>
          <div class="kol-block-label">📊 關鍵佐證數據</div>
          <div class="stat-pack">
            ${track.stats.map(st => `
              <div class="stat-pill">
                <div class="stat-pill-val">${st.val}</div>
                <div class="stat-pill-lbl">${st.lbl}</div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>

      <div>
        <div class="kol-block-label">🛡️ 關鍵質疑與法源回應</div>
        <div class="qa-list">
          ${track.qas.map((qa, idx) => {
            const isOpen = appState.openQaIdx === idx;
            return `
              <div class="qa-item">
                <button type="button" class="qa-q" data-qa-toggle="${idx}" aria-expanded="${isOpen ? 'true' : 'false'}">
                  <span>${qa.q}</span>
                  <span class="mono" style="color:var(--forest-mid);">${isOpen ? '−' : '+'}</span>
                </button>
                ${isOpen ? `<div class="qa-a">${qa.a}</div>` : ''}
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div>
        <div class="kol-block-label">📝 專題論述與簡報大綱</div>
        <div class="script-box">
          <pre class="script-pre">${track.script}</pre>
        </div>
      </div>
    `;

    const copyBtn = document.getElementById('btnCopyKolScript');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => copyText(track.script, `已複製【${track.label}】專題論述大綱！`));
    }
    const shareBtn = document.getElementById('btnShareKolTrack');
    if (shareBtn) {
      shareBtn.addEventListener('click', () => {
        openShareModal(`🌿 【${track.label}視角】${track.hooks[0]}\n\n用 3 分鐘互動拆解彰化「田尾方舟-國家植物園計畫」的制度與商模設計！#田尾方舟 #國家植物園`);
      });
    }
  }

  // ========================================================================
  // FACT-CHECK VAULT (15 THEMES / 88 ITEMS / 24 SYNERGIES)
  // ========================================================================
  function renderVault() {
    const list = document.getElementById('vaultList');
    const count = document.getElementById('vaultCount');
    const clearBtn = document.getElementById('vaultClearBtn');
    const floraBar = document.getElementById('vaultFloraBar');
    if (!list) return;

    const q = appState.vaultQuery.trim().toLowerCase();
    if (clearBtn) clearBtn.style.display = q ? 'inline-block' : 'none';

    document.querySelectorAll('[data-vault-tab]').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.vaultTab === appState.vaultTab);
    });

    if (floraBar) {
      floraBar.style.display = appState.vaultTab === 'themes' ? 'flex' : 'none';
      floraBar.querySelectorAll('[data-flora-chip]').forEach(btn => {
        const k = btn.dataset.floraChip;
        const active = k === 'ALL' ? appState.vaultFlora.size === 0 : appState.vaultFlora.has(k);
        btn.classList.toggle('is-active', active);
      });
    }

    if (appState.vaultTab === 'themes') {
      const matched = D.islands.filter(isl => {
        if (appState.vaultFlora.size > 0) {
          let hitFlora = false;
          for (const f of appState.vaultFlora) {
            if (isl.flora.includes(f)) hitFlora = true;
          }
          if (!hitFlora) return false;
        }
        if (!q) return true;
        return (
          isl.name.toLowerCase().includes(q) ||
          isl.tagline.toLowerCase().includes(q) ||
          isl.location.toLowerCase().includes(q) ||
          isl.items.some(it => it.toLowerCase().includes(q))
        );
      });

      const totalItems = matched.reduce((acc, i) => acc + i.items.length, 0);
      if (count) count.textContent = `顯示 ${matched.length} / 15 大核心主題（共 ${totalItems} 項規劃細項）`;

      if (!matched.length) {
        list.innerHTML = `<div style="padding:28px;text-align:center;color:var(--ink-muted);background:var(--surface);border-radius:14px;border:1px solid var(--line);">找不到符合「${appState.vaultQuery}」的條目，試試搜尋「第31條」、「公墓」、「PVP」、「OECM」或「降溫」。</div>`;
        return;
      }

      list.innerHTML = matched.map(isl => {
        const isOpen = appState.openVaultIds.has(isl.id) || Boolean(q);
        const relSyns = D.synergies.filter(s => s.from === isl.id || s.to === isl.id);
        return `
          <article class="vault-card ${isOpen ? 'is-open' : ''}" id="vault_${isl.id}">
            <button type="button" class="vault-card-btn" data-vault-toggle="${isl.id}" aria-expanded="${isOpen ? 'true' : 'false'}">
              <div class="vault-card-left">
                <span class="vault-num">${isl.num}</span>
                <div>
                  <h3 class="vault-name">${isl.name}</h3>
                  <p class="vault-tagline">${isl.tagline}</p>
                </div>
              </div>
              <div class="vault-meta-right">
                <span class="mono">${isl.items.length} 項</span>
                <span>${isOpen ? '▴' : '▾'}</span>
              </div>
            </button>
            <div class="vault-body">
              <div class="vault-loc">📍 ${isl.location} ｜ <span class="mono">${isl.phaseLabel}</span> ｜ FLORA：${isl.flora.join(' / ')}</div>
              <ul class="vault-items">
                ${isl.items.map((it, idx) => `
                  <li>
                    <span class="vault-item-idx">0${idx + 1}</span>
                    <span>${it}</span>
                  </li>
                `).join('')}
              </ul>
              <div class="vault-syns">
                <div class="vault-syns-title">串聯協作線（${relSyns.length} 條）</div>
                <div style="display:grid;gap:8px;">
                  ${relSyns.map(s => {
                    const otherId = s.from === isl.id ? s.to : s.from;
                    const other = islandById[otherId];
                    return `
                      <div class="syn-card">
                        <div class="syn-top">
                          <span>${s.id}｜${s.tag}</span>
                          <button type="button" class="btn btn-ghost btn-sm" style="padding:0;font-size:0.76rem;color:var(--forest-mid);" data-open-vault="${otherId}">前往 ${other.num} ${other.short} ↗</button>
                        </div>
                        <div class="syn-title">${s.title}</div>
                        <p class="syn-detail">${s.detail}</p>
                      </div>
                    `;
                  }).join('')}
                </div>
              </div>
            </div>
          </article>
        `;
      }).join('');
    } else {
      const matched = D.synergies.filter(s => {
        if (!q) return true;
        return (
          s.title.toLowerCase().includes(q) ||
          s.detail.toLowerCase().includes(q) ||
          s.tag.toLowerCase().includes(q) ||
          s.id.toLowerCase().includes(q)
        );
      });
      if (count) count.textContent = `顯示 ${matched.length} / 24 條跨領域協作關係`;

      list.innerHTML = matched.map(s => {
        const a = islandById[s.from];
        const b = islandById[s.to];
        return `
          <article class="syn-card">
            <div class="syn-top">
              <span>${s.id}｜${s.tag}</span>
              <span>${a.num} ${a.short} → ${b.num} ${b.short}</span>
            </div>
            <h3 class="syn-title">${s.title}</h3>
            <p class="syn-detail">${s.detail}</p>
          </article>
        `;
      }).join('');
    }
  }

  function setResearchTab(tabId) {
    const valid = ['models', 'blueprint', 'briefing'];
    const targetTab = valid.includes(tabId) ? tabId : 'models';
    document.querySelectorAll('[data-research-tab]').forEach(btn => {
      const active = btn.dataset.researchTab === targetTab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    document.querySelectorAll('[data-research-panel]').forEach(panel => {
      panel.classList.toggle('is-active', panel.dataset.researchPanel === targetTab);
    });
  }

  function syncResearchFromHash(shouldScroll) {
    const h = window.location.hash;
    const map = {
      '#stage-sandboxes': 'models',
      '#stage-compare': 'models',
      '#stage-vault': 'blueprint',
      '#stage-kol': 'briefing'
    };
    if (!map[h]) return;
    setResearchTab(map[h]);
    if (shouldScroll) {
      const target = document.getElementById(h === '#stage-compare' ? 'stage-compare' : 'stage-research');
      if (target) {
        requestAnimationFrame(() => target.scrollIntoView({ behavior: 'smooth', block: 'start' }));
      }
    }
  }

  function openVaultTheme(themeId) {
    setResearchTab('blueprint');
    appState.vaultTab = 'themes';
    appState.vaultFlora.clear();
    appState.vaultQuery = '';
    const input = document.getElementById('vaultSearchInput');
    if (input) input.value = '';
    appState.openVaultIds.add(themeId);
    renderVault();

    const target = document.getElementById(`vault_${themeId}`);
    if (target) {
      requestAnimationFrame(() => {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        target.style.boxShadow = '0 0 0 3px rgba(26, 92, 70, 0.35)';
        setTimeout(() => { target.style.boxShadow = ''; }, 1800);
      });
    }
  }

  // ========================================================================
  // SHARE MODAL & QUICK GLOSSARY MODAL
  // ========================================================================
  function openShareModal(customText) {
    const modal = document.getElementById('shareModal');
    const ta = document.getElementById('shareTextInput');
    if (ta) {
      ta.value =
        customText ||
        '🌿 不是再蓋一座大公園，而是用「國家植物園」翻轉田尾 1,002 公頃花鄉！3 分鐘互動拆解行政法人、前店後廠與財務黃金三角，一次看懂《田尾方舟-國家植物園計畫》！#田尾方舟 #國家植物園';
    }
    if (modal) modal.classList.add('is-open');
  }

  function openGlossaryModal(termId) {
    const item = D.glossary.find(g => g.id === termId) || D.glossary[0];
    const modal = document.getElementById('glossaryModal');
    const body = document.getElementById('glossaryModalBody');
    const title = document.getElementById('glossaryModalTitle');
    if (title) title.textContent = `3 秒白話翻譯｜${item.term}`;
    if (body) {
      body.innerHTML = `
        <div class="mono" style="font-size:0.78rem;font-weight:700;color:var(--amber);">${item.code}</div>
        <p style="margin:0;font-size:1rem;font-weight:700;color:var(--ink);">${item.metaphor}</p>
        <p style="margin:0;font-size:0.9rem;color:var(--ink-secondary);padding:12px 14px;background:var(--surface-sage);border-radius:10px;">
          <strong>為什麼關鍵：</strong>${item.why}
        </p>
        <div style="display:flex;justify-content:flex-end;gap:8px;padding-top:4px;">
          <button type="button" class="btn btn-primary btn-sm" data-open-vault="${item.vaultId}" data-close-modal="glossaryModal">🔍 查看完整政策細項</button>
        </div>
      `;
    }
    if (modal) modal.classList.add('is-open');
  }

  function closeModal(id) {
    const m = document.getElementById(id);
    if (m) m.classList.remove('is-open');
  }

  // ========================================================================
  // EVENT DELEGATION & BOOTSTRAP
  // ========================================================================
  document.addEventListener('click', e => {
    const el = e.target.closest('button, [data-stake-pick], .modal-backdrop');
    if (!el) return;

    // Close modal on backdrop click
    if (el.classList.contains('modal-backdrop') && e.target === el) {
      el.classList.remove('is-open');
      return;
    }

    if (el.dataset.closeModal) {
      closeModal(el.dataset.closeModal);
    }

    if (el.dataset.heroScene) {
      const scene = el.dataset.heroScene;
      const stage = document.getElementById('heroStage');
      if (stage) stage.dataset.scene = scene;
      document.querySelectorAll('[data-hero-scene]').forEach(btn => {
        const active = btn.dataset.heroScene === scene;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      const cap = document.getElementById('heroSceneCaption');
      if (scene === 'night') {
        if (cap) cap.textContent = '星光視角｜南非 Kirstenbosch 式草地音樂會 × 夜宿田尾花海二日慢旅';
      } else {
        if (cap) cap.textContent = '晨光視角｜透明巨蛋室內空中步道 × 降溫 2–8°C 綠蔭單車慢旅';
      }
      return;
    }

    if (el.dataset.homeQuizAns !== undefined) {
      answerHomeQuiz(el.dataset.homeQuizAns === 'true');
      return;
    }

    if (el.hasAttribute('data-home-quiz-next')) {
      homeQuiz.idx++;
      renderHomeQuiz();
      return;
    }

    if (el.hasAttribute('data-home-quiz-restart')) {
      startHomeQuiz(true);
      return;
    }

    if (el.dataset.hubFaqToggle) {
      const id = el.dataset.hubFaqToggle;
      if (openHubFaqIds.has(id)) openHubFaqIds.delete(id);
      else openHubFaqIds.add(id);
      markMilestone('myth');
      renderHomeFaqHub();
      return;
    }

    if (el.dataset.compareGlobal) {
      setGlobalCompare(el.dataset.compareGlobal);
      return;
    }

    if (el.dataset.flipCompare) {
      flipSingleCompare(el.dataset.flipCompare);
      return;
    }

    if (el.dataset.researchTab) {
      setResearchTab(el.dataset.researchTab);
      return;
    }

    if (el.dataset.sandboxTab) {
      setSandbox(el.dataset.sandboxTab);
      return;
    }

    if (el.dataset.govPick) {
      appState.activeGovId = el.dataset.govPick;
      markMilestone('gov');
      renderGovSandbox();
      return;
    }

    if (el.dataset.finPreset) {
      applyFinancePreset(el.dataset.finPreset);
      return;
    }

    if (el.dataset.stakePick) {
      appState.activeStakeId = el.dataset.stakePick;
      markMilestone('stake');
      renderStakeholders();
      return;
    }

    if (el.dataset.kolPick) {
      appState.activeKolId = el.dataset.kolPick;
      appState.openQaIdx = 0;
      markMilestone('kol');
      renderKolToolkit();
      return;
    }

    if (el.dataset.copyHook !== undefined) {
      const track = D.kolTracks.find(t => t.id === appState.activeKolId) || D.kolTracks[0];
      const hookText = track.hooks[Number(el.dataset.copyHook)];
      if (hookText) copyText(hookText, '已複製開場金句！');
      return;
    }

    if (el.dataset.qaToggle !== undefined) {
      const idx = Number(el.dataset.qaToggle);
      appState.openQaIdx = appState.openQaIdx === idx ? -1 : idx;
      renderKolToolkit();
      return;
    }

    if (el.dataset.vaultTab) {
      appState.vaultTab = el.dataset.vaultTab;
      renderVault();
      return;
    }

    if (el.dataset.floraChip) {
      const k = el.dataset.floraChip;
      if (k === 'ALL') {
        appState.vaultFlora.clear();
      } else if (appState.vaultFlora.has(k)) {
        appState.vaultFlora.delete(k);
      } else {
        appState.vaultFlora.add(k);
      }
      renderVault();
      return;
    }

    if (el.dataset.vaultToggle) {
      const id = el.dataset.vaultToggle;
      if (appState.openVaultIds.has(id)) appState.openVaultIds.delete(id);
      else appState.openVaultIds.add(id);
      renderVault();
      return;
    }

    if (el.dataset.openVault) {
      openVaultTheme(el.dataset.openVault);
      return;
    }

    if (el.dataset.term) {
      openGlossaryModal(el.dataset.term);
      return;
    }

    if (el.id === 'btnOpenShare' || el.id === 'btnFooterShare') {
      openShareModal();
      return;
    }

    if (el.id === 'btnShareFb') {
      const text = document.getElementById('shareTextInput')?.value?.trim() || '';
      window.open(
        `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(D.canonicalUrl)}&quote=${encodeURIComponent(text)}`,
        '_blank',
        'noopener,noreferrer,width=640,height=600'
      );
      showToast('已開啟 Facebook 分享視窗');
      return;
    }

    if (el.id === 'btnShareThreads') {
      const text = `${document.getElementById('shareTextInput')?.value?.trim() || ''}\n${D.shortShareUrl}`;
      window.open(
        `https://www.threads.net/intent/post?text=${encodeURIComponent(text)}`,
        '_blank',
        'noopener,noreferrer,width=640,height=640'
      );
      showToast('已開啟 Threads 發文視窗');
      return;
    }

    if (el.id === 'btnShareLine') {
      const text = `${document.getElementById('shareTextInput')?.value?.trim() || ''}\n${D.shortShareUrl}`;
      window.open(
        `https://line.me/R/share?text=${encodeURIComponent(text)}`,
        '_blank',
        'noopener,noreferrer,width=600,height=560'
      );
      showToast('已開啟 LINE 分享視窗');
      return;
    }

    if (el.id === 'btnCopyShare') {
      const text = `${document.getElementById('shareTextInput')?.value?.trim() || ''}\n${D.shortShareUrl}`;
      copyText(text, '已複製分享文案與短網址！');
    }
  });

  // Keyboard support for SVG stakeholder nodes & ESC modal close
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-backdrop.is-open').forEach(m => m.classList.remove('is-open'));
    }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset && e.target.dataset.stakePick) {
      e.preventDefault();
      appState.activeStakeId = e.target.dataset.stakePick;
      markMilestone('stake');
      renderStakeholders();
    }
  });

  // Finance sliders input listeners
  ['Gov', 'Rev', 'Esg'].forEach(label => {
    const key = label.toLowerCase();
    const input = document.getElementById('range' + label);
    if (input) {
      input.addEventListener('input', e => updateFinanceSliders(key, e.target.value));
    }
  });

  // Vault search listeners
  const vaultSearch = document.getElementById('vaultSearchInput');
  if (vaultSearch) {
    vaultSearch.addEventListener('input', e => {
      appState.vaultQuery = e.target.value;
      renderVault();
    });
  }
  const vaultClear = document.getElementById('vaultClearBtn');
  if (vaultClear) {
    vaultClear.addEventListener('click', () => {
      appState.vaultQuery = '';
      if (vaultSearch) vaultSearch.value = '';
      renderVault();
    });
  }

  // Sync Deep Research tab on hash navigation (#stage-sandboxes, #stage-vault, #stage-kol)
  window.addEventListener('hashchange', () => syncResearchFromHash(true));

  // Initial render
  startHomeQuiz();
  renderHomeFaqHub();
  renderMyths();
  renderComparisons();
  renderGovSandbox();
  renderFinanceSandbox();
  renderStakeholders();
  renderGlossaryAndRoadmap();
  renderKolToolkit();
  renderVault();
  syncResearchFromHash(true);
  updateProgressUI();
})();
