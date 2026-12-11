import { useEffect, useRef, useState } from 'react';
import { podcastScript, podcastTitle } from '../../core/briefing';
import type { BriefingDataset } from '../../core/dataset';
import { lengthOptions, lockReason, SPEAKER_LABEL } from '../../core/podcast';
import type { BriefState } from '../App';
import { BottomBar } from '../components/Chrome';
import { dataUrl } from '../data';

interface Props {
  state: BriefState;
  update: (p: Partial<BriefState>) => void;
  ds: BriefingDataset;
  onBack: () => void;
  onRestart: () => void;
}

const STAGES = ['대본 쓰기', '숫자·이름 원문 재확인', '목소리 입히기', '한 편으로 완성'];

function mmss(sec: number) {
  const s = Math.max(0, Math.round(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function Step4Podcast({ state, update, ds, onBack, onRestart }: Props) {
  const n = state.selected.length;
  const options = lengthOptions(n);
  const { kept: turns, removed } = podcastScript(ds, state.selected, state.minutes);
  const [stage, setStage] = useState(-1); // -1: 아직, 0~3: 진행 중, 4: 완성
  const timer = useRef<number | undefined>(undefined);
  const podcast = ds.podcast;
  const sameSelection = !!podcast && podcast.issueIds.join() === state.selected.join();

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const make = () => {
    // 데모 모드: 미리 만든 음성을 쓰므로 네트워크 호출 없이 단계만 보여 준다
    window.clearTimeout(timer.current);
    const tick = (i: number) => {
      setStage(i);
      if (i < STAGES.length) timer.current = window.setTimeout(() => tick(i + 1), 450);
    };
    tick(0);
  };

  return (
    <section aria-labelledby="s4-title">
      <h2 id="s4-title" className="h1">
        출퇴근길에 들을 수 있게
      </h2>
      <p className="lead">
        검증을 통과한 요약만으로 두 진행자의 대화 대본을 쓰고, 음성으로 만들어요.
      </p>

      <div className="podcast-grid">
        <div>
          <p className="label" id="len-label">
            길이
          </p>
          <div className="segmented lengths" role="radiogroup" aria-labelledby="len-label">
            {options.map((o) => (
              <button
                key={o.minutes}
                type="button"
                role="radio"
                aria-checked={state.minutes === o.minutes}
                aria-disabled={!o.enabled}
                disabled={!o.enabled}
                className={state.minutes === o.minutes ? 'on' : o.enabled ? '' : 'locked'}
                title={o.enabled ? undefined : `${o.unlockAt}건 이상 고르면 열려요`}
                onClick={() => {
                  update({ minutes: o.minutes });
                  setStage(-1);
                }}
              >
                {o.minutes}분
              </button>
            ))}
          </div>
          <p className="small muted" data-testid="lock-reason">
            {lockReason(n)}
          </p>
        </div>
        <div className="only-desktop">
          <p className="label">진행자</p>
          <ul className="hosts">
            <li>
              <span className="avatar host">사회</span> 사회자 · 핵심을 묻고 정리해요
            </li>
            <li>
              <span className="avatar analyst">해설</span> 해설자 · 배경과 시사점을 풀어요
            </li>
          </ul>
        </div>
      </div>

      <div className="make-row">
        <button type="button" className="btn-accent" onClick={make} disabled={stage >= 0 && stage < STAGES.length}>
          {stage === STAGES.length ? '다시 만들기' : `${state.minutes}분짜리 팟캐스트 만들기 · 약 2분`}
        </button>
        <span className="small muted">데모 모드에서는 미리 만들어 둔 음성을 재생해요</span>
      </div>

      {stage >= 0 && (
        <div className="player-card" data-testid="player">
          <ol className="stages" aria-label="생성 단계">
            {STAGES.map((s, i) => (
              <li key={s} className={i < stage ? 'done' : i === stage ? 'doing' : ''}>
                {i < stage ? '✓ ' : i === stage ? '… ' : ''}
                {s}
              </li>
            ))}
          </ol>
          {removed.length > 0 && stage > 1 && (
            <p className="small player-note">요약에 없는 숫자가 든 대본 {removed.length}줄을 뺐어요.</p>
          )}

          {stage === STAGES.length &&
            (podcast ? (
              <Player
                src={dataUrl(podcast.audioPath)}
                title={podcastTitle(ds, state.selected)}
                meta={`${state.minutes}분 길이로 요청 · 이슈 ${n}건 · 사회자, 해설자`}
                filename={`AI브리프_팟캐스트_${ds.range.end}.mp3`}
                note={
                  sameSelection
                    ? `실제 길이 ${mmss(podcast.durationSec)}`
                    : `데모 음성은 상위 ${podcast.issueIds.length}건으로 미리 만든 것이에요. 아래 대본은 고른 이슈로 썼어요.`
                }
              />
            ) : (
              <p role="alert" className="player-fail">
                팟캐스트를 만들지 못했어요. 대본은 아래에서 볼 수 있어요.
              </p>
            ))}

          {stage >= 1 && (
            <div className="script">
              <p className="label on-dark">대본 미리보기</p>
              {turns.slice(0, 3).map((t, i) => (
                <p key={i}>
                  <b className={t.speaker}>{SPEAKER_LABEL[t.speaker]}</b> {t.text}
                </p>
              ))}
              {turns.length > 3 && (
                <details>
                  <summary className="small">전체 대본 보기 ({turns.length}줄)</summary>
                  {turns.slice(3).map((t, i) => (
                    <p key={i}>
                      <b className={t.speaker}>{SPEAKER_LABEL[t.speaker]}</b> {t.text}
                    </p>
                  ))}
                </details>
              )}
            </div>
          )}
        </div>
      )}

      <BottomBar
        left={
          <button type="button" className="btn-link" onClick={onBack}>
            ← 요약으로 돌아가기
          </button>
        }
        right={
          <button type="button" className="btn-outline" onClick={onRestart}>
            새 브리핑 시작
          </button>
        }
      />
    </section>
  );
}

function Player({ src, title, meta, filename, note }: { src: string; title: string; meta: string; filename: string; note: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const [dur, setDur] = useState(0);
  const [rate, setRate] = useState(1);

  const toggle = () => {
    const a = audio.current;
    if (!a) return;
    if (a.paused) void a.play();
    else a.pause();
  };

  return (
    <div className="player">
      <div className="player-head">
        <div>
          <p className="player-title">{title}</p>
          <p className="small player-meta">{meta}</p>
        </div>
        <a className="btn-ghost" href={src} download={filename} data-testid="mp3">
          MP3 받기
        </a>
      </div>
      <audio
        ref={audio}
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setT(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDur(e.currentTarget.duration)}
      />
      <div className="player-controls">
        <button type="button" className="play" onClick={toggle} aria-label={playing ? '일시 정지' : '재생'}>
          {playing ? '❚❚' : '▶'}
        </button>
        <div className="progress">
          <input
            type="range"
            min={0}
            max={dur || 0}
            step={1}
            value={t}
            aria-label="재생 위치"
            onChange={(e) => {
              if (audio.current) audio.current.currentTime = Number(e.target.value);
            }}
          />
          <div className="times small">
            <span>{mmss(t)}</span>
            <span>{mmss(dur)}</span>
          </div>
        </div>
        <button
          type="button"
          className="speed"
          aria-label={`재생 속도 ${rate}배`}
          onClick={() => {
            const r = rate === 1 ? 1.5 : 1;
            setRate(r);
            if (audio.current) audio.current.playbackRate = r;
          }}
        >
          {rate}x
        </button>
      </div>
      <p className="small player-meta">{note}</p>
    </div>
  );
}
