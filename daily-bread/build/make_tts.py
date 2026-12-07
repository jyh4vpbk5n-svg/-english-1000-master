# -*- coding: utf-8 -*-
"""
Daily Bread — 성경 낭독 오디오 생성기 (edge-tts / Azure 신경망 음성)

  python3 build/make_tts.py                 # 내장 본문 전체 생성(세 한국어 목소리 + 영어)
  python3 build/make_tts.py matthew-5       # 특정 본문만
  python3 build/make_tts.py --lang=en       # 영어만
  python3 build/make_tts.py --voice=sunhi,hyunsu --skip-done   # 새 목소리만, 이미 된 장은 건너뜀
  python3 build/verify_tts.py               # 생성된 mp3 ↔ index.json 정합 검사

결과
  audio/tts/<passage>.<lang>.mp3   장별 낭독 파일
  audio/tts/index.json             본문별 파일·길이·절 시작 시각(초)

▶ 2026-12-07 개편: 절마다 따로 합성해 PCM 샘플 단위로 이어 붙인다.
  절 시작 시각 = 그 절 음성이 실제로 시작하는 샘플 위치(초). 문장 경계 이벤트를
  누적 길이로 추정하던 예전 방식은 (1) edge-tts 가 절 앞뒤에 넣는 무음이 반영되지
  않아 0.4초쯤 앞당겨지고 (2) 이벤트 텍스트와 본문 텍스트가 어긋나는 절에서 시작
  시각이 통째로 무너졌다(창세기 1장 4·5절이 같은 값). 이제는 합성한 절 클립을
  직접 잘라 이어 붙이므로 시각이 샘플 단위로 정확하다.
"""
import asyncio
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'audio', 'tts')
TMP = os.path.join(HERE, '.tts_tmp')

SR = 24000                       # 최종 파일 샘플레이트(모노)
BITRATE = '32k'

# 한국어 목소리 세 가지(인준·선희·현수)와 영어 Jenny. 속도·음높이는 낭독용으로 살짝 낮춘다.
# index.json 키가 곧 언어+목소리 이름이다(ko-injun · ko-sunhi · ko-hyunsu · en).
KO_VOICES = {'injun': 'ko-KR-InJoonNeural', 'sunhi': 'ko-KR-SunHiNeural',
             'hyunsu': 'ko-KR-HyunsuMultilingualNeural'}
VOICE = {'ko': 'ko-KR-InJoonNeural', 'ko-injun': 'ko-KR-InJoonNeural', 'en': 'en-US-JennyNeural'}
VOICE.update({'ko-' + k: v for k, v in KO_VOICES.items()})
RATE = {'en': '-4%'}
RATE.update({k: '+0%' for k in VOICE if k.startswith('ko')})
PITCH = {'en': '-2Hz'}
PITCH.update({k: '+0Hz' for k in VOICE if k.startswith('ko')})

LEAD = 0.30        # 파일 맨 앞 무음(디코더 지연 여유)
LEAD_IN_CLIP = 0.04  # 절 클립 앞에 남기는 무음
TAIL = 0.55        # 절 클립 뒤에 남기는 무음(절 사이 쉼)
PREROLL = 0.12     # 화면 절 표시는 음성 시작 0.12초 전에 넘어간다

SENT_END = re.compile(r'[.!?…][\"”’)\]]?$')


def load_passages():
    s = open(os.path.join(ROOT, 'js', 'bible-offline.js'), encoding='utf-8').read()
    return json.loads(s[s.index('{'):s.rindex('}') + 1])


def clean(text):
    t = text.strip()
    t = t.replace('“', '').replace('”', '').replace('"', '')
    t = t.replace('‘', "'").replace('’', "'")
    t = t.replace('—', ',').replace('–', ',')
    t = re.sub(r'\s+', ' ', t)
    return t


def verse_text(row, lang):
    txt = clean(row[1] if lang == 'en' else row[2])
    if txt and not SENT_END.search(txt):
        txt += '.'
    return txt


async def synth(text, lang, out_mp3):
    import edge_tts
    com = edge_tts.Communicate(text, VOICE[lang], rate=RATE[lang], pitch=PITCH[lang])
    with open(out_mp3, 'wb') as f:
        async for ch in com.stream():
            if ch['type'] == 'audio':
                f.write(ch['data'])


def decode(path):
    """mp3 → 24kHz 모노 float32 numpy 배열"""
    import numpy as np
    p = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR),
                        '-f', 'f32le', '-'], capture_output=True, check=True)
    return np.frombuffer(p.stdout, dtype=np.float32).astype(np.float64)


def trim(x, lead=LEAD_IN_CLIP, tail=TAIL, rel=-45.0, hop=0.005):
    """앞뒤 무음을 잘라 [lead 무음 + 발화] 로 만든다. (앞 lead 는 호출부에서 붙인다)"""
    import numpy as np
    h = int(hop * SR)
    n = len(x) // h
    if n == 0:
        return x
    fr = x[:n * h].reshape(n, h)
    db = 20 * np.log10(np.sqrt((fr ** 2).mean(axis=1)) + 1e-9)
    thr = max(db.max() + rel, -60.0)
    sp = np.where(db > thr)[0]
    if len(sp) == 0:
        return np.zeros(0, dtype=np.float64)
    a = max(0, int((sp[0] * hop - lead) * SR))
    b = min(len(x), int((sp[-1] * hop + hop + tail) * SR))
    return x[a:b]


async def build_passage(pid, p, langs, sem):
    import numpy as np
    ent = {}
    os.makedirs(TMP, exist_ok=True)
    for lang in langs:
        verses = p['verses']
        rows = [(r[0], verse_text(r, lang)) for r in verses]
        rows = [(v, t) for v, t in rows if t]
        if not rows:
            continue
        async def job(i, text):
            raw = os.path.join(TMP, '%s.%s.%03d.mp3' % (pid, lang, i))
            async with sem:
                for attempt in range(6):
                    try:
                        await synth(text, lang, raw)
                        if os.path.getsize(raw) > 1000:
                            return i, raw
                    except Exception as e:
                        if attempt == 5:
                            raise
                        await asyncio.sleep(1.2 * (attempt + 1))
            return i, raw
        res = await asyncio.gather(*[job(i, t) for i, (v, t) in enumerate(rows)])
        clips = {}
        for i, raw in res:
            clips[i] = trim(decode(raw))
        buf = [np.zeros(int(LEAD * SR), dtype=np.float64)]
        pos = LEAD
        starts = []
        for i, (v, t) in enumerate(rows):
            c = clips[i]
            starts.append([v, round(max(0.0, pos - PREROLL), 2)])
            buf.append(c)
            pos += len(c) / SR
            buf.append(np.zeros(int(TAIL * SR), dtype=np.float64))
            pos += TAIL
        pcm = np.concatenate(buf)
        raw_pcm = os.path.join(TMP, '%s.%s.pcm' % (pid, lang))
        # float(-1~1) → int16 으로 제대로 스케일한다. 그냥 astype(int16) 은
        # 0.99 를 0 으로 잘라 버려 전부 무음(-91dB)이 된다(2026-12-07 원인).
        pcm16 = np.clip(pcm * 32767.0, -32768, 32767).astype(np.int16)
        pcm16.tofile(raw_pcm)
        name = '%s.%s.mp3' % (pid, lang)
        out_mp3 = os.path.join(OUT, name)
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '1',
                        '-i', raw_pcm, '-b:a', BITRATE, '-write_xing', '1', out_mp3], check=True)
        q = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration',
                            '-of', 'default=nw=1:nk=1', out_mp3], capture_output=True, text=True)
        dur = float(q.stdout.strip() or 0)
        ent[lang] = {'src': name, 'dur': round(dur, 2), 'voice': VOICE[lang], 'v': starts}
        for f in [r for _, r in res]:
            try:
                os.remove(f)
            except OSError:
                pass
        print('  %-18s %s %7.2fs  verses=%d  expected=%.2f  Δ=%+.2f' % (
            pid, lang, dur, len(starts), pos, dur - pos), flush=True)
    return ent


async def main():
    import edge_tts  # noqa: F401
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    all_langs = ['ko-injun', 'ko-sunhi', 'ko-hyunsu', 'en']
    langs = tuple(all_langs)
    skip_done = False
    for a in sys.argv[1:]:
        if a.startswith('--lang='):
            langs = tuple(x for x in a.split('=', 1)[1].split(',') if x in VOICE)
        elif a.startswith('--voice='):
            langs = tuple('ko-' + x for x in a.split('=', 1)[1].split(',') if ('ko-' + x) in VOICE)
        elif a == '--skip-done':
            skip_done = True
    data = load_passages()
    os.makedirs(OUT, exist_ok=True)
    idx_path = os.path.join(OUT, 'index.json')
    index = json.load(open(idx_path, encoding='utf-8')) if os.path.exists(idx_path) else {}
    conc = 6
    for a in sys.argv[1:]:
        if a.startswith('--conc='):
            conc = max(1, int(a.split('=', 1)[1]))
    sem = asyncio.Semaphore(conc)
    ids = args or list(data.keys())
    for pid in ids:
        ent = dict(index.get(pid) or {})
        need = [l for l in langs if not (skip_done and ent.get(l) and
                os.path.exists(os.path.join(OUT, ent[l]['src'])))]
        if not need:
            print('  %-18s 건너뜀 (이미 있음)' % pid, flush=True)
            continue
        made = await build_passage(pid, data[pid], need, sem)
        ent.update(made)
        index[pid] = ent
        json.dump(index, open(idx_path, 'w', encoding='utf-8'),
                  ensure_ascii=False, separators=(',', ':'))
    print('완료')


if __name__ == '__main__':
    asyncio.run(main())
