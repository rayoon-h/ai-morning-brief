import { useEffect, useRef, useState } from 'react';
import { FIELD_SHORT, longKoreanDate, nextDay, PERIOD_SHORT } from '../core/briefing';
import type { PodcastMinutes } from '../core/podcast';
import { maxPodcastMinutes } from '../core/podcast';
import type { Field, PeriodKey } from '../core/types';
import { Masthead, StepBar, type StepNo } from './components/Chrome';
import { useDataset } from './data';
import { Step1Topic } from './steps/Step1Topic';
import { Step2Select } from './steps/Step2Select';
import { Step3Brief } from './steps/Step3Brief';
import { Step4Podcast } from './steps/Step4Podcast';

export type SummaryTab = 'report' | 'chat';

export interface BriefState {
  period: PeriodKey;
  fields: Field[];
  selected: string[];
  /** 탭별로 사용자가 고친 요약. 없으면 자동 생성 문장 (FR-34) */
  edits: Partial<Record<SummaryTab, string>>;
  tab: SummaryTab;
  minutes: PodcastMinutes;
}

const INITIAL: BriefState = { period: 'week', fields: ['policy', 'industry'], selected: [], edits: {}, tab: 'report', minutes: 5 };

export function App() {
  const [step, setStep] = useState<StepNo>(1);
  const [reached, setReached] = useState<StepNo>(1);
  const [s, setS] = useState<BriefState>(INITIAL);
  const load = useDataset(s.period);
  const mainRef = useRef<HTMLElement>(null);

  const go = (n: StepNo) => {
    setStep(n);
    setReached((r) => (n > r ? n : r));
  };
  useEffect(() => {
    window.scrollTo({ top: 0 });
    mainRef.current?.focus({ preventScroll: true });
  }, [step]);

  const update = (patch: Partial<BriefState>) => {
    const next = { ...s, ...patch };
    // 기간·분야가 바뀌면 이슈 목록이 달라지므로 그 뒤 단계는 다시 해야 한다
    if ((patch.period && patch.period !== s.period) || (patch.fields && patch.fields.join() !== s.fields.join())) {
      if (patch.period && patch.period !== s.period) next.selected = [];
      next.edits = {};
      setReached(1);
    }
    if (patch.selected !== undefined) {
      next.edits = {};
      const max = maxPodcastMinutes(next.selected.length);
      if (max) next.minutes = max;
      if (reached > 2) setReached(2);
    }
    setS(next);
  };

  const ds = load.status === 'ready' ? load.data : null;

  const toStep2 = () => {
    // 분야를 바꿨으면 목록에 없는 이슈는 선택에서 뺀다
    if (ds) {
      const visible = new Set(ds.issues.filter((i) => i.fields.some((f) => s.fields.includes(f))).map((i) => i.id));
      const kept = s.selected.filter((id) => visible.has(id));
      if (kept.length !== s.selected.length) setS({ ...s, selected: kept });
    }
    go(2);
  };
  const dateLabel = ds ? longKoreanDate(nextDay(ds.range.end)) : '';
  const [, cm, cd] = (ds?.range.end ?? '2026-12-08').split('-').map(Number);
  const demoLabel = `데모 모드 · ${cm}월 ${cd}일 수집본`;

  const summaries: Partial<Record<StepNo, string>> = {
    1: `${PERIOD_SHORT[s.period]} · ${s.fields.map((f) => FIELD_SHORT[f]).join(', ')}`,
    2: `${s.selected.length}건 선택`,
    3: '요약 · PDF 2종',
  };

  return (
    <div className="page">
      <a className="skip-link" href="#main">
        본문으로 건너뛰기
      </a>
      <Masthead dateLabel={dateLabel} demoLabel={demoLabel} />
      <StepBar current={step} reached={reached} summaries={summaries} onGo={go} />
      <main id="main" ref={mainRef} tabIndex={-1} className="main">
        {load.status === 'error' && (
          <p role="alert" className="error-box">
            {load.message}
          </p>
        )}
        {step === 1 && <Step1Topic state={s} update={update} ds={ds} onNext={toStep2} />}
        {step === 2 && ds && <Step2Select state={s} update={update} ds={ds} onBack={() => go(1)} onNext={() => go(3)} />}
        {step === 3 && ds && <Step3Brief state={s} update={update} ds={ds} onBack={() => go(2)} onNext={() => go(4)} />}
        {step === 4 && ds && (
          <Step4Podcast
            state={s}
            update={update}
            ds={ds}
            onBack={() => go(3)}
            onRestart={() => {
              setS(INITIAL);
              setReached(1);
              setStep(1);
            }}
          />
        )}
        {step > 1 && load.status === 'loading' && <p className="muted">불러오는 중…</p>}
      </main>
    </div>
  );
}
