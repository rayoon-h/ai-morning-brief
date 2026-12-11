// FR-04 기간 필터, FR-05 출처 상태 점검
import type { Article, PeriodKey, SourceHealth } from './types';

const SEOUL_OFFSET_MS = 9 * 60 * 60 * 1000; // Asia/Seoul은 서머타임이 없다

/** ISO 시각 → Asia/Seoul 날짜(YYYY-MM-DD) */
export function seoulDate(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) throw new Error(`잘못된 시각: ${iso}`);
  return new Date(t + SEOUL_OFFSET_MS).toISOString().slice(0, 10);
}

export function addDays(ymd: string, days: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const PERIOD_DAYS: Record<PeriodKey, number> = { '24h': 1, week: 7, month: 30 };

export interface DateRange {
  start: string; // 포함
  end: string; // 포함
}

/** 기준일(수집본 마지막 날)을 포함해 N일 */
export function periodRange(period: PeriodKey, endDate: string): DateRange {
  return { start: addDays(endDate, -(PERIOD_DAYS[period] - 1)), end: endDate };
}

/** 사건일 기준. 사건일이 없으면 발행일(서울)로 대신하고 그 사실을 표시한다. */
export function effectiveDate(a: Pick<Article, 'eventDate' | 'publishedAt'>): { date: string; isPublished: boolean } {
  if (a.eventDate) return { date: a.eventDate, isPublished: false };
  return { date: seoulDate(a.publishedAt), isPublished: true };
}

export function inRange(date: string, r: DateRange): boolean {
  return date >= r.start && date <= r.end;
}

export function filterByPeriod<T extends Pick<Article, 'eventDate' | 'publishedAt'>>(articles: T[], r: DateRange): T[] {
  return articles.filter((a) => inRange(effectiveDate(a).date, r));
}

// ── FR-05 ──────────────────────────────────────────────────────────

export interface FetchAttempt {
  sourceId: string;
  at: string;
  ok: boolean;
  newItems: number;
}

/**
 * 시도 기록을 시간순으로 넣으면 출처별 상태를 낸다.
 * 3회 연속 실패, 또는 마지막 새 글 이후 24시간 동안 새 글 0건이면 '점검 필요'.
 */
export function computeSourceHealth(attempts: FetchAttempt[], now: string): SourceHealth[] {
  const bySource = new Map<string, FetchAttempt[]>();
  for (const a of [...attempts].sort((x, y) => x.at.localeCompare(y.at))) {
    if (!bySource.has(a.sourceId)) bySource.set(a.sourceId, []);
    bySource.get(a.sourceId)!.push(a);
  }
  const nowMs = Date.parse(now);
  const out: SourceHealth[] = [];
  for (const [sourceId, list] of [...bySource].sort(([a], [b]) => a.localeCompare(b))) {
    let consecutiveFailures = 0;
    for (let i = list.length - 1; i >= 0 && !list[i].ok; i--) consecutiveFailures++;
    const lastNew = [...list].reverse().find((a) => a.ok && a.newItems > 0);
    const first = list[0];
    const silentSince = lastNew ? Date.parse(lastNew.at) : Date.parse(first.at);
    const silent24h = nowMs - silentSince >= 24 * 60 * 60 * 1000;
    out.push({
      sourceId,
      consecutiveFailures,
      lastNewItemAt: lastNew?.at ?? null,
      status: consecutiveFailures >= 3 || silent24h ? 'needs_check' : 'ok',
    });
  }
  return out;
}
