// 데모 스냅샷 생성: scripts/fixture-content.ts → data/fixtures/demo/*
// 녹화한 LLM 응답(추출·작성)도 함께 만든다. 클러스터링 결과가 의도한 묶음과 다르면 실패한다.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { clusterArticles } from '../src/core/issues';
import { loadRegistry } from '../src/core/registry';
import type { Article } from '../src/core/types';
import { sha256 } from '../pipeline/snapshot';
import { BILL_STAGES, ENTITIES, ISSUES, KEYWORDS, SINGLE_REPORTS, SOURCES, type ArticleDef } from './fixture-content';

const OUT = join(process.cwd(), 'data/fixtures/demo');
const COLLECTED_AT = '2026-12-08T14:40:00.000Z'; // 12월 8일 23:40 KST

function toArticle(d: ArticleDef): Article {
  const src = SOURCES.find((s) => s.id === d.src);
  if (!src) throw new Error(`알 수 없는 출처 ${d.src}`);
  const access = d.access ?? 'ok';
  const body = access === 'ok' ? d.body.join(' ') : null;
  return {
    id: d.id,
    sourceId: d.src,
    title: d.title,
    url: `https://${src.host}/${d.pub.replaceAll('-', '/')}/${d.id}`,
    publishedAt: `${d.pub}T00:00:00.000Z`, // KST 오전 9시
    eventDate: d.event,
    collectedAt: COLLECTED_AT,
    body,
    bodyHash: body ? sha256(body) : null,
    access,
    wireCredit: d.wire,
    fields: d.fields,
  };
}

const allDefs = [...ISSUES.flatMap((i) => i.articles), ...SINGLE_REPORTS];
const articles = allDefs.map(toArticle).sort((a, b) => a.id.localeCompare(b.id));

// 녹화 응답: 추출
const extract: Record<string, unknown> = {};
for (const d of allDefs) {
  if (!d.claims.length) continue;
  extract[d.id] = {
    claims: d.claims.map((c) => ({
      subject: c.s, action: c.a, object: c.o, value: c.v ?? null, unit: c.u ?? null, period: c.p ?? null, type: c.t, evidence: c.ev, ...(c.extra ?? {}),
    })),
  };
}

// 녹화 응답: 작성
const write: Record<string, unknown> = {};
for (const iss of ISSUES) {
  write[`iss-${iss.anchor}`] = {
    sentences: iss.sentences.map((s) => ({
      slot: s.slot, kind: s.kind, text: s.text, claimIds: s.cites.map((c) => c.replace('#', '-c')),
    })),
  };
}

// 레지스트리 형식 검증
const registryRaw = { sources: SOURCES.map(({ host, ...s }) => ({ ...s, method: 'rss', url: `https://${host}/feed`, enabled: true })) };
const reg = loadRegistry(registryRaw);
if (reg.rejected.length) throw new Error(`레지스트리 오류: ${JSON.stringify(reg.rejected)}`);

// 클러스터링 확인 (커뮤니티 글 포함, 같은 날짜 범위 전체)
const groups = clusterArticles(articles, ENTITIES);
const expected = [
  ...ISSUES.map((i) => i.articles.map((a) => a.id).sort()),
  SINGLE_REPORTS.filter((a) => a.id.startsWith('i08')).map((a) => a.id).sort(),
  ...SINGLE_REPORTS.filter((a) => !a.id.startsWith('i08')).map((a) => [a.id]),
].sort((a, b) => a[0].localeCompare(b[0]));
const key = (g: string[][]) => g.map((x) => x.join(',')).sort().join(' | ');
if (key(groups) !== key(expected)) {
  console.error('의도한 묶음:\n ' + expected.map((g) => g.join(',')).join('\n '));
  console.error('실제 묶음:\n ' + groups.map((g) => g.join(',')).join('\n '));
  process.exitCode = 1;
}

mkdirSync(join(OUT, 'recorded'), { recursive: true });
writeFileSync(join(OUT, 'sources.yaml'), '# 데모용 가상 출처. 실제 회사·매체가 아니다.\n' + stringify(registryRaw));
writeFileSync(join(OUT, 'articles.json'), JSON.stringify(articles, null, 2) + '\n');
writeFileSync(join(OUT, 'recorded/extract.json'), JSON.stringify(extract, null, 2) + '\n');
writeFileSync(join(OUT, 'recorded/write.json'), JSON.stringify(write, null, 2) + '\n');
writeFileSync(
  join(OUT, 'config.json'),
  JSON.stringify({ endDate: '2026-12-08', collectedAt: COLLECTED_AT, entities: ENTITIES, keywords: KEYWORDS, billStages: BILL_STAGES }, null, 2) + '\n',
);
console.log(`기사 ${articles.length}건, 추출 응답 ${Object.keys(extract).length}건, 작성 응답 ${Object.keys(write).length}건 → ${OUT}`);
