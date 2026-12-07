/* ==========================================================================
   田尾方舟 100 問｜互動邏輯（Vanilla JS，零建置）
   功能：關鍵字搜尋、分類篩選、TOP 10、手風琴、單題直達 (#Q023)、
         一鍵複製回覆、複製單題連結、隨機 5 題小考
   ========================================================================== */
(function () {
  'use strict';

  var DATA = window.FAQ_DATA;
  if (!DATA) return;

  var PAGE_URL = 'https://shujaychang-code.github.io/tianwei-ark-island/faq100.html';
  var QUIZ_LEN = 5;

  var catMap = {};
  DATA.categories.forEach(function (c) { catMap[c.id] = c; });
  var itemMap = {};
  DATA.items.forEach(function (it) { itemMap[it.id] = it; });

  var state = {
    query: '',
    cat: 'all',
    topOnly: false,
    open: {}
  };

  var $ = function (id) { return document.getElementById(id); };
  var listEl = $('faqList');
  var catsEl = $('faqCats');
  var searchEl = $('faqSearch');
  var clearEl = $('faqSearchClear');
  var topEl = $('faqTopToggle');
  var countEl = $('faqResultCount');
  var toastEl = $('toast');

  /* ---------------- Utilities ---------------- */
  function esc(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function escRe(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function terms() {
    return state.query.trim().split(/\s+/).filter(Boolean);
  }

  function highlight(text) {
    var safe = esc(text);
    var t = terms();
    if (!t.length) return safe;
    var re = new RegExp('(' + t.map(function (x) { return escRe(esc(x)); }).join('|') + ')', 'gi');
    return safe.replace(re, '<mark class="faq-hl">$1</mark>');
  }

  var toastTimer;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-visible'); }, 2200);
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }

  function copyText(text, okMsg) {
    var done = function () { showToast(okMsg); };
    var fail = function () {
      if (fallbackCopy(text)) done();
      else showToast('⚠️ 無法自動複製，請長按選取文字');
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, fail);
    } else {
      fail();
    }
  }

  function replyText(it) {
    return '【田尾方舟 100 問｜' + it.id + '】' + it.q + '\n' +
      '👉 ' + it.s + '\n' +
      it.a + '\n' +
      '（依據：' + it.b + '）\n' +
      '🔗 ' + PAGE_URL + '#' + it.id;
  }

  /* ---------------- Filtering ---------------- */
  function matches(it) {
    if (state.topOnly && !it.top) return false;
    if (state.cat !== 'all' && it.cat !== state.cat) return false;
    var t = terms();
    if (!t.length) return true;
    var hay = (it.id + ' ' + it.q + ' ' + it.s + ' ' + it.a + ' ' + it.b + ' ' + (it.kw || '')).toLowerCase();
    return t.every(function (x) { return hay.indexOf(x.toLowerCase()) !== -1; });
  }

  // Counts per category ignore the category filter itself (so chips show what you'd get)
  function catCounts() {
    var counts = { all: 0 };
    var saveCat = state.cat;
    state.cat = 'all';
    DATA.items.forEach(function (it) {
      if (!matches(it)) return;
      counts.all++;
      counts[it.cat] = (counts[it.cat] || 0) + 1;
    });
    state.cat = saveCat;
    return counts;
  }

  /* ---------------- Rendering ---------------- */
  function renderCats() {
    var counts = catCounts();
    var html = '<button type="button" class="filter-chip' + (state.cat === 'all' ? ' is-active' : '') +
      '" data-faq-cat="all">全部<span class="faq-chip-count">' + counts.all + '</span></button>';
    DATA.categories.forEach(function (c) {
      html += '<button type="button" class="filter-chip' + (state.cat === c.id ? ' is-active' : '') +
        '" data-faq-cat="' + c.id + '">' + c.icon + ' ' + esc(c.name) +
        '<span class="faq-chip-count">' + (counts[c.id] || 0) + '</span></button>';
    });
    catsEl.innerHTML = html;
  }

  var CHEVRON = '<svg class="faq-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

  function itemHTML(it) {
    var open = !!state.open[it.id];
    return '<article class="faq-item' + (open ? ' is-open' : '') + '" id="' + it.id + '" data-faq-item="' + it.id + '">' +
      '<button type="button" class="faq-q" data-faq-toggle="' + it.id + '" aria-expanded="' + open + '" aria-controls="' + it.id + '-body">' +
        '<span class="faq-qid">' + it.id + '</span>' +
        '<span class="faq-qtext">' + highlight(it.q) + (it.top ? '<span class="faq-hot">🔥 尖銳 TOP 10</span>' : '') + '</span>' +
        CHEVRON +
      '</button>' +
      '<div class="faq-body" id="' + it.id + '-body">' +
        '<p class="faq-short"><span class="faq-short-label">白話</span><span>' + highlight(it.s) + '</span></p>' +
        '<p class="faq-answer">' + highlight(it.a) + '</p>' +
        '<p class="faq-basis"><b>依據：</b>' + highlight(it.b) + '</p>' +
        '<div class="faq-actions">' +
          '<button type="button" class="btn btn-primary btn-sm" data-faq-copy="' + it.id + '">📋 一鍵複製回覆</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-faq-link="' + it.id + '">🔗 複製單題連結</button>' +
          '<a class="btn btn-ghost btn-sm" href="index.html#stage-vault">查證 88 項細項 ↗</a>' +
        '</div>' +
      '</div>' +
    '</article>';
  }

  function renderList() {
    var visible = DATA.items.filter(matches);
    countEl.innerHTML = '顯示 <strong>' + visible.length + '</strong> / ' + DATA.items.length + ' 題' +
      (state.topOnly ? '｜🔥 TOP 10' : '') +
      (state.query.trim() ? '｜關鍵字「' + esc(state.query.trim()) + '」' : '');

    if (!visible.length) {
      listEl.innerHTML = '<div class="faq-empty"><p>找不到相關題目 🌱<br>試試「公墓」「門票」「花農」「錢」「塞車」等關鍵字。</p>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-faq-reset>清除所有條件</button></div>';
      return;
    }

    var html = '';
    DATA.categories.forEach(function (c) {
      var group = visible.filter(function (it) { return it.cat === c.id; });
      if (!group.length) return;
      html += '<section class="faq-group" aria-label="' + esc(c.name) + '">' +
        '<h2 class="faq-group-title">' + c.icon + ' ' + esc(c.name) + ' <span class="mono">' + group.length + ' 題</span></h2>' +
        '<div class="faq-items">' + group.map(itemHTML).join('') + '</div></section>';
    });
    listEl.innerHTML = html;
  }

  function render() {
    renderCats();
    renderList();
    topEl.classList.toggle('is-active', state.topOnly);
    topEl.setAttribute('aria-pressed', String(state.topOnly));
    clearEl.hidden = !state.query;
  }

  function resetFilters() {
    state.query = '';
    state.cat = 'all';
    state.topOnly = false;
    searchEl.value = '';
  }

  /* ---------------- Accordion & deep link ---------------- */
  function setOpen(id, open) {
    state.open[id] = open;
    var el = $(id);
    if (!el) return;
    el.classList.toggle('is-open', open);
    var btn = el.querySelector('[data-faq-toggle]');
    if (btn) btn.setAttribute('aria-expanded', String(open));
  }

  function setAll(open) {
    DATA.items.filter(matches).forEach(function (it) { setOpen(it.id, open); });
  }

  function goTo(id, smooth) {
    if (!itemMap[id]) return;
    var it = itemMap[id];
    if (!matches(it)) { resetFilters(); render(); }
    setOpen(id, true);
    var el = $(id);
    if (!el) return;
    requestAnimationFrame(function () {
      el.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
      el.classList.remove('is-target');
      void el.offsetWidth;
      el.classList.add('is-target');
    });
  }

  function handleHash(smooth) {
    var h = (location.hash || '').toUpperCase();
    if (/^#Q\d{3}$/.test(h)) {
      goTo(h.slice(1), smooth);
    } else if (h === '#TOP10') {
      resetFilters();
      state.topOnly = true;
      render();
      var tb = $('faqToolbar');
      if (tb) tb.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
    } else if (/^#CAT-[A-Z]+$/.test(h)) {
      var cid = h.slice(5).toLowerCase();
      if (catMap[cid]) {
        resetFilters();
        state.cat = cid;
        render();
        var tbCat = $('faqToolbar');
        if (tbCat) tbCat.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
      }
    } else if (h === '#QUIZ') {
      var qz = $('faqQuiz');
      if (qz) qz.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
    }
  }

  /* ---------------- Quiz (non-repeating shuffled deck) ---------------- */
  var quiz = { deck: [], picks: [], idx: 0, answers: [], lastRefs: [], round: 0 };
  var quizBody = $('faqQuizBody');
  var quizDots = $('faqQuizDots');

  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function scrollQuizIntoView() {
    var box = $('faqQuiz');
    if (!box) return;
    requestAnimationFrame(function () {
      box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  function startQuiz(shouldScroll) {
    if (quiz.deck.length < QUIZ_LEN) {
      var prev = quiz.lastRefs;
      var inDeck = {};
      quiz.deck.forEach(function (q) { inDeck[q.ref] = true; });
      var pool = shuffle(DATA.quiz).filter(function (q) { return !inDeck[q.ref]; });
      var fresh = pool.filter(function (q) { return prev.indexOf(q.ref) === -1; });
      var recent = pool.filter(function (q) { return prev.indexOf(q.ref) !== -1; });
      quiz.deck = quiz.deck.concat(fresh).concat(recent);
    }
    quiz.picks = quiz.deck.splice(0, QUIZ_LEN);
    quiz.lastRefs = quiz.picks.map(function (q) { return q.ref; });
    quiz.round++;
    quiz.idx = 0;
    quiz.answers = [];
    renderQuiz();
    if (shouldScroll) {
      scrollQuizIntoView();
      showToast('✨ 已進入第 ' + quiz.round + ' 輪全新 5 題！');
    }
  }

  function renderDots() {
    var html = '';
    for (var i = 0; i < QUIZ_LEN; i++) {
      var cls = 'faq-quiz-dot';
      if (i < quiz.answers.length) cls += quiz.answers[i] ? ' is-right' : ' is-wrong';
      else if (i === quiz.idx) cls += ' is-current';
      html += '<span class="' + cls + '"></span>';
    }
    quizDots.innerHTML = html;
  }

  function renderQuiz() {
    renderDots();
    if (quiz.idx >= QUIZ_LEN) return renderQuizResult();
    var q = quiz.picks[quiz.idx];
    var roundTag = quiz.round > 1 ? '第 ' + quiz.round + ' 輪・' : '';
    quizBody.innerHTML =
      '<div class="faq-quiz-card">' +
        '<div class="faq-quiz-step">' + roundTag + '第 ' + (quiz.idx + 1) + ' / ' + QUIZ_LEN + ' 題｜是對還是錯？</div>' +
        '<p class="faq-quiz-statement">「' + esc(q.st) + '」</p>' +
        '<div class="faq-quiz-actions">' +
          '<button type="button" class="faq-quiz-btn" data-quiz-answer="true">⭕ 對</button>' +
          '<button type="button" class="faq-quiz-btn" data-quiz-answer="false">❌ 錯</button>' +
        '</div>' +
        '<div id="faqQuizFeedback"></div>' +
      '</div>';
  }

  function answerQuiz(val) {
    if (quiz.answers.length > quiz.idx) return;
    var q = quiz.picks[quiz.idx];
    var right = (val === q.ans);
    quiz.answers.push(right);
    var ref = itemMap[q.ref];
    quizBody.querySelectorAll('[data-quiz-answer]').forEach(function (b) {
      b.disabled = true;
      if ((b.getAttribute('data-quiz-answer') === 'true') === val) b.classList.add('is-picked');
    });
    var last = quiz.idx === QUIZ_LEN - 1;
    $('faqQuizFeedback').innerHTML =
      '<div class="faq-quiz-feedback ' + (right ? 'is-right' : 'is-wrong') + '">' +
        '<p class="faq-quiz-verdict">' + (right ? '✅ 答對了！' : '🤔 差一點！') + '正確答案是「' + (q.ans ? '對' : '錯') + '」</p>' +
        (ref ? '<p>' + esc(ref.s) + '</p>' : '') +
        '<div class="faq-quiz-foot">' +
          '<button type="button" class="btn btn-primary btn-sm" data-quiz-next>' + (last ? '看我的成績 →' : '下一題 →') + '</button>' +
          (ref ? '<a class="btn btn-ghost btn-sm" href="#' + ref.id + '">看完整解答 ' + ref.id + ' ↓</a>' : '') +
        '</div>' +
      '</div>';
    renderDots();
  }

  function renderQuizResult() {
    var score = quiz.answers.filter(Boolean).length;
    var pct = Math.round(score / QUIZ_LEN * 100);
    var comment = pct === 100 ? '🌳 全部猜對！你對田尾方舟的規劃已經非常熟悉了。'
      : pct >= 60 ? '🌿 猜對大半！把有興趣的題目點開看看就更完整。'
      : '🌱 很多細節沒看過規劃本來就猜不到——下面 100 問一次幫你講清楚。';
    var review = quiz.picks.map(function (q, i) {
      return '<li><span>' + (quiz.answers[i] ? '✅' : '❌') + '</span><span>' + esc(q.st) +
        '（' + (q.ans ? '對' : '錯') + '）</span><a href="#' + q.ref + '">' + q.ref + ' ↓</a></li>';
    }).join('');
    var rem = quiz.deck.length;
    var nextLabel = rem >= QUIZ_LEN
      ? '🔄 再測 5 題（還有 ' + rem + ' 題未測）'
      : '🔄 ' + DATA.quiz.length + ' 題全破！重新洗牌再測 5 題';
    quizBody.innerHTML =
      '<div class="faq-quiz-card faq-quiz-result">' +
        '<div class="faq-quiz-score">' + score + '<small> / ' + QUIZ_LEN + '</small></div>' +
        '<p class="faq-quiz-comment">猜對 ' + score + ' / ' + QUIZ_LEN + ' 題　' + comment + '</p>' +
        '<ul class="faq-quiz-review">' + review + '</ul>' +
        '<div class="faq-quiz-foot" style="justify-content:center">' +
          '<button type="button" class="btn btn-primary btn-sm" data-quiz-restart>' + nextLabel + '</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-quiz-share>📤 分享快問快答給朋友</button>' +
        '</div>' +
      '</div>';
    scrollQuizIntoView();
  }

  /* ---------------- Events ---------------- */
  var searchTimer;
  searchEl.addEventListener('input', function () {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () {
      state.query = searchEl.value;
      render();
    }, 120);
  });

  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-faq-cat],[data-faq-toggle],[data-faq-copy],[data-faq-link],[data-faq-reset],[data-faq-expand],[data-quiz-answer],[data-quiz-next],[data-quiz-restart],[data-quiz-share],[data-faq-share],#faqTopToggle,#faqSearchClear,#faqBackTop,a[href^="#Q"]');
    if (!t) return;

    if (t.matches('a[href^="#Q"]')) {
      var id = t.getAttribute('href').slice(1);
      if (itemMap[id]) {
        e.preventDefault();
        history.replaceState(null, '', '#' + id);
        goTo(id, true);
      }
      return;
    }
    if (t.hasAttribute('data-faq-cat')) {
      state.cat = t.getAttribute('data-faq-cat');
      render();
      return;
    }
    if (t.id === 'faqTopToggle') {
      state.topOnly = !state.topOnly;
      render();
      return;
    }
    if (t.id === 'faqSearchClear') {
      searchEl.value = '';
      state.query = '';
      render();
      searchEl.focus();
      return;
    }
    if (t.id === 'faqBackTop') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (t.hasAttribute('data-faq-reset')) {
      resetFilters();
      render();
      return;
    }
    if (t.hasAttribute('data-faq-expand')) {
      setAll(t.getAttribute('data-faq-expand') === 'open');
      return;
    }
    if (t.hasAttribute('data-faq-toggle')) {
      var tid = t.getAttribute('data-faq-toggle');
      var willOpen = !state.open[tid];
      setOpen(tid, willOpen);
      if (willOpen) history.replaceState(null, '', '#' + tid);
      return;
    }
    if (t.hasAttribute('data-faq-copy')) {
      copyText(replyText(itemMap[t.getAttribute('data-faq-copy')]), '📋 已複製回覆，可直接貼到留言或 LINE');
      return;
    }
    if (t.hasAttribute('data-faq-link')) {
      copyText(PAGE_URL + '#' + t.getAttribute('data-faq-link'), '🔗 已複製單題直達連結');
      return;
    }
    if (t.hasAttribute('data-quiz-answer')) {
      answerQuiz(t.getAttribute('data-quiz-answer') === 'true');
      return;
    }
    if (t.hasAttribute('data-quiz-next')) {
      quiz.idx++;
      renderQuiz();
      return;
    }
    if (t.hasAttribute('data-quiz-restart')) {
      startQuiz(true);
      return;
    }
    if (t.hasAttribute('data-quiz-share')) {
      var score = quiz.answers.filter(Boolean).length;
      copyText('我玩了《田尾方舟 100 問》「隨機五題　快問快答」，猜對 ' + score + ' / ' + QUIZ_LEN + ' 題！一起來試試看 👉 ' + PAGE_URL + '#quiz',
        '📤 已複製分享邀請文字');
      return;
    }
    if (t.hasAttribute('data-faq-share')) {
      var shareData = { title: '田尾方舟100問', text: '田尾方舟國家植物園計畫白話問答', url: PAGE_URL };
      if (navigator.share) {
        navigator.share(shareData).catch(function () {});
      } else {
        copyText(shareData.text + ' 👉 ' + PAGE_URL, '📤 已複製本頁連結');
      }
    }
  });

  window.addEventListener('hashchange', function () { handleHash(true); });

  var backTop = $('faqBackTop');
  window.addEventListener('scroll', function () {
    if (backTop) backTop.classList.toggle('is-visible', window.scrollY > 900);
  }, { passive: true });

  /* ---------------- Init ---------------- */
  render();
  startQuiz();
  if (location.hash) {
    // Wait for fonts/layout so the scroll target is accurate
    setTimeout(function () { handleHash(false); }, 60);
  }
})();
