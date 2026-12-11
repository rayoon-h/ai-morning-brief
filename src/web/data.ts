// 데모 데이터 불러오기. 데모 모드는 LLM·TTS를 네트워크로 부르지 않는다 (FR-42): 같은 사이트의 JSON만 읽는다.
import { useEffect, useState } from 'react';
import type { BriefingDataset } from '../core/dataset';
import type { PeriodKey } from '../core/types';

const cache = new Map<PeriodKey, Promise<BriefingDataset>>();

export function dataUrl(path: string): string {
  return new URL(path, document.baseURI).toString();
}

export function loadDataset(period: PeriodKey): Promise<BriefingDataset> {
  if (!cache.has(period)) {
    cache.set(
      period,
      fetch(dataUrl(`data/demo/${period}.json`)).then((r) => {
        if (!r.ok) throw new Error(`데이터를 불러오지 못했어요 (${r.status})`);
        return r.json() as Promise<BriefingDataset>;
      }),
    );
  }
  return cache.get(period)!;
}

export type Load<T> = { status: 'loading' } | { status: 'ready'; data: T } | { status: 'error'; message: string };

export function useDataset(period: PeriodKey): Load<BriefingDataset> {
  const [state, setState] = useState<{ period: PeriodKey; load: Load<BriefingDataset> }>({ period, load: { status: 'loading' } });
  useEffect(() => {
    let alive = true;
    loadDataset(period).then(
      (data) => alive && setState({ period, load: { status: 'ready', data } }),
      (e: Error) => alive && setState({ period, load: { status: 'error', message: e.message } }),
    );
    return () => {
      alive = false;
    };
  }, [period]);
  return state.period === period ? state.load : { status: 'loading' };
}
