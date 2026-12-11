// 수집 어댑터 (네트워크): 레지스트리 RSS → 원문 본문 추출 → 스냅샷 저장.
// 사용: npm run collect -- --date 2026-12-08   (GitHub Actions가 하루 한 번 실행)
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { XMLParser } from 'fast-xml-parser';
import { parse } from 'yaml';
import { computeSourceHealth, seoulDate, type FetchAttempt } from '../src/core/period';
import { loadRegistry } from '../src/core/registry';
import { isAiRelated } from '../src/core/scope';
import { fnv1a } from '../src/core/text';
import type { Article, Source } from '../src/core/types';
import { detectWireCredit, makeSnapshot } from './snapshot';

export interface FeedItem {
  title: string;
  link: string;
  publishedAt: string;
  /** RSS description / Atom summary (태그 제거) */
  summary: string;
}

const xml = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_' });

/** RSS 2.0 / Atom 둘 다 읽는다 */
export function parseFeed(text: string): FeedItem[] {
  const doc = xml.parse(text);
  const toArr = <T>(x: T | T[] | undefined): T[] => (x === undefined ? [] : Array.isArray(x) ? x : [x]);
  const str = (x: unknown): string => (typeof x === 'string' ? x : typeof x === 'object' && x && '#text' in x ? String((x as Record<string, unknown>)['#text']) : x == null ? '' : String(x));
  if (doc.rss?.channel) {
    return toArr(doc.rss.channel.item).map((it: Record<string, unknown>) => ({
      title: str(it.title).trim(),
      link: str(it.link).trim(),
      publishedAt: new Date(str(it.pubDate) || str(it['dc:date']) || Date.now()).toISOString(),
      summary: plain(str(it.description)),
    }));
  }
  if (doc.feed) {
    return toArr(doc.feed.entry).map((it: Record<string, unknown>) => {
      const links = toArr(it.link as Record<string, string> | Array<Record<string, string>>);
      const alt = links.find((l) => !l['@_rel'] || l['@_rel'] === 'alternate') ?? links[0];
      return {
        title: str(it.title).trim(),
        link: alt?.['@_href'] ?? '',
        publishedAt: new Date(str(it.published) || str(it.updated) || Date.now()).toISOString(),
        summary: plain(str(it.summary) || str(it.content)),
      };
    });
  }
  throw new Error('RSS/Atom 형식이 아님');
}

/** 아주 단순한 본문 추출: <article> 안의 <p>, 없으면 문서 전체 <p> */
export function extractBody(html: string): string | null {
  const scope = html.match(/<article[\s\S]*?<\/article>/i)?.[0] ?? html;
  const paras = [...scope.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((m) => decode(m[1].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim())
    .filter((p) => p.length > 30);
  const body = paras.join(' ');
  return body.length > 200 ? body : null;
}

function plain(html: string): string {
  return decode(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function decode(s: string): string {
  return s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}

const KNOWN_WIRES = ['연합뉴스', '뉴시스', '뉴스1', 'Reuters', 'AP', 'AFP', 'Bloomberg'];

export interface CollectResult {
  articles: Article[];
  attempts: FetchAttempt[];
}

export async function collect(sources: Source[], opts: { now: string; fetchImpl?: typeof fetch; maxPerSource?: number }): Promise<CollectResult> {
  const f = opts.fetchImpl ?? fetch;
  const articles: Article[] = [];
  const attempts: FetchAttempt[] = [];
  for (const s of sources.filter((x) => x.enabled && x.method === 'rss')) {
    try {
      const res = await f(s.url, { headers: { 'user-agent': 'ai-morning-brief/0.1 (+rss reader)' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const all = parseFeed(await res.text());
      // 일반 피드는 AI 관련 기사만 (3장 비목표: AI 밖의 일반 뉴스). 새 글 수(FR-05)는 거르기 전 기준.
      const items = all.filter((it) => !s.aiFilter || isAiRelated(`${it.title} ${it.summary}`)).slice(0, opts.maxPerSource ?? 30);
      for (const it of items) {
        let body: string | null = null;
        let access: Article['access'] = 'ok';
        try {
          const page = await f(it.link, { headers: { 'user-agent': 'ai-morning-brief/0.1' } });
          if (page.status === 401 || page.status === 402 || page.status === 403) access = page.status === 403 ? 'blocked' : 'paywall';
          else if (page.ok) body = extractBody(await page.text());
          else access = 'blocked';
        } catch {
          access = 'blocked';
        }
        articles.push(
          makeSnapshot({
            id: `${s.id}-${fnv1a(it.link)}`,
            sourceId: s.id,
            title: it.title,
            url: it.link,
            publishedAt: it.publishedAt,
            collectedAt: opts.now,
            body,
            access: body ? 'ok' : access === 'ok' ? 'blocked' : access,
            wireCredit: body ? detectWireCredit(body, KNOWN_WIRES) : undefined,
            fields: s.fields,
          }),
        );
      }
      attempts.push({ sourceId: s.id, at: opts.now, ok: true, newItems: all.length });
    } catch {
      attempts.push({ sourceId: s.id, at: opts.now, ok: false, newItems: 0 });
    }
  }
  return { articles, attempts };
}

async function main() {
  const now = new Date().toISOString();
  const date = process.argv.includes('--date') ? process.argv[process.argv.indexOf('--date') + 1] : seoulDate(now);
  const reg = loadRegistry(parse(readFileSync('config/sources.yaml', 'utf8')));
  if (reg.rejected.length) console.warn('거부된 출처:', JSON.stringify(reg.rejected));
  const { articles, attempts } = await collect(reg.sources, { now });
  const dir = join('data', date, 'private');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'snapshots.json'), JSON.stringify(articles, null, 2));
  // 출처 상태 이력은 누적해 FR-05 판정에 쓴다
  const histPath = join('data', 'source-attempts.json');
  const history: FetchAttempt[] = existsSync(histPath) ? JSON.parse(readFileSync(histPath, 'utf8')) : [];
  const all = [...history, ...attempts].slice(-5000);
  writeFileSync(histPath, JSON.stringify(all));
  writeFileSync(join('data', date, 'source-health.json'), JSON.stringify(computeSourceHealth(all, now), null, 2));
  console.log(`기사 ${articles.length}건, 실패 출처 ${attempts.filter((a) => !a.ok).length}곳 → ${dir}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
