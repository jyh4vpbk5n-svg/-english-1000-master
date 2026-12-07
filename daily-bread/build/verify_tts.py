# -*- coding: utf-8 -*-
"""
낭독 오디오 ↔ index.json 정합 검사

  python3 build/verify_tts.py            # 40장 전부
  python3 build/verify_tts.py genesis-1  # 특정 본문만

각 절의 기록된 시작 시각(start)이 실제 음성 시작(무음이 끝나는 지점)보다
조금 앞(PREROLL)인지, 순서가 뒤집히지 않았는지 확인한다. 어긋난 절이 있으면
make_tts.py 로 그 본문을 다시 만들어야 한다.
"""
import json
import os
import subprocess
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SR = 16000
PREROLL = 0.12          # make_tts.py 의 PREROLL 과 같아야 한다
SIL_DB = 45.0           # 최대 음량 대비 무음 기준(dB)


def load(path):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR),
                        '-f', 'f32le', '-'], capture_output=True, check=True)
    return np.frombuffer(p.stdout, dtype=np.float32).astype(np.float64)


def frame_db(x, hop=0.01):
    h = int(hop * SR)
    n = len(x) // h
    rms = np.sqrt((x[:n * h].reshape(n, h) ** 2).mean(axis=1))
    return 20 * np.log10(rms + 1e-9), hop


def check(idx, pid, lang):
    e = idx[pid][lang]
    x = load(os.path.join(ROOT, 'audio', 'tts', e['src']))
    dur = len(x) / SR
    db, hop = frame_db(x)
    thr = db.max() - SIL_DB
    bad, deltas, prev = [], [], -1
    for v, st in e['v']:
        if st < prev:
            bad.append(('순서', v, st, prev))
        prev = st
        if st >= dur:
            bad.append(('범위', v, st, round(dur, 2)))
        j = max(0, int(st / hop) - 5)
        while j < len(db) and db[j] <= thr:
            j += 1
        onset = j * hop
        d = onset - st
        deltas.append(d)
        if not (-0.30 <= d <= 0.20):
            bad.append(('시작', v, st, round(onset, 2)))
    ok = not bad
    print('%-18s %-2s dur=%7.2f  절=%2d  Δ(발화-기록) %.2f~%.2f  %s %s' % (
        pid, lang, dur, len(e['v']), min(deltas), max(deltas),
        'OK' if ok else 'FAIL', bad[:5] if bad else ''))
    return len(bad)


def main():
    idx = json.load(open(os.path.join(ROOT, 'audio', 'tts', 'index.json'), encoding='utf-8'))
    ids = [a for a in sys.argv[1:] if not a.startswith('--')] or list(idx)
    total = 0
    for pid in ids:
        for lang in ('ko', 'en'):
            if lang in idx.get(pid, {}):
                total += check(idx, pid, lang)
    print('어긋난 절: %d' % total)
    return 1 if total else 0


if __name__ == '__main__':
    sys.exit(main())
