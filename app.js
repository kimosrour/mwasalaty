/* مواصلاتي — app shell */
(function () {
  'use strict';
  var P = new URLSearchParams(location.search);
  var view = document.getElementById('view');
  var ENG = null, META = null;

  /* ---------------- theme ---------------- */
  // order: an explicit ?theme= link, then the user's own pick, then the phone.
  var forced = P.get('theme');
  if (forced !== 'dark' && forced !== 'light') forced = null;

  function picked() {
    try {
      var v = localStorage.getItem('mw-theme');
      return v === 'dark' || v === 'light' ? v : null;
    } catch (e) { return null; }
  }

  // the app passes the phone's own mode in ?sys= and pushes later changes through
  // window.mwSystemTheme; in a plain browser prefers-color-scheme answers instead
  function sysStored() {
    try {
      var v = localStorage.getItem('mw-sys');
      return v === 'dark' || v === 'light' ? v : null;
    } catch (e) { return null; }
  }
  function sysSet(m) {
    try { localStorage.setItem('mw-sys', m === 'dark' ? 'dark' : 'light'); } catch (e) { }
  }
  var sysParam = P.get('sys');
  if (sysParam === 'dark' || sysParam === 'light') sysSet(sysParam);
  function sysDark() {
    var v = (sysParam === 'dark' || sysParam === 'light') ? sysParam : sysStored();
    if (v) return v === 'dark';
    return !!(window.matchMedia && matchMedia('(prefers-color-scheme:dark)').matches);
  }

  var dark = forced ? forced === 'dark' : (picked() ? picked() === 'dark' : sysDark());
  document.documentElement.classList.toggle('dark', dark);

  function tellApp(d) {
    try {
      if (window.AndroidTheme && AndroidTheme.theme) AndroidTheme.theme(d ? 'dark' : 'light');
    } catch (e) { }
  }

  function applyTheme(d, store) {
    dark = d;
    document.documentElement.classList.toggle('dark', d);
    if (store) {
      try { localStorage.setItem('mw-theme', d ? 'dark' : 'light'); } catch (e) { }
    }
    var b = document.getElementById('dkbtn');
    if (b) b.innerHTML = d ? IC.sun : IC.moon;
    tellApp(d);
  }

  // the phone's mode decides only while the user has not picked one by hand
  window.mwSystemTheme = function (m) {
    sysSet(m);
    if (!picked()) applyTheme(m === 'dark', false);
  };
  if (window.matchMedia) {
    var mq = matchMedia('(prefers-color-scheme:dark)');
    // in the app the ?sys= value and window.mwSystemTheme are authoritative,
    // so the WebView's own media query never overrides them
    var onSys = function (e) { if (!sysParam && !picked()) applyTheme(e.matches, false); };
    if (mq.addEventListener) mq.addEventListener('change', onSys);
    else if (mq.addListener) mq.addListener(onSys);
  }
  tellApp(dark);

  /* ---------------- helpers ---------------- */
  function esc(s) {
    return (s == null ? '' : String(s)).replace(/[&<>"]/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c];
    });
  }
  function walkMin(metres) { return Math.max(1, Math.round(metres / 72)); }
  function mins(n) {
    n = Math.round(n);
    if (n === 1) return 'دقيقة';
    if (n === 2) return 'دقيقتين';
    if (n <= 10) return n + ' دقايق';
    return n + ' دقيقة';
  }
  function stopsTxt(n) {
    if (n === 1) return 'محطة واحدة';
    if (n === 2) return 'محطتين';
    if (n <= 10) return n + ' محطات';
    return n + ' محطة';
  }
  function fareTxt(f) { return f.known ? f.egp + ' جنيه' : 'اسأل السواق'; }

  var IC = {
    moon: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4 8.2 8.2 0 1 0 20 14.5Z"/></svg>',
    sun: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/></svg>',
    clock: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 1.8"/></svg>',
    search: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>',
    swap: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4v14M8 18l-3-3M8 18l3-3M16 20V6M16 6l-3 3M16 6l3 3"/></svg>',
    chev: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m14 6-6 6 6 6"/></svg>',
    back: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
    walk: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="13" cy="4.6" r="1.9"/><path d="M11 21l1.6-5.2-2-2 .9-4.6 2.6 2.2 2.4.9"/><path d="m10.5 8.6-2.2 3.2"/></svg>',
    share: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5.5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="18.5" r="2.6"/><path d="M8.3 10.8 15.7 6.8M8.3 13.2l7.4 4"/></svg>',
    metro: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="5.6" y="3.2" width="12.8" height="11.6" rx="3.4"/><path d="M5.6 9.4h12.8"/><path d="M9.3 12.4h.01M14.7 12.4h.01"/><path d="M9 14.8v2.6M15 14.8v2.6"/><path d="M4.6 20.6h14.8"/></svg>',
    bus: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3.4" y="4.8" width="17.2" height="10.4" rx="2.2"/><path d="M6.6 8.2h3.6v3.2H6.6zM12.8 8.2h4.2v3.2h-4.2z"/><circle cx="7.8" cy="18.2" r="1.7"/><circle cx="16.2" cy="18.2" r="1.7"/></svg>',
    minibus: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3.8 15.6V8.4a2.4 2.4 0 0 1 2.4-2.4h8.4c1.1 0 2.1.6 2.7 1.5l1.5 2.4c.4.6.6 1.3.6 2v3.7"/><path d="M13.2 6.2l3.4 5.4"/><path d="M6.4 8.6h5.2v2.8H6.4z"/><circle cx="8" cy="17.8" r="1.7"/><circle cx="16" cy="17.8" r="1.7"/></svg>',
    change: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h11a4 4 0 0 1 0 8H8"/><path d="m7 6 3 3-3 3"/></svg>'
  };

  var LOGO = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
    '<rect x="5.2" y="4.2" width="13.6" height="15.6" rx="3.4" stroke="#0A2A66" stroke-width="2.2"/>' +
    '<path d="M5.6 10.6h12.8" stroke="#0A2A66" stroke-width="2.2" stroke-linecap="round"/>' +
    '<circle cx="9.1" cy="15.6" r="1.35" fill="#0A2A66"/>' +
    '<circle cx="14.9" cy="15.6" r="1.35" fill="#0A2A66"/>' +
    '</svg>';

  function headerHTML(sub) {
    return '<header class="hdr">' +
      '<div class="hdr-top">' +
      '<div class="mark">' + LOGO + '</div>' +
      '<div class="brand"><h1>مواصلاتي</h1><p>من هنا لهناك</p></div>' +
      '<button class="dbtn" id="share" aria-label="شارك مواصلاتي">' + IC.share + '</button>' +
      '<button class="dbtn" id="dkbtn" aria-label="الوضع الليلي">' + (dark ? IC.sun : IC.moon) + '</button>' +
      '</div>' +
      '<div class="hdr-sub">' +
      '<span class="pill">' + IC.metro + 'مترو</span><span class="pill">' + IC.bus + 'أتوبيس</span><span class="pill">' + IC.minibus + 'ميكروباص</span>' +
      '<span class="pill" style="margin-inline-start:auto">القاهرة والجيزة</span>' +
      '</div>' +
      '</header>';
  }

  function topbarHTML(title, sub) {
    return '<div class="topbar">' +
      '<button class="back" id="back" aria-label="رجوع">' + IC.back + '</button>' +
      '<div class="tt"><b>' + esc(title) + '</b><span>' + esc(sub || '') + '</span></div>' +
      '<button class="dbtn" id="dkbtn" style="margin-inline-start:auto" aria-label="الوضع الليلي">' + (dark ? IC.sun : IC.moon) + '</button>' +
      '</div>';
  }

  function footerHTML() {
    var m = META || { stops: 0, lines: 0 };
    return '<footer class="ftr">' +
      '<b>مصادر البيانات:</b><br>' +
      '• الأتوبيس والميكروباص والمحطات: ' +
      '<a href="https://transportforcairo.com/" target="_blank" rel="noopener">Transport for Cairo</a> ' +
      '(GTFS القاهرة الكبرى) — رخصة CC BY 4.0.<br>' +
      '• المترو (أسماء المحطات وترتيبها وأسعار التذاكر): ' +
      '<a href="https://cairo.gov.eg/ar/governorate-services/transportation-services/metro/" target="_blank" rel="noopener">بوابة محافظة القاهرة</a> ' +
      'و<a href="https://cairometro.gov.eg/ar/operations/2" target="_blank" rel="noopener">مترو القاهرة</a>.<br>' +
      '• الأتوبيس الترددي: المسار المنشور من وزارة النقل والشركة (حتى نوفمبر 2026)، والتبديلات من رئاسة الجمهورية — ومواقع المحطات تقريبية من OpenStreetMap.<br>' +
      '• إحداثيات محطات المترو: OpenStreetMap (عن طريق Wikidata) — رخصة ODbL.<br>' +
      'التغطية: القاهرة والجيزة بس — ' + m.lines + ' خط و' + m.stops + ' محطة. ' +
      'أسعار الميكروباص والأتوبيس مش معلنة رسميًا، فبنكتب «اسأل السواق».' +
      '<div class="sign">' +
      '<div class="fbl">للتواصل مع مصمم التطبيق</div>' +
      '<a class="fba" href="https://www.facebook.com/KimoSrOurr" target="_blank" rel="noopener">' +
      '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#1877F2"/><path fill="#fff" d="M16.6 15.4l.5-3.4h-3.2V9.9c0-1 .4-1.9 1.9-1.9h1.5V5.1s-1.3-.2-2.6-.2c-2.7 0-4.4 1.6-4.4 4.5V12H7.6v3.4h2.7v8.1c.6.1 1.1.1 1.7.1s1.2 0 1.7-.1v-8.1h2.9z"/></svg>' +
      '<span>Kimo SrOur</span></a>' +
      '</div>' +
      '</footer>';
  }

  function shareApp() {
    var text = 'مواصلاتي — اعرف طريقك في القاهرة والجيزة بالمترو والأتوبيس والميكروباص';
    var url = 'https://kimosrour.github.io/mwasalaty/';
    if (window.AndroidShare && typeof window.AndroidShare.share === 'function') {
      window.AndroidShare.share(text + ' ' + url);
      return;
    }
    if (navigator.share) {
      navigator.share({ title: 'مواصلاتي', text: text, url: url }).catch(function () { });
      return;
    }
    var done = function () { toast('اتنسخ اللينك — ابعته لأي حد'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text + ' ' + url).then(done, function () { toast(url); });
    } else {
      toast(url);
    }
  }

  function toast(msg) {
    var d = document.getElementById('toast');
    if (!d) {
      d = document.createElement('div');
      d.id = 'toast';
      document.body.appendChild(d);
    }
    d.textContent = msg;
    d.classList.add('on');
    clearTimeout(d._t);
    d._t = setTimeout(function () { d.classList.remove('on'); }, 2600);
  }

  function wireHeader() {
    var b = document.getElementById('dkbtn');
    if (b) b.onclick = function () { applyTheme(!dark, true); };
    var sh = document.getElementById('share');
    if (sh) sh.onclick = shareApp;
    var back = document.getElementById('back');
    if (back) back.onclick = function () { location.href = location.pathname; };
  }

  /* ---------------- line helpers ---------------- */
  function modeClass(l) { return l.mode === 'مترو' ? 'metro' : 'bus'; }
  function lineHref(l) { return '?v=line&id=' + l.i + (forced ? '&theme=' + forced : ''); }

  function metroLines() {
    var byRef = {};
    ENG.lines.forEach(function (l) {
      if (l.mode !== 'مترو' || l.dir !== 0) return;
      if (!byRef[l.ref] || l.stops.length > byRef[l.ref].stops.length) byRef[l.ref] = l;
    });
    var branches = {};
    ENG.lines.forEach(function (l) {
      if (l.mode === 'مترو' && l.dir === 0) branches[l.ref] = (branches[l.ref] || 0) + 1;
    });
    return Object.keys(byRef).map(function (k) {
      var l = byRef[k];
      l._branches = branches[k];
      return l;
    });
  }

  /* ---------------- home ---------------- */
  function brtCard() {
    var l = null;
    ENG.lines.forEach(function (o) {
      if (o.mode === 'ترددي' && o.dir === 0) l = o;
    });
    if (!l) return '';
    return '<section class="sec"><div class="sec-h"><h2>الأتوبيس الترددي</h2><span>على الطريق الدائري</span></div>' +
      '<a class="lcard" style="--c:' + l.color + '" href="' + lineHref(l) + '">' +
      '<span class="lbadge ' + modeClass(l) + '">BRT</span>' +
      '<span class="lmeta"><b>' + esc(l.name) + '</b><i>' + esc(l.head) + ' · ' + l.stops.length + ' محطة</i></span>' +
      '<span class="lgo">' + IC.chev + '</span></a></section>';
  }

  /* ---------------- saved routes (device only) ---------------- */
  var SAVED_KEY = 'mw-saved';

  function getSaved() {
    try {
      var a = JSON.parse(localStorage.getItem(SAVED_KEY) || '[]');
      return Array.isArray(a) ? a.filter(function (r) { return r && r.from && r.to; }) : [];
    } catch (e) { return []; }
  }

  function setSaved(list) {
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(list.slice(0, 8))); } catch (e) { }
  }

  function renderSaved() {
    var box = document.getElementById('mine');
    var list = document.getElementById('minelist');
    if (!box || !list) return;
    var saved = getSaved();
    if (!saved.length) { box.hidden = true; list.innerHTML = ''; return; }
    box.hidden = false;
    list.innerHTML = saved.map(function (r, n) {
      return '<div class="myrow">' +
        '<a class="myroute" href="?from=' + encodeURIComponent(r.from) + '&to=' + encodeURIComponent(r.to) +
        (forced ? '&theme=' + forced : '') + '">' +
        '<span class="st">' + esc(r.from) + '</span><em>←</em><span class="st">' + esc(r.to) + '</span>' +
        '<span class="lgo">' + IC.chev + '</span></a>' +
        '<button class="del" data-i="' + n + '" aria-label="امسح">×</button></div>';
    }).join('');
    Array.prototype.forEach.call(list.querySelectorAll('.del'), function (b) {
      b.onclick = function () {
        var saved2 = getSaved();
        saved2.splice(parseInt(b.getAttribute('data-i'), 10), 1);
        setSaved(saved2);
        renderSaved();
      };
    });
  }

  function homeHTML() {
    var metro = metroLines().map(function (l) {
      return '<a class="lcard" style="--c:' + l.color + '" href="' + lineHref(l) + '">' +
        '<span class="lbadge">' + esc(l.ref) + '</span>' +
        '<span class="lmeta"><b>' + esc(l.name) + '</b><i>' + esc(l.head) + ' · ' + l.stops.length + ' محطة' +
        (l._branches > 1 ? ' · ' + l._branches + ' مسارات' : '') + '</i></span>' +
        '<span class="lgo">' + IC.chev + '</span></a>';
    }).join('');

    return headerHTML('') +
      '<div class="searchcard">' +
      '<div class="field"><span class="dot o"></span><input id="q-from" placeholder="انت فين؟" autocomplete="off"></div>' +
      '<div class="swaprow"><button class="swap" id="swap" aria-label="اعكس">' + IC.swap + '</button></div>' +
      '<div class="field"><span class="dot d"></span><input id="q-to" placeholder="رايح فين؟" autocomplete="off"></div>' +
      '<button class="cta" id="go">عرفني الطريق <span style="font-size:13px">←</span></button>' +
      '<button class="savebtn" id="save" disabled>＋ احفظ المشوار في خطوطي</button>' +
      '<div class="hint">مترو · أتوبيس · ميكروباص — القاهرة والجيزة</div>' +
      '<div class="sugg" id="sugg"></div>' +
      '</div>' +
      '<section class="sec" id="mine" hidden>' +
      '<div class="sec-h"><h2>خطوطي</h2><span>محفوظة على جهازك</span></div>' +
      '<div id="minelist"></div></section>' +
      '<section class="sec"><div class="sec-h"><h2>خطوط المترو</h2><span>الخطوط الثلاثة</span></div>' + metro + '</section>' +
      brtCard() +
      '<section class="sec"><div class="sec-h"><h2>دوّر على خط</h2><span>بالرقم أو بالاسم</span></div>' +
      '<div class="field" style="background:var(--card);border-color:var(--bord)">' +
      '<span style="color:var(--muted);display:flex">' + IC.search + '</span>' +
      '<input id="q-line" placeholder="مثلاً 917 أو المنيب" autocomplete="off"></div>' +
      '<div id="lres" style="margin-top:8px"></div></section>' +
      '<div class="stats"><div><b>' + META.lines + '</b><span>خط في الداتا</span></div>' +
      '<div><b>' + META.stops + '</b><span>محطة وموقف</span></div>' +
      '<div><b>3</b><span>خطوط مترو</span></div></div>' +
      footerHTML();
  }

  function wireHome() {
    var f = document.getElementById('q-from'), t = document.getElementById('q-to');
    var sugg = document.getElementById('sugg');
    var active = null;

    function closeSugg() { sugg.classList.remove('on'); sugg.innerHTML = ''; active = null; }

    function showSugg(input) {
      var hits = ENG.findPlaces(input.value, 5);
      if (!hits.length) { closeSugg(); return; }
      active = input;
      sugg.innerHTML = hits.map(function (h, n) {
        var pl = ENG.places[h.place];
        return '<button data-n="' + n + '"><span>' + esc(h.name) + '</span>' +
          '<span class="sub">' + esc(ENG.stops[pl.stops[0]][1] || '') + '</span></button>';
      }).join('');
      sugg.classList.add('on');
      Array.prototype.forEach.call(sugg.querySelectorAll('button'), function (b, n) {
        b.onclick = function () { input.value = hits[n].name; closeSugg(); };
      });
    }

    [f, t].forEach(function (inp) {
      inp.addEventListener('input', function () { showSugg(inp); });
      inp.addEventListener('focus', function () { if (inp.value) showSugg(inp); });
    });
    document.addEventListener('click', function (e) {
      if (!sugg.contains(e.target) && e.target !== f && e.target !== t) closeSugg();
    });

    document.getElementById('swap').onclick = function () {
      var a = f.value; f.value = t.value; t.value = a;
    };

    function go() {
      if (!f.value.trim() || !t.value.trim()) {
        (f.value.trim() ? t : f).focus();
        return;
      }
      location.href = '?from=' + encodeURIComponent(f.value.trim()) + '&to=' + encodeURIComponent(t.value.trim()) +
        (forced ? '&theme=' + forced : '');
    }
    document.getElementById('go').onclick = go;
    [f, t].forEach(function (i) {
      i.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
    });

    var saveBtn = document.getElementById('save');
    function syncSave() {
      var from = f.value.trim(), to = t.value.trim();
      if (!from || !to) { saveBtn.disabled = true; saveBtn.textContent = '＋ احفظ المشوار في خطوطي'; return; }
      var dup = getSaved().some(function (r) { return r.from === from && r.to === to; });
      saveBtn.textContent = dup ? '✓ محفوظ في خطوطي' : '＋ احفظ المشوار في خطوطي';
      saveBtn.disabled = dup;
    }
    saveBtn.onclick = function () {
      var from = f.value.trim(), to = t.value.trim();
      if (!from || !to) return;
      var list = getSaved();
      if (list.some(function (r) { return r.from === from && r.to === to; })) return;
      list.unshift({ from: from, to: to });
      setSaved(list);
      renderSaved();
      syncSave();
      toast('اتحفظ في خطوطي');
    };
    [f, t].forEach(function (i) { i.addEventListener('input', syncSave); });
    renderSaved();
    syncSave();

    var ql = document.getElementById('q-line'), lres = document.getElementById('lres');
    ql.addEventListener('input', function () {
      var q = ENG.norm(ql.value);
      if (!q) { lres.innerHTML = ''; return; }
      var hits = ENG.lines.filter(function (l) {
        return ENG.norm(l.ref) === q || ENG.norm(l.ref).indexOf(q) === 0 || ENG.norm(l.name).indexOf(q) >= 0;
      }).slice(0, 5);
      lres.innerHTML = hits.length ? hits.map(function (l) {
        return '<a class="lcard" style="--c:' + l.color + '" href="' + lineHref(l) + '">' +
          '<span class="lbadge ' + modeClass(l) + '">' + esc(l.ref || l.mode) + '</span>' +
          '<span class="lmeta"><b>' + esc(l.name) + '</b><i>' + esc(l.mode) + ' · ' + l.stops.length + ' محطة</i></span>' +
          '<span class="lgo">' + IC.chev + '</span></a>';
      }).join('') : '<div class="empty inline"><b>مفيش خط بالاسم ده في الداتا.</b></div>';
    });
  }

  /* ---------------- route view ---------------- */
  function stepShell(cls, color, inner) {
    return '<div class="step ' + cls + '" style="--rc:' + (color || '#0A2A66') + '">' +
      '<div class="rail"><i></i></div>' +
      '<div class="body">' + inner + '</div></div>';
  }

  function badgeHTML(l) {
    return '<span class="lbadge ' + modeClass(l) + '" style="min-width:0;height:24px;font-size:11.5px;border-radius:8px">' +
      esc(l.ref || l.mode) + '</span>';
  }

  function walkWord(m) {
    var mn = Math.max(1, Math.round(m / 72));
    return (mn > 2 ? '~' : '') + mins(mn);
  }

  function legFareTxt(f) {
    return f.known ? '<span class="fare">' + f.egp + ' جنيه</span>'
      : '<span class="fare unk">اسأل السواق</span>';
  }

  function buildSteps(opt, fromPlace, toPlace) {
    var out = [];
    var first = opt.legs[0], last = opt.legs[opt.legs.length - 1];
    var fromName = ENG.places[fromPlace].name, toName = ENG.places[toPlace].name;
    var startStop = ENG.stops[first.from][0], endStop = ENG.stops[last.to][0];

    // 1. get to the first stop
    var d1 = 0, best = Infinity;
    ENG.places[fromPlace].stops.forEach(function (si) {
      var d = ENG.dist(ENG.stops[si].slice(2), ENG.stops[first.from].slice(2));
      if (d < best) best = d;
    });
    d1 = best === Infinity ? 0 : best;
    out.push(stepShell('walk', '', '<div class="walkl">' + IC.walk +
      (d1 < 180 ? ' <b>' + esc(startStop) + '</b> قدامك على طول'
        : ' امشي ' + walkWord(d1) + ' لـ <b>' + esc(startStop) + '</b>') +
      (d1 >= 180 ? '<span class="dist">~' + Math.round(d1 / 50) * 50 + ' متر</span>' : '') +
      '</div>'));

    // 2. rides and changes
    opt.legs.forEach(function (leg, n) {
      var l = leg.line, f = ENG.legFare(leg);
      out.push(stepShell('ride', l.color,
        '<div class="rhead">' + badgeHTML(l) + '<b class="lname">' + esc(l.name) + '</b>' + legFareTxt(f) + '</div>' +
        '<div class="strow"><span class="lbl">اركب من</span><b class="stn">' + esc(ENG.stops[leg.from][0]) + '</b></div>' +
        '<div class="strow"><span class="lbl">انزل في</span><b class="stn">' + esc(ENG.stops[leg.to][0]) + '</b></div>' +
        '<div class="meta">' + stopsTxt(leg.stops) + ' · ~' + mins(ENG.legMinutes(leg)) +
        (l.hw && l.hw <= 30 ? ' · كل ~' + l.hw + ' دقيقة' : '') + '</div>'));

      if (n < opt.legs.length - 1) {
        var nxt = opt.legs[n + 1];
        var d = ENG.dist(ENG.stops[leg.to].slice(2), ENG.stops[nxt.from].slice(2));
        var a = l.ref || l.mode, b = nxt.line.ref || nxt.line.mode;
        out.push(stepShell('change', '',
          '<div class="chg"><b>غيّر في ' + esc(ENG.stops[leg.to][0]) + '</b>' +
          '<span>من ' + esc(a) + ' لـ ' + esc(b) + ' · ' +
          (d > 120 ? 'امشي ' + walkWord(d) + ' للمحطة التانية' : 'نفس المحطة') + '</span></div>'));
      }
    });

    // 3. the last bit
    var d2 = 0, best2 = Infinity;
    ENG.places[toPlace].stops.forEach(function (si) {
      var d = ENG.dist(ENG.stops[si].slice(2), ENG.stops[last.to].slice(2));
      if (d < best2) best2 = d;
    });
    d2 = best2 === Infinity ? 0 : best2;
    out.push(stepShell('walk end', '', '<div class="walkl">' + IC.walk +
      (d2 < 180 ? ' وصلت <b>' + esc(toName) + '</b> — ' + esc(endStop) + ' قدامك'
        : ' من ' + esc(endStop) + ' امشي ' + walkWord(d2) + ' جوه <b>' + esc(toName) + '</b>') +
      (d2 >= 180 ? '<span class="dist">~' + Math.round(d2 / 50) * 50 + ' متر</span>' : '') +
      '</div>'));
    return out.join('');
  }

  function pathHTML(opt, fromPlace, toPlace) {
    var stopsOnPath = [ENG.places[fromPlace].name];
    opt.legs.forEach(function (leg, n) {
      if (n < opt.legs.length - 1) stopsOnPath.push(ENG.stops[leg.to][0]);
    });
    stopsOnPath.push(ENG.places[toPlace].name);
    return '<div class="path">' + stopsOnPath.map(function (s, n) {
      var cls = 'st' + (n > 0 && n < stopsOnPath.length - 1 ? ' chg' : '');
      var tag = n > 0 && n < stopsOnPath.length - 1 ? '<i>غيّر هنا</i>' : '';
      return (n ? '<em>←</em>' : '') + '<span class="' + cls + '">' + esc(s) + tag + '</span>';
    }).join('') + '</div>';
  }

  function fareSummary(opt) {
    if (opt.fare > 0 && opt.unknownFare > 0) {
      return '<span class="kpi cash big">' + opt.fare + ' جنيه <i>+ الباقي اسأل السواق</i></span>';
    }
    if (opt.fare > 0) return '<span class="kpi cash big">' + opt.fare + ' جنيه</span>';
    return '<span class="kpi gold big">اسأل السواق</span>';
  }

  function routeHTML(fromQ, toQ) {
    var a = ENG.findPlaces(fromQ, 4), b = ENG.findPlaces(toQ, 4);
    if (!a.length || !b.length) {
      var missing = !a.length ? fromQ : toQ;
      return topbarHTML(fromQ, 'لـ ' + toQ) +
        '<div class="empty"><b>مش لاقي «' + esc(missing) + '» في الداتا.</b>' +
        '<span>الداتا بتغطي القاهرة والجيزة، والمحطات بأسماء المواقف. جرّب اسم منطقة أو ميدان أقرب، ' +
        'زي «رمسيس» أو «المعادي».</span></div>' + footerHTML();
    }
    var opts = { destWalk: b[0].alias ? 1200 : 800 };
    var res = ENG.search(a[0].place, b[0].place, 4, opts);

    if (!res.length) {
      return topbarHTML(a[0].name, 'لـ ' + b[0].name) +
        '<div class="empty"><b>مفيش طريق في الداتا بين الاتنين دول.</b>' +
        '<span>الخطوط اللي عندنا من مسح ميداني للقاهرة والجيزة، وفي وصلات ناقصة. جرّب نقطة أقرب، ' +
        'أو شوف الخطوط اللي بتعدي جنبك من «دوّر على خط».</span></div>' + footerHTML();
    }

    var best = res[0];
    var changes = best.legs.length - 1;

    var fromTxt = fromQ.trim(), toTxt = toQ.trim();
    var summary = '<div class="summary">' +
      '<div class="sum-h"><div class="sum-t"><b>~' + mins(best.minutes) + '</b>' +
      '<span>' + (changes ? (changes === 1 ? 'تغيير واحد' : changes + ' تغييرات') : 'من غير تغيير') +
      ' · ' + esc(fromTxt) + ' ← ' + esc(toTxt) + '</span></div>' +
      fareSummary(best) + '</div>' +
      pathHTML(best, a[0].place, b[0].place) +
      '</div>';

    var alts = res.slice(1, 4).map(function (o, n) {
      var lbl = o.legs.map(function (l) { return l.line.ref || l.line.mode; }).join(' ← ');
      var via = o.legs.length > 1 ? ' · غيّر في ' + esc(ENG.stops[o.legs[0].to][0]) : ' · مباشر';
      var fare = o.fare > 0 ? o.fare + ' جنيه' : 'اسأل السواق';
      return '<div class="alt" data-n="' + (n + 1) + '"><div class="n"><b>' + esc(lbl) + '</b>' +
        '<span>~' + mins(o.minutes) + via + ' · ' + fare + '</span></div>' +
        '<span class="lgo">' + IC.chev + '</span></div>';
    }).join('');

    var walkNote = best.walkM > 400
      ? '<div class="note soft">المشوار فيه مشي ~' + Math.round(best.walkM / 50) * 50 + ' متر في الأول أو الآخر — لو معاك شنط خد ميكروباص قصير.</div>'
      : '';

    return topbarHTML(fromTxt, 'لـ ' + toTxt) +
      summary +
      '<div class="tl">' + buildSteps(best, a[0].place, b[0].place) + '</div>' +
      walkNote +
      (alts ? '<section class="sec"><div class="sec-h"><h2>بدائل</h2></div>' + alts + '</section>' : '') +
      '<div class="note"><b>الأسعار:</b> المترو بسعر المحافظة الرسمي حسب عدد المحطات. ' +
      'الميكروباص والأتوبيس مفيش لهم سعر معلن في الداتا، فبنكتب «اسأل السواق» بدل ما نخمّن.' +
      '<br><b>الوقت:</b> تقديري من عدد المحطات وتكرار الخط.</div>' +
      footerHTML();
  }

  /* ---------------- line view ---------------- */
  function lineHTML(id) {
    var l = ENG.lines[id];
    if (!l) return topbarHTML('خط مش موجود', '') + '<div class="empty"><b>الخط ده مش في الداتا.</b></div>' + footerHTML();

    var inter = [];
    var isMetro = l.mode === 'مترو';
    for (var k = 0; k < l.stops.length; k++) {
      var si = l.stops[k];
      var metroRefs = new Set(), otherLines = new Set();
      [si].concat(ENG.nearby(si, 260)).forEach(function (j) {
        (ENG.linesAt.get(j) || []).forEach(function (li) {
          var o = ENG.lines[li];
          if (li === l.i || o.ref === l.ref) return;
          if (o.mode === 'مترو') metroRefs.add(o.ref);
          otherLines.add(o.i);
        });
      });
      var tag = '';
      if (l.xfer && l.xfer[si]) tag = 'تبديل ' + l.xfer[si];
      else if (isMetro && metroRefs.size) tag = 'تبديل ' + Array.from(metroRefs).join('، ');
      else if (!isMetro && l.mode === 'أتوبيس' && otherLines.size >= 6) tag = 'تبديل';
      inter.push(tag);
    }

    var stops = l.stops.map(function (si, n) {
      var tag = inter[n];
      return '<div class="stop' + (tag ? ' inter' : '') + '" style="--c:' + l.color + '">' +
        '<div class="rail"><i></i></div>' +
        '<div class="nm"><b>' + esc(ENG.stops[si][0]) + '</b>' +
        (tag ? '<span class="tagx">' + esc(tag) + '</span>' : '') + '</div></div>';
    }).join('');

    var fareKpi = l.mode === 'مترو' ? '10–20 جنيه' : 'اسأل السواق';
    return topbarHTML(l.name, l.head || l.mode) +
      '<div class="lhead" style="--c:' + l.color + '"><div class="big">' +
      '<span class="badge2">' + esc(l.ref || l.mode) + '</span>' +
      '<div><h2>' + esc(l.name) + '</h2><p>' + esc(l.head) + '</p></div></div>' +
      '<div class="kpis" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:11px">' +
      '<span class="kpi">' + l.stops.length + ' محطة</span>' +
      (l.hw && l.hw <= 30 ? '<span class="kpi">كل ~' + l.hw + ' دقيقة</span>' : '') +
      '<span class="kpi ' + (l.mode === 'مترو' ? 'cash' : 'gold') + '">' + fareKpi + '</span>' +
      '</div></div>' +
      '<div class="stops">' + stops + '</div>' +
      '<div class="note">' + (l.mode === 'مترو'
        ? 'أسماء المحطات وترتيبها من قائمة <b>محافظة القاهرة</b> الرسمية، والتذاكر بسعر المحافظة حسب عدد المحطات.'
        : l.mode === 'ترددي'
          ? 'الترتيب حسب المسار المنشور من <b>وزارة النقل والشركة</b> حتى نوفمبر 2026 — والخدمة اتغيرت مرتين السنة دي (امتداد المقطم في نوفمبر). الأجرة بتتحدد بعدد المحطات وبتتغير، فاسأل في المحطة.'
          : 'الترتيب من الداتا زي ما اتسجل في المسح الميداني، وممكن يختلف عن الاتجاه اللي بتمشي بيه.') +
      '</div>' +
      (l.ref === 'م3' ? branchCard(l) : '') +
      footerHTML();
  }

  function branchCard(l) {
    var other = null;
    ENG.lines.forEach(function (o) {
      if (o.mode === 'مترو' && o.ref === l.ref && o.dir === 0 && o.i !== l.i && o.head !== l.head) {
        if (!other || o.head.indexOf('بولاق') >= 0) other = o;
      }
    });
    if (!other) return '';
    return '<a class="lcard" style="--c:' + other.color + ';margin-top:10px" href="' + lineHref(other) + '">' +
      '<span class="lbadge ' + modeClass(other) + '">' + esc(other.ref) + '</span>' +
      '<span class="lmeta"><b>الفرع التاني: ' + esc(other.head) + '</b><i>' + other.stops.length + ' محطة</i></span>' +
      '<span class="lgo">' + IC.chev + '</span></a>';
  }

  /* ---------------- boot ---------------- */
  function render() {
    var v = P.get('v');
    if (v === 'line') {
      view.innerHTML = lineHTML(parseInt(P.get('id'), 10));
      wireHeader();
    } else if (P.get('from') && P.get('to')) {
      view.innerHTML = routeHTML(P.get('from'), P.get('to'));
      wireHeader();
    } else {
      view.innerHTML = homeHTML();
      wireHeader();
      wireHome();
    }
  }

  Promise.all([
    fetch('data/stops.json').then(function (r) { return r.json(); }),
    fetch('data/lines.json').then(function (r) { return r.json(); }),
    fetch('data/meta.json').then(function (r) { return r.json(); })
  ]).then(function (out) {
    ENG = MWEngine.create(out[0], out[1]);
    META = out[2];
    render();
  }).catch(function (e) {
    view.innerHTML = '<div class="empty" style="margin:20px 12px"><b>مش قادر أحمّل الداتا.</b><span>' + esc(e.message) + '</span></div>';
  });
})();
