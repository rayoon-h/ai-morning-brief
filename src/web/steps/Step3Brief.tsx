import { useState } from 'react';
import { chatText, evidenceRows, reportText, sentenceStats } from '../../core/briefing';
import type { BriefingDataset } from '../../core/dataset';
import type { BriefState, SummaryTab } from '../App';
import { Badge, BottomBar } from '../components/Chrome';

interface Props {
  state: BriefState;
  update: (p: Partial<BriefState>) => void;
  ds: BriefingDataset;
  onBack: () => void;
  onNext: () => void;
}

export function archiveUrl(ds: BriefingDataset): string {
  const u = new URL(document.baseURI);
  u.search = `?archive=${ds.range.end}&period=${ds.period}`;
  return u.toString();
}

export function printUrl(kind: 'report' | 'dossier', ds: BriefingDataset, ids: string[]): string {
  const u = new URL(document.baseURI);
  u.search = `?print=${kind}&period=${ds.period}&ids=${ids.join(',')}`;
  return u.toString();
}

export function Step3Brief({ state, update, ds, onBack, onNext }: Props) {
  const ids = state.selected;
  const generated: Record<SummaryTab, string> = {
    report: reportText(ds, ids),
    chat: chatText(ds, ids, archiveUrl(ds)),
  };
  const text = state.edits[state.tab] ?? generated[state.tab];
  const stats = sentenceStats(ds, ids);
  const rows = evidenceRows(ds, ids);
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null);
  // 모바일에서는 근거 출처를 접어 둔다 (6.5)
  const [openEvidence] = useState(() => typeof matchMedia === 'function' && matchMedia('(min-width: 641px)').matches);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied('ok');
    } catch {
      setCopied('fail');
    }
    window.setTimeout(() => setCopied(null), 2500);
  };

  const failNote = [
    stats.valueFailures ? `원문에 없는 숫자가 들어간 ${stats.valueFailures}문장` : '',
    stats.nameFailures ? `근거에 없는 이름이 들어간 ${stats.nameFailures}문장` : '',
    stats.otherFailures ? `근거와 맞지 않는 표현이 든 ${stats.otherFailures}문장` : '',
  ].filter(Boolean);

  return (
    <section aria-labelledby="s3-title">
      <h2 id="s3-title" className="h1">
        브리핑이 준비됐어요
      </h2>
      <p className="lead" data-testid="verify-line">
        <b>요약 문장 {stats.total}개</b> 중 {stats.passed}개가 원문 대조를 통과했어요.{' '}
        {failNote.length > 0 && <span className="accent">{failNote.join(', ')}은 뺐어요.</span>}
      </p>

      <div className="brief-grid">
        <div className="brief-text">
          <div className="tabs-row">
            <p className="label">문자형 요약 · 직접 고칠 수 있어요</p>
            <div className="tabs" role="tablist" aria-label="요약 형식">
              {(['report', 'chat'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  id={`tab-${t}`}
                  aria-selected={state.tab === t}
                  aria-controls="summary-panel"
                  className={state.tab === t ? 'tab on' : 'tab'}
                  onClick={() => update({ tab: t })}
                >
                  {t === 'report' ? '보고용' : '단톡방 전달용'}
                </button>
              ))}
            </div>
          </div>
          <div id="summary-panel" role="tabpanel" aria-labelledby={`tab-${state.tab}`}>
            <textarea
              className="summary-box"
              aria-label={state.tab === 'report' ? '보고용 요약' : '단톡방 전달용 요약'}
              value={text}
              onChange={(e) => update({ edits: { ...state.edits, [state.tab]: e.target.value } })}
              spellCheck={false}
            />
            <div className="copy-row">
              <button type="button" className="btn-accent" onClick={copy}>
                {copied === 'ok' ? '복사했어요' : '복사하기'}
              </button>
              <span className="small muted" aria-live="polite">
                {copied === 'fail' ? '복사하지 못했어요. 직접 선택해 복사해 주세요. · ' : ''}
                {text.length}자{state.tab === 'report' ? ' · 원문 링크 포함' : ' · 아카이브 링크 포함'}
                {state.edits[state.tab] !== undefined && (
                  <>
                    {' · '}
                    <button
                      type="button"
                      className="btn-link small"
                      onClick={() => {
                        const { [state.tab]: _drop, ...rest } = state.edits;
                        update({ edits: rest });
                      }}
                    >
                      처음 문장으로 되돌리기
                    </button>
                  </>
                )}
              </span>
            </div>
          </div>
        </div>

        <aside className="pdf-col" aria-labelledby="pdf-title">
          <p className="label" id="pdf-title">
            PDF로 받기
          </p>
          <div className="pdf-cards">
            <PdfCard kind="report" title="보고서형 · 2쪽" desc={`오늘의 한 줄, 핵심 ${ids.length}건, 검토 제안 액션`} href={printUrl('report', ds, ids)} />
            <PdfCard kind="dossier" title="자료집형 · 4쪽" desc="이슈별 사실 요약과 원문 링크 전체" href={printUrl('dossier', ds, ids)} />
          </div>
          <p className="small muted">새 창에서 PDF로 저장하는 화면이 열려요. 해석 문장은 PDF에서도 '분석'으로 표시돼요.</p>
        </aside>
      </div>

      <details className="evidence" open={openEvidence} data-testid="evidence">
        <summary className="label">근거로 쓴 출처</summary>
        <ul>
          {rows.map((r) => (
            <li key={r.issueId}>
              <span className="evidence-badge">
                <Badge badge={r.badge} />
              </span>
              <span className="evidence-name">
                {r.label}
                <span className="small muted only-desktop"> · {r.sources.join(', ')}</span>
              </span>
              <span className="evidence-count small">
                요약 문장 {r.confirmed}개 원문 확인{r.dropped ? ` · ${r.dropped}개 제외` : ''}
              </span>
            </li>
          ))}
        </ul>
      </details>

      <BottomBar
        left={
          <button type="button" className="btn-link" onClick={onBack}>
            ← 이슈 다시 고르기
          </button>
        }
        center={<span className="muted">여기서 끝내도 돼요</span>}
        right={
          <button type="button" className="btn-primary" onClick={onNext}>
            팟캐스트도 만들기 →
          </button>
        }
      />
    </section>
  );
}

function PdfCard({ kind, title, desc, href }: { kind: 'report' | 'dossier'; title: string; desc: string; href: string }) {
  return (
    <div className="pdf-card">
      <div className={`pdf-thumb pdf-thumb-${kind}`} aria-hidden="true">
        <i className="t1" />
        {kind === 'report' && <i className="t2" />}
        <i className="l" />
        <i className="l" />
        <i className="l s" />
        {kind === 'report' ? <i className="box" /> : <i className="l" />}
        <i className="l" />
        <i className="l s" />
      </div>
      <p className="pdf-title">{title}</p>
      <p className="small muted pdf-desc">{desc}</p>
      <a className="btn-outline" href={href} target="_blank" rel="noopener" data-testid={`pdf-${kind}`}>
        PDF 받기
      </a>
    </div>
  );
}
