// 데모용 팟캐스트 미리 만들기: 기간마다 상위 이슈(최대 3건)로 대본을 쓰고 edge-tts로 합성한다.
// 네트워크(edge-tts)가 필요하다. 실패하면 Gemini TTS(GEMINI_API_KEY 필요)로 전환한다.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { podcastScript, podcastTitle } from '../src/core/briefing';
import type { BriefingDataset, PrebuiltPodcast } from '../src/core/dataset';
import { maxPodcastMinutes } from '../src/core/podcast';
import { PERIODS } from '../src/core/types';
import { EdgeTts, estimateMp3Seconds, GeminiTts, joinClips, synthesizeScript, type TtsEngine } from '../pipeline/tts';

const PUB = 'public/data/demo';

async function main() {
  const engines: TtsEngine[] = [new EdgeTts()];
  if (process.env.GEMINI_API_KEY) engines.push(new GeminiTts(process.env.GEMINI_API_KEY));
  mkdirSync(join(PUB, 'audio'), { recursive: true });
  for (const p of PERIODS) {
    const ds: BriefingDataset = JSON.parse(readFileSync(join(PUB, `${p}.json`), 'utf8'));
    const ids = ds.issues.slice(0, 3).map((i) => i.id);
    if (!ids.length) continue;
    const minutes = maxPodcastMinutes(ids.length);
    const { kept, removed } = podcastScript(ds, ids, minutes);
    if (removed.length) console.log(`${p}: 대본 턴 ${removed.length}개 제거 (요약에 없는 숫자)`);
    const r = await synthesizeScript(kept, engines);
    if (!r.ok) {
      console.error(`${p}: 팟캐스트를 만들지 못했어요 — ${r.errors.join(' / ')}`);
      continue;
    }
    const mp3 = joinClips(r.clips);
    writeFileSync(join(PUB, 'audio', `${p}.mp3`), mp3);
    const meta: PrebuiltPodcast = {
      issueIds: ids,
      minutes,
      audioPath: `data/demo/audio/${p}.mp3`,
      durationSec: estimateMp3Seconds(mp3.length),
      title: podcastTitle(ds, ids),
    };
    writeFileSync(join(PUB, 'audio', `${p}.json`), JSON.stringify(meta, null, 2) + '\n');
    ds.podcast = meta;
    writeFileSync(join(PUB, `${p}.json`), JSON.stringify(ds) + '\n');
    console.log(`${p}: ${r.engine}, ${meta.durationSec}초, ${(mp3.length / 1024).toFixed(0)}KB`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
