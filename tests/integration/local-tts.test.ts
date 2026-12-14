// 로컬 TTS (명령어로 부르는 음성 합성 모델) 와 엔진 순서
import { describe, expect, it } from 'vitest';
import { CommandTts, synthesizeScript, ttsEngines } from '../../pipeline/tts';

const CMD = 'node tests/fixtures/fake-tts.mjs --speaker {speaker} --out {out}';

describe('로컬 TTS', () => {
  it('글을 표준 입력으로 주고 화자·출력 경로를 채운다 (셸을 거치지 않음)', async () => {
    const clip = await new CommandTts(CMD).synthesize('안녕하세요; rm -rf / "따옴표" $HOME', 'analyst');
    expect(clip.format).toBe('wav');
    expect(clip.data.toString('utf8')).toBe('RIFF:analyst:안녕하세요; rm -rf / "따옴표" $HOME');
  });

  it('명령이 실패하면 예외로 알리고, 다음 엔진으로 넘어간다 (FR-39)', async () => {
    await expect(new CommandTts(CMD).synthesize('실패', 'host')).rejects.toThrow(/종료 코드 3/);
    const ok = { name: 'next', synthesize: async () => ({ format: 'mp3' as const, data: Buffer.from('x') }) };
    const r = await synthesizeScript([{ speaker: 'host', text: '실패' }], [new CommandTts(CMD), ok]);
    expect(r.engine).toBe('next');
    expect(r.errors[0]).toMatch(/^local-tts:/);
  });

  it('엔진 순서: 기본은 edge → local → gemini, 설정 없는 엔진은 뺀다', () => {
    expect(ttsEngines({}).map((e) => e.name)).toEqual(['edge-tts']);
    expect(ttsEngines({ LOCAL_TTS_CMD: CMD, GEMINI_API_KEY: 'k' }).map((e) => e.name)).toEqual(['edge-tts', 'local-tts', 'gemini-tts']);
    expect(ttsEngines({ LOCAL_TTS_CMD: CMD, TTS_ENGINES: 'local,edge' }).map((e) => e.name)).toEqual(['local-tts', 'edge-tts']);
  });
});
