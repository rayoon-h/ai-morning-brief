// FR-39 음성 합성과 대체: edge-tts(기본) → 로컬 TTS(설정 시) → Gemini TTS(대체). 턴별 합성 후 하나로 잇는다.
import { execFile, execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { ScriptTurn, Speaker } from '../src/core/podcast';
import { toSpokenKorean } from '../src/core/podcast';

const run = promisify(execFile);

export interface AudioClip {
  format: 'mp3' | 'wav';
  data: Buffer;
}

export interface TtsEngine {
  readonly name: string;
  synthesize(text: string, speaker: Speaker): Promise<AudioClip>;
}

export const EDGE_VOICES: Record<Speaker, string> = { host: 'ko-KR-SunHiNeural', analyst: 'ko-KR-InJoonNeural' };

/** edge-tts (비공식 엔드포인트). 파이썬 패키지 edge-tts가 필요하다. */
export class EdgeTts implements TtsEngine {
  readonly name = 'edge-tts';
  constructor(private python = process.env.PYTHON ?? 'python') {}
  async synthesize(text: string, speaker: Speaker): Promise<AudioClip> {
    const dir = mkdtempSync(join(tmpdir(), 'edge-'));
    try {
      const out = join(dir, 'out.mp3');
      await run(this.python, ['-m', 'edge_tts', '--voice', EDGE_VOICES[speaker], '--text', text, '--write-media', out], {
        timeout: 60_000,
      });
      const data = readFileSync(out);
      if (!data.length) throw new Error('빈 음성');
      return { format: 'mp3', data };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
}

/** Gemini TTS (대체). 24kHz 16비트 PCM을 WAV로 감싼다. */
export class GeminiTts implements TtsEngine {
  readonly name = 'gemini-tts';
  constructor(
    private apiKey: string,
    private model = process.env.GEMINI_TTS_MODEL ?? 'gemini-2.5-flash-preview-tts',
    private fetchImpl: typeof fetch = fetch,
  ) {}
  async synthesize(text: string, speaker: Speaker): Promise<AudioClip> {
    const voice = speaker === 'host' ? 'Kore' : 'Charon';
    const res = await this.fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': this.apiKey },
      body: JSON.stringify({
        contents: [{ parts: [{ text }] }],
        generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } },
      }),
    });
    if (!res.ok) throw new Error(`Gemini TTS ${res.status}`);
    const json = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { data?: string } }> } }> };
    const b64 = json.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!b64) throw new Error('Gemini TTS 응답에 음성이 없음');
    return { format: 'wav', data: pcmToWav(Buffer.from(b64, 'base64'), 24000) };
  }
}

/**
 * 로컬 TTS: 내 컴퓨터의 음성 합성 모델을 명령어로 부른다 (API 키·네트워크·비용 없음).
 * 명령 틀의 {speaker}(host/analyst)와 {out}(출력 WAV 경로)을 채우고, 읽을 글은 표준 입력(UTF-8)으로 준다.
 * 셸을 거치지 않으므로 글 내용이 명령으로 해석되지 않는다.
 * 예: LOCAL_TTS_CMD="python scripts/melo_tts.py --speaker {speaker} --out {out}"
 */
export class CommandTts implements TtsEngine {
  readonly name = 'local-tts';
  constructor(
    private template: string,
    private timeoutMs = 300_000,
  ) {}

  async synthesize(text: string, speaker: Speaker): Promise<AudioClip> {
    const dir = mkdtempSync(join(tmpdir(), 'local-tts-'));
    try {
      const out = join(dir, 'out.wav');
      const [cmd, ...args] = this.template
        .trim()
        .split(/\s+/)
        .map((t) => t.replace('{speaker}', speaker).replace('{out}', out));
      await new Promise<void>((resolve, reject) => {
        const child = spawn(cmd, args, { stdio: ['pipe', 'ignore', 'pipe'], timeout: this.timeoutMs });
        let err = '';
        child.stderr.on('data', (d) => (err += d));
        child.on('error', reject);
        child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`종료 코드 ${code}: ${err.slice(-200)}`))));
        child.stdin.end(text, 'utf8');
      });
      const data = readFileSync(out);
      if (!data.length) throw new Error('빈 음성');
      return { format: 'wav', data };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
}

/**
 * 쓸 엔진을 순서대로 고른다. TTS_ENGINES(쉼표 구분, 기본 "edge,local,gemini")에서
 * 설정이 없는 엔진(LOCAL_TTS_CMD·GEMINI_API_KEY 없음)은 뺀다. 무료 엔진만: edge-tts·로컬은 비용이 없고 Gemini TTS는 무료 등급.
 */
export function ttsEngines(env: Record<string, string | undefined>): TtsEngine[] {
  const order = (env.TTS_ENGINES || 'edge,local,gemini').split(',').map((x) => x.trim());
  const out: TtsEngine[] = [];
  for (const k of order) {
    if (k === 'edge') out.push(new EdgeTts(env.PYTHON ?? 'python'));
    else if (k === 'local' && env.LOCAL_TTS_CMD) out.push(new CommandTts(env.LOCAL_TTS_CMD));
    else if (k === 'gemini' && env.GEMINI_API_KEY) out.push(new GeminiTts(env.GEMINI_API_KEY));
  }
  return out;
}

export function pcmToWav(pcm: Buffer, sampleRate: number, channels = 1, bits = 16): Buffer {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(channels, 22);
  h.writeUInt32LE(sampleRate, 24);
  h.writeUInt32LE((sampleRate * channels * bits) / 8, 28);
  h.writeUInt16LE((channels * bits) / 8, 32);
  h.writeUInt16LE(bits, 34);
  h.write('data', 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

export interface SynthesisResult {
  ok: boolean;
  engine: string | null;
  clips: AudioClip[];
  errors: string[];
}

/** 대본 전체를 한 엔진으로 합성한다. 한 턴이라도 실패하면 다음 엔진으로 처음부터 다시 한다 (목소리를 섞지 않는다). */
export async function synthesizeScript(turns: ScriptTurn[], engines: TtsEngine[]): Promise<SynthesisResult> {
  const errors: string[] = [];
  for (const engine of engines) {
    try {
      const clips: AudioClip[] = [];
      for (const t of turns) clips.push(await engine.synthesize(toSpokenKorean(t.text), t.speaker));
      return { ok: true, engine: engine.name, clips, errors };
    } catch (e) {
      errors.push(`${engine.name}: ${(e as Error).message}`);
    }
  }
  return { ok: false, engine: null, clips: [], errors };
}

export function hasFfmpeg(): boolean {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/**
 * 조각을 MP3 한 편으로 잇는다. ffmpeg가 있으면 다시 인코딩하고,
 * 없으면 같은 형식의 MP3 프레임을 그대로 이어 붙인다 (edge-tts 조각끼리는 형식이 같다).
 */
export function joinClips(clips: AudioClip[]): Buffer {
  if (hasFfmpeg()) {
    const dir = mkdtempSync(join(tmpdir(), 'join-'));
    try {
      const list = clips.map((c, i) => {
        const p = join(dir, `${String(i).padStart(4, '0')}.${c.format}`);
        writeFileSync(p, c.data);
        return `file '${p.replace(/\\/g, '/')}'`;
      });
      writeFileSync(join(dir, 'list.txt'), list.join('\n'));
      const out = join(dir, 'out.mp3');
      execFileSync('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', join(dir, 'list.txt'), '-ac', '1', '-ar', '24000', '-b:a', '48k', out], { stdio: 'ignore' });
      return readFileSync(out);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  if (clips.some((c) => c.format !== 'mp3')) throw new Error('WAV 조각을 MP3로 잇으려면 ffmpeg가 필요해요');
  return Buffer.concat(clips.map((c) => stripId3(c.data)));
}

function stripId3(b: Buffer): Buffer {
  if (b.length > 10 && b.toString('latin1', 0, 3) === 'ID3') {
    const size = ((b[6] & 0x7f) << 21) | ((b[7] & 0x7f) << 14) | ((b[8] & 0x7f) << 7) | (b[9] & 0x7f);
    return b.subarray(10 + size);
  }
  return b;
}

/** 고정 비트레이트 MP3 길이(초) 추정. edge-tts 기본은 48kbps. */
export function estimateMp3Seconds(bytes: number, kbps = 48): number {
  return Math.round((bytes * 8) / (kbps * 1000));
}
