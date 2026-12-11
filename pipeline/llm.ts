// LLM은 인터페이스 뒤에 둔다 (9.1). 테스트·데모에서는 녹화한 응답으로 바꿔 재현한다.
// LLM은 주장 추출과 문장 작성만 한다. 통과·탈락·등급·점수는 결정하지 않는다.
import { readFileSync } from 'node:fs';
import { parseExtraction } from '../src/core/claims';
import type { VerifiedFact } from '../src/core/claims';
import type { Article, Claim, SentenceKind, SentenceSlot, WrittenSentence } from '../src/core/types';

export interface ExtractRequest {
  article: Pick<Article, 'id' | 'title' | 'body'>;
}

export interface WriteRequest {
  issueId: string;
  /** 통과한 주장만 준다. 원문·인터넷은 주지 않는다 (FR-20). */
  facts: Array<Pick<VerifiedFact, 'claimIds' | 'label'> & { claim: Omit<Claim, 'evidence' | 'articleId'> }>;
}

export interface LlmClient {
  readonly name: string;
  extractClaims(req: ExtractRequest): Promise<unknown>;
  writeBriefing(req: WriteRequest): Promise<unknown>;
}

// ── 추출: 스키마 검사 + 1회 재요청 (FR-12) ─────────────────────────

export interface ExtractOutcome {
  articleId: string;
  claims: Claim[];
  skipped: boolean;
  errors: string[];
}

export async function extractWithRetry(llm: LlmClient, article: ExtractRequest['article']): Promise<ExtractOutcome> {
  const errors: string[] = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const raw = await llm.extractClaims({ article });
      const parsed = parseExtraction(article.id, raw);
      if (!parsed.errors.length) return { articleId: article.id, claims: parsed.claims, skipped: false, errors };
      errors.push(...parsed.errors.map((e) => `시도 ${attempt + 1}: ${e}`));
    } catch (e) {
      errors.push(`시도 ${attempt + 1}: ${(e as Error).message}`);
    }
  }
  return { articleId: article.id, claims: [], skipped: true, errors };
}

const SLOTS: SentenceSlot[] = ['headline', 'what', 'why', 'implication', 'easy', 'action'];

export function parseWritten(issueId: string, raw: unknown): WrittenSentence[] {
  const list = (raw as { sentences?: unknown })?.sentences;
  if (!Array.isArray(list)) throw new Error('sentences 배열 없음');
  return list.map((s, i) => {
    const o = s as Record<string, unknown>;
    if (typeof o.text !== 'string' || !SLOTS.includes(o.slot as SentenceSlot) || (o.kind !== 'fact' && o.kind !== 'analysis'))
      throw new Error(`문장 #${i} 형식 오류`);
    const claimIds = Array.isArray(o.claimIds) ? o.claimIds.filter((x): x is string => typeof x === 'string') : [];
    return {
      id: `${issueId}-s${String(i + 1).padStart(2, '0')}`,
      issueId,
      slot: o.slot as SentenceSlot,
      kind: o.kind as SentenceKind,
      text: o.text.trim(),
      claimIds,
    };
  });
}

// ── 녹화 응답 ─────────────────────────────────────────────────────

export class RecordedLlm implements LlmClient {
  readonly name = 'recorded';
  private extract: Record<string, unknown>;
  private write: Record<string, unknown>;
  constructor(extractPath: string, writePath: string) {
    this.extract = JSON.parse(readFileSync(extractPath, 'utf8'));
    this.write = JSON.parse(readFileSync(writePath, 'utf8'));
  }
  async extractClaims(req: ExtractRequest) {
    return this.extract[req.article.id] ?? { claims: [] };
  }
  async writeBriefing(req: WriteRequest) {
    const r = this.write[req.issueId];
    if (!r) throw new Error(`녹화된 작성 응답 없음: ${req.issueId}`);
    return r;
  }
}

// ── Gemini (무료 등급, 구조화 출력, 온도 0, 검색 그라운딩 없음) ─────

const CLAIM_SCHEMA = {
  type: 'OBJECT',
  properties: {
    claims: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          subject: { type: 'STRING' },
          action: { type: 'STRING' },
          object: { type: 'STRING' },
          value: { type: 'STRING', nullable: true },
          unit: { type: 'STRING', nullable: true },
          period: { type: 'STRING', nullable: true },
          type: { type: 'STRING', enum: ['event', 'figure', 'legal_stage', 'party_claim', 'forecast', 'survey', 'opinion'] },
          evidence: { type: 'STRING' },
          sampleSize: { type: 'INTEGER', nullable: true },
          surveyPeriod: { type: 'STRING', nullable: true },
          surveyor: { type: 'STRING', nullable: true },
          announcer: { type: 'STRING', nullable: true },
          announcedAt: { type: 'STRING', nullable: true },
          targetYear: { type: 'STRING', nullable: true },
          stage: { type: 'STRING', nullable: true, enum: ['발의', '위원회 심사', '본회의 통과', '공포', '시행'] },
          billId: { type: 'STRING', nullable: true },
        },
        required: ['subject', 'action', 'object', 'value', 'unit', 'period', 'type', 'evidence'],
      },
    },
  },
  required: ['claims'],
};

const WRITE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    sentences: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          slot: { type: 'STRING', enum: SLOTS },
          kind: { type: 'STRING', enum: ['fact', 'analysis'] },
          text: { type: 'STRING' },
          claimIds: { type: 'ARRAY', items: { type: 'STRING' } },
        },
        required: ['slot', 'kind', 'text', 'claimIds'],
      },
    },
  },
  required: ['sentences'],
};

const EXTRACT_PROMPT = `당신은 기사에서 검증 가능한 주장을 뽑는 도구입니다. 판단하지 말고 추출만 하세요.
규칙:
- 주장마다 주체(subject), 행위(action), 대상(object), 값(value), 단위(unit), 기준 기간(period), 유형(type), 근거 문장(evidence)을 씁니다.
- evidence는 원문 문장을 한 글자도 바꾸지 말고 그대로 복사합니다. 번역하지 않습니다.
- subject·object·value는 한국어로 씁니다. 숫자는 원문 값을 그대로 옮깁니다 (예: $2 billion → 20억 달러).
- type: event(사건), figure(수치), legal_stage(법안 단계), party_claim(당사자 주장·자체 벤치마크), forecast(전망·계획), survey(설문), opinion(의견·평가).
- survey는 sampleSize·surveyPeriod·surveyor, forecast는 announcer·announcedAt·targetYear, legal_stage는 stage·billId를 원문에 있을 때만 채웁니다. 없으면 null.
- 원문에 없는 내용을 추측해 채우지 않습니다.`;

const WRITE_PROMPT = `당신은 경영진 브리핑 문장을 쓰는 도구입니다. 아래 "통과한 주장" 목록만 근거로 씁니다. 다른 지식을 쓰지 않습니다.
문장 칸(slot):
- headline: 사실 한 줄 제목 (kind=fact)
- what: 무슨 일인가, 사실 1~3문장 (kind=fact)
- why: 왜 중요한가, 해석 1문장 (kind=analysis)
- implication: 시사점, 짧은 명사형 1줄 (kind=analysis)
- easy: 전문 용어를 풀어 쓴 쉬운 한 줄, "~했어요" 말투 (kind=fact)
- action: 검토 제안 액션 1줄 (kind=analysis)
규칙:
- fact 문장마다 근거로 쓴 주장 id를 claimIds에 넣습니다.
- 숫자·날짜·고유명사는 인용한 주장에 있는 것만 씁니다. 새 회사명·숫자를 만들지 않습니다.
- 라벨이 "주장"이면 "(회사 주장)", "전망"이면 "(전망)"을 붙입니다.`;

export class GeminiLlm implements LlmClient {
  readonly name = 'gemini';
  constructor(
    private apiKey: string,
    private model = process.env.GEMINI_MODEL ?? 'gemini-2.5-flash',
    private fetchImpl: typeof fetch = fetch,
  ) {}

  private async call(system: string, user: string, schema: unknown): Promise<unknown> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent`;
    const res = await this.fetchImpl(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': this.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: schema },
        // tools 없음: 검색 그라운딩을 쓰지 않는다
      }),
    });
    if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const json = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Gemini 응답이 비어 있음');
    return JSON.parse(text);
  }

  extractClaims(req: ExtractRequest) {
    return this.call(EXTRACT_PROMPT, `제목: ${req.article.title}\n\n본문:\n${req.article.body ?? ''}`, CLAIM_SCHEMA);
  }

  writeBriefing(req: WriteRequest) {
    const list = req.facts
      .map((f) => `- [${f.claimIds[0]}] (${f.label}) ${f.claim.subject} / ${f.claim.action} / ${f.claim.object}` +
        `${f.claim.value ? ` / 값: ${f.claim.value}` : ''}${f.claim.unit ? ` ${f.claim.unit}` : ''}${f.claim.period ? ` / 기간: ${f.claim.period}` : ''}`)
      .join('\n');
    return this.call(WRITE_PROMPT, `통과한 주장:\n${list}`, WRITE_SCHEMA);
  }
}
