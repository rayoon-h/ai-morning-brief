import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BriefingDataset } from '../src/core/dataset';
import type { Article, Claim, Field, Source, Tier } from '../src/core/types';

export function src(id: string, tier: Tier, extra: Partial<Source> = {}): Source {
  return { id, name: id, tier, publisher: extra.publisher ?? id, fields: ['industry'], method: 'rss', url: `https://${id}.example/feed`, wireReprint: false, enabled: true, ...extra };
}

export function art(id: string, sourceId: string, body: string, extra: Partial<Article> = {}): Article {
  return {
    id,
    sourceId,
    title: extra.title ?? body.slice(0, 40),
    url: `https://${sourceId}.example/${id}`,
    publishedAt: '2026-12-05T00:00:00.000Z',
    eventDate: '2026-12-05',
    collectedAt: '2026-12-08T14:40:00.000Z',
    body,
    bodyHash: 'h',
    access: 'ok',
    fields: ['industry'] as Field[],
    ...extra,
  };
}

let n = 0;
export function claim(articleId: string, c: Partial<Claim> & Pick<Claim, 'evidence'>): Claim {
  n++;
  return { id: `${articleId}-c${n}`, articleId, subject: '노바AI', action: '발표했다', object: '제품', value: null, unit: null, period: null, type: 'event', ...c };
}

export const ENT = { 노바AI: ['Nova AI'], 큐브릭스: ['Cubrix'], 오르빗: ['Orbit'], 루나: ['Luna'] };

export function demoDataset(period: 'week' | 'month' | '24h' = 'week'): BriefingDataset {
  return JSON.parse(readFileSync(join(process.cwd(), 'public/data/demo', `${period}.json`), 'utf8'));
}

export function issueOf(ids: string[], extra: Partial<import('../src/core/types').Issue> = {}): import('../src/core/types').Issue {
  return { id: `iss-${ids[0]}`, articleIds: ids, title: '', oneLiner: '', fields: ['industry'], eventDate: '2026-12-05', dateIsPublished: false, t1Publishers: [], independentT2: 0, communityCount: 0, badge: null, score: null, ...extra };
}
