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
pipeline/        네트워크 어댑터: RSS·목록 페이지 스크래핑(robots.txt 준수), LLM(Gemini/Ollama), TTS(edge-tts/로컬/Gemini)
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
| `npm run collect -- --date YYYY-MM-DD` | 실제 수집(RSS + 목록 페이지 스크래핑) → `data/<날짜>/private/` | 네트워크 (API 키 없음) |
| `npm run pipeline -- --date YYYY-MM-DD` | 실제 검증·작성 → `data/<날짜>/` | `GEMINI_API_KEY` 또는 `LLM_PROVIDER=ollama` |

데모 데이터의 회사·매체·사건은 모두 **가상**이다 (`.example` 도메인). 실제 회사의 이름으로 지어낸 사실을 내보내지 않으려는 것이다.

## 비용: 무료로만

| 단계 | 쓰는 것 | 비용 |
| --- | --- | --- |
| 수집 | RSS·기사 페이지를 직접 읽음 (스크래핑, robots.txt 준수) | 0 (API 키 없음) |
| 주장 추출·요약 | Gemini 무료 등급 **또는** 로컬 LLM(Ollama) | 0 |
| 판정·점수·선정 | 코드 (`src/core`) | 0 |
| 음성 | edge-tts → 로컬 TTS → Gemini TTS 무료 등급 | 0 |
| 실행·배포 | GitHub Actions·Pages (공개 저장소) | 0 |

**Gemini 무료 등급 지키기** (`pipeline/llm.ts`의 `BudgetedLlm`)
- 한 번 실행에 최대 `LLM_MAX_CALLS`회(기본 150, 재시도 포함), 호출 간격 `LLM_MIN_INTERVAL_MS`(기본 6초 = 분당 10회).
- 429(한도 초과)·402/403(결제·권한)·404(모델 없음)를 받으면 그 실행에서는 더 부르지 않는다. 재시도도 하지 않는다.
- 중요도가 높은 이슈의 기사부터 처리하므로, 한도에 걸려도 상위 이슈는 남는다.
- 본문이 없는 기사(유료·차단·첨부파일만 있는 보도자료)는 부르지 않는다.
- 기본 모델 `gemini-2.5-flash-lite`. 저장소 Variables의 `GEMINI_MODEL`·`LLM_MAX_CALLS`·`LLM_MIN_INTERVAL_MS`로 바꾼다.
- ⚠ **결제(Billing)를 연결하지 않은 프로젝트의 키**여야 무료 등급이다. 결제가 연결되면 같은 호출이 유료로 청구된다.

**로컬 LLM** (키·한도 없음): [Ollama](https://ollama.com) 설치 → `ollama pull qwen2.5:7b` →
`LLM_PROVIDER=ollama npm run pipeline -- --date YYYY-MM-DD`. 모델은 `OLLAMA_MODEL`로 바꾼다.
작은 모델이 근거를 잘못 뽑아도 판정은 코드가 하므로 틀린 사실이 실리지 않고, 통과하는 문장 수가 줄어든다.
GitHub Actions에는 GPU가 없어 로컬 LLM은 내 컴퓨터에서 돌린 뒤 결과를 push한다.

**로컬 TTS** (`scripts/melo_tts.py`, MeloTTS·MIT): 파일 첫머리의 설치 안내를 따른 뒤
`LOCAL_TTS_CMD="python scripts/melo_tts.py --speaker {speaker} --out {out}" npm run build:audio`.
`TTS_ENGINES=local,edge`로 순서를 바꾼다. WAV 조각을 잇는 데 ffmpeg가 필요하다.

## 배포

`.github/workflows/`: `ci.yml`(품질 기준), `pages.yml`(GitHub Pages), `collect.yml`(매일 06:30 KST 수집, 운영자용).
`GEMINI_API_KEY`는 GitHub Secrets에만 둔다. 원문 본문(`data/*/private/`)은 커밋하지 않고 Actions 아티팩트로만 보관한다.
