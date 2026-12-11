import { failingFields, FIELD_LABEL, PERIOD_LABEL, PERIOD_SHORT, previewSentence } from '../../core/briefing';
import type { BriefingDataset } from '../../core/dataset';
import { FIELDS, PERIODS, type Field } from '../../core/types';
import type { BriefState } from '../App';
import { BottomBar } from '../components/Chrome';

interface Props {
  state: BriefState;
  update: (p: Partial<BriefState>) => void;
  ds: BriefingDataset | null;
  onNext: () => void;
}

export function Step1Topic({ state, update, ds, onNext }: Props) {
  const preview = previewSentence(state.period, state.fields);
  const noField = state.fields.length === 0;
  const failing = new Set(ds ? failingFields(ds, [...FIELDS]) : []);
  const [, m, d] = (ds?.range.end ?? '2026-12-08').split('-').map(Number);

  const toggleField = (f: Field) =>
    update({ fields: state.fields.includes(f) ? state.fields.filter((x) => x !== f) : FIELDS.filter((x) => x === f || state.fields.includes(x)) });

  return (
    <section aria-labelledby="s1-title">
      <h2 id="s1-title" className="h1">
        오늘, 무엇을 알아야 할까요?
      </h2>
      <p className="lead only-desktop">기간과 분야를 고르면, 그동안 나온 기사를 이슈별로 묶어 중요한 순서로 보여 드려요.</p>

      <p className="preview" aria-live="polite" data-testid="preview">
        <mark>{preview.period}</mark> 동안 {noField ? <mark className="empty">분야를 골라 주세요</mark> : <mark>{preview.fields}</mark>} 분야에서 일어난 일을
        알아보겠습니다.
      </p>

      <div className="topic-grid">
        <div>
          <p className="label" id="period-label">
            기간
          </p>
          <div className="segmented" role="radiogroup" aria-labelledby="period-label">
            {PERIODS.map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={state.period === p}
                className={state.period === p ? 'on' : ''}
                onClick={() => update({ period: p })}
              >
                {PERIOD_SHORT[p]}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="label" id="field-label">
            분야 · 여러 개 고를 수 있어요
          </p>
          <div className="chips" role="group" aria-labelledby="field-label">
            {FIELDS.map((f) => (
              <button key={f} type="button" aria-pressed={state.fields.includes(f)} className="chip" onClick={() => toggleField(f)}>
                AI × {FIELD_LABEL[f]}
                {failing.has(f) && <span className="chip-warn"> · 일부 출처 수집 실패</span>}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="notice" role="note">
        <span className="notice-icon" aria-hidden="true">
          !
        </span>
        <p>
          데모 모드는 {m}월 {d}일까지 모아 둔 기사로 찾아요. 한 매체만 보도한 확인되지 않은 소식은 빼요.
          <span className="only-desktop">
            {' '}
            공식 발표, 국내외 경제·테크 매체를 근거로 쓰고, 커뮤니티 반응은 화제성 점수에만 반영해요.
          </span>
        </p>
      </div>

      <BottomBar
        center={
          noField ? (
            <span className="warn" role="alert">
              분야를 하나 이상 골라 주세요
            </span>
          ) : (
            <span className="muted">
              {state.fields.length}개 분야 · {PERIOD_LABEL[state.period]}
            </span>
          )
        }
        right={
          <button type="button" className="btn-primary" disabled={noField} onClick={onNext}>
            최근 이슈 찾기 →
          </button>
        }
      />
    </section>
  );
}
