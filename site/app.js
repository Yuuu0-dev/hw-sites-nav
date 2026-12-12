/* 硬件工程师资源导航 —— 纯前端，无依赖 */
(function () {
  'use strict';

  var DATA = (window.SITES_DATA && window.SITES_DATA.data) || [];
  var META = (window.SITES_DATA && window.SITES_DATA.meta) || {};

  var CAT_ORDER = [
    '采购分销', '数据手册', '芯片原厂', 'EDA仿真', 'PCB制造', '开源硬件', '嵌入式',
    '社区论坛', '技术问答', '学习教程', '资讯媒体', '标准认证', '测试测量', '信号电源完整性',
    '射频天线', '机械热设计', '效率工具', '代码数据', '无源连接器', '传感器光电', '电源电池', '职业招聘'
  ];

  var REGION = {
    '全球': '全球', 'CN': '中国', 'US': '美国', 'EU': '欧洲', 'JP': '日本', 'TW': '中国台湾',
    'KR': '韩国', 'IN': '印度', 'CA': '加拿大', 'AU': '澳大利亚', 'GB': '英国', 'DE': '德国',
    'IL': '以色列', 'SG': '新加坡', 'RU': '俄罗斯', 'FR': '法国', 'CH': '瑞士', 'SE': '瑞典'
  };

  var LS_FAV = 'hw-nav-favs';
  var LS_THEME = 'hw-nav-theme';
  var CHUNK = 60;
  var grid = document.getElementById('grid');
  var emptyEl = document.getElementById('empty');
  var infoEl = document.getElementById('resultInfo');
  var sentinel = document.getElementById('sentinel');
  var qInput = document.getElementById('q');
  var clearQ = document.getElementById('clearQ');
  var regionSel = document.getElementById('region');
  var catsEl = document.getElementById('cats');
  var favBtn = document.getElementById('favBtn');
  var favCountEl = document.getElementById('favCount');
  var randomBtn = document.getElementById('randomBtn');
  var resetBtn = document.getElementById('resetBtn');
  var themeBtn = document.getElementById('themeBtn');
  var topBtn = document.getElementById('topBtn');
  var heroSub = document.getElementById('heroSub');
  var genDate = document.getElementById('genDate');

  var favs = new Set(load(LS_FAV, []));
  var state = { q: '', cat: '全部', region: '全部', favOnly: false };
  var list = [];
  var rendered = 0;
  var observer = null;

  /* ---------------- 工具 ---------------- */
  function load(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(n) { return n.toLocaleString('zh-CN'); }
  function hostOf(url) {
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return url; }
  }
  function hue(text) {
    var h = 0;
    for (var i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 360;
    return h;
  }

  /* ---------------- 主题 ---------------- */
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    themeBtn.textContent = theme === 'dark' ? '☀️' : '🌙';
    themeBtn.setAttribute('aria-label', theme === 'dark' ? '切换为浅色主题' : '切换为深色主题');
    save(LS_THEME, theme);
  }
  (function initTheme() {
    var saved = load(LS_THEME, null);
    if (saved === 'dark' || saved === 'light') { applyTheme(saved); return; }
    var dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(dark ? 'dark' : 'light');
  })();
  themeBtn.addEventListener('click', function () {
    applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  });

  /* ---------------- 侧栏分类 ---------------- */
  function catCount(cat) {
    return (META.catCount && META.catCount[cat]) || 0;
  }
  function buildCats() {
    var cats = CAT_ORDER.filter(function (c) { return catCount(c) > 0; });
    CAT_ORDER.forEach(function (c) { if (catCount(c) === 0) cats.push(c); });

    var all = document.createElement('button');
    all.className = 'cat';
    all.type = 'button';
    all.dataset.cat = '全部';
    all.innerHTML = '<span class="label"><span class="dot" style="--dot:#2f6fed"></span><span>全部</span></span>' +
      '<span class="n">' + fmt(DATA.length) + '</span>';
    all.addEventListener('click', function () { setCat('全部'); });
    catsEl.appendChild(all);

    cats.forEach(function (cat) {
      var btn = document.createElement('button');
      btn.className = 'cat';
      btn.type = 'button';
      btn.dataset.cat = cat;
      btn.innerHTML = '<span class="label"><span class="dot" style="--dot:hsl(' + hue(cat) + ' 62% 54%)"></span>' +
        '<span>' + esc(cat) + '</span></span><span class="n">' + fmt(catCount(cat)) + '</span>';
      btn.addEventListener('click', function () { setCat(cat); });
      catsEl.appendChild(btn);
    });
  }

  function syncCats() {
    Array.prototype.forEach.call(catsEl.children, function (btn) {
      btn.setAttribute('aria-current', btn.dataset.cat === state.cat ? 'true' : 'false');
    });
    var active = catsEl.querySelector('[aria-current="true"]');
    if (active && active.scrollIntoView && window.innerWidth <= 980) {
      active.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
  }

  /* ---------------- 地区下拉 ---------------- */
  function buildRegions() {
    var counts = {};
    DATA.forEach(function (d) { counts[d.region] = (counts[d.region] || 0) + 1; });
    var order = ['全球', 'CN', 'US', 'EU', 'JP', 'TW', 'KR', 'IN', 'CA', 'AU'];
    var rest = Object.keys(counts).filter(function (r) { return order.indexOf(r) < 0; }).sort();

    var optAll = document.createElement('option');
    optAll.value = '全部';
    optAll.textContent = '全部地区';
    regionSel.appendChild(optAll);

    order.concat(rest).forEach(function (r) {
      if (!counts[r]) return;
      var opt = document.createElement('option');
      opt.value = r;
      opt.textContent = (REGION[r] || r) + '（' + counts[r] + '）';
      regionSel.appendChild(opt);
    });
  }

  /* ---------------- 过滤 ---------------- */
  function getFiltered() {
    var q = state.q.trim().toLowerCase();
    return DATA.filter(function (d) {
      if (state.cat !== '全部' && d.cat !== state.cat) return false;
      if (state.region !== '全部' && d.region !== state.region) return false;
      if (state.favOnly && !favs.has(d.id)) return false;
      if (!q) return true;
      return (d.name + ' ' + d.url + ' ' + d.tags + ' ' + d.note + ' ' + d.cat + ' ' + d.type)
        .toLowerCase().indexOf(q) >= 0;
    });
  }

  /* ---------------- 卡片 ---------------- */
  function makeCard(d) {
    var card = document.createElement('article');
    card.className = 'card';
    card.style.setProperty('--dot', 'hsl(' + hue(d.cat) + ' 62% 54%)');

    var a = document.createElement('a');
    a.className = 'card-main';
    a.href = d.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.setAttribute('aria-label', d.name + '（在新标签打开）');

    var head = document.createElement('div');
    head.className = 'card-head';
    var h3 = document.createElement('h3');
    h3.textContent = d.name;
    var type = document.createElement('span');
    type.className = 'type';
    type.textContent = d.type || d.cat;
    head.appendChild(h3);
    head.appendChild(type);

    var note = document.createElement('p');
    note.className = 'note';
    note.textContent = d.note;
    note.title = d.note;

    var foot = document.createElement('div');
    foot.className = 'card-foot';
    var domain = document.createElement('span');
    domain.className = 'domain';
    domain.textContent = hostOf(d.url);
    domain.title = d.url;
    var region = document.createElement('span');
    region.className = 'region';
    region.textContent = REGION[d.region] || d.region;
    foot.appendChild(domain);
    foot.appendChild(region);

    a.appendChild(head);
    a.appendChild(note);
    a.appendChild(foot);

    var star = document.createElement('button');
    star.className = 'fav';
    star.type = 'button';
    star.dataset.id = String(d.id);
    var on = favs.has(d.id);
    star.textContent = on ? '★' : '☆';
    star.setAttribute('aria-pressed', on ? 'true' : 'false');
    star.setAttribute('aria-label', (on ? '取消收藏 ' : '收藏 ') + d.name);
    star.title = on ? '取消收藏' : '收藏';
    star.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      toggleFav(d.id);
    });

    card.appendChild(a);
    card.appendChild(star);
    return card;
  }

  /* ---------------- 渲染 ---------------- */
  function applyFilters() {
    list = getFiltered();
    rendered = 0;
    grid.textContent = '';
    updateInfo();
    syncCats();
    updateFavUI();

    emptyEl.hidden = list.length !== 0;

    if (observer) { observer.disconnect(); observer = null; }
    if (!list.length) { sentinel.style.height = '0px'; return; }
    renderChunk();
    setupObserver();
  }

  function renderChunk() {
    var frag = document.createDocumentFragment();
    var end = Math.min(rendered + CHUNK, list.length);
    for (var i = rendered; i < end; i++) frag.appendChild(makeCard(list[i]));
    grid.appendChild(frag);
    rendered = end;
    sentinel.style.height = rendered < list.length ? '1px' : '0px';
  }

  function setupObserver() {
    if (!('IntersectionObserver' in window)) {
      while (rendered < list.length) renderChunk();
      return;
    }
    observer = new IntersectionObserver(function (entries) {
      if (entries.some(function (e) { return e.isIntersecting; })) {
        renderChunk();
        if (rendered >= list.length) { observer.disconnect(); observer = null; }
      }
    }, { rootMargin: '700px 0px' });
    observer.observe(sentinel);
  }

  function updateInfo() {
    var parts = [];
    if (state.cat !== '全部') parts.push('分类「' + state.cat + '」');
    if (state.region !== '全部') parts.push('地区「' + (REGION[state.region] || state.region) + '」');
    if (state.favOnly) parts.push('仅收藏');
    if (state.q.trim()) parts.push('搜索「' + state.q.trim() + '」');
    infoEl.innerHTML = '<b>' + fmt(list.length) + '</b> 个站点' +
      (parts.length ? ' · ' + parts.map(esc).join(' · ') : ' · 全部');
  }

  /* ---------------- 收藏 ---------------- */
  function toggleFav(id) {
    if (favs.has(id)) favs.delete(id); else favs.add(id);
    save(LS_FAV, Array.from(favs));
    updateFavUI();
    if (state.favOnly) {
      applyFilters();
      return;
    }
    var btn = grid.querySelector('.fav[data-id="' + id + '"]');
    if (btn) {
      var on = favs.has(id);
      btn.textContent = on ? '★' : '☆';
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.title = on ? '取消收藏' : '收藏';
    }
  }

  function updateFavUI() {
    favCountEl.textContent = String(favs.size);
    favBtn.setAttribute('aria-pressed', state.favOnly ? 'true' : 'false');
    favBtn.setAttribute('aria-label', state.favOnly ? '退出仅看收藏' : '仅看收藏');
  }

  /* ---------------- 交互 ---------------- */
  var timer = null;
  qInput.addEventListener('input', function () {
    clearQ.hidden = !qInput.value;
    clearTimeout(timer);
    timer = setTimeout(function () {
      state.q = qInput.value;
      applyFilters();
    }, 110);
  });
  clearQ.addEventListener('click', function () {
    qInput.value = '';
    state.q = '';
    clearQ.hidden = true;
    qInput.focus();
    applyFilters();
  });

  regionSel.addEventListener('change', function () {
    state.region = regionSel.value;
    clearSearch();
    applyFilters();
    scrollToTop();
  });

  favBtn.addEventListener('click', function () {
    state.favOnly = !state.favOnly;
    applyFilters();
  });

  randomBtn.addEventListener('click', function () {
    var pool = list.length ? list : DATA;
    if (!pool.length) return;
    var pick = pool[Math.floor(Math.random() * pool.length)];
    window.open(pick.url, '_blank', 'noopener');
  });

  resetBtn.addEventListener('click', function () {
    state.q = '';
    state.cat = '全部';
    state.region = '全部';
    state.favOnly = false;
    qInput.value = '';
    clearQ.hidden = true;
    regionSel.value = '全部';
    applyFilters();
  });

  function setCat(cat) {
    state.cat = cat;
    state.favOnly = false;
    clearSearch();
    applyFilters();
    scrollToTop();
  }

  function clearSearch() {
    if (!state.q && !qInput.value) return;
    clearTimeout(timer);
    state.q = '';
    qInput.value = '';
    clearQ.hidden = true;
  }

  function scrollToTop() {
    var y = window.scrollY;
    if (y > 160) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  document.addEventListener('keydown', function (e) {
    var tag = (e.target && e.target.tagName) || '';
    var typing = /INPUT|TEXTAREA|SELECT/.test(tag);

    if (e.key === '/' && !typing) {
      e.preventDefault();
      qInput.focus();
      qInput.select();
      return;
    }
    if (e.key === 'Escape') {
      if (qInput.value) {
        qInput.value = '';
        state.q = '';
        clearQ.hidden = true;
        applyFilters();
      }
      qInput.blur();
    }
  });

  window.addEventListener('scroll', function () {
    topBtn.hidden = window.scrollY < 700;
  }, { passive: true });
  topBtn.addEventListener('click', function () {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  /* ---------------- 初始化 ---------------- */
  function init() {
    heroSub.textContent = fmt(DATA.length) + ' 个高频网站 · ' +
      (META.categories ? META.categories.length : CAT_ORDER.length) + ' 个分类 · 全部实测可访问';

    var d = META.generated || '';
    var parts = String(d).split('-');
    genDate.textContent = parts.length === 3 ? (parts[0] + ' 年 ' + Number(parts[1]) + ' 月 ' + Number(parts[2]) + ' 日') : d;

    buildCats();
    buildRegions();
    syncCats();
    applyFilters();
  }

  init();
})();
