// FR-01 출처 레지스트리. YAML 파싱 결과(unknown)를 받아 검증한다.
import type { CollectMethod, Field, Source, Tier } from './types';
import { FIELDS } from './types';

const TIERS: Tier[] = ['T1', 'T2', 'T3'];
const METHODS: CollectMethod[] = ['rss', 'api', 'list_page', 'search'];

export interface RegistryLoadResult {
  sources: Source[];
  rejected: Array<{ index: number; id?: string; errors: string[] }>;
}

export function loadRegistry(raw: unknown): RegistryLoadResult {
  const list = Array.isArray(raw) ? raw : (raw as { sources?: unknown })?.sources;
  if (!Array.isArray(list)) return { sources: [], rejected: [{ index: -1, errors: ['sources 목록이 없음'] }] };

  const sources: Source[] = [];
  const rejected: RegistryLoadResult['rejected'] = [];
  const seen = new Set<string>();

  list.forEach((item, index) => {
    const errors = validateSource(item);
    const id = typeof item?.id === 'string' ? item.id : undefined;
    if (id && seen.has(id)) errors.push(`중복 id: ${id}`);
    if (errors.length) {
      rejected.push({ index, id, errors });
      return;
    }
    seen.add(id!);
    sources.push({
      id: item.id,
      name: item.name,
      tier: item.tier,
      publisher: item.publisher,
      fields: [...item.fields],
      method: item.method,
      url: item.url,
      wireReprint: item.wire_reprint ?? item.wireReprint ?? false,
      enabled: item.enabled ?? true,
      aiFilter: item.ai_filter ?? item.aiFilter ?? false,
      ...(item.list ? { list: { item: item.list.item, ...(item.list.title ? { title: item.list.title } : {}) } } : {}),
    });
  });

  sources.sort((a, b) => a.id.localeCompare(b.id));
  return { sources, rejected };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function validateSource(s: any): string[] {
  const e: string[] = [];
  if (!s || typeof s !== 'object') return ['객체가 아님'];
  if (typeof s.id !== 'string' || !/^[a-z0-9_-]+$/.test(s.id)) e.push('id 형식');
  if (typeof s.name !== 'string' || !s.name) e.push('name 없음');
  if (!TIERS.includes(s.tier)) e.push('등급(T1/T2/T3)이 없거나 알 수 없음');
  if (typeof s.publisher !== 'string' || !s.publisher) e.push('publisher 없음');
  if (!Array.isArray(s.fields) || s.fields.length === 0 || !s.fields.every((f: Field) => FIELDS.includes(f)))
    e.push('fields 형식');
  if (!METHODS.includes(s.method)) e.push('수집 방식');
  if (typeof s.url !== 'string' || !/^https?:\/\//.test(s.url)) e.push('url 형식');
  const wr = s.wire_reprint ?? s.wireReprint;
  if (wr !== undefined && typeof wr !== 'boolean') e.push('wire_reprint 형식');
  const af = s.ai_filter ?? s.aiFilter;
  if (af !== undefined && typeof af !== 'boolean') e.push('ai_filter 형식');
  if (s.list !== undefined && (typeof s.list !== 'object' || typeof s.list.item !== 'string' || !s.list.item || (s.list.title !== undefined && typeof s.list.title !== 'string')))
    e.push('list 형식 (item 선택자 필요)');
  if (s.method === 'list_page' && (s.enabled ?? true) && !s.list) e.push('list_page에는 list.item 선택자가 필요');
  return e;
}

export function countByTier(sources: Source[]): Record<Tier, number> {
  const c: Record<Tier, number> = { T1: 0, T2: 0, T3: 0 };
  for (const s of sources) c[s.tier]++;
  return c;
}

/** 등급이 없거나 알 수 없는 출처는 읽지 않는다 */
export function isReadable(sourceId: string, sources: Source[]): boolean {
  const s = sources.find((x) => x.id === sourceId);
  return !!s && s.enabled && TIERS.includes(s.tier);
}
