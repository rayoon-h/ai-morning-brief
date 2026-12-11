// FR-03 원문 스냅샷: 본문 + 해시 + 수집 시각
import { createHash } from 'node:crypto';
import type { Access, Article, Field } from '../src/core/types';

export function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/** URL 정규화: 추적용 쿼리와 조각을 지우고 호스트를 소문자로 */
export function normalizeUrl(raw: string): string {
  const u = new URL(raw);
  u.hash = '';
  u.hostname = u.hostname.toLowerCase();
  for (const k of [...u.searchParams.keys()]) {
    if (/^(utm_|fbclid|gclid|ref$|cmpid)/i.test(k)) u.searchParams.delete(k);
  }
  u.searchParams.sort();
  if (u.pathname.length > 1 && u.pathname.endsWith('/')) u.pathname = u.pathname.replace(/\/+$/, '');
  return u.toString();
}

export interface SnapshotInput {
  id: string;
  sourceId: string;
  title: string;
  url: string;
  publishedAt: string;
  eventDate?: string;
  collectedAt: string;
  body: string | null;
  access?: Access;
  wireCredit?: string;
  fields: Field[];
}

export function makeSnapshot(i: SnapshotInput): Article {
  const body = i.body && i.body.trim() ? i.body.trim() : null;
  const access: Access = body ? (i.access ?? 'ok') : i.access && i.access !== 'ok' ? i.access : 'blocked';
  return {
    id: i.id,
    sourceId: i.sourceId,
    title: i.title.trim(),
    url: normalizeUrl(i.url),
    publishedAt: i.publishedAt,
    eventDate: i.eventDate,
    collectedAt: i.collectedAt,
    body: access === 'ok' ? body : null,
    bodyHash: access === 'ok' && body ? sha256(body) : null,
    access,
    wireCredit: i.wireCredit,
    fields: i.fields,
  };
}

/** 통신사 크레딧 추출: 본문 끝의 "(한빛통신)" 또는 "/연합뉴스" 같은 표기 */
export function detectWireCredit(body: string, knownWires: string[]): string | undefined {
  const tail = body.slice(-200);
  return knownWires.find((w) => tail.includes(w));
}
