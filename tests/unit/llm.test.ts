// 무료 한도 지키기(호출 상한·속도·429 중단)와 로컬 LLM(Ollama) 어댑터
import { describe, expect, it } from 'vitest';
import { BudgetedLlm, extractWithRetry, OllamaLlm, QuotaExhausted, toJsonSchema, type LlmClient } from '../../pipeline/llm';
import { liveLlm } from '../../pipeline/run';

const article = { id: 'a1', title: '제목', body: '본문' };
const okClaims = { claims: [] };

function fake(fail?: (n: number) => Error | null) {
  let n = 0;
  const client: LlmClient & { n: () => number } = {
    name: 'fake',
    n: () => n,
    async extractClaims() {
      n++;
      const e = fail?.(n);
      if (e) throw e;
      return okClaims;
    },
    async writeBriefing() {
      n++;
      return { sentences: [] };
    },
  };
  return client;
}

describe('무료 한도 지키기', () => {
  it('호출 상한을 넘기면 더 부르지 않는다', async () => {
    const inner = fake();
    const llm = new BudgetedLlm(inner, { maxCalls: 3, minIntervalMs: 0 });
    for (let i = 0; i < 3; i++) await llm.extractClaims({ article });
    await expect(llm.extractClaims({ article })).rejects.toBeInstanceOf(QuotaExhausted);
    expect(inner.n()).toBe(3);
    expect(llm.stopped).toMatch(/상한 3회/);
  });

  it('429를 받으면 그 실행에서 다시 부르지 않고, 재시도도 하지 않는다', async () => {
    const inner = fake((n) => (n === 2 ? new Error('Gemini 429: RESOURCE_EXHAUSTED') : null));
    const llm = new BudgetedLlm(inner, { maxCalls: 100, minIntervalMs: 0 });
    await llm.extractClaims({ article });
    const r = await extractWithRetry(llm, article);
    expect(r.skipped).toBe(true);
    expect(inner.n()).toBe(2); // 재시도 없음
    const r2 = await extractWithRetry(llm, { ...article, id: 'a2' });
    expect(r2.skipped).toBe(true);
    expect(inner.n()).toBe(2); // 이후 기사도 부르지 않음
    expect(llm.stopped).toMatch(/429/);
  });

  it('형식 오류는 1회 재요청한다 (FR-12는 그대로)', async () => {
    const inner = fake((n) => (n === 1 ? new Error('JSON 형식 오류') : null));
    const r = await extractWithRetry(new BudgetedLlm(inner, { maxCalls: 10, minIntervalMs: 0 }), article);
    expect(r.skipped).toBe(false);
    expect(inner.n()).toBe(2);
  });

  it('호출 사이 간격을 지킨다 (분당 한도)', async () => {
    let t = 0;
    const waits: number[] = [];
    const llm = new BudgetedLlm(fake(), {
      maxCalls: 10,
      minIntervalMs: 6000,
      now: () => t,
      sleep: async (ms) => {
        waits.push(ms);
        t += ms;
      },
    });
    await llm.extractClaims({ article });
    t += 1000;
    await llm.extractClaims({ article });
    expect(waits).toEqual([5000]);
  });

  it('기본값: Gemini는 150회·6초 간격, 키가 없으면 실행하지 않는다', () => {
    expect(() => liveLlm({})).toThrow(/GEMINI_API_KEY/);
    const g = liveLlm({ GEMINI_API_KEY: 'k' });
    expect(g.name).toBe('gemini (최대 150회)');
    expect(liveLlm({ GEMINI_API_KEY: 'k', LLM_MAX_CALLS: '40' }).name).toBe('gemini (최대 40회)');
    expect(liveLlm({ LLM_PROVIDER: 'ollama' }).name).toMatch(/^ollama:/);
  });
});

describe('로컬 LLM (Ollama)', () => {
  it('Gemini 스키마를 표준 JSON Schema로 바꾼다', () => {
    expect(toJsonSchema({ type: 'OBJECT', properties: { v: { type: 'STRING', nullable: true }, l: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['v'] })).toEqual({
      type: 'object',
      properties: { v: { type: ['string', 'null'] }, l: { type: 'array', items: { type: 'string' } } },
      required: ['v'],
    });
  });

  it('/api/chat에 온도 0·스키마로 부르고 JSON을 돌려준다', async () => {
    const seen: Array<{ url: string; body: Record<string, unknown> }> = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      seen.push({ url, body: JSON.parse(init.body as string) });
      return new Response(JSON.stringify({ message: { content: '{"claims":[]}' } }));
    }) as typeof fetch;
    const llm = new OllamaLlm('qwen2.5:7b', 'http://localhost:11434', fetchImpl);
    expect(await llm.extractClaims({ article })).toEqual({ claims: [] });
    expect(seen[0].url).toBe('http://localhost:11434/api/chat');
    expect(seen[0].body).toMatchObject({ model: 'qwen2.5:7b', stream: false, options: { temperature: 0 } });
    expect((seen[0].body.format as { type: string }).type).toBe('object');
  });

  it('서버 오류는 예외로 알린다', async () => {
    const llm = new OllamaLlm('m', 'http://x', (async () => new Response('model not found', { status: 404 })) as typeof fetch);
    await expect(llm.extractClaims({ article })).rejects.toThrow(/Ollama 404/);
  });
});
