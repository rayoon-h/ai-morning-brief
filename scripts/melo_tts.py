"""로컬 한국어 TTS (MeloTTS, MIT 라이선스). pipeline/tts.ts의 CommandTts가 부른다.

설치 (한 번):
    pip install git+https://github.com/myshell-ai/MeloTTS.git
    python -m unidic download

사용:
    echo "읽을 글" | python scripts/melo_tts.py --speaker host --out out.wav
    LOCAL_TTS_CMD="python scripts/melo_tts.py --speaker {speaker} --out {out}" npm run build:audio

MeloTTS 한국어 모델은 목소리가 하나뿐이다. 사회자·해설자는 말 빠르기로만 구분한다.
"""
import argparse
import sys

SPEED = {"host": 1.05, "analyst": 0.95}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--speaker", choices=sorted(SPEED), required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--device", default="auto")
    a = ap.parse_args()

    text = sys.stdin.buffer.read().decode("utf-8").strip()
    if not text:
        sys.exit("읽을 글이 없습니다")

    from melo.api import TTS  # 설치가 무거워 필요할 때만 불러온다

    model = TTS(language="KR", device=a.device)
    model.tts_to_file(text, model.hps.data.spk2id["KR"], a.out, speed=SPEED[a.speaker], quiet=True)


if __name__ == "__main__":
    main()
