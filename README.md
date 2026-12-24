# 정미록(丁未錄) — 2027 정미년 무료 사주·신년운세

- 사이트: <https://koreansumilim.github.io/saju-2027/>
- 기준일: **2026-12-24** · 한국어 전용 (영문판 없음)
- 브라우저 안에서 100% 정적 계산 · 외부 요청 0건 · 입력값은 브라우저 `localStorage`에만 저장

## 무엇을 하나요

양력 생년월일시(1950~2027년)를 넣으면 **사주팔자 4기둥(시·일·월·연)**, **오행(목·화·토·금·수) 밸런스**,
**일간(갑~계) 성향**, **2027 정미년(丁未年) 세운**(핵심 키워드 + 재물·연애·직장·건강 팁),
**행운의 색·방위·숫자**를 풀어 드립니다. 결과는 **PNG 카드로 저장**(순수 Canvas API, html2canvas 등 외부 의존성 0)하거나
**텍스트로 복사**할 수 있어요. 태어난 시각을 모르면 **삼주(년·월·일)**로 풀어 드립니다.

## 만세력 정확도 (교차 검증 100% 일치)

| 항목 | 기준 |
| --- | --- |
| 24절기 입기 시각 | 한국천문연구원 「24기 입기 시각(1920–2100)」 **2026년 12월 17일 판** 값을 1949–2030년 그대로 내장 (`saju-data.js`) |
| 연주 경계 | **입춘**의 절입 시각(분 단위). 2027 정미년은 2027-02-04 10:46부터 |
| 월주 경계 | **12절**(입춘·경칩·청명·입하·망종·소서·입추·백로·한로·입동·대설·소한) 절입 시각, 월간은 **오호둔** |
| 일주 | `(JDN + 49) mod 60` · **야자시설**(23:00부터 다음 날 일주) |
| 시주 | 12시진(자시 23:00~00:59 … 해시 21:00~22:59) · 시간(時干)은 **오서둔** |
| 음력 | 한국천문연구원 음/양력 데이터(윤달 포함) 기반 `korean-lunar-calendar` 0.4.0 테이블 |

- 실제 생년월일시 **20건**(입춘 전후·윤달·자정·야자시·1960~2026년) → 한국천문연구원 월별 음양력 대조표(일진·음력)와 lunar_python 엔진에 **20/20 일치**
- 한국천문연구원 월별 음양력 대조표 **38개 월 1,154일** → 일진 **1,154/1,154**, 음력·윤달 **1,154/1,154** 일치
- lunar_python EightChar 무작위 **670건** + 절입 경계 **25건** → 4기둥 **전부 일치**
- 24기 입기 시각 **1,968개**(1949–2030) → 한국천문연구원 원문과 **1,968/1,968 일치**
- 양력→음력 변환 1950-01-01~2050-12-31 **36,890일** → `korean-lunar-calendar`와 **36,890/36,890 일치**
- 자세한 대조표: [`MANSEORYEOK_VERIFICATION.md`](MANSEORYEOK_VERIFICATION.md) · `tests/manseoryeok_cases.json`

> KASI 24기 파일 주석대로 과거 표준자오선 변경·서머타임은 반영하지 않은 KST(UTC+9) 기준입니다.
> 1948~1960년·1987~1988년 서머타임 기간 출생자는 표준시(1시간 빼기) 입력을 안내합니다.

## 파일 구성

- `index.html` — 화면 마크업, SEO/OG/트위터 메타, `google-site-verification`, JSON-LD(WebApplication·FAQPage)
- `saju-data.js` — 24기 입기 시각(1949–2030, KASI 원문)·음력 테이블(1949–2050) 내장
- `saju-engine.js` — 만세력 엔진(연·월·일·시주, 양력→음력, 오행·십신). 순수 함수, DOM 없음
- `config.js` — 브랜드·일간 10종 성향/세운·오행·FAQ·`how` 안내 + 수익화 슬롯(`guide`·`dayMasterGuides`·`coupangMidBanner`·`coupangBanner`)
- `app.js` — 입력 폼, 결과 렌더, Canvas 결과 카드 PNG, 텍스트 복사, localStorage
- `styles.css` — 한지(아이보리)·쑥빛·복숭아·금박 파스텔 테마, 모바일 우선(390/320)
- `a2hs.js` — 「홈 화면에 추가」 공통 모듈 (`projects/shared/a2hs.js`와 바이트 동일) + `data-a2hs` 1개
- `previews/og.png` — OG 이미지(1200×630)
- `robots.txt` · `sitemap.xml` · `.nojekyll`
- `tests/verify.py` — 로컬 Playwright 전수 검증(63항목) → `tests/report.json`
- `tests/manseoryeok_cases.json` — 교차 검증 20건 기록
- `MANSEORYEOK_VERIFICATION.md` — 만세력 교차 검증 보고서

## 수익화 슬롯 (config.js만 고치면 켜진다)

- **`guide` — 현재 노출 중**: 2팀 KJI 출판 크티 《2027 한 줄 일기 & 습관 트래커》
  `https://ctee.kr/item/store/129332` (`target="_blank" rel="noopener noreferrer"`).
  결과 아래 자연스러운 카드 1개로만 표시합니다.
- **`dayMasterGuides` — 미리 구조화(현재 `enabled: false`)**: 일간 10종(`갑`~`계`)별
  `{ title, url: '', priceLabel: '' }` 슬롯. 2팀에서 크티 URL 10개(묶음/개별)를 받으면
  `enabled: true` + 해당 `items[key].url`만 채우면 **내 일간 카드 1개만** 나타납니다.
  끄고 있을 때는 빈 버튼·준비 중 문구 없이 아무것도 그리지 않습니다.
- **`coupangMidBanner` — 현재 `enabled: false`, `url: ''`**: 쿠팡 파트너스 중간 카드 자리(렌더 안 함).
- **`coupangBanner` — 현재 노출 중**: 1팀(`임영업`) 발급·302 검증 링크(2026-12-24) —
  양지사 2027 위클리 48 다이어리 (블랙) `https://link.coupang.com/a/jJP5pqyss8?subid=webtool`
  (`target="_blank" rel="noopener noreferrer sponsored"`). 결과 영역 맨 아래(크티 129332 카드 아래)
  자연스러운 1줄 기록 소품 카드 + 공식 대가성 문구 `이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.` 로만 표시합니다.
- 두 쿠팡 슬롯 모두 `subid=webtool`을 포함한 발급 URL을 그대로 사용하며 링크를 임의로 만들지 않습니다.

## 검증

```bash
cd projects/saju-2027 && python3 tests/verify.py
```

- 정적 검사 + 만세력 20건 엔진 검사 + UI 흐름(폼 검증·야자시·절입 경계·삼주·카드 PNG·복사·localStorage) +
  모바일 390/320 가로 스크롤 0·터치 44px+ + 콘솔 에러 0 + 외부 요청 0 + a2hs 시트 검사 → **68/68 통과**
