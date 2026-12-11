// FR-35 PDF 2종: 인쇄용 HTML. 같은 화면을 파이프라인에서 Playwright로 PDF로 뽑을 수 있다.
import { useEffect } from 'react';
import { FIELD_SHORT, headlineOf, keptSentences, orderedIssues, PERIOD_LABEL, rangeLabelKo } from '../core/briefing';
import type { BriefingDataset } from '../core/dataset';
import { PERIODS, type PeriodKey, type WrittenSentence } from '../core/types';
import { Badge } from './components/Chrome';
import { useDataset } from './data';

export function PrintView({ kind, params }: { kind: 'report' | 'dossier'; params: URLSearchParams }) {
  const p = params.get('period') as PeriodKey;
  const period: PeriodKey = PERIODS.includes(p) ? p : 'week';
  const ids = (params.get('ids') ?? '').split(',').filter(Boolean);
  const load = useDataset(period);
  const ds = load.status === 'ready' ? load.data : null;
  const autoPrint = !params.has('noprint');

  useEffect(() => {
    if (!ds) return;
    document.title = `AI브리프_${kind === 'report' ? '보고서' : '자료집'}_${ds.range.end}`;
    if (autoPrint) void document.fonts.ready.then(() => window.setTimeout(() => window.print(), 300));
  }, [ds, kind, autoPrint]);

  if (load.status === 'error') return <p role="alert">{load.message}</p>;
  if (!ds) return <p>불러오는 중…</p>;
  const issues = orderedIssues(ds, ids);

  return (
    <div className={`print print-${kind}`}>
      <div className="print-toolbar no-print">
        <button type="button" className="btn-primary" onClick={() => window.print()}>
          PDF로 저장
        </button>
        <span className="small muted">인쇄 창에서 '대상: PDF로 저장'을 고르세요.</span>
      </div>
      {kind === 'report' ? <Report ds={ds} issueIds={issues.map((i) => i.id)} /> : <Dossier ds={ds} issueIds={issues.map((i) => i.id)} />}
    </div>
  );
}

function Head({ ds, sub }: { ds: BriefingDataset; sub: string }) {
  return (
    <header className="print-head">
      <p className="print-kicker">AI 모닝 브리프 · {sub}</p>
      <p className="small muted">
        {PERIOD_LABEL[ds.period]} ({rangeLabelKo(ds)}) · {ds.mode === 'demo' ? '데모 데이터(가상 기업·매체)' : '검증본'}
      </p>
    </header>
  );
}

function Sentences({ list }: { list: WrittenSentence[] }) {
  return (
    <>
      {list.map((s) => (
        <p key={s.id} className={s.kind === 'analysis' ? 'analysis' : 'fact'}>
          {s.kind === 'analysis' && <span className="tag-analysis">분석</span>} {s.text}
        </p>
      ))}
    </>
  );
}

function Report({ ds, issueIds }: { ds: BriefingDataset; issueIds: string[] }) {
  const issues = orderedIssues(ds, issueIds);
  const by = (id: string, slot: WrittenSentence['slot']) => keptSentences(ds, id).filter((s) => s.slot === slot);
  // 2쪽에 맞추려고 상위 3건만 자세히 쓰고, 나머지는 다음 쪽에 한 줄씩 둔다
  const core = issues.slice(0, 3);
  const rest = issues.slice(3);
  return (
    <article>
      <section className="print-page">
        <Head ds={ds} sub="보고서형" />
        <h1 className="print-h1">오늘의 한 줄</h1>
        <p className="print-oneline">{issues[0] ? headlineOf(ds, issues[0]) : '검증된 소식이 없어요'}</p>
        <h2 className="print-h2">핵심 이슈 {core.length}건</h2>
        {core.map((iss, i) => (
          <section key={iss.id} className="print-issue">
            <h3>
              {i + 1}. {headlineOf(ds, iss)} <Badge badge={iss.badge} />
            </h3>
            <p className="print-label">무슨 일인가</p>
            <Sentences list={by(iss.id, 'what')} />
            <p className="print-label">왜 중요한가</p>
            <Sentences list={by(iss.id, 'why')} />
            <p className="print-label">시사점</p>
            <Sentences list={by(iss.id, 'implication')} />
          </section>
        ))}
      </section>
      <section className="print-page break">
        {rest.length > 0 && (
          <>
            <h2 className="print-h2">그 밖의 이슈 {rest.length}건</h2>
            <ul className="print-actions">
              {rest.map((iss) => (
                <li key={iss.id}>
                  {headlineOf(ds, iss)} <Badge badge={iss.badge} />
                </li>
              ))}
            </ul>
          </>
        )}
        <h2 className="print-h2">검토 제안 액션</h2>
        <ol className="print-actions">
          {core.flatMap((iss) =>
            by(iss.id, 'action').map((s) => (
              <li key={s.id}>
                <span className="tag-analysis">분석</span> {s.text} <span className="muted small">({headlineOf(ds, iss)})</span>
              </li>
            )),
          )}
        </ol>
        <p className="small muted print-foot">
          모든 사실 문장은 원문 대조를 통과했어요. '분석' 표시는 AI의 해석이에요. 원문 링크는 자료집형에 모두 있어요.
        </p>
      </section>
    </article>
  );
}

function Dossier({ ds, issueIds }: { ds: BriefingDataset; issueIds: string[] }) {
  const issues = orderedIssues(ds, issueIds);
  const src = new Map(ds.sources.map((s) => [s.id, s]));
  const arts = new Map(ds.articles.map((a) => [a.id, a]));
  const ids = new Set(issueIds);
  const r = ds.report;
  const half = Math.ceil(issues.length / 2);
  const parts = [issues.slice(0, half), issues.slice(half)];
  return (
    <article>
      {/* 1쪽: 검증 요약과 목차 */}
      <section className="print-page">
        <Head ds={ds} sub="자료집형" />
        <h1 className="print-h1">근거 자료집</h1>
        <h2 className="print-h2">검증 과정</h2>
        <table className="print-table">
          <tbody>
            <tr><td>후보 기사</td><td>{r.candidateArticles}건</td></tr>
            <tr><td>묶은 이슈</td><td>{r.issues}개 (한 매체만 보도해 뺀 이슈 {r.excludedSingle}개, 통과 사실 부족으로 뺀 이슈 {r.removedTooFewFacts}개)</td></tr>
            <tr><td>추출 주장</td><td>{r.claims}개 중 {r.passed}개 통과</td></tr>
            <tr>
              <td>탈락 사유</td>
              <td>
                근거 없음 {r.byCategory['근거 없음']} · 단일 보도 {r.byCategory['단일 보도']} · 충돌 {r.byCategory['충돌']} · 원문 확인 불가 {r.byCategory['원문 확인 불가']}
              </td>
            </tr>
          </tbody>
        </table>
        <h2 className="print-h2">담은 이슈 {issues.length}건</h2>
        <ol className="print-actions">
          {issues.map((iss) => (
            <li key={iss.id}>
              {headlineOf(ds, iss)} <Badge badge={iss.badge} /> <span className="muted small">중요도 {iss.score?.total}/100</span>
            </li>
          ))}
        </ol>
      </section>
      {/* 2~3쪽: 이슈별 사실 요약과 검증 배지 */}
      {parts.map((part, pi) => (
        <section key={pi} className="print-page break">
          {part.length === 0 && <p className="muted small">이어지는 이슈가 없어요.</p>}
          {part.map((iss) => {
            const i = issues.indexOf(iss);
            const facts = ds.facts.filter((f) => f.issueId === iss.id);
            return (
            <section key={iss.id} className="print-issue">
              <h3>
                {i + 1}. {headlineOf(ds, iss)} <Badge badge={iss.badge} />
              </h3>
              <p className="small muted">
                AI × {iss.fields.map((f) => FIELD_SHORT[f]).join('·')} · 중요도 {iss.score?.total}/100 · 공식 발표 {iss.t1Publishers.length}곳 · 독립 매체{' '}
                {iss.independentT2}곳
              </p>
              <table className="print-table">
                <thead>
                  <tr>
                    <th>라벨</th>
                    <th>검증된 내용</th>
                    <th>근거 문장 · 원문</th>
                  </tr>
                </thead>
                <tbody>
                  {facts.map((f) => (
                    <tr key={f.key}>
                      <td>{f.label}</td>
                      <td>
                        {f.claim.subject} {f.claim.action} — {f.claim.object}
                        {f.claim.value ? ` (${f.claim.value})` : ''}
                      </td>
                      <td>
                        <p className="ev-text">“{f.evidence[0].text}”</p>
                        <p className="ev-src">
                          {f.evidence.slice(0, 3).map((e, k) => (
                            <span key={e.claimId}>
                              {k > 0 && ' · '}
                              <a href={e.url}>{src.get(e.sourceId)?.name ?? e.sourceId}</a>
                            </span>
                          ))}
                          {f.evidence.length > 3 && ` 외 ${f.evidence.length - 3}곳`}
                        </p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
            );
          })}
        </section>
      ))}
      {/* 4쪽: 원문 링크 전체 */}
      <section className="print-page break">
        <h2 className="print-h2">원문 링크 전체</h2>
        <ul className="print-links small">
          {issues.flatMap((iss) =>
            iss.articleIds
              .map((id) => arts.get(id))
              .filter((a) => a && src.get(a.sourceId)?.tier !== 'T3')
              .map((a) => (
                <li key={a!.id}>
                  [{src.get(a!.sourceId)?.name}] {a!.title} — <a href={a!.url}>{a!.url}</a>
                  {a!.access !== 'ok' && <span className="muted"> (원문 확인 불가)</span>}
                </li>
              )),
          )}
        </ul>
        <p className="small muted">
          제외한 이슈: {ds.excluded.filter((e) => e.issue.fields.length && !ids.has(e.issue.id)).length}건 (한 매체만 보도 또는 통과한 사실 부족)
        </p>
      </section>
    </article>
  );
}
