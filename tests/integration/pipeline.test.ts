import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { collect, extractBody, parseFeed } from '../../pipeline/collect';
import { BudgetedLlm, extractWithRetry, RecordedLlm, type LlmClient } from '../../pipeline/llm';
import { loadFixture, runPipeline } from '../../pipeline/run';
import { synthesizeScript, type TtsEngine } from '../../pipeline/tts';
import { src } from '../helpers';

const FIX = 'data/fixtures/demo';
const tmp = mkdtempSync(join(tmpdir(), 'amb-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

/** 작성 LLM이 받은 입력을 기록하는 녹화 응답 */
class SpyLlm extends RecordedLlm {
  writeInputs: unknown[] = [];
  override async writeBriefing(req: Parameters<LlmClient['writeBriefing']>[0]) {
    this.writeInputs.push(req);
    return super.writeBriefing(req);
  }
}

describe('FR-02 수집 실행 · FR-20 닫힌 작성', async () => {
  const fx = loadFixture(FIX);
  const llm = new SpyLlm(join(FIX, 'recorded/extract.json'), join(FIX, 'recorded/write.json'));
  const out = await runPipeline({ ...fx, llm, outDir: tmp, mode: 'demo', now: '2026-12-08T15:00:00.000Z' });

  it('고정 피드로 한 번 돌리면 날짜 폴더에 문서·이슈·브리핑 파일이 생긴다', () => {
    const dir = join(tmp, '2026-12-08');
    for (const f of ['documents.json', 'issues.json', 'briefing-24h.json', 'briefing-week.json', 'briefing-month.json', 'report.json', 'private/snapshots.json']) {
      expect(existsSync(join(dir, f)), f).toBe(true);
    }
    // 공개 파일에는 원문 본문이 없다
    const pub = readFileSync(join(dir, 'briefing-week.json'), 'utf8');
    expect(pub).not.toContain('"body"');
    expect(pub).not.toContain('에이전트 시장의 주도권 경쟁이 표준 경쟁으로 번지고 있다');
  });

  it('녹화한 응답으로 돌린 결과의 모든 사실 문장에 주장 id가 있다', () => {
    const ds = out.datasets.week;
    const ok = new Set(ds.sentenceVerdicts.filter((v) => v.passed).map((v) => v.sentenceId));
    const facts = ds.sentences.filter((s) => s.kind === 'fact' && ok.has(s.id));
    expect(facts.length).toBeGreaterThan(0);
    for (const s of facts) {
      expect(s.claimIds.length, s.id).toBeGreaterThan(0);
      for (const id of s.claimIds) expect(ds.facts.some((f) => f.claimIds.includes(id)), `${s.id} → ${id}`).toBe(true);
    }
  });

  it('작성 LLM에는 통과한 주장만 주고 원문·근거 문장은 주지 않는다', () => {
    const passed = new Set(out.datasets.month.claimVerdicts.filter((v) => v.passed).map((v) => v.claimId));
    expect(llm.writeInputs.length).toBeGreaterThan(0);
    for (const req of llm.writeInputs as Array<{ facts: Array<{ claimIds: string[]; claim: Record<string, unknown> }> }>) {
      for (const f of req.facts) {
        for (const id of f.claimIds) expect(passed.has(id)).toBe(true);
        expect(f.claim).not.toHaveProperty('evidence');
      }
    }
  });

  it('같은 스냅샷을 넣으면 같은 결과가 나온다', async () => {
    const again = await runPipeline({ ...fx, llm: new RecordedLlm(join(FIX, 'recorded/extract.json'), join(FIX, 'recorded/write.json')), outDir: join(tmp, 'b'), mode: 'demo', now: '2026-12-08T15:00:00.000Z' });
    expect(again.datasets).toEqual(out.datasets);
  });

  it('데모 화면 데이터와 같은 판정이다', () => {
    const shipped = JSON.parse(readFileSync('public/data/demo/week.json', 'utf8'));
    expect(shipped.issues.map((i: { id: string }) => i.id)).toEqual(out.datasets.week.issues.map((i) => i.id));
    expect(shipped.report).toEqual(out.datasets.week.report);
  });
});

describe('FR-12 추출 재요청', () => {
  it('스키마에 맞지 않으면 1회 재요청하고, 또 실패하면 그 문서를 건너뛴다', async () => {
    let calls = 0;
    const bad: LlmClient = {
      name: 'bad',
      extractClaims: async () => {
        calls++;
        return { claims: [{ subject: 'x' }] };
      },
      writeBriefing: async () => ({}),
    };
    const r = await extractWithRetry(bad, { id: 'a', title: 't', body: 'b' });
    expect(calls).toBe(2);
    expect(r.skipped).toBe(true);

    let n = 0;
    const flaky: LlmClient = {
      ...bad,
      extractClaims: async () =>
        n++ === 0 ? { nope: 1 } : { claims: [{ subject: 's', action: 'a', object: 'o', value: null, unit: null, period: null, type: 'event', evidence: 'e' }] },
    };
    const ok = await extractWithRetry(flaky, { id: 'a', title: 't', body: 'b' });
    expect(ok.skipped).toBe(false);
    expect(ok.claims).toHaveLength(1);
  });
});

describe('FR-39 음성 합성과 대체', () => {
  const turns = [
    { speaker: 'host' as const, text: '2027년 소식입니다.' },
    { speaker: 'analyst' as const, text: '네.' },
  ];
  const engine = (name: string, fail: boolean, seen: string[] = []): TtsEngine => ({
    name,
    synthesize: async (text) => {
      seen.push(text);
      if (fail) throw new Error('막힘');
      return { format: 'mp3', data: Buffer.from(name) };
    },
  });

  it('첫 엔진을 실패로 바꿔 두면 두 번째 엔진으로 만들어진다', async () => {
    const r = await synthesizeScript(turns, [engine('edge-tts', true), engine('gemini-tts', false)]);
    expect(r).toMatchObject({ ok: true, engine: 'gemini-tts' });
    expect(r.clips).toHaveLength(2);
    expect(r.errors[0]).toContain('edge-tts');
  });

  it('둘 다 실패하면 실패를 알린다 (화면은 대본만 제공)', async () => {
    const r = await synthesizeScript(turns, [engine('a', true), engine('b', true)]);
    expect(r.ok).toBe(false);
    expect(r.clips).toEqual([]);
  });

  it('숫자는 한국어 발음으로 바꿔 합성한다', async () => {
    const seen: string[] = [];
    await synthesizeScript(turns, [engine('e', false, seen)]);
    expect(seen[0]).toBe('이천이십칠년 소식입니다.');
  });
});

describe('수집 어댑터 (고정 피드)', () => {
  const rss = `<?xml version="1.0"?><rss><channel>
    <item><title>노바AI 발표</title><link>https://n.example/a?utm_source=x</link><pubDate>Sat, 05 Dec 2026 01:00:00 GMT</pubDate></item>
    <item><title>유료 기사</title><link>https://n.example/paid</link><pubDate>Sat, 05 Dec 2026 02:00:00 GMT</pubDate></item>
  </channel></rss>`;
  const page = `<html><article><p>${'노바AI는 새 모델을 공개했다. '.repeat(12)}</p><p>짧음</p></article></html>`;

  it('RSS와 Atom을 읽는다', () => {
    expect(parseFeed(rss).map((i) => i.title)).toEqual(['노바AI 발표', '유료 기사']);
    const atom = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>A</title><link rel="alternate" href="https://x.example/a"/><updated>2026-12-05T00:00:00Z</updated></entry></feed>`;
    expect(parseFeed(atom)).toEqual([{ title: 'A', link: 'https://x.example/a', publishedAt: '2026-12-05T00:00:00.000Z', summary: '' }]);
    expect(extractBody(page)).toContain('노바AI는 새 모델을 공개했다.');
  });

  it('원문을 열지 못하면 paywall/blocked로 남기고, 실패한 출처는 기록한다', async () => {
    const fetchImpl = (async (url: string) => {
      if (url.includes('feed')) return new Response(rss);
      if (url.includes('paid')) return new Response('', { status: 402 });
      if (url.includes('broken')) throw new Error('down');
      return new Response(page);
    }) as typeof fetch;
    const r = await collect([src('nova', 'T1', { url: 'https://n.example/feed' }), src('broken', 'T2', { url: 'https://broken.example/x' })], { now: '2026-12-08T00:00:00Z', fetchImpl });
    expect(r.articles.map((a) => a.access)).toEqual(['ok', 'paywall']);
    expect(r.articles[0].url).toBe('https://n.example/a');
    expect(r.articles[0].bodyHash).toMatch(/^[0-9a-f]{64}$/);
    expect(r.attempts).toEqual([
      { sourceId: 'nova', at: '2026-12-08T00:00:00Z', ok: true, newItems: 2 },
      { sourceId: 'broken', at: '2026-12-08T00:00:00Z', ok: false, newItems: 0 },
    ]);
  });

  it('일반 피드(ai_filter)는 AI 관련 기사만 받고, 원문도 그 기사만 연다 (3장 비목표)', async () => {
    const general = `<?xml version="1.0"?><rss><channel>
      <item><title>새 스마트폰 출시</title><link>https://g.example/phone</link><description>카메라 성능 개선</description><pubDate>Sat, 05 Dec 2026 01:00:00 GMT</pubDate></item>
      <item><title>새 스마트폰 출시 2</title><link>https://g.example/phone-ai</link><description>&lt;p&gt;온디바이스 &lt;b&gt;생성형&lt;/b&gt; 기능 탑재&lt;/p&gt;</description><pubDate>Sat, 05 Dec 2026 02:00:00 GMT</pubDate></item>
    </channel></rss>`;
    const opened: string[] = [];
    const fetchImpl = (async (url: string) => {
      if (url.includes('feed')) return new Response(general);
      opened.push(url);
      return new Response(page);
    }) as typeof fetch;
    const r = await collect([src('gen', 'T2', { url: 'https://g.example/feed', aiFilter: true })], { now: '2026-12-08T00:00:00Z', fetchImpl });
    expect(r.articles.map((a) => a.url)).toEqual(['https://g.example/phone-ai']);
    expect(opened.filter((u) => !u.endsWith('/robots.txt'))).toEqual(['https://g.example/phone-ai']);
    expect(r.attempts[0].newItems).toBe(2);
  });
});

describe('실제 실행: LLM 호출 기록 (무료 한도 확인용)', async () => {
  const fx = loadFixture(FIX);
  const failing: LlmClient = {
    name: 'gemini',
    extractClaims: async () => {
      throw new Error('Gemini 429: RESOURCE_EXHAUSTED');
    },
    writeBriefing: async () => ({ sentences: [] }),
  };
  const llm = new BudgetedLlm(failing, { maxCalls: 150, minIntervalMs: 0 });
  await runPipeline({ ...fx, llm, outDir: join(tmp, 'live'), mode: 'live', now: '2026-12-08T15:00:00.000Z' });
  const rec = JSON.parse(readFileSync(join(tmp, 'live', '2026-12-08', 'llm-run.json'), 'utf8'));

  it('429를 받으면 첫 호출 한 번으로 멈추고, 호출 수와 이유를 공개 파일에 남긴다', () => {
    expect(rec.calls).toBe(1);
    expect(rec.stopped).toMatch(/429/);
    expect(rec.claims).toBe(0);
    expect(rec.errors[0]).toMatch(/Gemini 429/);
    expect(JSON.stringify(rec)).not.toMatch(/본문|key/i);
  });
});
