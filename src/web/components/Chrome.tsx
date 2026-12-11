import type { ReactNode } from 'react';

export const STEPS = [
  { n: 1, title: '언제, 어떤 분야', hint: '기간과 분야 정하기' },
  { n: 2, title: '최근 이슈 고르기', hint: '최대 8건' },
  { n: 3, title: '읽고 받기', hint: '문자형 요약 · PDF' },
  { n: 4, title: '듣기', hint: '선택 · 2인 대화' },
] as const;

export type StepNo = 1 | 2 | 3 | 4;

export function Masthead({ dateLabel, demoLabel }: { dateLabel: string; demoLabel: string }) {
  return (
    <header className="masthead">
      <span className="masthead-date">{dateLabel}</span>
      <h1 className="masthead-title">AI 모닝 브리프</h1>
      <span className="demo-badge" title={demoLabel}>
        <span className="only-desktop">데모 모드</span>
        <span className="only-mobile">데모</span>
        <span className="sr-only"> · {demoLabel}</span>
      </span>
    </header>
  );
}

/** FR-41 진행 단계 표시. 끝난 단계는 눌러서 돌아가고 고른 값을 보여 준다. */
export function StepBar({
  current,
  reached,
  summaries,
  onGo,
}: {
  current: StepNo;
  reached: StepNo;
  summaries: Partial<Record<StepNo, string>>;
  onGo: (s: StepNo) => void;
}) {
  const cur = STEPS[current - 1];
  return (
    <nav className="stepbar" aria-label="진행 단계">
      <div className="stepbar-mobile only-mobile" aria-hidden="true">
        <span>
          <b>{current} / 4</b> · {cur.title}
        </span>
        <span className="muted">{summaries[(current - 1) as StepNo] ?? cur.hint}</span>
      </div>
      <ol className="stepbar-list">
        {STEPS.map((s) => {
          const n = s.n as StepNo;
          const state = n === current ? 'current' : n < current || n <= reached ? 'done' : 'todo';
          const clickable = n !== current && n <= reached;
          const label = (
            <>
              <span className="step-no">
                {String(n).padStart(2, '0')}
                {n < current ? ' √' : ''}
              </span>
              <span className="step-title">{s.title}</span>
              <span className={summaries[n] && n < current ? 'step-sub chosen' : 'step-sub'}>
                {n < current && summaries[n] ? summaries[n] : s.hint}
              </span>
            </>
          );
          return (
            <li key={n} className={`step step-${state}`} aria-current={n === current ? 'step' : undefined}>
              <span className="step-bar" />
              {clickable ? (
                <button type="button" className="step-btn" onClick={() => onGo(n)} aria-label={`${n}단계 ${s.title}로 돌아가기`}>
                  {label}
                </button>
              ) : (
                <div className="step-btn">{label}</div>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function BottomBar({ left, center, right }: { left?: ReactNode; center?: ReactNode; right: ReactNode }) {
  return (
    <div className="bottombar">
      <div className="bottombar-left">{left}</div>
      <div className="bottombar-center">{center}</div>
      <div className="bottombar-right">{right}</div>
    </div>
  );
}

export function Badge({ badge }: { badge: 'official' | 'multi' | null }) {
  if (!badge) return null;
  return badge === 'official' ? <span className="badge badge-official">공식 발표 확인</span> : <span className="badge badge-multi">여러 매체 보도</span>;
}
