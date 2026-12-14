// FR-02 수집 실행. 스냅샷 → 주장 추출(LLM) → 검증(코드) → 작성(LLM) → 작성 후 검사(코드) → data/<날짜>/
// 사용: npm run pipeline -- --date 2026-12-08 [--fixture data/fixtures/demo] [--recorded]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'yaml';
import type { BriefingDataset, PublicSource } from '../src/core/dataset';
import { DEFAULT_SCORING, type KeywordDef, type ScoringConfig } from '../src/core/issues';
import { analyzeIssues, assembleDataset, verifyIssues } from '../src/core/process';
import { loadRegistry } from '../src/core/registry';
import type { NameDictionary } from '../src/core/text';
import { PERIODS, type Article, type Claim, type LegalStage, type PeriodKey, type Source, type WrittenSentence } from '../src/core/types';
import { BudgetedLlm, extractWithRetry, GeminiLlm, OllamaLlm, parseWritten, RecordedLlm, type LlmClient } from './llm';

export interface PipelineConfig {
  endDate: string;
  collectedAt: string;
  entities: NameDictionary;
  keywords: KeywordDef[];
  billStages: Record<string, LegalStage>;
  scoring?: ScoringConfig;
}

export interface PipelineInput {
  articles: Article[];
  sources: Source[];
  config: PipelineConfig;
  llm: LlmClient;
  outDir: string;
  mode: BriefingDataset['mode'];
  periods?: readonly PeriodKey[];
  sourceStatus?: Record<string, PublicSource['status']>;
  now?: string;
  log?: (msg: string) => void;
}

export interface PipelineOutput {
  dir: string;
  datasets: Record<PeriodKey, BriefingDataset>;
  files: string[];
}

export async function runPipeline(input: PipelineInput): Promise<PipelineOutput> {
  const log = input.log ?? (() => {});
  const periods = input.periods ?? PERIODS;
  const { config } = input;
  const now = input.now ?? new Date().toISOString();

  // 1) 주장 추출: 가장 긴 기간에 들어가는 이슈 후보 기사만 (본문이 있는 것)
  const longestPeriod: PeriodKey = periods.includes('month') ? 'month' : periods[periods.length - 1];
  const longest = analyzeIssues({ ...base(input), period: longestPeriod });
  const candidateIds = new Set(longest.issues.flatMap((i) => i.articleIds));
  // 호출 한도가 있으므로 중요도가 높은 이슈의 기사부터 추출한다 (이슈는 이미 점수 순, 이슈 안에서는 id 순)
  const byId = new Map(input.articles.map((a) => [a.id, a]));
  const ordered = longest.issues.flatMap((i) => [...i.articleIds].sort()).map((id) => byId.get(id)!);
  const claims: Claim[] = [];
  const skipped: Array<{ articleId: string; errors: string[] }> = [];
  for (const a of ordered) {
    if (a.access !== 'ok' || !a.body) continue; // 원문을 못 연 문서는 추출하지 않는다 → 그 문서 근거는 '확인 불가'
    const r = await extractWithRetry(input.llm, a);
    if (r.skipped) skipped.push({ articleId: a.id, errors: r.errors });
    claims.push(...r.claims);
  }
  // 데모(녹화 응답)만: 유료·차단 문서의 주장도 넣어 '원문 확인 불가' 탈락을 보여 준다. 실제 실행에서는 본문 없이 LLM을 부르지 않는다.
  if (input.mode === 'demo') {
    for (const a of input.articles.filter((x) => candidateIds.has(x.id) && x.access !== 'ok')) {
      const raw = await input.llm.extractClaims({ article: a }).catch(() => null);
      const list = (raw as { claims?: unknown[] })?.claims;
      if (Array.isArray(list)) list.forEach((c, i) => claims.push({ ...(c as Claim), id: `${a.id}-c${i + 1}`, articleId: a.id }));
    }
  }
  log(`주장 ${claims.length}개 추출, 건너뛴 문서 ${skipped.length}건`);
  if (input.llm instanceof BudgetedLlm && input.llm.stopped) log(`⚠ ${input.llm.stopped} → 남은 기사는 건너뜀 (중요도 높은 이슈부터 처리함)`);

  // 2) 작성: 검증을 통과한 주장만 LLM에 준다 (가장 긴 기간 기준으로 한 번)
  const verified = verifyIssues({ ...base(input), period: longestPeriod, claims }, longest);
  const sentences: WrittenSentence[] = [];
  for (const issue of verified.issues) {
    const facts = verified.facts
      .filter((f) => f.issueId === issue.id)
      .map((f) => ({ claimIds: f.claimIds, label: f.label, claim: stripEvidence(f.claim) }));
    try {
      sentences.push(...parseWritten(issue.id, await input.llm.writeBriefing({ issueId: issue.id, facts })));
    } catch (e) {
      log(`작성 실패 ${issue.id}: ${(e as Error).message}`);
    }
  }

  // 3) 기간별 데이터셋
  const day = config.endDate;
  const dir = join(input.outDir, day);
  mkdirSync(join(dir, 'private'), { recursive: true });
  const files: string[] = [];
  const write = (name: string, data: unknown) => {
    const p = join(dir, name);
    writeFileSync(p, JSON.stringify(data, null, 2) + '\n');
    files.push(p);
  };

  const datasets = {} as Record<PeriodKey, BriefingDataset>;
  for (const period of periods) {
    datasets[period] = assembleDataset({
      ...base(input),
      period,
      claims,
      sentences,
      keywordDefs: config.keywords,
      sourceStatus: input.sourceStatus,
      generatedAt: now,
      lastCollectedAt: config.collectedAt,
      mode: input.mode,
    });
    write(`briefing-${period}.json`, datasets[period]);
  }
  // 원문 본문은 검증에만 쓰고 공개하지 않는다 → private/
  write('private/snapshots.json', input.articles);
  write('private/claims.json', { claims, skipped });
  write('documents.json', datasets[periods[periods.length - 1]].articles);
  write('issues.json', Object.fromEntries(periods.map((p) => [p, datasets[p].issues.map((i) => ({ id: i.id, score: i.score, badge: i.badge }))])));
  write('report.json', Object.fromEntries(periods.map((p) => [p, datasets[p].report])));
  if (input.llm instanceof BudgetedLlm) log(`LLM 호출 ${input.llm.calls}회${input.llm.stopped ? ` (중단: ${input.llm.stopped})` : ''}`);
  // 실행마다 LLM 호출 기록을 공개 파일로 남긴다 (키·원문은 넣지 않는다): 무료 한도 안인지, 왜 실패했는지 확인용
  if (input.llm instanceof BudgetedLlm) {
    const errs = [...new Set(skipped.flatMap((x) => x.errors).map((e) => e.replace(/^시도 \d+: /, '').slice(0, 200)))];
    write('llm-run.json', {
      llm: input.llm.name,
      calls: input.llm.calls,
      stopped: input.llm.stopped,
      extractedDocs: ordered.filter((a) => a.access === 'ok' && a.body).length - skipped.length,
      skippedDocs: skipped.length,
      claims: claims.length,
      errors: errs.slice(0, 5),
    });
  }
  log(`저장: ${dir}`);
  return { dir, datasets, files };
}

function base(input: PipelineInput) {
  return {
    endDate: input.config.endDate,
    articles: input.articles,
    sources: input.sources,
    entities: input.config.entities,
    billStages: input.config.billStages,
    scoring: input.config.scoring ?? DEFAULT_SCORING,
  };
}

function stripEvidence(c: Claim): Omit<Claim, 'evidence' | 'articleId'> {
  const { evidence: _e, articleId: _a, ...rest } = c;
  return rest;
}

// ── 고정 스냅샷 불러오기 ──────────────────────────────────────────

export function loadFixture(dir: string) {
  const reg = loadRegistry(parse(readFileSync(join(dir, 'sources.yaml'), 'utf8')));
  if (reg.rejected.length) throw new Error(`레지스트리 오류: ${JSON.stringify(reg.rejected)}`);
  const cfg = JSON.parse(readFileSync(join(dir, 'config.json'), 'utf8'));
  const articles: Article[] = JSON.parse(readFileSync(join(dir, 'articles.json'), 'utf8'));
  const config: PipelineConfig = {
    endDate: cfg.endDate,
    collectedAt: cfg.collectedAt,
    entities: cfg.entities,
    keywords: cfg.keywords,
    billStages: cfg.billStages ?? {},
  };
  return { sources: reg.sources, articles, config, sourceStatus: cfg.sourceStatus as Record<string, PublicSource['status']> | undefined };
}

/** 실시간 수집본: config/*.yaml + data/<날짜>/private/snapshots.json */
export function loadLive(date: string) {
  const reg = loadRegistry(parse(readFileSync('config/sources.yaml', 'utf8')));
  const watch = parse(readFileSync('config/watchlist.yaml', 'utf8'));
  const scoring = { ...DEFAULT_SCORING, ...parse(readFileSync('config/scoring.yaml', 'utf8')) } as ScoringConfig;
  const articles: Article[] = JSON.parse(readFileSync(join('data', date, 'private', 'snapshots.json'), 'utf8'));
  const healthPath = join('data', date, 'source-health.json');
  const health: Array<{ sourceId: string; status: 'ok' | 'needs_check' }> = existsSync(healthPath)
    ? JSON.parse(readFileSync(healthPath, 'utf8'))
    : [];
  const sourceStatus = Object.fromEntries(health.map((h) => [h.sourceId, h.status])) as Record<string, PublicSource['status']>;
  const collectedAt = articles.map((a) => a.collectedAt).sort().pop() ?? new Date().toISOString();
  const config: PipelineConfig = { endDate: date, collectedAt, entities: watch.entities ?? {}, keywords: watch.keywords ?? [], billStages: {}, scoring };
  return { sources: reg.sources, articles, config, sourceStatus };
}

/**
 * 실제 실행용 LLM을 고른다.
 * - LLM_PROVIDER=ollama: 내 컴퓨터의 로컬 모델 (키·한도 없음, 비용 0)
 * - 기본 gemini: 무료 등급 한도 안에서만 부른다. LLM_MAX_CALLS(기본 150)회를 넘기거나 429를 받으면 멈춘다.
 *   LLM_MIN_INTERVAL_MS(기본 6000 = 분당 10회)로 분당 한도도 지킨다.
 */
export function liveLlm(env: Record<string, string | undefined>): LlmClient {
  const num = (k: string, d: number) => {
    const v = Number(env[k]);
    return Number.isFinite(v) && v >= 0 && env[k] !== undefined && env[k] !== '' ? v : d;
  };
  if ((env.LLM_PROVIDER ?? 'gemini') === 'ollama') {
    return new BudgetedLlm(new OllamaLlm(env.OLLAMA_MODEL, env.OLLAMA_URL), { maxCalls: num('LLM_MAX_CALLS', 2000), minIntervalMs: 0 });
  }
  const key = env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY가 없습니다 (GitHub Secrets에 넣어 주세요). 로컬 모델은 LLM_PROVIDER=ollama, 녹화 응답은 --recorded');
  return new BudgetedLlm(new GeminiLlm(key, env.GEMINI_MODEL || undefined), {
    maxCalls: num('LLM_MAX_CALLS', 150),
    minIntervalMs: num('LLM_MIN_INTERVAL_MS', 6000),
  });
}

// ── CLI ───────────────────────────────────────────────────────────

async function main() {
  const args = process.argv.slice(2);
  const opt = (k: string) => {
    const i = args.indexOf(`--${k}`);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const fixtureDir = opt('fixture');
  const date0 = opt('date');
  if (!fixtureDir && !date0) {
    console.error('사용: --fixture <폴더> [--recorded]  또는  --date <YYYY-MM-DD> (npm run collect 로 만든 스냅샷)');
    process.exit(2);
  }
  const fx = fixtureDir ? loadFixture(resolve(fixtureDir)) : loadLive(date0!);
  const recorded = args.includes('--recorded');
  let llm: LlmClient;
  if (recorded) {
    if (!fixtureDir) throw new Error('--recorded 는 --fixture 와 함께 써요');
    llm = new RecordedLlm(join(fixtureDir, 'recorded/extract.json'), join(fixtureDir, 'recorded/write.json'));
  } else {
    llm = liveLlm(process.env);
    console.log(`LLM: ${llm.name}`);
  }
  const date = opt('date');
  if (date) fx.config.endDate = date;
  const out = resolve(opt('out') ?? 'data');
  if (!existsSync(out)) mkdirSync(out, { recursive: true });
  await runPipeline({ ...fx, llm, outDir: out, mode: recorded ? 'demo' : 'live', log: console.log, sourceStatus: fx.sourceStatus });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
