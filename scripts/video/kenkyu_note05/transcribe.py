# 採用テイク、自演、気良2012の使用候補だけをローカルで文字起こしする。
import argparse
import json
import os
from pathlib import Path
import re
import site
import subprocess
import sys

BASE = Path('D:/気良歌舞伎/youtubeチャンネル用/歌舞伎研究ノート/05_与三郎')
VOICE = BASE / '自声_採用_20261212'
WORK = BASE / '作業'
OUT = BASE / '出力'
FIG = Path('F:/歌舞伎研究ノート_素材/05_与三郎/しがねえ恋_聞き比べ')
DEMO = FIG / '自分の録音/録音'
TAKES = ('A1_01', 'A2_04', 'A3_02', 'B1_11', 'B2_03', 'C_02')
STAGE = Path('D:/気良歌舞伎/ビデオ/切られ与三.mp4')
STAGE_WINDOWS = ((1851, 1890), (1959, 1986))
SEED = Path('C:/Users/NAO/Documents/Codex/2026-11-03/sns/outputs/動画用録音アプリ/app/seed-note5-v1.json')


def voice_files():
    files = sorted(VOICE.glob('*.wav'))
    numbers = [int(p.name[:2]) for p in files]
    if numbers != list(range(1, 44)):
        raise ValueError(f'採用テイクの番号が揃っていません {numbers}')
    return list(zip(numbers, files))


def cached_model(model_size):
    dll_handles = []
    if os.name == 'nt':
        for root in (*site.getsitepackages(), site.getusersitepackages()):
            for directory in Path(root).glob('nvidia/*/bin'):
                dll_handles.append(os.add_dll_directory(str(directory)))
    from faster_whisper import WhisperModel
    model = WhisperModel(model_size, device='cuda', compute_type='float16', local_files_only=True)
    return model, dll_handles


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    parser = argparse.ArgumentParser()
    parser.add_argument('--model', default='large-v3')
    args = parser.parse_args()
    WORK.mkdir(parents=True, exist_ok=True)
    output = WORK / 'asr.json'
    records = json.loads(output.read_text(encoding='utf-8')) if output.exists() else {}
    sources = [(take, DEMO / f'{take}.wav', None) for take in TAKES]
    sources += [(f'舞台_{a}', STAGE, (a, b)) for a, b in STAGE_WINDOWS]
    sources += [(f'{n:02}', path, None) for n, path in voice_files()]
    if all(key in records for key, _, _ in sources):
        return
    model, dll_handles = cached_model(args.model)
    for key, src, window in sources:
        if key in records:
            continue
        path = src
        if window:
            a, b = window
            path = WORK / f'{key}_ASR.wav'
            subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-y', '-ss', str(a),
                            '-i', str(src), '-t', str(b-a), '-vn', '-ac', '1', '-ar',
                            '16000', str(path)], check=True)
        segments, info = model.transcribe(str(path), language='ja', beam_size=5,
                                          word_timestamps=True, condition_on_previous_text=False,
                                          vad_filter=True)
        offset = window[0] if window else 0
        rows = []
        for seg in segments:
            words = [dict(start=w.start+offset, end=w.end+offset, word=w.word) for w in seg.words or []]
            rows.append(dict(start=seg.start+offset, end=seg.end+offset, text=seg.text, words=words))
        # 終端の定型文は実音と照合後、字幕側で採否を決める。
        records[key] = dict(name=src.name, duration=info.duration, segments=rows)
        tmp = output.with_suffix('.tmp')
        tmp.write_text(json.dumps(records, ensure_ascii=False, indent=1), encoding='utf-8')
        tmp.replace(output)
        if window:
            path.unlink()
        print(key, round(info.duration, 1), re.sub(r'\s+', '', ''.join(s['text'] for s in rows)), flush=True)


if __name__ == '__main__':
    main()

