import { useState } from 'react';
import {
  evidenceLine,
  excludedForFields,
  FIELD_SHORT,
  headlineOf,
  issuesForFields,
  keywordsFor,
  MAX_SELECTION,
  oneLinerOf,
  PERIOD_LABEL,
  rangeLabelKo,
  sourceOverview,
  toggleSelection,
} from '../../core/briefing';
import type { BriefingDataset } from '../../core/dataset';
import { maxPodcastMinutes } from '../../core/podcast';
import type { BriefState } from '../App';
import { Badge, BottomBar } from '../components/Chrome';

interface Props {
  state: BriefState;
  update: (p: Partial<BriefState>) => void;
  ds: BriefingDataset;
  onBack: () => void;
  onNext: () => void;
}

const TIER_HEAD = {
  T1: { label: '공식 발표 · 요약 근거', cls: 'tier-official' },
  T2: { label: '경제·테크 매체 · 요약 근거', cls: 'tier-media' },
  T3: { label: '커뮤니티 반응 · 화제성 점수에만 반영', cls: 'tier-community' },
} as const;

export function kstTime(iso: string): string {
  const d = new Date(Date.parse(iso) + 9 * 3600_000);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

export function Step2Select({ state, update, ds, onBack, onNext }: Props) {
  const [keyword, setKeyword] = useState<string | null>(null);
  const [limitHit, setLimitHit] = useState(false);
  const issues = issuesForFields(ds, state.fields);
  const excluded = excludedForFields(ds, state.fields);
  const single = excluded.filter((e) => e.reason === 'single_report');
  const fewFacts = excluded.filter((e) => e.reason === 'too_few_facts');
  const overview = sourceOverview(ds, state.fields);
  const keywords = keywordsFor(ds, issues);
  const active = keywords.find((k) => k.label === keyword);
  const shown = active ? issues.filter((i) => active.issueIds.includes(i.id)) : issues;
  const count = state.selected.length;
  const maxMin = maxPodcastMinutes(count);

  const toggle = (id: string) => {
    const r = toggleSelection(state.selected, id);
    setLimitHit(r.limitHit);
    if (!r.limitHit) update({ selected: r.selected });
  };

  return (
    <section aria-labelledby="s2-title">
      <h2 id="s2-title" className="h1">
        {PERIOD_LABEL[ds.period]}의 이슈, 무엇을 담을까요?
      </h2>
      <p className="lead" data-testid="summary-line">
        {rangeLabelKo(ds)}에 나온 기사 <b>{overview.totalArticles}건</b>을 같은 이슈끼리 묶어 <b>{issues.length}개</b>로 정리했어요.
        <span className="only-desktop"> 중요도(100점 만점)는 공식 발표 여부, 보도한 매체 수, 커뮤니티 반응, 경영 관련 키워드로 매겨요.</span>
      </p>

      <section className="panel sources" aria-labelledby="src-title">
        <header className="panel-head">
          <h3 id="src-title">어디서 가져왔나요</h3>
          <span className="muted small">
            출처 {overview.totalSources}곳 · 마지막 수집 {kstTime(ds.lastCollectedAt)}
          </span>
        </header>
        <div className="sources-grid">
          {overview.tiers.map((t) => (
            <div key={t.tier} className="sources-col" data-testid={`tier-${t.tier}`}>
              <p className={`tier-label ${TIER_HEAD[t.tier].cls}`}>{TIER_HEAD[t.tier].label}</p>
              <p className="tier-count">
                {t.sources}곳 · {t.tier === 'T3' ? `글 ${t.articles}건` : `기사 ${t.articles}건`}
              </p>
              <p className="small muted">{t.names.slice(0, 6).join(', ') || '없음'}</p>
            </div>
          ))}
        </div>
        <footer className="panel-foot small">
          뉴스 모음 사이트와 다른 기사를 옮겨 쓴 글은 출처로 세지 않아요. 여러 매체가 같은 통신사 기사를 실으면 한 곳으로 셉니다.
          {overview.failingFields.length > 0 && (
            <span className="warn"> {overview.failingFields.map((f) => FIELD_SHORT[f]).join(', ')} 분야는 일부 출처 수집 실패</span>
          )}
        </footer>
      </section>

      {issues.length === 0 ? (
        <div className="empty-state" role="status">
          <p className="h3">이 기간·분야에는 검증된 소식이 없어요</p>
          <p className="muted">기간을 늘려 보세요. 오래된 기사로 채우지 않아요.</p>
        </div>
      ) : (
        <>
          <p className="label">많이 언급된 키워드 · 누르면 관련 이슈만 보여요</p>
          <div className="keywords" role="group" aria-label="키워드 필터">
            <button type="button" aria-pressed={!active} className="kw" onClick={() => setKeyword(null)}>
              전체 <span className="kw-n">{issues.length}</span>
            </button>
            {keywords.map((k) => (
              <button key={k.label} type="button" aria-pressed={keyword === k.label} className="kw" onClick={() => setKeyword(k.label)}>
                {k.label} <span className="kw-n">{k.count}</span>
              </button>
            ))}
          </div>

          <ul className="issues" aria-label="이슈 목록">
            {shown.map((issue) => {
              const on = state.selected.includes(issue.id);
              return (
                <li key={issue.id} className={on ? 'issue on' : 'issue'}>
                  <label className="issue-hit">
                    <input type="checkbox" checked={on} onChange={() => toggle(issue.id)} className="issue-check" />
                    <span className="issue-body">
                      <span className="issue-meta">
                        AI × {issue.fields.map((f) => FIELD_SHORT[f]).join('·')} · <Badge badge={issue.badge} />
                        {issue.dateIsPublished && <span className="muted"> · 보도일 기준</span>}
                      </span>
                      <span className="issue-title">{headlineOf(ds, issue)}</span>
                      <span className="issue-desc only-desktop">{oneLinerOf(ds, issue)}</span>
                      <span className="issue-evidence only-desktop">{evidenceLine(issue)}</span>
                    </span>
                    <span className="issue-score" title={scoreTitle(issue.score)}>
                      <b>{issue.score?.total ?? 0}</b>
                      <span className="small muted">중요도 /100</span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {single.length > 0 && (
        <details className="excluded" data-testid="excluded-single">
          <summary>한 매체만 보도해서 뺀 이슈 {single.length}건</summary>
          <ul>
            {single.map((e) => (
              <li key={e.issue.id}>
                <b>{e.issue.title}</b>
                <span className="muted small"> — 공식 발표가 없고 독립 매체 {e.issue.independentT2}곳만 보도했어요. 고를 수 없어요.</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {fewFacts.length > 0 && (
        <details className="excluded">
          <summary>원문 대조를 통과한 사실이 2개 미만이라 뺀 이슈 {fewFacts.length}건</summary>
          <ul>
            {fewFacts.map((e) => (
              <li key={e.issue.id}>
                <b>{e.issue.title}</b>
              </li>
            ))}
          </ul>
        </details>
      )}

      <BottomBar
        left={
          <button type="button" className="btn-link" onClick={onBack}>
            ← 분야·기간 바꾸기
          </button>
        }
        center={
          <span className="status" aria-live="polite">
            <span>
              <b data-testid="selected-count">{count}건 선택</b>{' '}
              <span className={limitHit ? 'warn strong' : 'muted'}>/ 최대 {MAX_SELECTION}건</span>
            </span>
            <span className="small muted">
              {count === 0
                ? '이슈를 1건 이상 골라 주세요'
                : limitHit
                  ? `최대 ${MAX_SELECTION}건까지 고를 수 있어요`
                  : `이 선택으로 만들 수 있는 팟캐스트: 최대 ${maxMin}분`}
            </span>
          </span>
        }
        right={
          <button type="button" className="btn-primary" disabled={count === 0} onClick={onNext}>
            이 이슈로 브리핑 만들기 →
          </button>
        }
      />
    </section>
  );
}

function scoreTitle(s: BriefingDataset['issues'][number]['score']): string {
  if (!s) return '';
  return `출처 강도 ${s.sourceStrength} · 독립 매체 ${s.independentOutlets} · 경영 관련성 ${s.businessRelevance} · 새로움 ${s.novelty} · 화제성 ${s.communityBuzz} · 최신성 ${s.recency}`;
}
