import { describe, expect, it } from 'vitest';
import { chatText, MAX_SELECTION, podcastScript, reportText, summaryItems, toggleSelection } from '../../src/core/briefing';
import { checkScript, lengthOptions, maxPodcastMinutes, readSinoKorean, toSpokenKorean } from '../../src/core/podcast';
import { demoDataset } from '../helpers';

describe('FR-31 이슈 선택 (1~8건)', () => {
  it('8건을 고른 뒤 9번째를 눌러도 건수가 8이다', () => {
    let sel: string[] = [];
    for (let i = 1; i <= MAX_SELECTION; i++) sel = toggleSelection(sel, `i${i}`).selected;
    expect(sel).toHaveLength(8);
    const r = toggleSelection(sel, 'i9');
    expect(r.selected).toHaveLength(8);
    expect(r.limitHit).toBe(true);
    expect(toggleSelection(sel, 'i3').selected).toHaveLength(7); // 푸는 것은 언제나 된다
  });
});

describe('FR-33 문자형 요약 두 형식', () => {
  const ds = demoDataset('week');
  const ids = ds.issues.slice(0, 3).map((i) => i.id);
  it('이슈 3건이면 두 형식 모두 3개 항목을 가지고, 보고용에는 링크가 3개 있다', () => {
    const report = reportText(ds, ids);
    const chat = chatText(ds, ids, 'https://brief.example/?archive=2026-12-08');
    expect(report.match(/^\d+\. /gm)).toHaveLength(3);
    expect(chat.match(/^\d+\. /gm)).toHaveLength(3);
    expect(report.match(/https?:\/\/\S+/g)).toHaveLength(3);
    expect(chat).toContain('https://brief.example/?archive=2026-12-08');
    expect(report.startsWith('[AI 브리프 12/2~12/8] 핵심 3건')).toBe(true);
  });
  it('두 형식 모두 검증된 문장으로만 만든다', () => {
    const failed = new Set(ds.sentenceVerdicts.filter((v) => !v.passed).map((v) => v.sentenceId));
    const failedTexts = ds.sentences.filter((s) => failed.has(s.id)).map((s) => s.text);
    const all = reportText(ds, ds.issues.map((i) => i.id)) + chatText(ds, ds.issues.map((i) => i.id), 'x');
    for (const t of failedTexts) expect(all).not.toContain(t);
    for (const it of summaryItems(ds, ids)) expect(it.implication).not.toBeNull();
  });
});

describe('FR-37 팟캐스트 길이 제한', () => {
  it('3건이면 15분·30분이 잠기고, 5건이면 15분이 열린다', () => {
    const three = Object.fromEntries(lengthOptions(3).map((o) => [o.minutes, o.enabled]));
    expect(three).toEqual({ 5: true, 10: true, 15: false, 30: false });
    expect(lengthOptions(5).find((o) => o.minutes === 15)!.enabled).toBe(true);
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8].map(maxPodcastMinutes)).toEqual([0, 5, 5, 10, 10, 15, 15, 30, 30]);
  });
});

describe('FR-38 대본 생성', () => {
  const ds = demoDataset('week');
  const ids = ds.issues.slice(0, 3).map((i) => i.id);
  it('요약에 없는 숫자를 넣은 대본 턴은 제거되고, 화자가 두 명뿐이다', () => {
    const { kept } = podcastScript(ds, ids, 10);
    expect(new Set(kept.map((t) => t.speaker))).toEqual(new Set(['host', 'analyst']));
    const planted = [...kept, { speaker: 'analyst' as const, text: '참여 기업은 9곳으로 늘어날 예정이에요.' }];
    const r = checkScript(planted, kept.map((t) => t.text));
    expect(r.removed.map((t) => t.text)).toEqual(['참여 기업은 9곳으로 늘어날 예정이에요.']);
    // 화자가 셋이면 그 턴도 빠진다
    const intruder = checkScript([{ speaker: 'guest' as never, text: '안녕하세요' }], []);
    expect(intruder.kept).toEqual([]);
  });
  it('목표 글자 수(분 × 300자)를 크게 넘지 않는다', () => {
    const { kept } = podcastScript(ds, ds.issues.slice(0, 2).map((i) => i.id), 5);
    expect(kept.reduce((s, t) => s + t.text.length, 0)).toBeLessThanOrEqual(5 * 300 * 1.1);
  });
  it('숫자는 읽기 사전으로 한국어 발음으로 바꾼다', () => {
    expect(readSinoKorean(2027)).toBe('이천이십칠');
    expect(readSinoKorean(10000)).toBe('만');
    expect(readSinoKorean(1200)).toBe('천이백');
    expect(toSpokenKorean('2027년 상반기')).toBe('이천이십칠년 상반기');
    expect(toSpokenKorean('28%가')).toBe('이십팔 퍼센트가');
    expect(toSpokenKorean('20억 달러')).toBe('이십억 달러');
    expect(toSpokenKorean('1,200명')).toBe('천이백명');
  });
});
