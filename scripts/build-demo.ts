// 데모 데이터 만들기: 고정 스냅샷 + 녹화 LLM 응답 → data/<날짜>/ → public/data/demo/<기간>.json
// 미리 만든 팟캐스트(public/data/demo/audio/<기간>.json)가 있으면 함께 붙인다.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadFixture, runPipeline } from '../pipeline/run';
import { RecordedLlm } from '../pipeline/llm';
import { PERIODS } from '../src/core/types';

const FIX = 'data/fixtures/demo';
const PUB = 'public/data/demo';

async function main() {
  const fx = loadFixture(FIX);
  const llm = new RecordedLlm(join(FIX, 'recorded/extract.json'), join(FIX, 'recorded/write.json'));
  // 생성 시각을 고정해 같은 입력이면 같은 파일이 나오게 한다
  const out = await runPipeline({ ...fx, llm, outDir: 'data', mode: 'demo', now: fx.config.collectedAt, log: console.log });
  mkdirSync(PUB, { recursive: true });
  for (const p of PERIODS) {
    const ds = out.datasets[p];
    const audioMeta = join(PUB, 'audio', `${p}.json`);
    if (existsSync(audioMeta)) ds.podcast = JSON.parse(readFileSync(audioMeta, 'utf8'));
    writeFileSync(join(PUB, `${p}.json`), JSON.stringify(ds) + '\n');
  }
  copyFileSync(join(FIX, 'config.json'), join(PUB, 'meta.json'));
  console.log(`데모 데이터 → ${PUB}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
