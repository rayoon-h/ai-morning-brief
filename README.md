# AI 모닝 브리프

경영진이 "지난 일주일 AI 업계에서 무엇이 바뀌었고, 무엇을 검토해야 하는가"를 3분 안에 파악하게 해 주는 리서치 웹 서비스.
원문과 대조되지 않은 사실은 한 줄도 싣지 않는다. **판정은 코드가, 문장은 LLM이 쓴다.**

- 기획: `AI_모닝_브리프_PRD_SPEC_.pdf` · 디자인: [`docs/DESIGN.md`](docs/DESIGN.md)

## 빠르게 보기

```bash
npm install
npm run dev          # http://localhost:5173 — 데모 모드 1~4단계
```

## 품질 기준 (PRD 12장)

```bash
npm run typecheck && npm run lint && npm test && npm run build
npm run e2e          # Playwright (처음 한 번: npx playwright install chromium)
```

`npm test`에는 골든 세트(`tests/golden`)가 들어 있다. 심어 둔 오류가 하나라도 통과하면 실패한다.

## 구조

```
src/core/        순수 함수 (React·네트워크·LLM 의존 없음 — ESLint로 강제)
  registry.ts      FR-01 출처 레지스트리
  scope.ts         다루는 범위: 일반 피드(ai_filter)에서 AI 관련 기사만 받기 (3장 비목표)
  period.ts        FR-04 기간 필터 · FR-05 출처 상태
  issues.ts        FR-06 묶기 · FR-07 독립성 · FR-08 단일 보도 · FR-09 점수 · FR-10 키워드 · FR-11 정렬
  claims.ts        FR-12~19 주장 검증
  writing.ts       FR-21~22 작성 후 검사
  dataset.ts       FR-23 검증 리포트 · FR-24 증거 원장
  briefing.ts      FR-31 선택 · FR-33 문자형 요약 · FR-36 근거 출처
  podcast.ts       FR-37 길이 규칙 · FR-38 대본 · 숫자 읽기
  process.ts       위 단계를 묶는 결정적 파이프라인
src/web/         React 화면 (4단계 위저드, 인쇄용 PDF 화면)
pipeline/        네트워크 어댑터: RSS 수집, Gemini(LLM), edge-tts/Gemini TTS
config/          sources.yaml(실제 출처 40개: T1 16 · T2 20 · T3 4), scoring.yaml, watchlist.yaml
data/fixtures/demo/  데모 스냅샷 + 녹화한 LLM 응답 (가상 기업·매체)
public/data/demo/    화면이 읽는 데모 데이터와 미리 만든 음성
```

## 데이터 만들기

| 명령 | 하는 일 | 필요 |
| --- | --- | --- |
| `npm run fixture` | 데모 스냅샷·녹화 응답 생성 (`scripts/fixture-content.ts`) | — |
| `npm run build:demo` | 녹화 응답으로 파이프라인 실행 → `public/data/demo/*.json` | — |
| `npm run build:audio` | 데모 팟캐스트 합성 | 네트워크(edge-tts), 파이썬 `edge-tts` |
| `npm run collect -- --date YYYY-MM-DD` | 실제 RSS 수집 → `data/<날짜>/private/` | 네트워크 |
| `npm run pipeline -- --date YYYY-MM-DD` | 실제 검증·작성 → `data/<날짜>/` | `GEMINI_API_KEY` |

데모 데이터의 회사·매체·사건은 모두 **가상**이다 (`.example` 도메인). 실제 회사의 이름으로 지어낸 사실을 내보내지 않으려는 것이다.

## 배포

`.github/workflows/`: `ci.yml`(품질 기준), `pages.yml`(GitHub Pages), `collect.yml`(매일 06:30 KST 수집, 운영자용).
`GEMINI_API_KEY`는 GitHub Secrets에만 둔다. 원문 본문(`data/*/private/`)은 커밋하지 않고 Actions 아티팩트로만 보관한다.
