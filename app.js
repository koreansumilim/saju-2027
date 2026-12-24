/*!
 * app.js — 정미록(丁未錄) 화면 로직
 *  · 입력 폼(연·월·일·시·분) → SajuEngine.getPillars() → 결과 렌더
 *  · 결과 카드 PNG는 순수 Canvas API로 직접 그린다(html2canvas 등 외부 의존성 0)
 *  · localStorage 에 마지막 입력만 저장 (외부 전송 0)
 */
(function () {
  'use strict';

  var CFG = window.SAJU_CONFIG;
  var ENG = window.SajuEngine;
  var STORE_KEY = 'saju2027:input';
  var WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
  var ZODIAC = ['쥐', '소', '호랑이', '토끼', '용', '뱀', '말', '양', '원숭이', '닭', '개', '돼지'];
  var EL_CLASS = { 목: 'el-mok', 화: 'el-hwa', 토: 'el-to', 금: 'el-geum', 수: 'el-su' };
  var EL_KEY = { 목: 'mok', 화: 'hwa', 토: 'to', 금: 'geum', 수: 'su' };
  var EL_BAR = { 목: '#8FB378', 화: '#F0A58C', 토: '#DFBB77', 금: '#C9C6BD', 수: '#8FB3D6' };
  var EL_INK = { 목: '#456132', 화: '#9A4A2C', 토: '#7A5A1F', 금: '#5C5A55', 수: '#2F5374' };
  var EL_SOFT = { 목: '#E4EFD8', 화: '#FCE3D8', 토: '#F7ECD2', 금: '#EFEDE8', 수: '#DDE9F4' };

  var $ = function (id) { return document.getElementById(id); };
  var lastResult = null;
  var monthlyData = null;
  var selectedMonth = 0;
  var lastCompat = null;
  var cardTheme = 'ivory';

  function branchTenGod(dayStem, branch) {
    /* 지지 본기 오행 + 음양(자·인·진… 짝수 지지=양)을 천간처럼 바꿔 십신 계산 */
    return ENG.tenGod(dayStem, ENG.branchElement(branch) * 2 + (branch % 2));
  }

  function characterTitle(p) {
    var ct = CFG.charTitle;
    var dmKey = ENG.GANS[p.day.stem], brKey = ENG.JIS[p.day.branch];
    var dm = CFG.dayMasters[dmKey];
    var jc = ENG.jiChar(p.day.branch);
    var dmName = dm.title.split(' · ')[0];
    return {
      title: ct.stemPlace[dmKey] + ' 위의 ' + ct.branchScene[brKey] + ' · ' + dmKey + brKey + '일주',
      sub: dmName + ' × ' + jc.ko + jc.element + '(' + jc.hanja + jc.elHanja + ') · 일지 ' + branchTenGod(p.day.stem, p.day.branch) + '의 결'
    };
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  /* ── 셀렉트 채우기 ─────────────────────────────────────── */
  function fillSelect(sel, items, placeholder) {
    var html = '';
    if (placeholder) html += '<option value="" selected disabled>' + esc(placeholder) + '</option>';
    for (var i = 0; i < items.length; i++) {
      html += '<option value="' + esc(items[i].v) + '">' + esc(items[i].t) + '</option>';
    }
    sel.innerHTML = html;
  }

  function populateStatic() {
    var years = [], mons = [], hours = [], mins = [];
    for (var y = CFG.birthYearMax; y >= CFG.birthYearMin; y--) years.push({ v: y, t: y + '년' });
    for (var m = 1; m <= 12; m++) mons.push({ v: m, t: m + '월' });
    for (var h = 0; h < 24; h++) hours.push({ v: h, t: pad2(h) + '시' });
    for (var mi = 0; mi < 60; mi++) mins.push({ v: mi, t: pad2(mi) + '분' });
    fillSelect($('birthYear'), years, '연도');
    fillSelect($('birthMonth'), mons, '월');
    fillSelect($('birthHour'), hours, null);
    fillSelect($('birthMinute'), mins, null);
    $('birthHour').value = '12';
    $('birthMinute').value = '0';
    fillDays();
    updateHourHint();
  }

  function daysInMonth(y, m) {
    if (!y || !m) return 31;
    return new Date(Date.UTC(y, m, 0)).getUTCDate();
  }

  function fillDays(keep) {
    var y = +$('birthYear').value || 0;
    var m = +$('birthMonth').value || 0;
    var cur = keep != null ? keep : (+$('birthDay').value || 0);
    var n = daysInMonth(y, m);
    var items = [];
    for (var d = 1; d <= n; d++) items.push({ v: d, t: d + '일' });
    var sel = $('birthDay');
    fillSelect(sel, items, '일');
    if (cur && cur <= n) sel.value = String(cur);
  }

  function hourBranchName(h) {
    var br = Math.floor(((h + 1) % 24) / 2);
    var j = ENG.JIS[br];
    var start = br === 0 ? 23 : br * 2 - 1;
    var end = (start + 1) % 24;
    return j + '시 (' + pad2(start) + ':00~' + pad2(end) + ':59)';
  }

  function updateHourHint() {
    var hint = $('hourHint');
    if (!hint) return;
    if ($('unknownTime').checked) { hint.textContent = '시각 모름 · 삼주 풀이'; return; }
    hint.textContent = hourBranchName(+$('birthHour').value);
  }

  function syncUnknownTime() {
    var unk = $('unknownTime').checked;
    $('birthHour').disabled = unk;
    $('birthMinute').disabled = unk;
    updateHourHint();
  }

  /* ── 저장/복원 ─────────────────────────────────────────── */
  function saveInput(v) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(v)); } catch (e) {}
  }
  function loadInput() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { return null; }
  }
  function clearInput() { try { localStorage.removeItem(STORE_KEY); } catch (e) {} }

  /* ── 입력 읽기·검증 ─────────────────────────────────────── */
  function readForm() {
    var y = $('birthYear').value ? +$('birthYear').value : 0;
    var mo = $('birthMonth').value ? +$('birthMonth').value : 0;
    var d = $('birthDay').value ? +$('birthDay').value : 0;
    var unknown = $('unknownTime').checked;
    var h = unknown ? null : +$('birthHour').value;
    var mi = unknown ? 0 : +$('birthMinute').value;
    var name = ($('nickname').value || '').trim().slice(0, 12);
    return { y: y, mo: mo, d: d, h: h, mi: mi, unknown: unknown, name: name };
  }

  function validate(inp) {
    if (!inp.y || !inp.mo || !inp.d) return '생년월일(연도·월·일)을 모두 골라 주세요.';
    if (inp.y < CFG.birthYearMin || inp.y > CFG.birthYearMax) return '출생 연도는 ' + CFG.birthYearMin + '~' + CFG.birthYearMax + '년만 계산할 수 있어요.';
    var dim = daysInMonth(inp.y, inp.mo);
    if (inp.d < 1 || inp.d > dim) return '그 달에는 ' + inp.d + '일이 없어요. 날짜를 다시 골라 주세요.';
    if (!inp.unknown) {
      if (isNaN(inp.h) || inp.h < 0 || inp.h > 23) return '태어난 시(0~23시)를 골라 주세요.';
      if (isNaN(inp.mi) || inp.mi < 0 || inp.mi > 59) return '태어난 분(0~59분)을 골라 주세요.';
    }
    return '';
  }

  /* ── 오행 분석 ─────────────────────────────────────────── */
  function analyzeElements(p) {
    var counts = ENG.elementCounts(p);
    var order = CFG.elementOrder;
    var total = 0, max = 0, i, el;
    for (i = 0; i < order.length; i++) { total += counts[order[i]]; if (counts[order[i]] > max) max = counts[order[i]]; }
    var min = 99;
    for (i = 0; i < order.length; i++) if (counts[order[i]] < min) min = counts[order[i]];
    var most = [], least = [];
    for (i = 0; i < order.length; i++) {
      if (counts[order[i]] === max) most.push(order[i]);
      if (counts[order[i]] === min) least.push(order[i]);
    }
    /* 부족한 오행: 최소 개수 중 '일간을 도와주는 인성 → 비겁 → 식상 → 재성 → 관성' 순서 우선 */
    var meElIdx = ENG.stemElement(p.day.stem);
    var priority = [(meElIdx + 4) % 5, meElIdx, (meElIdx + 1) % 5, (meElIdx + 2) % 5, (meElIdx + 3) % 5].map(function (x) { return ENG.ELEMENTS[x]; });
    var pick = least[0];
    for (i = 0; i < priority.length; i++) if (least.indexOf(priority[i]) >= 0) { pick = priority[i]; break; }
    return { counts: counts, total: total, max: max, min: min, most: most, least: least, lucky: pick };
  }

  /* ── 결과 렌더 ─────────────────────────────────────────── */
  function render(inp) {
    var p = ENG.getPillars(inp.y, inp.mo, inp.d, inp.unknown ? null : inp.h, inp.mi);
    if (!p.ok) { showError('이 날짜는 계산 범위를 벗어났어요.'); return; }
    var dmKey = ENG.GANS[p.day.stem];
    var dm = CFG.dayMasters[dmKey];
    var an = analyzeElements(p);
    var lucky = CFG.elements[an.lucky];
    lastResult = { inp: inp, p: p, dmKey: dmKey, dm: dm, an: an, lucky: lucky };

    /* 제목·칩 */
    $('resultTitle').textContent = inp.name ? (inp.name + '님의 사주') : '사주 결과';
    var ctitle = characterTitle(p);
    $('charTitle').textContent = ctitle.title;
    $('charSub').textContent = ctitle.sub;
    var wd = WEEKDAYS[new Date(Date.UTC(inp.y, inp.mo - 1, inp.d)).getUTCDay()];
    var chips = [];
    chips.push('<span>양력 ' + inp.y + '. ' + inp.mo + '. ' + inp.d + '. (' + wd + ')' + (inp.unknown ? '' : ' ' + pad2(inp.h) + ':' + pad2(inp.mi)) + '</span>');
    if (p.lunar) chips.push('<span>음력 ' + p.lunar.year + '. ' + p.lunar.month + '. ' + p.lunar.day + '. ' + (p.lunar.leap ? '윤달' : '평달') + '</span>');
    chips.push('<span class="chip-sage">' + ENG.GANS[p.year.stem] + ENG.JIS[p.year.branch] + '년 · ' + ZODIAC[p.year.branch] + '띠</span>');
    if (p.dayShifted) chips.push('<span class="chip-peach">야자시(23시 이후) · 일주 다음 날 기준</span>');
    if (inp.unknown) chips.push('<span class="chip-peach">시각 모름 · 삼주 풀이</span>');
    $('resultChips').innerHTML = chips.join('');

    /* 절기 안내 */
    var j = p.jeol, n = p.nextJeol;
    var dayMs = 86400000;
    var born = Date.UTC(inp.y, inp.mo - 1, inp.d, inp.unknown ? 12 : inp.h, inp.mi);
    var passed = Math.max(0, Math.floor((born - j.ms) / dayMs));
    var remain = Math.max(0, Math.ceil((n.ms - born) / dayMs));
    $('resultJeol').textContent = '이 달을 여는 절기: ' + j.name + '(' + j.month + '.' + j.day + ' ' + pad2(j.hour) + ':' + pad2(j.minute) + ') 지나 ' + passed +
      '일 · 다음 절기 ' + n.name + '(' + n.month + '.' + n.day + ' ' + pad2(n.hour) + ':' + pad2(n.minute) + ')까지 ' + remain + '일';

    /* 네 기둥 (시·일·월·연) */
    var cols = [];
    cols.push({ label: '시주', pillar: p.hour, isDay: false });
    cols.push({ label: '일주', pillar: p.day, isDay: true });
    cols.push({ label: '월주', pillar: p.month, isDay: false });
    cols.push({ label: '연주', pillar: p.year, isDay: false });

    var html = '';
    for (var c = 0; c < cols.length; c++) {
      var col = cols[c], pil = col.pillar;
      if (!pil) {
        html += '<div class="pillar is-muted" role="row">' +
          '<span class="pillar-name">시주</span>' +
          '<span class="pillar-ten">미상</span>' +
          '<span class="pillar-char"><span class="ko">—</span><span class="hanja">?</span><span class="el">미상</span></span>' +
          '<span class="pillar-char"><span class="ko">—</span><span class="hanja">?</span><span class="el">미상</span></span>' +
          '</div>';
        continue;
      }
      var g = ENG.ganChar(pil.stem), b = ENG.jiChar(pil.branch);
      var tg = col.isDay ? '일간' : ENG.tenGod(p.day.stem, pil.stem);
      html += '<div class="pillar' + (col.isDay ? ' is-day' : '') + '" role="row">' +
        (col.isDay ? '<span class="pillar-me">나</span>' : '') +
        '<span class="pillar-name">' + col.label + '</span>' +
        '<span class="pillar-ten">' + tg + '</span>' +
        '<span class="pillar-char ' + EL_CLASS[g.element] + '"><span class="ko">' + g.ko + '</span><span class="hanja">' + g.hanja + '</span><span class="el">' + g.element + ' · ' + (g.yang ? '양' : '음') + '</span></span>' +
        '<span class="pillar-char ' + EL_CLASS[b.element] + '"><span class="ko">' + b.ko + '</span><span class="hanja">' + b.hanja + '</span><span class="el">' + b.element + '</span></span>' +
        '</div>';
    }
    $('pillars').innerHTML = html;

    var note = '위부터 천간(하늘 기운) · 아래부터 지지(땅 기운)예요. 일간(나)을 기준으로 다른 천간의 십신을 붙였어요.';
    if (p.dayShifted) note = '23:00 이후 출생이라 야자시설에 따라 일주를 다음 날(' + (inp.d + 1 > daysInMonth(inp.y, inp.mo) ? (inp.mo % 12 + 1) + '월 ' + 1 + '일' : inp.mo + '월 ' + (inp.d + 1) + '일') + ') 기준으로 계산했어요. ' + note;
    if (inp.unknown) note = '태어난 시각을 몰라 년·월·일 삼주만 풀었어요(일주는 자정 00:00 기준). 23시 이후 출생이면 일주가 하루 달라질 수 있어요. ' + note;
    $('pillarsNote').textContent = note;

    renderOhaeng(an);
    renderIlgan(dm, dmKey, p);
    renderSewoon(dm, an, lucky);
    renderMonthly(p);
    resetCompat();

    $('result').hidden = false;
    renderGuide();
    renderDayMasterGuide(dmKey);
    try {
      window.dispatchEvent(new CustomEvent('saju:rendered', { detail: { pillars: [p.year, p.month, p.day, p.hour], dayKey: dmKey } }));
    } catch (e) {}
  }

  function renderOhaeng(an) {
    var order = CFG.elementOrder, i;
    var r = 54, C = 2 * Math.PI * r;
    var acc = 0;
    var svg = '<circle cx="80" cy="80" r="' + r + '" stroke="#F1E7D4" stroke-width="22"></circle>';
    var bars = '';
    for (i = 0; i < order.length; i++) {
      var el = order[i], cnt = an.counts[el], frac = an.total ? cnt / an.total : 0;
      var dash = (frac * C).toFixed(2), gap = (C - frac * C).toFixed(2);
      if (cnt > 0) {
        svg += '<circle cx="80" cy="80" r="' + r + '" stroke="' + EL_BAR[el] + '" stroke-width="22" stroke-dasharray="' + dash + ' ' + gap + '" stroke-dashoffset="' + (-acc * C).toFixed(2) + '" stroke-linecap="butt"></circle>';
        acc += frac;
      }
      var pct = an.total ? Math.round(frac * 100) : 0;
      bars += '<li>' +
        '<span class="bar-name" style="color:' + EL_INK[el] + '">' + el + ' ' + CFG.elements[el].hanja + '</span>' +
        '<span class="bar-track"><span class="bar-fill" style="width:' + pct + '%;background:' + EL_BAR[el] + '"></span></span>' +
        '<span class="bar-count">' + cnt + '개</span>' +
        '</li>';
    }
    $('ohaengDonut').innerHTML = svg;
    $('donutTotal').textContent = String(an.total);
    $('ohaengBars').innerHTML = bars;

    var mostTxt = an.most.map(function (e) { return e + '(' + CFG.elements[e].hanja + ') ' + an.counts[e] + '개'; }).join(' · ');
    var leastTxt = an.least.map(function (e) { return e + '(' + CFG.elements[e].hanja + ') ' + an.counts[e] + '개'; }).join(' · ');
    var luckyEl = an.lucky, le = CFG.elements[luckyEl];
    $('ohaengSummary').innerHTML = '가장 많은 오행은 <b>' + mostTxt + '</b>, 가장 적은 오행은 <b>' + leastTxt + '</b>예요. ' +
      '부족함을 채워 줄 행운의 오행은 <b>' + luckyEl + '(' + le.hanja + ')</b> — ' + le.colors + ', ' + le.direction + ', 숫자 ' + le.numbers + '로 보완해 보세요.' +
      (an.least.length > 1 ? ' <span style="font-weight:500">(가장 적은 오행이 여럿이면 일간을 도와주는 기운을 먼저 골랐어요.)</span>' : '');
  }

  function renderIlgan(dm, dmKey, p) {
    $('ilganKicker').textContent = '일간(日干) · 나 — ' + dmKey + dm.hanja + ' · ' + dm.element + ' · ' + dm.pol;
    $('ilganTitle').textContent = dm.title;
    var glyph = $('ilganGlyph');
    glyph.textContent = dmKey + dm.hanja;
    glyph.className = 'ilgan-glyph ' + EL_CLASS[dm.element];
    $('ilganOneLiner').textContent = dm.oneLiner;
    $('ilganTraits').textContent = dm.traits;
    $('ilganStrengths').innerHTML = dm.strengths.map(function (s) { return '<span>' + esc(s) + '</span>'; }).join('');
    $('ilganWatch').innerHTML = dm.watch.map(function (s) { return '<span>' + esc(s) + '</span>'; }).join('');
  }

  function renderSewoon(dm, an, lucky) {
    var s = dm.sewoon;
    $('sewoonSummary').textContent = CFG.sewoon.summary;
    $('sewoonTitleLine').textContent = s.title + ' · 십신 ' + s.tenGod;
    $('sewoonHeadline').textContent = s.headline;
    $('sewoonKeywords').innerHTML = s.keywords.map(function (k) { return '<span>#' + esc(k) + '</span>'; }).join('');
    $('sewoonTips').innerHTML =
      '<div class="tip t-money"><h4><span class="ico" aria-hidden="true">💰</span>재물</h4><p>' + esc(s.money) + '</p></div>' +
      '<div class="tip t-love"><h4><span class="ico" aria-hidden="true">💗</span>연애</h4><p>' + esc(s.love) + '</p></div>' +
      '<div class="tip t-work"><h4><span class="ico" aria-hidden="true">💼</span>직장</h4><p>' + esc(s.work) + '</p></div>' +
      '<div class="tip t-health"><h4><span class="ico" aria-hidden="true">🌿</span>건강</h4><p>' + esc(s.health) + '</p></div>';
    $('luckyBox').innerHTML =
      '<div class="lucky"><div class="l-k">행운의 컬러 · ' + lucky.hanja + '</div><div class="l-v"><span class="swatch" style="background:' + EL_BAR[an.lucky] + '"></span>' + esc(lucky.colors) + '</div></div>' +
      '<div class="lucky"><div class="l-k">행운의 방위</div><div class="l-v">' + esc(lucky.direction) + '</div></div>' +
      '<div class="lucky"><div class="l-k">행운의 숫자</div><div class="l-v">' + esc(lucky.numbers) + '</div></div>' +
      '<p class="lucky-note">사주에서 가장 적게 나타난 ' + an.lucky + '(' + lucky.hanja + ') 기운을 채워 주는 색·방위·숫자예요 — ' + esc(lucky.tip) + '</p>';
  }

  /* ── 2027 월별 운세 흐름 ───────────────────────────────── */
  function gradeLabel(score) {
    var g = CFG.monthly.grade;
    for (var i = 0; i < g.length; i++) if (score >= g[i].min) return g[i].label;
    return g[g.length - 1].label;
  }

  function computeMonthly(p) {
    var M = CFG.monthly, out = [];
    for (var m = 1; m <= 12; m++) {
      /* 그 달 15일 정오를 기준으로 하면달의 절기월(월주)을 엔진에서 그대로 얻는다 */
      var mp = ENG.getPillars(2027, m, 15, 12, 0);
      var stem = mp.month.stem, branch = mp.month.branch;
      var tg = ENG.tenGod(p.day.stem, stem);
      var bg = branchTenGod(p.day.stem, branch);
      var score = Math.round(M.scoreByTenGod[tg] * 0.65 + M.scoreByTenGod[bg] * 0.35);
      score = Math.max(35, Math.min(97, score));
      var info = M.byTenGod[tg];
      out.push({
        month: m, ganji: ENG.GANS[stem] + ENG.JIS[branch], hanja: ENG.GAN_HANJA[stem] + ENG.JI_HANJA[branch],
        el: ENG.ELEMENTS[ENG.stemElement(stem)], tenGod: tg, branchGod: bg,
        score: score, grade: gradeLabel(score), label: info.label,
        line: info.line, action: info.action, watch: info.watch,
        jeol: mp.jeol, nextJeol: mp.nextJeol
      });
    }
    return out;
  }

  function renderMonthly(p) {
    monthlyData = computeMonthly(p);
    var maxI = 0;
    for (var i = 1; i < monthlyData.length; i++) if (monthlyData[i].score > monthlyData[maxI].score) maxI = i;
    selectedMonth = maxI;
    var html = '';
    for (i = 0; i < monthlyData.length; i++) {
      var d = monthlyData[i];
      var pct = Math.max(24, Math.min(100, Math.round((d.score - 48) / 44 * 76 + 24)));
      html += '<button type="button" class="month-col" data-month="' + i + '" aria-pressed="' + (i === selectedMonth ? 'true' : 'false') +
        '" aria-label="' + d.month + '월 ' + d.ganji + '월 ' + d.score + '점 ' + esc(d.grade) + '">' +
        '<span class="m-score">' + d.score + '</span>' +
        '<span class="m-bar-track"><span class="m-bar" style="height:' + pct + '%;background:' + EL_BAR[d.el] + '"></span></span>' +
        '<span class="m-num">' + d.month + '월</span>' +
      '</button>';
    }
    $('monthChart').innerHTML = html;
    var legend = '';
    for (i = 0; i < CFG.elementOrder.length; i++) {
      var el = CFG.elementOrder[i];
      legend += '<li><span class="lg-dot" style="background:' + EL_BAR[el] + '"></span>' + el + '</li>';
    }
    $('monthLegend').innerHTML = legend + '<li class="lg-note">막대 색 = 그 달 천간의 오행</li>';
    showMonthDetail(selectedMonth);
  }

  function showMonthDetail(i) {
    if (!monthlyData || !monthlyData[i]) return;
    selectedMonth = i;
    var d = monthlyData[i];
    var cols = $('monthChart').querySelectorAll('.month-col');
    for (var k = 0; k < cols.length; k++) cols[k].setAttribute('aria-pressed', String(+cols[k].dataset.month === i));
    var j = d.jeol, n = d.nextJeol;
    $('monthDetail').innerHTML =
      '<div class="md-head">' +
        '<div class="md-head-txt">' +
          '<span class="md-month">' + d.month + '월 · ' + d.ganji + '월(' + d.hanja + ')</span>' +
          '<p class="md-ten">천간 <b>' + d.tenGod + '</b> · 지지 <b>' + d.branchGod + '</b> · 절기 ' + j.name + ' ' + j.month + '.' + j.day + ' ~ ' + n.name + ' ' + n.month + '.' + n.day + '</p>' +
        '</div>' +
        '<div class="md-score" style="border-color:' + EL_BAR[d.el] + '"><strong>' + d.score + '</strong><span>' + esc(d.grade) + '</span></div>' +
      '</div>' +
      '<p class="md-label">' + esc(d.label) + '</p>' +
      '<p class="md-line">' + esc(d.line) + '</p>' +
      '<div class="md-rows">' +
        '<div class="md-row md-do"><span class="md-k">추천 행동</span><p>' + esc(d.action) + '</p></div>' +
        '<div class="md-row md-watch"><span class="md-k">챙길 점</span><p>' + esc(d.watch) + '</p></div>' +
      '</div>';
    var box = $('monthDetail');
    box.classList.remove('pop'); void box.offsetWidth; box.classList.add('pop');
  }

  /* ── 1분 궁합 맛보기 ───────────────────────────────────── */
  function fillCompatStatic() {
    var years = [], mons = [], hours = [], mins = [];
    for (var y = CFG.birthYearMax; y >= CFG.birthYearMin; y--) years.push({ v: y, t: y + '년' });
    for (var m = 1; m <= 12; m++) mons.push({ v: m, t: m + '월' });
    for (var h = 0; h < 24; h++) hours.push({ v: h, t: pad2(h) + '시' });
    for (var mi = 0; mi < 60; mi++) mins.push({ v: mi, t: pad2(mi) + '분' });
    fillSelect($('cYear'), years, '연도');
    fillSelect($('cMonth'), mons, '월');
    fillSelect($('cHour'), hours, null);
    fillSelect($('cMinute'), mins, null);
    $('cHour').value = '12';
    $('cMinute').value = '0';
    fillCompatDays();
    syncCompatUnknown();
  }

  function fillCompatDays(keep) {
    var y = +$('cYear').value || 0;
    var m = +$('cMonth').value || 0;
    var cur = keep != null ? keep : (+$('cDay').value || 0);
    var n = daysInMonth(y, m);
    var items = [];
    for (var d = 1; d <= n; d++) items.push({ v: d, t: d + '일' });
    var sel = $('cDay');
    fillSelect(sel, items, '일');
    if (cur && cur <= n) sel.value = String(cur);
  }

  function syncCompatUnknown() {
    var unk = $('cUnknown').checked;
    $('cHour').disabled = unk;
    $('cMinute').disabled = unk;
  }

  function readCompatForm() {
    var relEl = document.querySelector('input[name="compatRel"]:checked');
    var unknown = $('cUnknown').checked;
    return {
      y: $('cYear').value ? +$('cYear').value : 0,
      mo: $('cMonth').value ? +$('cMonth').value : 0,
      d: $('cDay').value ? +$('cDay').value : 0,
      h: unknown ? null : +$('cHour').value,
      mi: unknown ? 0 : +$('cMinute').value,
      unknown: unknown,
      name: ($('cName').value || '').trim().slice(0, 10),
      rel: relEl ? relEl.value : CFG.compat.relations[0].label
    };
  }

  function validateCompat(inp) {
    if (!inp.y || !inp.mo || !inp.d) return '상대방 생년월일(연도·월·일)을 모두 골라 주세요.';
    if (inp.y < CFG.birthYearMin || inp.y > CFG.birthYearMax) return '상대방 출생 연도는 ' + CFG.birthYearMin + '~' + CFG.birthYearMax + '년만 계산할 수 있어요.';
    var dim = daysInMonth(inp.y, inp.mo);
    if (inp.d < 1 || inp.d > dim) return '그 달에는 ' + inp.d + '일이 없어요. 날짜를 다시 골라 주세요.';
    if (!inp.unknown) {
      if (isNaN(inp.h) || inp.h < 0 || inp.h > 23) return '상대방 태어난 시(0~23시)를 골라 주세요.';
      if (isNaN(inp.mi) || inp.mi < 0 || inp.mi > 59) return '상대방 태어난 분(0~59분)을 골라 주세요.';
    }
    return '';
  }

  function minEl(counts) {
    var best = CFG.elementOrder[0];
    for (var i = 1; i < CFG.elementOrder.length; i++) {
      var el = CFG.elementOrder[i];
      if (counts[el] < counts[best]) best = el;
    }
    return best;
  }
  function maxEl(counts) {
    var best = CFG.elementOrder[0];
    for (var i = 1; i < CFG.elementOrder.length; i++) {
      var el = CFG.elementOrder[i];
      if (counts[el] > counts[best]) best = el;
    }
    return best;
  }

  /** 내 사주(lastResult) × 상대 입력 → 궁합 결과(순수 계산, 저장 없음) */
  function computeCompat(aRes, bInp) {
    var B = ENG.getPillars(bInp.y, bInp.mo, bInp.d, bInp.unknown ? null : bInp.h, bInp.mi);
    if (!B || !B.ok) return null;
    var aStem = aRes.p.day.stem, bStem = B.day.stem;
    var tgAB = ENG.tenGod(aStem, bStem);   /* 상대 천간이 내게 주는 십신 */
    var tgBA = ENG.tenGod(bStem, aStem);   /* 내 천간이 상대에게 주는 십신 */
    var bond = CFG.compat.bonds[tgAB];
    var base = CFG.compat.bondBase;
    var ilganScore = (base[tgAB] + base[tgBA]) / 2;
    var cA = aRes.an.counts, cB = ENG.elementCounts(B);
    var order = CFG.elementOrder, dot = 0, na = 0, nb = 0, comp = 0, compEls = [], i;
    for (i = 0; i < order.length; i++) {
      var el = order[i];
      dot += cA[el] * cB[el]; na += cA[el] * cA[el]; nb += cB[el] * cB[el];
      if ((cA[el] <= 1 && cB[el] >= 2) || (cB[el] <= 1 && cA[el] >= 2)) { comp++; compEls.push(el); }
    }
    var cos = (na && nb) ? dot / Math.sqrt(na * nb) : 0;
    var elScore = Math.min(95, 50 + cos * 38 + Math.min(2, comp) * 4);
    var score = Math.round(ilganScore * 0.55 + elScore * 0.45);
    score = Math.max(45, Math.min(97, score));
    var tier = CFG.compat.tiers[CFG.compat.tiers.length - 1].label;
    for (i = 0; i < CFG.compat.tiers.length; i++) if (score >= CFG.compat.tiers[i].min) { tier = CFG.compat.tiers[i].label; break; }

    var leastA = minEl(cA), leastB = minEl(cB), mostA = maxEl(cA), mostB = maxEl(cB);
    var elBullets = [];
    if (cB[leastA] >= 2) elBullets.push('내가 아쉬운 ' + leastA + '(' + CFG.elements[leastA].hanja + ') 기운을 상대가 넉넉히 채워 줘요.');
    if (leastA === leastB) elBullets.push('두 사람 모두 ' + leastA + ' 기운이 조금 적어요 — 같은 색 소품이나 산책으로 함께 채워 보면 좋아요.');
    else if (compEls.length) elBullets.push('서로에게 부족한 ' + compEls[0] + '(' + CFG.elements[compEls[0]].hanja + ') 기운을 채워 주는 알찬 조합이에요.');
    if (mostA === mostB) elBullets.push('두 사람 모두 ' + mostA + ' 기운이 많아, 함께 있으면 박자와 관심사가 잘 맞아요.');
    else elBullets.push('두 사람의 오행이 고르게 어우러져 함께 있을 때 균형이 잡혀요.');

    var good = bond.good.slice(0, 2).concat(elBullets.slice(0, 1));
    var watch = bond.watch.slice(0, 2);
    return {
      ok: true, score: score, tier: tier, bondKey: tgAB, bond: bond, tgAB: tgAB, tgBA: tgBA,
      ilganScore: Math.round(ilganScore), elScore: Math.round(elScore),
      keywords: bond.keywords.slice(), good: good, watch: watch,
      b: B, bDayKey: ENG.GANS[bStem], bPillars: {
        year: ENG.GANS[B.year.stem] + ENG.JIS[B.year.branch],
        month: ENG.GANS[B.month.stem] + ENG.JIS[B.month.branch],
        day: ENG.GANS[B.day.stem] + ENG.JIS[B.day.branch],
        hour: B.hour ? ENG.GANS[B.hour.stem] + ENG.JIS[B.hour.branch] : null
      },
      bElements: cB
    };
  }

  function ringColor(score) {
    if (score >= 80) return '#C49A45';
    if (score >= 70) return '#7E9B62';
    return '#E99672';
  }

  function resetCompat() {
    lastCompat = null;
    var box = $('compatResult');
    if (box) { box.hidden = true; box.innerHTML = ''; box.dataset.score = ''; }
    var err = $('compatError');
    if (err) { err.hidden = true; err.textContent = ''; }
  }

  function renderCompatResult(aRes, inp, res) {
    var aLabel = aRes.inp.name ? aRes.inp.name + '님' : '나';
    var bLabel = inp.name ? inp.name + '님' : '소중한 사람';
    var aDm = CFG.dayMasters[ENG.GANS[aRes.p.day.stem]].title.split(' · ')[0];
    var bDm = CFG.dayMasters[res.bDayKey].title.split(' · ')[0];
    var rel = CFG.compat.relations[0];
    for (var i = 0; i < CFG.compat.relations.length; i++) if (CFG.compat.relations[i].label === inp.rel) rel = CFG.compat.relations[i];
    var C = 2 * Math.PI * 44, dash = (res.score / 100 * C).toFixed(1);
    var box = $('compatResult');
    box.dataset.score = String(res.score);
    box.dataset.bond = res.bondKey;
    box.innerHTML =
      '<div class="cr-top">' +
        '<div class="cr-ring" role="img" aria-label="조화 점수 ' + res.score + '점">' +
          '<svg viewBox="0 0 108 108" aria-hidden="true"><circle cx="54" cy="54" r="44" fill="none" stroke="#F1E7D4" stroke-width="10"></circle>' +
          '<circle cx="54" cy="54" r="44" fill="none" stroke="' + ringColor(res.score) + '" stroke-width="10" stroke-linecap="round" stroke-dasharray="' + dash + ' ' + C.toFixed(1) + '" transform="rotate(-90 54 54)"></circle></svg>' +
          '<p class="cr-score"><strong id="crScore">' + res.score + '</strong><span>점</span></p>' +
        '</div>' +
        '<div class="cr-head">' +
          '<p class="cr-kicker">일간 궁합 · ' + aDm + ' × ' + bDm + '</p>' +
          '<p class="cr-tier" id="crTier">' + esc(res.tier) + '</p>' +
          '<p class="cr-names">' + esc(aLabel) + ' × ' + esc(bLabel) + ' — 내게는 ' + res.tgAB + ', 상대에겐 ' + res.tgBA + '인 사이</p>' +
        '</div>' +
      '</div>' +
      '<p class="cr-label">' + esc(res.bond.label) + '</p>' +
      '<p class="cr-line">' + esc(res.bond.line) + '</p>' +
      '<div class="cr-kw">' + res.keywords.map(function (k) { return '<span>#' + esc(k) + '</span>'; }).join('') + '</div>' +
      '<div class="cr-grid">' +
        '<div class="cr-good"><h4>잘 맞는 점</h4><ul>' + res.good.map(function (g) { return '<li>' + esc(g) + '</li>'; }).join('') + '</ul></div>' +
        '<div class="cr-care"><h4>조심할 점</h4><ul>' + res.watch.map(function (g) { return '<li>' + esc(g) + '</li>'; }).join('') + '</ul></div>' +
      '</div>' +
      '<p class="cr-relnote"><b>' + esc(rel.label) + '</b> — ' + esc(rel.phrase) + '</p>' +
      '<p class="cr-note">' + esc(CFG.compat.note) + ' · ' + esc(CFG.disclaimer) + '</p>';
    box.hidden = false;
  }

  function onCompatSubmit(ev) {
    ev.preventDefault();
    if (!lastResult) return;
    var errBox = $('compatError');
    var inp = readCompatForm();
    var err = validateCompat(inp);
    if (err) { errBox.hidden = false; errBox.textContent = err; return; }
    errBox.hidden = true; errBox.textContent = '';
    var res = computeCompat(lastResult, inp);
    if (!res) { errBox.hidden = false; errBox.textContent = '이 날짜는 계산 범위를 벗어났어요.'; return; }
    lastCompat = { inp: inp, res: res };
    renderCompatResult(lastResult, inp, res);
  }

  /* ── 수익화 슬롯 ───────────────────────────────────────── */
  function renderGuide() {
    var box = $('guideSlot');
    if (!box) return;
    var g = CFG.guide || {};
    if (g.enabled && g.url) {
      box.hidden = false;
      box.dataset.slotState = 'active';
      box.innerHTML =
        '<a class="guide-card" href="' + esc(g.url) + '" target="_blank" rel="' + esc(g.rel || 'noopener noreferrer') + '">' +
          '<span class="guide-badge">' + esc(g.badge || '') + '</span>' +
          (g.priceLabel ? '<span class="guide-price">' + esc(g.priceLabel) + '</span>' : '') +
          '<h2 id="guideSlotTitle">' + esc(g.title) + '</h2>' +
          '<p>' + esc(g.description || '') + '</p>' +
          '<span class="guide-cta">' + esc(g.ctaLabel || '보러 가기') + ' →</span>' +
          (g.note ? '<p class="guide-note">' + esc(g.note) + '</p>' : '') +
        '</a>';
    } else {
      box.hidden = true; box.dataset.slotState = 'hidden'; box.innerHTML = '';
    }
  }

  function renderDayMasterGuide(dayKey) {
    var box = $('dayMasterGuideSlot');
    if (!box) return;
    var dg = CFG.dayMasterGuides || {};
    var item = dg.items && dg.items[dayKey];
    if (dg.enabled && item && item.url) {
      box.hidden = false;
      box.dataset.slotState = 'active';
      box.innerHTML =
        '<a class="guide-card" href="' + esc(item.url) + '" target="_blank" rel="noopener noreferrer">' +
          '<span class="guide-badge">' + esc(dg.badge || '일간별 상세 PDF') + '</span>' +
          (item.priceLabel ? '<span class="guide-price">' + esc(item.priceLabel) + '</span>' : '') +
          '<h2 id="dayMasterGuideTitle">' + esc(item.title || (dayKey + ' 일간 상세 PDF')) + '</h2>' +
          '<p>정미록의 ' + esc(dayKey) + ' 일간 풀이를 더 깊게 담은 상세 PDF예요.</p>' +
          '<span class="guide-cta">' + esc(dg.ctaLabel || '보러 가기') + ' →</span>' +
          (dg.note ? '<p class="guide-note">' + esc(dg.note) + '</p>' : '') +
        '</a>';
    } else {
      /* enabled:false 이면 흔적 없이 숨김 */
      box.hidden = true; box.dataset.slotState = 'hidden'; box.innerHTML = '';
    }
  }

  function renderCoupang(elId, c) {
    var box = $(elId);
    if (!box) return;
    if (c && c.enabled && c.url) {
      box.hidden = false;
      box.dataset.slotState = 'active';
      box.innerHTML =
        '<a class="coupang-card" href="' + esc(c.url) + '" target="_blank" rel="' + esc(c.rel || 'noopener noreferrer sponsored') + '">' +
          '<span class="coupang-main">' +
            (c.badge ? '<span class="ad-badge">' + esc(c.badge) + '</span>' : '') +
            '<strong>' + esc(c.title || '') + '</strong>' +
            (c.description ? '<span class="c-desc">' + esc(c.description || '') + '</span>' : '') +
          '</span>' +
          '<span class="coupang-side">' +
            (c.meta ? '<span class="c-meta">' + esc(c.meta) + '</span>' : '') +
            '<span class="c-cta">' + esc(c.ctaLabel || '쿠팡에서 보기') + ' →</span>' +
          '</span>' +
        '</a>' +
        '<p class="ad-disc">' + esc(c.disclosure || '이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.') + '</p>';
    } else {
      box.hidden = true; box.dataset.slotState = 'hidden'; box.innerHTML = '';
    }
  }

  /* ── 정적 콘텐츠 렌더 ──────────────────────────────────── */
  function renderStatic() {
    var h = CFG.how;
    $('howBasis').innerHTML = h.basis.map(function (b) { return '<dt>' + esc(b.k) + '</dt><dd>' + esc(b.v) + '</dd>'; }).join('');
    $('howChecks').innerHTML = h.checks.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('');
    $('howNotes').innerHTML = h.notes.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('');
    $('footDisclaimer').textContent = CFG.disclaimer;
    renderCoupang('coupangMidSlot', CFG.coupangMidBanner);
    renderCoupang('coupangSlot', CFG.coupangBanner);
  }

  /* ── 결과 텍스트 ───────────────────────────────────────── */
  function buildText(r) {
    var p = r.p, inp = r.inp, dm = r.dm, s = dm.sewoon, an = r.an, lucky = r.lucky;
    var g = function (x) { return x ? ENG.GANS[x.stem] + ENG.JIS[x.branch] : '미상'; };
    var lines = [];
    lines.push('🔮 ' + (inp.name ? inp.name + '님의 ' : '') + '2027 정미년 사주 (정미록)');
    lines.push('양력 ' + inp.y + '. ' + inp.mo + '. ' + inp.d + '.' + (inp.unknown ? '' : ' ' + pad2(inp.h) + ':' + pad2(inp.mi)) +
      (p.lunar ? ' · 음력 ' + p.lunar.year + '. ' + p.lunar.month + '. ' + p.lunar.day + '.' + (p.lunar.leap ? ' 윤달' : '') : ''));
    lines.push('사주팔자: 시주 ' + g(p.hour) + ' · 일주 ' + g(p.day) + ' · 월주 ' + g(p.month) + ' · 연주 ' + g(p.year));
    lines.push('한 줄 캐릭터: ' + characterTitle(p).title + ' — ' + dm.oneLiner);
    lines.push('일간(나): ' + dm.title + ' — ' + dm.oneLiner);
    lines.push('오행: ' + CFG.elementOrder.map(function (e) { return e + ' ' + an.counts[e]; }).join(' / '));
    lines.push('부족한 오행: ' + an.lucky + '(' + lucky.hanja + ') → ' + lucky.colors + ' · ' + lucky.direction + ' · 숫자 ' + lucky.numbers);
    lines.push('2027 정미년 ' + s.title.replace('2027 정미년 · ', '') + ' — ' + s.headline);
    lines.push('#' + s.keywords.join(' #'));
    lines.push('재물: ' + s.money);
    lines.push('연애: ' + s.love);
    lines.push('직장: ' + s.work);
    lines.push('건강: ' + s.health);
    lines.push('');
    lines.push(CFG.disclaimer);
    lines.push(CFG.siteUrl);
    return lines.join('\n');
  }

  function copyText() {
    if (!lastResult) return;
    var text = buildText(lastResult);
    var done = function (ok) { setHint(ok ? '결과 텍스트를 복사했어요. 카톡이나 메모에 붙여 보세요.' : '복사가 막혀 있으면 길게 눌러 직접 복사해 주세요.'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(legacyCopy(text)); });
    } else { done(legacyCopy(text)); }
  }

  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.left = '-9999px';
      document.body.appendChild(ta); ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  function setHint(msg) { $('saveHint').textContent = msg || ''; }

  /* ── 결과 카드 PNG (순수 Canvas API) ───────────────────── */
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxWidth) {
    var lines = [], line = '';
    var chars = String(text).split('');
    for (var i = 0; i < chars.length; i++) {
      var ch = chars[i];
      if (ch === '\n') { lines.push(line); line = ''; continue; }
      var test = line + ch;
      if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = ch; }
      else line = test;
    }
    if (line) lines.push(line);
    return lines;
  }

  function drawWrapped(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    var lines = wrapLines(ctx, text, maxWidth);
    if (maxLines && lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      lines[maxLines - 1] = lines[maxLines - 1].slice(0, -1) + '…';
    }
    for (var i = 0; i < lines.length; i++) ctx.fillText(lines[i], x, y + i * lineHeight);
    return lines.length * lineHeight;
  }

  function cardPalette(theme) {
    if (theme === 'peach') {
      return {
        name: 'peach', file: '정미록_사주카드_복숭아.png',
        bg: '#FFF0E6', glowA: 'rgba(229,238,218,.9)', glowB: 'rgba(250,196,166,.95)',
        ink: '#4A2720', ink2: '#7A5045', ink3: '#A47F72',
        gold: '#C4833F', goldDeep: '#96471E',
        cardBg: '#FFFBF6', dayBg: '#FFF0E2', line: '#EAD2BD', track: '#F4E1D1',
        sealBg: '#D9775A', sealInk: '#FFF9F0',
        pillBg: '#F6D7BC', pillInk: '#8A4A22', badgeBg: '#FCE2CC',
        barTrack: '#F4E1D1', foot: '#7A5045', url: '#A85524',
        banner: '#FBD9C3'
      };
    }
    return {
      name: 'ivory', file: '정미록_사주카드.png',
      bg: '#FBF5E9', glowA: 'rgba(229,238,218,.9)', glowB: 'rgba(252,229,217,.9)',
      ink: '#39322A', ink2: '#6C6153', ink3: '#94887A',
      gold: '#C49A45', goldDeep: '#9C7526',
      cardBg: '#FFFDF7', dayBg: '#FFF8E6', line: '#E7DBC4', track: '#F1E7D4',
      sealBg: '#C49A45', sealInk: '#FFF9EA',
      pillBg: '#F1E2BC', pillInk: '#8A6A22', badgeBg: '#FBEFD6',
      barTrack: '#F1E7D4', foot: '#6C6153', url: '#9C7526',
      banner: '#FBF2E0'
    };
  }

  function getCardTheme() {
    var el = document.querySelector('input[name="cardTheme"]:checked');
    return el ? el.value : cardTheme;
  }

  function buildCardCanvas(theme) {
    var T = cardPalette(theme || 'ivory');
    var r = lastResult, p = r.p, inp = r.inp, dm = r.dm, s = dm.sewoon, an = r.an, lucky = r.lucky;
    var ct = characterTitle(p);
    var W = 1080, H = 1760;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');
    var SERIF = '"Nanum Myeongjo","Noto Serif KR","Noto Serif CJK KR","AppleMyungjo","Batang",serif';
    var SANS = '"Pretendard","Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR","Noto Sans CJK KR",sans-serif';

    /* 배경 */
    ctx.fillStyle = T.bg; ctx.fillRect(0, 0, W, H);
    if (T.name === 'peach') {
      /* 복숭아 금박 부적: 위·아래 복숭아 물결 띠 */
      ctx.fillStyle = T.banner;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, 118); ctx.quadraticCurveTo(W / 2, 214, 0, 118); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(W, H); ctx.lineTo(W, H - 92); ctx.quadraticCurveTo(W / 2, H - 166, 0, H - 92); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = T.gold; ctx.lineWidth = 2; ctx.globalAlpha = .55;
      ctx.beginPath(); ctx.moveTo(0, 134); ctx.quadraticCurveTo(W / 2, 230, W, 134); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, H - 108); ctx.quadraticCurveTo(W / 2, H - 182, W, H - 108); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    var g1 = ctx.createRadialGradient(120, 90, 10, 120, 90, 420);
    g1.addColorStop(0, T.glowA); g1.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g1; ctx.fillRect(0, 0, W, 520);
    var g2 = ctx.createRadialGradient(980, 120, 10, 980, 120, 420);
    g2.addColorStop(0, T.glowB); g2.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g2; ctx.fillRect(0, 0, W, 540);

    /* 금박 이중 테두리 */
    ctx.strokeStyle = T.gold; ctx.lineWidth = 3;
    roundRect(ctx, 28, 28, W - 56, H - 56, 26); ctx.stroke();
    ctx.strokeStyle = T.gold; ctx.globalAlpha = .45; ctx.lineWidth = 1.5;
    roundRect(ctx, 40, 40, W - 80, H - 80, 20); ctx.stroke();
    ctx.globalAlpha = 1;
    if (T.name === 'peach') {
      var corners = [[74, 74], [W - 74, 74], [74, H - 74], [W - 74, H - 74]];
      ctx.fillStyle = T.gold;
      for (var ci = 0; ci < corners.length; ci++) {
        ctx.beginPath(); ctx.moveTo(corners[ci][0], corners[ci][1] - 12); ctx.lineTo(corners[ci][0] + 12, corners[ci][1]);
        ctx.lineTo(corners[ci][0], corners[ci][1] + 12); ctx.lineTo(corners[ci][0] - 12, corners[ci][1]); ctx.closePath(); ctx.fill();
      }
    }

    /* 씰 + 브랜드 */
    ctx.fillStyle = T.sealBg; roundRect(ctx, 72, 70, 92, 92, 20); ctx.fill();
    ctx.strokeStyle = T.sealInk; ctx.globalAlpha = .7; ctx.lineWidth = 2; roundRect(ctx, 79, 77, 78, 78, 14); ctx.stroke(); ctx.globalAlpha = 1;
    ctx.fillStyle = T.sealInk; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 30px ' + SERIF; ctx.fillText('丁未', 118, 118);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = T.ink; ctx.font = '700 44px ' + SERIF; ctx.fillText('정미록', 184, 116);
    ctx.fillStyle = T.ink3; ctx.font = '500 22px ' + SANS; ctx.fillText('2027 정미년 무료 사주 · 신년운세', 186, 150);

    /* 제목 */
    ctx.textAlign = 'center';
    ctx.fillStyle = T.ink; ctx.font = '700 56px ' + SERIF;
    ctx.fillText((inp.name ? inp.name + '님의 사주' : '나의 사주'), W / 2, 246);
    var wd = WEEKDAYS[new Date(Date.UTC(inp.y, inp.mo - 1, inp.d)).getUTCDay()];
    var sub = '양력 ' + inp.y + '. ' + inp.mo + '. ' + inp.d + '. (' + wd + ')' + (inp.unknown ? '' : ' ' + pad2(inp.h) + ':' + pad2(inp.mi));
    if (p.lunar) sub += '  ·  음력 ' + p.lunar.year + '. ' + p.lunar.month + '. ' + p.lunar.day + (p.lunar.leap ? ' 윤달' : '');
    ctx.fillStyle = T.ink2; ctx.font = '500 26px ' + SANS;
    ctx.fillText(sub, W / 2, 290);
    ctx.fillStyle = T.ink3; ctx.font = '500 23px ' + SANS;
    ctx.fillText(ENG.GANS[p.year.stem] + ENG.JIS[p.year.branch] + '년 · ' + ZODIAC[p.year.branch] + '띠' + (inp.unknown ? ' · 시각 모름(삼주)' : ''), W / 2, 326);

    /* 한 줄 캐릭터 타이틀 배지 */
    ctx.font = '700 27px ' + SERIF;
    var badgeTxt = ct.title;
    var badgeW = ctx.measureText(badgeTxt).width + 64;
    ctx.fillStyle = T.badgeBg; roundRect(ctx, W / 2 - badgeW / 2, 344, badgeW, 46, 23); ctx.fill();
    ctx.strokeStyle = T.gold; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = T.goldDeep; ctx.textBaseline = 'middle'; ctx.fillText(badgeTxt, W / 2, 368); ctx.textBaseline = 'alphabetic';

    /* 네 기둥 */
    var cols = [
      { label: '시주', pil: p.hour, day: false },
      { label: '일주', pil: p.day, day: true },
      { label: '월주', pil: p.month, day: false },
      { label: '연주', pil: p.year, day: false }
    ];
    var bw = 222, gap = 16, x0 = (W - (bw * 4 + gap * 3)) / 2, y0 = 406, bh = 342;
    for (var i = 0; i < 4; i++) {
      var col = cols[i], bx = x0 + i * (bw + gap);
      ctx.fillStyle = col.day ? T.dayBg : T.cardBg;
      roundRect(ctx, bx, y0, bw, bh, 22); ctx.fill();
      ctx.strokeStyle = col.day ? T.gold : T.line; ctx.lineWidth = col.day ? 3 : 1.5; ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = T.ink3; ctx.font = '700 24px ' + SANS; ctx.fillText(col.label, bx + bw / 2, y0 + 36);
      if (!col.pil) {
        ctx.fillStyle = T.ink3; ctx.font = '700 46px ' + SERIF; ctx.fillText('미상', bx + bw / 2, y0 + 158);
        ctx.font = '500 22px ' + SANS; ctx.fillText('시각 모름', bx + bw / 2, y0 + 202);
        continue;
      }
      var g = ENG.ganChar(col.pil.stem), b = ENG.jiChar(col.pil.branch);
      var tg = col.day ? '일간 · 나' : ENG.tenGod(p.day.stem, col.pil.stem);
      ctx.fillStyle = col.day ? T.gold : T.pillBg;
      roundRect(ctx, bx + bw / 2 - 52, y0 + 46, 104, 34, 17); ctx.fill();
      ctx.fillStyle = col.day ? T.sealInk : T.pillInk; ctx.font = '700 21px ' + SANS; ctx.fillText(tg, bx + bw / 2, y0 + 70);
      /* 천간 */
      ctx.fillStyle = EL_SOFT[g.element]; roundRect(ctx, bx + 28, y0 + 90, bw - 56, 108, 16); ctx.fill();
      ctx.fillStyle = EL_INK[g.element]; ctx.font = '700 70px ' + SERIF; ctx.fillText(g.ko, bx + bw / 2, y0 + 162);
      ctx.font = '500 20px ' + SANS; ctx.fillText(g.hanja + ' · ' + g.element, bx + bw / 2, y0 + 190);
      /* 지지 */
      ctx.fillStyle = EL_SOFT[b.element]; roundRect(ctx, bx + 28, y0 + 208, bw - 56, 108, 16); ctx.fill();
      ctx.fillStyle = EL_INK[b.element]; ctx.font = '700 70px ' + SERIF; ctx.fillText(b.ko, bx + bw / 2, y0 + 280);
      ctx.font = '500 20px ' + SANS; ctx.fillText(b.hanja + ' · ' + b.element, bx + bw / 2, y0 + 308);
    }

    /* 오행 바 */
    var oy = y0 + bh + 48;
    ctx.textAlign = 'left'; ctx.fillStyle = T.ink; ctx.font = '700 34px ' + SERIF;
    ctx.fillText('오행 밸런스', 80, oy);
    var barY = oy + 24, barX = 80, rowH = 42;
    for (var k = 0; k < 5; k++) {
      var el = CFG.elementOrder[k], cnt = an.counts[el], pct = an.total ? cnt / an.total : 0;
      ctx.fillStyle = EL_INK[el]; ctx.font = '700 25px ' + SANS;
      ctx.fillText(el + ' ' + CFG.elements[el].hanja, barX, barY + k * rowH + 22);
      ctx.fillStyle = T.barTrack; roundRect(ctx, barX + 96, barY + k * rowH + 2, 300, 24, 12); ctx.fill();
      ctx.fillStyle = EL_BAR[el]; roundRect(ctx, barX + 96, barY + k * rowH + 2, Math.max(10, 300 * pct), 24, 12); ctx.fill();
      ctx.fillStyle = T.ink2; ctx.font = '700 23px ' + SANS; ctx.fillText(cnt + '개', barX + 408, barY + k * rowH + 22);
    }
    ctx.fillStyle = T.goldDeep; ctx.font = '700 24px ' + SANS;
    ctx.fillText('가장 많은 오행: ' + an.most.join('·'), 600, oy + 46);
    ctx.fillText('가장 적은 오행: ' + an.least.join('·'), 600, oy + 82);
    ctx.fillText('행운의 오행: ' + an.lucky + '(' + lucky.hanja + ')', 600, oy + 118);

    /* 일간 */
    var iy = barY + 5 * rowH + 40;
    ctx.fillStyle = T.goldDeep; ctx.font = '700 22px ' + SANS; ctx.fillText('일간(日干) · 나', 80, iy);
    ctx.fillStyle = T.ink; ctx.font = '700 40px ' + SERIF; ctx.fillText(dm.title, 80, iy + 44);
    ctx.fillStyle = T.goldDeep; ctx.font = '700 30px ' + SERIF; ctx.fillText(dm.oneLiner, 80, iy + 86);
    ctx.fillStyle = T.ink2; ctx.font = '500 24px ' + SANS;
    var trH = drawWrapped(ctx, dm.traits, 80, iy + 120, W - 160, 32, 2);

    /* 세운 */
    var sy = iy + 120 + trH + 22;
    ctx.fillStyle = T.goldDeep; ctx.font = '700 22px ' + SANS; ctx.fillText(s.title, 80, sy);
    ctx.fillStyle = T.ink; ctx.font = '700 32px ' + SERIF; ctx.fillText(s.headline, 80, sy + 42);
    ctx.fillStyle = T.goldDeep; ctx.font = '700 25px ' + SANS;
    ctx.fillText(s.keywords.map(function (w) { return '#' + w; }).join('   '), 80, sy + 78);
    ctx.fillStyle = T.ink2; ctx.font = '500 22px ' + SANS;
    drawWrapped(ctx, '재물 · ' + s.money, 80, sy + 110, W - 160, 30, 2);

    /* 행운 3칸 */
    var ly = H - 264;
    var lw = 292, lg = 22, lx0 = (W - (lw * 3 + lg * 2)) / 2;
    var cells = [
      { k: '행운의 컬러', v: lucky.colors, sw: EL_BAR[an.lucky] },
      { k: '행운의 방위', v: lucky.direction },
      { k: '행운의 숫자', v: lucky.numbers }
    ];
    ctx.textAlign = 'center';
    for (var c2 = 0; c2 < 3; c2++) {
      var cx = lx0 + c2 * (lw + lg);
      ctx.fillStyle = T.cardBg; roundRect(ctx, cx, ly, lw, 104, 18); ctx.fill();
      ctx.strokeStyle = T.line; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = T.ink3; ctx.font = '700 21px ' + SANS; ctx.fillText(cells[c2].k, cx + lw / 2, ly + 34);
      if (cells[c2].sw) { ctx.fillStyle = cells[c2].sw; ctx.beginPath(); ctx.arc(cx + lw / 2 - 84, ly + 72, 12, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = T.ink; ctx.font = '700 28px ' + SERIF;
      ctx.fillText(cells[c2].v, cx + lw / 2 + (cells[c2].sw ? 12 : 0), ly + 80);
    }

    /* 면책 + URL */
    ctx.fillStyle = T.foot; ctx.font = '500 21px ' + SANS;
    drawWrapped(ctx, CFG.disclaimer, W / 2, H - 110, W - 200, 28, 1);
    ctx.fillStyle = T.url; ctx.font = '700 21px ' + SANS;
    ctx.fillText(CFG.siteUrl.replace('https://', ''), W / 2, H - 68);

    return cv;
  }

  function saveCard() {
    if (!lastResult) return;
    try {
      var theme = getCardTheme();
      var T = cardPalette(theme);
      var cv = buildCardCanvas(theme);
      var dataUrl = cv.toDataURL('image/png');
      window.__lastCard = { dataUrl: dataUrl, fileName: T.file, theme: theme };
      var a = document.createElement('a');
      a.href = dataUrl; a.download = T.file;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setHint('결과 카드를 저장했어요 — ' + T.file + (theme === 'peach' ? ' (복숭아 금박 부적 테마)' : ' (한지 아이보리 테마)'));
    } catch (e) {
      setHint('카드 저장이 막혀 있으면 텍스트 복사를 이용해 주세요.');
    }
  }

  /* ── 제출 흐름 ─────────────────────────────────────────── */
  function showError(msg) {
    var box = $('formError');
    if (!msg) { box.hidden = true; box.textContent = ''; return; }
    box.hidden = false; box.textContent = msg;
  }

  function onFormSubmit(ev) {
    ev.preventDefault();
    var inp = readForm();
    var err = validate(inp);
    if (err) { showError(err); return; }
    showError('');
    saveInput({ y: inp.y, mo: inp.mo, d: inp.d, h: inp.unknown ? 12 : inp.h, mi: inp.mi, unknown: inp.unknown, name: inp.name });
    render(inp);
    setHint('');
    try { $('result').scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {}
  }

  function applySaved(s) {
    if (!s) return false;
    if (s.y) $('birthYear').value = String(s.y);
    if (s.mo) $('birthMonth').value = String(s.mo);
    fillDays(s.d || 0);
    if (s.d) $('birthDay').value = String(s.d);
    $('unknownTime').checked = !!s.unknown;
    if (!s.unknown) {
      $('birthHour').value = String(s.h == null ? 12 : s.h);
      $('birthMinute').value = String(s.mi == null ? 0 : s.mi);
    }
    if (s.name) $('nickname').value = s.name;
    syncUnknownTime();
    return true;
  }

  function resetAll() {
    $('sajuForm').reset();
    $('unknownTime').checked = false;
    $('birthYear').value = ''; $('birthMonth').value = '';
    fillDays(0); $('birthHour').value = '12'; $('birthMinute').value = '0';
    $('nickname').value = '';
    syncUnknownTime();
    clearInput();
    $('compatForm').reset();
    $('cYear').value = ''; $('cMonth').value = '';
    fillCompatDays(0); $('cHour').value = '12'; $('cMinute').value = '0'; $('cName').value = '';
    syncCompatUnknown();
    resetCompat();
    monthlyData = null;
    $('monthChart').innerHTML = ''; $('monthDetail').innerHTML = '';
    $('result').hidden = true;
    lastResult = null;
    setHint('');
    showError('');
    try { $('sajuFormCard').scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {}
  }

  function onMonthClick(ev) {
    var node = ev.target;
    while (node && node !== $('monthChart')) {
      if (node.classList && node.classList.contains('month-col')) { showMonthDetail(+node.dataset.month); return; }
      node = node.parentNode;
    }
  }

  function init() {
    populateStatic();
    fillCompatStatic();
    renderStatic();

    $('birthYear').addEventListener('change', function () { fillDays(); });
    $('birthMonth').addEventListener('change', function () { fillDays(); });
    $('birthHour').addEventListener('change', updateHourHint);
    $('unknownTime').addEventListener('change', syncUnknownTime);
    $('sajuForm').addEventListener('submit', onFormSubmit);
    $('saveCardBtn').addEventListener('click', saveCard);
    $('copyTextBtn').addEventListener('click', copyText);
    $('againBtn').addEventListener('click', resetAll);
    $('monthChart').addEventListener('click', onMonthClick);
    $('cYear').addEventListener('change', function () { fillCompatDays(); });
    $('cMonth').addEventListener('change', function () { fillCompatDays(); });
    $('cUnknown').addEventListener('change', syncCompatUnknown);
    $('compatForm').addEventListener('submit', onCompatSubmit);
    var themes = document.querySelectorAll('input[name="cardTheme"]');
    for (var t = 0; t < themes.length; t++) {
      themes[t].addEventListener('change', function () { cardTheme = this.value; });
    }

    var saved = loadInput();
    if (saved && applySaved(saved)) {
      var inp = readForm();
      if (!validate(inp)) render(inp);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  /* 테스트에서 쓰는 최소 API */
  window.SajuApp = {
    buildCardCanvas: buildCardCanvas,
    buildText: buildText,
    computeMonthly: function (p) { return p ? computeMonthly(p) : monthlyData; },
    computeCompat: computeCompat,
    showMonthDetail: showMonthDetail,
    characterTitle: characterTitle
  };
})();
