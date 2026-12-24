/*!
 * saju-engine.js — 정미록(丁未錄) 만세력 엔진 (브라우저 내 100% 정적 계산)
 * ---------------------------------------------------------------------------
 * · 연주: 입춘의 절입 시각(분 단위)을 기준으로 바뀐다.
 * · 월주: 12절(입춘·경칩·청명·입하·망종·소서·입추·백로·한로·입동·대설·소한)의
 *         절입 시각을 기준으로 바뀌고, 월간은 오호둔(년간 기준)으로 정한다.
 * · 일주: 율리우스일(JDN) 기반 60갑자. 야자시설 — 23:00부터 다음 날 일주를 쓴다.
 * · 시주: 12시진(자시 23:00~00:59 … 해시 21:00~22:59), 시간은 오서둔(일간 기준).
 * · 양력→음력: 한국천문연구원 음/양력 데이터(윤달 포함) 기반.
 * · 24절기 원천값: 한국천문연구원 「24기 입기 시각(1920-2100)」 2026년 12월 17일 판 (KST).
 *
 * 외부 요청·난수·현재시각 의존 없음. DOM 접근 없음(순수 함수).
 */
(function (global) {
  'use strict';

  var RAW = global.SAJU_RAW;

  var GANS = '갑을병정무기경신임계';
  var JIS = '자축인묘진사오미신유술해';
  var GAN_HANJA = '甲乙丙丁戊己庚辛壬癸';
  var JI_HANJA = '子丑寅卯辰巳午未申酉戌亥';
  var ELEMENTS = ['목', '화', '토', '금', '수'];
  var ELEMENT_HANJA = ['木', '火', '土', '金', '水'];
  /* 지지의 본기 오행: 자수 축토 인목 묘목 진토 사화 오화 미토 신금 유금 술토 해수 */
  var BRANCH_EL = [4, 2, 0, 0, 2, 1, 1, 2, 3, 3, 2, 4];
  /* 24기 슬롯 순서: 0 소한, 1 대한, 2 입춘, 3 우수, … 22 대설, 23 동지 */
  var TERM_NAMES = ['소한', '대한', '입춘', '우수', '경칩', '춘분', '청명', '곡우', '입하', '소만', '망종', '하지',
    '소서', '대서', '입추', '처서', '백로', '추분', '한로', '상강', '입동', '소설', '대설', '동지'];
  var DAY_MS = 86400000;

  /* ── 작은 도우미 ─────────────────────────────────────────── */
  function mod(a, n) { return ((a % n) + n) % n; }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  /* ── 24절기: KASI 「24기 입기 시각」 ───────────────────────── */
  function termMinutes(year, slot) {
    var idx = year - RAW.termsStart;
    if (idx < 0 || idx >= RAW.terms.length) return null;
    var p = RAW.terms[idx].substr(slot * 8, 8);
    var mo = +p.substr(0, 2), d = +p.substr(2, 2), h = +p.substr(4, 2), mi = +p.substr(6, 2);
    /* h 가 24 인 값(예: 1950 대한, 2030 우수)은 KASI 표기대로 그날 24:00 = 다음 날 00:00 */
    return Date.UTC(year, mo - 1, d, h, mi);
  }

  function termInfo(year, slot) {
    var ms = termMinutes(year, slot);
    if (ms === null) return null;
    var dt = new Date(ms);
    return {
      name: TERM_NAMES[slot], slot: slot, year: year, ms: ms,
      month: dt.getUTCMonth() + 1, day: dt.getUTCDate(), hour: dt.getUTCHours(), minute: dt.getUTCMinutes()
    };
  }

  /** 한 해의 24기 (소한~동지 순) — 검증용 */
  function getTermsOfYear(year) {
    var out = [];
    for (var s = 0; s < 24; s++) {
      var t = termInfo(year, s);
      if (t) out.push(t);
    }
    return out;
  }

  /* ── 율리우스일 → 일주 ───────────────────────────────────── */
  function jdn(y, m, d) {
    var a = Math.floor((14 - m) / 12);
    var yy = y + 4800 - a;
    var mm = m + 12 * a - 3;
    return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
  }

  /* ── 음력 데이터 (KARI / korean-lunar-calendar) ──────────── */
  function ldata(y) { return parseInt(RAW.lunar[y - RAW.lunarStart], 16); }
  function hasLunarYear(y) { return y >= RAW.lunarStart && y <= RAW.lunarEnd; }
  function leapMonth(y) { return (ldata(y) >>> 12) & 0xF; }

  function lunarMonthDays(y, m, leap) {
    var d = ldata(y);
    if (leap && leapMonth(y) === m) return ((d >>> 16) & 1) ? 30 : 29;
    return ((d >>> (12 - m)) & 1) ? 30 : 29;
  }

  function lunarYearDays(y) { return (ldata(y) >>> 17) & 0x1FF; }
  function isSolarLeap(y) { return ((ldata(y) >>> 30) & 1) === 1; }

  var SOLAR_MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

  function solarMonthDays(y, m) {
    if (m === 2 && isSolarLeap(y)) return 29;
    return SOLAR_MONTH_DAYS[m - 1];
  }

  function lunarBeforeMonth(y, m, withLeap) {
    var days = 0, bm;
    for (bm = 1; bm <= m; bm++) days += lunarMonthDays(y, bm, false);
    if (withLeap) {
      var lm = leapMonth(y);
      if (lm > 0 && lm < m + 1) days += lunarMonthDays(y, lm, true);
    }
    return days;
  }

  function lunarAbs(y, m, d, leap) {
    var days = RAW.luAnchor, yy;
    for (yy = RAW.lunarStart; yy < y; yy++) days += lunarYearDays(yy);
    days += lunarBeforeMonth(y, m - 1, true) + d;
    if (leap && leapMonth(y) === m) days += lunarMonthDays(y, m, false);
    return days;
  }

  function solarBeforeMonth(y, m) {
    var days = 0, bm;
    for (bm = 1; bm <= m; bm++) days += solarMonthDays(y, bm);
    return days;
  }

  function solarAbs(y, m, d) {
    var days = RAW.soAnchor, yy;
    for (yy = RAW.lunarStart; yy < y; yy++) days += isSolarLeap(yy) ? 366 : 365;
    return days + solarBeforeMonth(y, m - 1) + d;
  }

  /** 양력 → 음력 (윤달 포함) */
  function solarToLunar(y, m, d) {
    if (!hasLunarYear(y - 1) || !hasLunarYear(y)) return null;
    var a = solarAbs(y, m, d);
    var ly = (a >= lunarAbs(y, 1, 1, false)) ? y : y - 1;
    if (!hasLunarYear(ly)) return null;
    for (var mm = 12; mm >= 1; mm--) {
      if (a >= lunarAbs(ly, mm, 1, false)) {
        var leap = false;
        if (leapMonth(ly) === mm) leap = a >= lunarAbs(ly, mm, 1, true);
        var ld = a - lunarAbs(ly, mm, 1, leap) + 1;
        return { year: ly, month: mm, day: ld, leap: leap, monthDays: lunarMonthDays(ly, mm, leap) };
      }
    }
    return null;
  }

  /* ── 오행·십신 ──────────────────────────────────────────── */
  function stemElement(g) { return Math.floor(g / 2); }          /* 0·1 목, 2·3 화, 4·5 토, 6·7 금, 8·9 수 */
  function branchElement(j) { return BRANCH_EL[j]; }
  function isYangStem(g) { return g % 2 === 0; }

  /** 십신: me(일간) 기준 other 천간 */
  function tenGod(me, other) {
    var meEl = stemElement(me), oEl = stemElement(other);
    var same = (me % 2) === (other % 2);
    var rel = mod(oEl - meEl, 5);
    if (rel === 0) return same ? '비견' : '겁재';       /* 나와 같은 오행 */
    if (rel === 1) return same ? '식신' : '상관';       /* 내가 생하는 오행 */
    if (rel === 2) return same ? '편재' : '정재';       /* 내가 극하는 오행 */
    if (rel === 3) return same ? '편관' : '정관';       /* 나를 극하는 오행 */
    return same ? '편인' : '정인';                     /* 나를 생하는 오행 */
  }

  /* ── 사주팔자 계산 ───────────────────────────────────────── */
  /**
   * @param {number} y  양력 연도 (1950~2027)
   * @param {number} mo 양력 월 (1~12)
   * @param {number} d  양력 일 (1~31)
   * @param {number|null} h  시 (0~23). null 이면 '시각 모름' → 삼주(년·월·일)만 계산
   * @param {number} mi 분 (0~59)
   */
  function getPillars(y, mo, d, h, mi) {
    var timeKnown = (typeof h === 'number' && !isNaN(h));
    if (!timeKnown) { h = 0; mi = 0; }
    var t = Date.UTC(y, mo - 1, d, h, mi);

    /* 연주: 입춘 경계 */
    var ipchun = termMinutes(y, 2);
    if (ipchun === null) return { ok: false, error: 'range' };
    var sajuYear = (t >= ipchun) ? y : y - 1;

    /* 월주: 가장 최근의 '절'(짝수 슬롯) */
    var best = null, next = null, yy, slot, tt;
    for (yy = y - 1; yy <= y + 1; yy++) {
      for (slot = 0; slot < 24; slot += 2) {
        tt = termMinutes(yy, slot);
        if (tt === null) continue;
        if (tt <= t && (best === null || tt > best.ms)) best = { ms: tt, year: yy, slot: slot };
        if (tt > t && (next === null || tt < next.ms)) next = { ms: tt, year: yy, slot: slot };
      }
    }
    if (!best || !next) return { ok: false, error: 'range' };

    var monthBranch = ((best.slot / 2) + 1) % 12;          /* 입춘→인(2) … 대설→자(0), 소한→축(1) */
    var monthSajuYear = (best.slot >= 2) ? best.year : best.year - 1;
    var k = mod(monthBranch - 2, 12);                       /* 인월=0, 묘월=1, … 축월=11 */
    var monthStem = (mod(mod(monthSajuYear - 4, 5) * 2 + 2 + k, 10));

    var yearStem = mod(sajuYear - 4, 10);
    var yearBranch = mod(sajuYear - 4, 12);

    /* 일주: 야자시설(23:00부터 다음 날) */
    var dayShift = (timeKnown && h === 23) ? 1 : 0;
    var dd = new Date(Date.UTC(y, mo - 1, d + dayShift));
    var dayIndex = mod(jdn(dd.getUTCFullYear(), dd.getUTCMonth() + 1, dd.getUTCDate()) + 49, 60);
    var dayStem = dayIndex % 10, dayBranch = dayIndex % 12;

    /* 시주 */
    var hour = null;
    if (timeKnown) {
      var hBranch = Math.floor(((h + 1) % 24) / 2);
      var hStem = mod((dayStem % 5) * 2 + hBranch, 10);
      hour = { stem: hStem, branch: hBranch };
    }

    var bInfo = termInfo(best.year, best.slot), nInfo = termInfo(next.year, next.slot);

    return {
      ok: true,
      input: { year: y, month: mo, day: d, hour: timeKnown ? h : null, minute: timeKnown ? mi : null, timeKnown: timeKnown },
      sajuYear: sajuYear,
      year: { stem: yearStem, branch: yearBranch },
      month: { stem: monthStem, branch: monthBranch },
      day: { stem: dayStem, branch: dayBranch, index: dayIndex },
      hour: hour,
      dayShifted: dayShift === 1,
      lunar: solarToLunar(y, mo, d),
      jeol: bInfo,          /* 이 사주가 속한 달을 연 절기 (예: 소서) */
      nextJeol: nInfo       /* 다음 절기 (예: 입추) */
    };
  }

  /* ── 표기 도우미 ─────────────────────────────────────────── */
  function ganChar(g) { return { ko: GANS[g], hanja: GAN_HANJA[g], element: ELEMENTS[stemElement(g)], elHanja: ELEMENT_HANJA[stemElement(g)], yang: isYangStem(g) }; }
  function jiChar(j) { return { ko: JIS[j], hanja: JI_HANJA[j], element: ELEMENTS[branchElement(j)], elHanja: ELEMENT_HANJA[branchElement(j)] }; }

  /** 천간·지지 8글자(시각 모름이면 6글자)의 오행 개수 */
  function elementCounts(p) {
    var counts = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 };
    var list = [p.year, p.month, p.day];
    if (p.hour) list.push(p.hour);
    for (var i = 0; i < list.length; i++) {
      counts[ELEMENTS[stemElement(list[i].stem)]]++;
      counts[ELEMENTS[branchElement(list[i].branch)]]++;
    }
    return counts;
  }

  global.SajuEngine = {
    GANS: GANS, JIS: JIS, GAN_HANJA: GAN_HANJA, JI_HANJA: JI_HANJA,
    ELEMENTS: ELEMENTS, ELEMENT_HANJA: ELEMENT_HANJA, TERM_NAMES: TERM_NAMES,
    termMinutes: termMinutes, termInfo: termInfo, getTermsOfYear: getTermsOfYear,
    jdn: jdn, solarToLunar: solarToLunar,
    tenGod: tenGod, stemElement: stemElement, branchElement: branchElement,
    ganChar: ganChar, jiChar: jiChar, elementCounts: elementCounts,
    getPillars: getPillars
  };
})(typeof window !== 'undefined' ? window : this);
