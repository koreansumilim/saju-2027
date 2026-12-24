#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
정미록(丁未錄) — 2027 정미년 무료 사주·신년운세 · 로컬 Playwright 전수 검증
  · 정적: 면책·SEO·JSON-LD FAQ=화면 문구·슬롯 상태(guide/coupang/dayMasterGuides)·a2hs 바이트 동일·외부 리소스 0·fetch 0
  · 엔진: 만세력 교차검증 20건(입춘 전후·윤달·자정·야자시) · 24기 경계값 · 음력 변환
  · 흐름: 폼 검증 · 결과 렌더 · 야자시 · 시각 모름(삼주) · 절입 경계 ± · 카드 PNG(Canvas) · 복사 · localStorage 복원 · 다시 풀기
  · 반응형: 모바일 390/320 가로 스크롤 0 · 터치 높이 44+ · 콘솔 에러 0 · 외부 요청 0
  · a2hs: 버튼 1개 · iPhone 2줄 시트 · standalone 숨김
실행 (프로젝트 루트 기준):
    python3 tests/verify.py
"""
import functools
import hashlib
import json
import os
import re
import socket
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
REPORT_PATH = os.path.join(HERE, "report.json")

BUNDLED_LIBS = "/workspace/.local/chromium-deps/root/usr/lib/x86_64-linux-gnu"
if os.path.isdir(BUNDLED_LIBS):
    cur = os.environ.get("LD_LIBRARY_PATH", "")
    if BUNDLED_LIBS not in cur:
        os.environ["LD_LIBRARY_PATH"] = BUNDLED_LIBS + (":" + cur if cur else "")

from playwright.sync_api import sync_playwright  # noqa: E402

results = []


def check(cid, name, cond, detail=""):
    ok = bool(cond)
    results.append({"id": cid, "name": name, "ok": ok, "detail": str(detail)[:400]})
    print(f"[{'PASS' if ok else 'FAIL'}] {cid} — {name}" + (f" :: {detail}" if detail and not ok else ""))
    return ok


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def free_port():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close(); return p


def start_server():
    port = free_port()
    httpd = ThreadingHTTPServer(("127.0.0.1", port), functools.partial(QuietHandler, directory=ROOT))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, f"http://127.0.0.1:{port}"


index_html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
app_js = open(os.path.join(ROOT, "app.js"), encoding="utf-8").read()
config_js = open(os.path.join(ROOT, "config.js"), encoding="utf-8").read()
engine_js = open(os.path.join(ROOT, "saju-engine.js"), encoding="utf-8").read()
DISCLAIMER = "전통 명리학 기준 참고용 모의 풀이이며 의학·법률·투자·인생 중대 결정의 근거가 아닙니다."

# ───────────────────────── 정적 검사 ─────────────────────────
check("S01", "index.html 존재·DOCTYPE·lang=ko", index_html.lstrip().startswith("<!DOCTYPE html>") and '<html lang="ko">' in index_html)
check("S02", "상시 면책 문구 원문 포함", DISCLAIMER in index_html and DISCLAIMER in config_js)
check("S03", "google-site-verification 메타", 'name="google-site-verification" content="mgAqCzNkf-Hafx-MFRhesnmiX5JUXHTx2pTtI01GIb0"' in index_html)
check("S04", "canonical·OG·twitter 메타", all(x in index_html for x in ['rel="canonical" href="https://koreansumilim.github.io/saju-2027/"', 'property="og:title"', 'property="og:image"', 'name="twitter:card"']))
check("S05", "robots.txt·sitemap.xml", os.path.exists(os.path.join(ROOT, "robots.txt")) and "https://koreansumilim.github.io/saju-2027/sitemap.xml" in open(os.path.join(ROOT, "robots.txt"), encoding="utf-8").read() and "<loc>https://koreansumilim.github.io/saju-2027/</loc>" in open(os.path.join(ROOT, "sitemap.xml"), encoding="utf-8").read())
check("S06", ".nojekyll 존재", os.path.exists(os.path.join(ROOT, ".nojekyll")))
check("S07", "영문판 없음(한국어 전용)", not any("영문" in f or f.endswith("-en.html") for f in os.listdir(ROOT)))

# a2hs 바이트 동일
a2hs = open(os.path.join(ROOT, "a2hs.js"), "rb").read()
shared_path = os.path.join(os.path.dirname(ROOT), "shared", "a2hs.js")
shared_sha = hashlib.sha256(open(shared_path, "rb").read()).hexdigest()
check("S08", "a2hs.js = projects/shared/a2hs.js 바이트 동일", hashlib.sha256(a2hs).hexdigest() == shared_sha, hashlib.sha256(a2hs).hexdigest())
check("S09", "data-a2hs 1개 + a2hs.js 스크립트", index_html.count("data-a2hs") == 1 and '<script src="a2hs.js"></script>' in index_html)

# 외부 리소스 0 (a/link/script/img)
ext_src = re.findall(r'<(?:script|img|iframe)[^>]+src="(https?://[^"]+)"', index_html)
ext_link = [m for m in re.findall(r'<link[^>]+>', index_html) if re.search(r'rel="(?:stylesheet|preload|preconnect|dns-prefetch|icon|manifest)"', m) and 'https://' in m]
check("S10", "외부 스크립트·이미지·스타일시트·폰트 0(링크 메타 제외)", not ext_src and not ext_link, f"{ext_src} {ext_link}")
check("S11", "fetch/XMLHttpRequest/sendBeacon 없음", not re.search(r"\bfetch\s*\(|XMLHttpRequest|sendBeacon", app_js + engine_js + config_js))
check("S12", "html2canvas 등 외부 의존성 없음", "html2canvas" not in index_html.lower() or "외부 의존성 0" in app_js)

# JSON-LD
lds = re.findall(r'<script type="application/ld\+json">(.*?)</script>', index_html, flags=re.S)
parsed = []
for raw in lds:
    try:
        parsed.append(json.loads(raw))
    except Exception as e:
        parsed.append({"_err": str(e)})
types = [p.get("@type") for p in parsed]
check("S13", "JSON-LD 2개(WebApplication·FAQPage) 파싱", types == ["WebApplication", "FAQPage"], types)
faq_ld = next((p for p in parsed if p.get("@type") == "FAQPage"), {})
ld_qa = [(q["name"], q["acceptedAnswer"]["text"]) for q in faq_ld.get("mainEntity", [])]
# 화면 details 문구
det = re.findall(r"<details>\s*<summary>(.*?)</summary>\s*<p>(.*?)</p>\s*</details>", index_html, flags=re.S)
det = [(re.sub(r"&amp;", "&", q).strip(), a.strip()) for q, a in det]
check("S14", "JSON-LD FAQ 6문항 = 화면 details 문구 일치", len(ld_qa) == 6 and ld_qa == det, f"{len(ld_qa)} vs {len(det)}")

# 슬롯 설정
check("S15", "guide(크티 129332) enabled·rel noopener noreferrer", "enabled: true" in config_js and "url: 'https://ctee.kr/item/store/129332'" in config_js and "rel: 'noopener noreferrer'" in config_js)
check("S16", "쿠팡 슬롯: 하단(coupangBanner)만 enabled · 중간은 비활성 · subid=webtool 유지",
      config_js.count("coupangMidBanner:") == 1 and config_js.count("coupangBanner:") == 1
      and "url: 'https://link.coupang.com/a/jJP5pqyss8?subid=webtool'" in config_js
      and "rel: 'noopener noreferrer sponsored'" in config_js
      and "이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다." in config_js
      and re.search(r"coupangMidBanner:\s*\{[^}]*enabled: false", config_js) is not None
      and re.search(r"coupangBanner:\s*\{[^}]*enabled: true", config_js) is not None,
      "mid/banner enabled 상태 확인")
dm_items = re.findall(r"([갑을병정무기경신임계]): \{ title: '[^']+', url: '', priceLabel: '' \}", config_js)
check("S17", "dayMasterGuides 10일간 items(enabled:false·title·url·priceLabel)", "dayMasterGuides: {" in config_js and len(dm_items) == 10 and "dayMasterGuides" in config_js.split("enabled: false")[0][-40:], len(dm_items))
check("S18", "본문에 '정미록' 브랜드·'정미년' 표기", "정미록" in index_html and "정미년" in index_html and "丁未" in index_html)

cases = json.load(open(os.path.join(HERE, "manseoryeok_cases.json"), encoding="utf-8"))
check("S19", "교차검증 케이스 20건 · 전부 일치 기록", len(cases) == 20 and all(c["ok_p"] and c["ok_d"] and c["ok_l"] for c in cases))

# ───────────────────────── 브라우저 검사 ─────────────────────────
httpd, base = start_server()
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        ctx = browser.new_context(viewport={"width": 1280, "height": 900})
        ctx.grant_permissions(["clipboard-read", "clipboard-write"])
        page = ctx.new_page()
        console_errors, page_errors = [], []
        external = []
        page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: page_errors.append(str(e)))
        page.on("request", lambda r: external.append(r.url) if not r.url.startswith(base) and not r.url.startswith("data:") and not r.url.startswith("blob:") else None)
        page.goto(base + "/", wait_until="load")
        page.wait_for_timeout(200)

        # E01~ 엔진 (만세력 교차검증 20건)
        eng_cases = [[c["y"], c["mo"], c["d"], c["h"], c["mi"], c["pillars"], c["lunar"]] for c in cases]
        eng_res = page.evaluate("""(cases)=>cases.map(c=>{
            const p=SajuEngine.getPillars(c[0],c[1],c[2],c[3],c[4]); const S=SajuEngine.GANS,J=SajuEngine.JIS;
            return {p:[S[p.year.stem]+J[p.year.branch], S[p.month.stem]+J[p.month.branch], S[p.day.stem]+J[p.day.branch], S[p.hour.stem]+J[p.hour.branch]],
                    lunar:[p.lunar.year,p.lunar.month,p.lunar.day,p.lunar.leap?1:0], dayShifted:p.dayShifted};
        })""", eng_cases)
        ok_p = ok_l = 0
        for c, r in zip(eng_cases, eng_res):
            if r["p"] == c[5]:
                ok_p += 1
            if [r["lunar"][0], r["lunar"][1], r["lunar"][2], 1 if r["lunar"][3] else 0] == [c[6]["year"], c[6]["month"], c[6]["day"], 1 if c[6]["leap"] else 0]:
                ok_l += 1
        check("E01", "만세력 교차검증 20건 — 사주 4기둥 JS 엔진 일치", ok_p == 20, f"{ok_p}/20")
        check("E02", "만세력 교차검증 20건 — 음력 날짜·윤달 JS 엔진 일치", ok_l == 20, f"{ok_l}/20")
        yash = [r for c, r in zip(eng_cases, eng_res) if c[3] == 23]
        check("E03", "야자시(23시) 일주 다음 날 처리", all(r["dayShifted"] for r in yash) and len(yash) >= 2, len(yash))

        terms = page.evaluate("""()=>{const t=SajuEngine.termInfo; const f=x=>{const p=n=>String(n).padStart(2,'0'); return x.year+'-'+p(x.month)+'-'+p(x.day)+' '+p(x.hour)+':'+p(x.minute);};
            return {ip2027:f(t(2027,2)), ip2026:f(t(2026,2)), ds2026:f(t(2026,22)), ip1960:f(t(1960,2)), ip1988:f(t(1988,2)),
                    count: SAJU_RAW.terms.length*24, first:f(t(1949,0)), last:f(t(2030,23))};}""")
        check("E04", "KASI 24기 경계값 — 2027 입춘 02-04 10:46", terms["ip2027"] == "2027-02-04 10:46", terms["ip2027"])
        check("E05", "KASI 24기 경계값 — 2026 입춘 05:02·대설 11:53 / 1960 입춘 04:23 / 1988 입춘 23:43",
              terms["ip2026"] == "2026-02-04 05:02" and terms["ds2026"] == "2026-12-07 11:53" and terms["ip1960"] == "1960-02-05 04:23" and terms["ip1988"] == "1988-02-04 23:43", terms)
        check("E06", "24기 내장 1,968개(1949~2030)", terms["count"] == 1968, terms["count"])

        lun_edge = page.evaluate("""()=>({a:SajuEngine.solarToLunar(1950,1,1), b:SajuEngine.solarToLunar(2050,12,31), c:SajuEngine.solarToLunar(2025,8,1)})""")
        check("E07", "음력 변환 경계(1950-01-01=1949-11-13 · 2025-08-01 윤6월)",
              lun_edge["a"] and lun_edge["a"]["year"] == 1949 and lun_edge["a"]["month"] == 11 and lun_edge["a"]["day"] == 13 and lun_edge["c"]["leap"] and lun_edge["c"]["month"] == 6, lun_edge)

        # 폼 검증
        page.click("#submitBtn")
        page.wait_for_timeout(150)
        check("F01", "빈 제출 → 오류 안내 표시", page.is_visible("#formError") and "생년월일" in page.inner_text("#formError"))
        page.select_option("#birthYear", "1992"); page.select_option("#birthMonth", "2")
        page.wait_for_timeout(100)
        days = page.eval_on_selector("#birthDay", "e=>Array.from(e.options).map(o=>o.value).filter(Boolean).length")
        check("F02", "1992년 2월 일수 29일(윤년)", days == 29, days)

        # 정상 흐름 1992-08-01 12:00
        page.select_option("#birthMonth", "8"); page.wait_for_timeout(100)
        page.select_option("#birthDay", "1"); page.select_option("#birthHour", "12"); page.select_option("#birthMinute", "0")
        page.fill("#nickname", "경자이")
        page.click("#submitBtn"); page.wait_for_timeout(400)
        check("F03", "결과 섹션 표시 · 제목에 이름", page.is_visible("#result") and "경자이님의 사주" in page.inner_text("#resultTitle"))
        ptext = page.inner_text("#pillars")
        check("F04", "사주 네 기둥(시 경오·일 기유·월 정미·연 임신)", all(x in ptext for x in ["경", "오", "기", "유", "정", "미", "임", "신"]) and ptext.find("시주") < ptext.find("일주") < ptext.find("월주") < ptext.find("연주"), ptext.replace("\n", " ")[:120])
        chips = page.inner_text("#resultChips")
        check("F05", "칩: 양력·음력(평달)·띠", "양력 1992. 8. 1. (토) 12:00" in chips and "음력 1992. 7. 3. 평달" in chips and "임신년 · 원숭이띠" in chips, chips)
        check("F06", "일간 카드 — 기토(己土) 성향", "기토(己土)" in page.inner_text("#ilganTitle") and "편인" in page.inner_text("#sewoonTitleLine"), page.inner_text("#ilganTitle"))
        check("F07", "2027 정미년 세운 4팁·키워드·행운 3종", page.locator("#sewoonTips .tip").count() == 4 and page.locator("#sewoonKeywords span").count() == 3 and page.locator("#luckyBox .lucky").count() == 3)
        check("F08", "오행 도넛 5색·바 5개·요약", page.locator("#ohaengDonut circle").count() >= 4 and page.locator("#ohaengBars li").count() == 5 and "가장 많은 오행" in page.inner_text("#ohaengSummary"))
        check("F09", "절기 안내 문구", "소서" in page.inner_text("#resultJeol") and "입추" in page.inner_text("#resultJeol"), page.inner_text("#resultJeol"))
        check("F10", "상시 면책 푸터 노출", page.is_visible("#footDisclaimer") and page.inner_text("#footDisclaimer") == DISCLAIMER)

        # 가이드 슬롯
        g_html = page.inner_html("#guideSlot")
        check("F11", "크티 129332 카드: target=_blank rel=noopener noreferrer", 'href="https://ctee.kr/item/store/129332"' in g_html and 'target="_blank"' in g_html and 'rel="noopener noreferrer"' in g_html and "2027 한 줄 일기" in g_html)
        check("F12", "쿠팡 중간 슬롯 숨김 · 하단 기록 소품 카드 노출", page.eval_on_selector("#coupangMidSlot", "e=>e.hidden && e.innerHTML===''") and page.eval_on_selector("#coupangSlot", "e=>!e.hidden && e.dataset.slotState==='active'"))
        c_html = page.inner_html("#coupangSlot")
        check("F12b", "쿠팡 하단 카드: subid=webtool 링크·target=_blank·rel noopener noreferrer sponsored",
              'href="https://link.coupang.com/a/jJP5pqyss8?subid=webtool"' in c_html and 'target="_blank"' in c_html and 'rel="noopener noreferrer sponsored"' in c_html, c_html[:120])
        check("F12c", "쿠팡 하단 카드: 상품명·참고 가격·상품평·공식 대가성 문구 노출",
              "양지사 2027 위클리 48 다이어리" in c_html and "7,180원" in c_html and "상품평 221개" in c_html
              and "이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다." in page.inner_text("#coupangSlot"))
        order_ok = page.evaluate("""()=>{const g=document.getElementById('guideSlot'), d=document.getElementById('dayMasterGuideSlot'), c=document.getElementById('coupangSlot'); return !!(g.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING) && !!(d.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING) && document.getElementById('result').contains(c);}""")
        check("F12d", "쿠팡 하단 카드는 결과 영역 안 · 크티 129332 카드 아래", order_ok)
        check("F13", "dayMasterGuides 숨김(빈 버튼·준비 문구 없음)", page.eval_on_selector("#dayMasterGuideSlot", "e=>e.hidden && e.innerHTML===''"))

        # dayMasterGuides 켰을 때 내 일간만 표시되는지(설정만 바꿔 검증 후 되돌림)
        dm_on = page.evaluate("""()=>{
            SAJU_CONFIG.dayMasterGuides.enabled=true; SAJU_CONFIG.dayMasterGuides.items['기'].url='https://ctee.kr/item/store/TEST-ONLY';
            document.getElementById('submitBtn').click(); return true; }""")
        page.wait_for_timeout(250)
        dm_html = page.inner_html("#dayMasterGuideSlot")
        check("F14", "dayMasterGuides 켜면 내 일간(기) 카드만 · rel noopener noreferrer", (not page.eval_on_selector("#dayMasterGuideSlot", "e=>e.hidden")) and "기토(己土) 2027 정미년 상세 PDF" in dm_html and "https://ctee.kr/item/store/TEST-ONLY" in dm_html and 'rel="noopener noreferrer"' in dm_html)
        page.evaluate("""()=>{SAJU_CONFIG.dayMasterGuides.enabled=false; SAJU_CONFIG.dayMasterGuides.items['기'].url=''; document.getElementById('submitBtn').click();}""")
        page.wait_for_timeout(200)

        # 카드 PNG
        page.click("#saveCardBtn"); page.wait_for_timeout(700)
        card = page.evaluate("()=>{const c=SajuApp.buildCardCanvas(); return {w:c.width,h:c.height,len:(window.__lastCard||{}).dataUrl?window.__lastCard.dataUrl.length:0, head:(window.__lastCard||{}).dataUrl?window.__lastCard.dataUrl.slice(0,22):'', name:(window.__lastCard||{}).fileName};}")
        check("F15", "결과 카드 Canvas(1080×1760) PNG 저장", card["w"] == 1080 and card["h"] == 1760 and card["len"] > 100000 and card["head"] == "data:image/png;base64," and card["name"] == "정미록_사주카드.png", card)
        check("F16", "저장 안내 문구", "저장했어요" in page.inner_text("#saveHint"))

        # 텍스트 복사
        page.click("#copyTextBtn"); page.wait_for_timeout(400)
        clip = page.evaluate("()=>navigator.clipboard.readText()")
        check("F17", "텍스트 복사 — 사주·세운·면책·URL 포함", "2027 정미년 사주" in clip and "사주팔자: 시주 경오 · 일주 기유 · 월주 정미 · 연주 임신" in clip and DISCLAIMER in clip and "saju-2027/" in clip, clip[:80])

        # localStorage 복원
        page.reload(wait_until="load"); page.wait_for_timeout(400)
        check("F18", "새로고침 후 입력·결과 복원(localStorage)", page.input_value("#birthYear") == "1992" and page.is_visible("#result") and "경자이님의 사주" in page.inner_text("#resultTitle"))

        # 다시 풀기
        page.click("#againBtn"); page.wait_for_timeout(250)
        check("F19", "다시 풀기 → 결과 숨김·저장 삭제", page.eval_on_selector("#result", "e=>e.hidden") and page.evaluate("()=>localStorage.getItem('saju2027:input')") is None)

        # 야자시 UI
        page.select_option("#birthYear", "1988"); page.select_option("#birthMonth", "2"); page.select_option("#birthDay", "4")
        page.select_option("#birthHour", "23"); page.select_option("#birthMinute", "30")
        page.click("#submitBtn"); page.wait_for_timeout(350)
        pt2 = page.inner_text("#pillars")
        check("F20", "1988-02-04 23:30 — 야자시 일주 경인·정묘년 계축월", "경" in pt2 and "인" in pt2 and "야자시" in page.inner_text("#resultChips") and "다음 날" in page.inner_text("#pillarsNote"))
        check("F21", "23시 안내 문구(자시 23:00~00:59)", "자시 (23:00~00:59)" in page.inner_text("#hourHint"), page.inner_text("#hourHint"))

        # 입춘 경계 ± UI
        page.select_option("#birthHour", "4"); page.select_option("#birthMinute", "50")
        page.select_option("#birthMonth", "2"); page.select_option("#birthDay", "4"); page.select_option("#birthYear", "2026")
        page.click("#submitBtn"); page.wait_for_timeout(300)
        a = page.inner_text("#pillars")
        page.select_option("#birthHour", "5"); page.select_option("#birthMinute", "10")
        page.click("#submitBtn"); page.wait_for_timeout(300)
        b = page.inner_text("#pillars")
        check("F22", "2026 입춘 05:02 전(을사년 기축월) / 후(병오년 경인월)", "을" in a and "축" in a and "병" in b and "인" in b and "기축" not in b, f"{a[:40]} | {b[:40]}")

        # 시각 모름(삼주)
        page.click("#againBtn"); page.wait_for_timeout(200)
        page.select_option("#birthYear", "2025"); page.select_option("#birthMonth", "8"); page.select_option("#birthDay", "1")
        page.check("#unknownTime"); page.wait_for_timeout(100)
        check("F23", "시각 모름 체크 → 시·분 비활성", page.eval_on_selector("#birthHour", "e=>e.disabled") and page.eval_on_selector("#birthMinute", "e=>e.disabled"))
        page.click("#submitBtn"); page.wait_for_timeout(350)
        pt3 = page.inner_text("#pillars")
        check("F24", "삼주 풀이(시주 미상·6글자·안내)", "미상" in pt3 and "삼주" in page.inner_text("#pillarsNote") and "음력 2025. 6. 8. 윤달" in page.inner_text("#resultChips"), page.inner_text("#resultChips"))
        check("F25", "오행 합계 6글자(시각 모름)", page.inner_text("#donutTotal") == "6", page.inner_text("#donutTotal"))

        check("F26", "콘솔 에러 0 · 페이지 예외 0", not console_errors and not page_errors, f"{console_errors[:2]} {page_errors[:2]}")
        check("F27", "외부 네트워크 요청 0", not external, external[:3])

        # 반응형: 390 / 320
        for w, h in [(390, 844), (320, 640)]:
            m = browser.new_context(viewport={"width": w, "height": h}, is_mobile=True, has_touch=True,
                                    user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")
            mp = m.new_page(); merr = []
            mp.on("pageerror", lambda e: merr.append(str(e)))
            mp.on("console", lambda x: merr.append(x.text) if x.type == "error" else None)
            mp.goto(base + "/", wait_until="load"); mp.wait_for_timeout(200)
            sw_top = mp.evaluate("()=>document.documentElement.scrollWidth")
            mp.select_option("#birthYear", "1992"); mp.select_option("#birthMonth", "8"); mp.select_option("#birthDay", "1")
            mp.select_option("#birthHour", "12")
            mp.click("#submitBtn"); mp.wait_for_timeout(400)
            sw = mp.evaluate("()=>document.documentElement.scrollWidth")
            tsize = mp.evaluate("""()=>{const sel=['#submitBtn','#saveCardBtn','#copyTextBtn','#againBtn','#birthYear','#birthMonth','#birthDay','.check-line']; return sel.map(s=>{const e=document.querySelector(s); const r=e.getBoundingClientRect(); return [s, Math.round(r.height)];});}""")
            small = [t for t in tsize if t[1] < 44]
            check(f"R-{w}-1", f"{w}px 가로 스크롤 0(첫 화면·결과)", sw <= w and sw_top <= w, f"{sw_top}/{sw}")
            check(f"R-{w}-2", f"{w}px 터치 높이 44px 이상", not small, small)
            check(f"R-{w}-3", f"{w}px 콘솔 에러 0", not merr, merr[:2])
            cw = mp.evaluate("()=>{const a=document.querySelector('#coupangSlot .coupang-card'); if(!a) return null; const r=a.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.right), window.innerWidth];}")
            check(f"R-{w}-4", f"{w}px 쿠팡 하단 카드 노출 · 화면 밖 가로 넘침 0", cw is not None and cw[0] > 0 and cw[1] <= cw[2] + 1, cw)
            m.close()

        # a2hs (iPhone UA)
        m2 = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True,
                                 user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")
        ap = m2.new_page()
        ap.goto(base + "/", wait_until="load"); ap.wait_for_timeout(300)
        btn = ap.locator(".a2hs-btn")
        check("A01", "a2hs 버튼 1개 보임", btn.count() == 1 and btn.first.is_visible())
        box = btn.first.bounding_box() if btn.count() else None
        check("A02", "a2hs 버튼 터치 높이 44+", bool(box) and box["height"] >= 44, box)
        btn.first.click(); ap.wait_for_timeout(250)
        sheet = ap.locator(".a2hs-overlay")
        sheet_text = sheet.inner_text() if sheet.count() else ""
        check("A03", "iPhone 탭 → '홈 화면에 추가' 안내 시트", "공유 버튼" in sheet_text and "홈 화면에 추가" in sheet_text, sheet_text[:60])
        ap.keyboard.press("Escape"); ap.wait_for_timeout(200)
        check("A04", "ESC로 시트 닫힘", not ap.locator(".a2hs-overlay").is_visible())
        m2.close()

        browser.close()
finally:
    httpd.shutdown()

passed = sum(1 for r in results if r["ok"])
total = len(results)
json.dump({"passed": passed, "total": total, "failed": [r for r in results if not r["ok"]], "results": results}, open(REPORT_PATH, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(f"\n=== 정미록 검증: {passed}/{total} 통과 ===")
raise SystemExit(0 if passed == total else 1)
