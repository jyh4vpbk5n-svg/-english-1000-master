# -*- coding: utf-8 -*-
"""
Daily Bread — 성경 낭독 오디오 생성기 (edge-tts / Azure 신경망 음성)

  python3 build/make_tts.py            # 내장 본문 전체 생성
  python3 build/make_tts.py matthew-5  # 특정 본문만
  python3 build/make_tts.py --force --lang ko   # 한국어 낭독만 다시 만들기

결과
  audio/tts/<passage>.<lang>.mp3   장별 낭독 파일 (ko: InJoonNeural, en: JennyNeural)
  audio/tts/index.json             본문별 파일·길이·절 시작 시각(초)

절 시작 시각은 edge-tts 가 돌려주는 문장 경계(SentenceBoundary) 이벤트로 계산한다.
본문 절마다 마침표를 붙여 문장으로 끊고, 각 문장의 시작 시각을 절에 매핑한다.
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

# 한국어는 차분한 남성 성우(InJoon)로 기본 속도·음높이 그대로 읽는다.
# SunHi 는 음이 높고 평탄해 낭독이 다소 부자연스러웠다(2026-12-07 노사라 님 피드백).
VOICE = {'ko': 'ko-KR-InJoonNeural', 'en': 'en-US-JennyNeural'}
RATE = {'ko': '+0%', 'en': '-4%'}
PITCH = {'ko': '+0Hz', 'en': '-2Hz'}
BITRATE = '32k'          # 모노 32kbps — 음성에 충분하고 파일이 가볍다

SENT_END = re.compile(r'[.!?…]["”’)\]]?$')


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


def compact(s):
    return re.sub(r'[\s\W_]+', '', s, flags=re.UNICODE)


def build_text(verses, lang):
    """절마다 문장으로 끊은 낭독용 텍스트 + 절별 compact 길이"""
    parts, lens = [], []
    for row in verses:
        txt = clean(row[1] if lang == 'en' else row[2])
        if not txt:
            lens.append(0)
            continue
        if not SENT_END.search(txt):
            txt += '.'
        parts.append(txt)
        lens.append(len(compact(txt)))
    return ' '.join(parts), lens


async def synth(text, lang, out_mp3):
    import edge_tts
    com = edge_tts.Communicate(text, VOICE[lang], rate=RATE[lang], pitch=PITCH[lang])
    tmp = out_mp3 + '.raw.mp3'
    events = []
    with open(tmp, 'wb') as f:
        async for ch in com.stream():
            if ch['type'] == 'audio':
                f.write(ch['data'])
            elif ch['type'] in ('SentenceBoundary', 'WordBoundary'):
                events.append(ch)
    return tmp, events


def to_mp3(raw, out_mp3):
    cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-i', raw,
           '-ac', '1', '-ar', '24000', '-b:a', BITRATE,
           '-write_xing', '0', out_mp3]
    subprocess.run(cmd, check=True)
    # 길이 측정
    p = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration',
                        '-of', 'default=nw=1:nk=1', out_mp3],
                       capture_output=True, text=True)
    return float(p.stdout.strip() or 0)


def verse_starts(verses, lens, events, duration):
    """문장 경계 이벤트 → 절 시작 시각(초)"""
    total = sum(lens)
    starts, pos, ei = {}, 0, 0
    ranges, acc = [], 0
    for L in lens:
        ranges.append((acc, acc + L))
        acc += L
    seen_ratio_max = 0.0
    for i, ev in enumerate(events):
        t = compact(ev['text'])
        if not t:
            continue
        start = ev['offset'] / 1e7
        # 이 이벤트가 시작하는 compact 위치
        for vi, (a, b) in enumerate(ranges):
            if b <= a:
                continue
            if a <= pos < b and vi not in starts:
                starts[vi] = round(start, 2)
        pos += len(t)
    # 이벤트가 할당되지 않은 절은 근접한 앞 절 시작값으로 보정
    last = 0.0
    out = []
    for i, row in enumerate(verses):
        if lens[i] == 0:
            continue
        s = starts.get(i)
        if s is None:
            s = last
        last = max(last, s)
        out.append([row[0], round(min(max(s, 0.0), max(duration - 0.3, 0.0)), 2)])
    if out:
        out[0][1] = 0.0
    return out


async def main(only=None):
    os.makedirs(OUT, exist_ok=True)
    data = load_passages()
    index_path = os.path.join(OUT, 'index.json')
    index = {}
    if os.path.exists(index_path):
        index = json.load(open(index_path, encoding='utf-8'))

    langs = ('ko', 'en')
    for a in sys.argv[1:]:
        if a.startswith('--lang='):
            langs = tuple(x for x in a.split('=', 1)[1].split(',') if x in ('ko', 'en')) or langs

    ids = only if only else list(data.keys())
    for pid in ids:
        p = data[pid]
        ent = index.get(pid, {})
        for lang in langs:
            if ent.get(lang) and os.path.exists(os.path.join(OUT, ent[lang]['src'])) and '--force' not in sys.argv:
                continue
            verses = p['verses']
            if not any((r[1] if lang == 'en' else r[2]) for r in verses):
                continue
            text, lens = build_text(verses, lang)
            name = '%s.%s.mp3' % (pid, lang)
            out_mp3 = os.path.join(OUT, name)
            raw, events = await synth(text, lang, out_mp3)
            dur = to_mp3(raw, out_mp3)
            os.remove(raw)
            vs = verse_starts(verses, lens, events, dur)
            ent[lang] = {
                'src': name,
                'dur': round(dur, 2),
                'voice': VOICE[lang],
                'v': vs,
            }
            print('  %-14s %s  %5.0fs  %5.1fKB  events=%d  verses=%d/%d'
                  % (pid, lang, dur, os.path.getsize(out_mp3) / 1024.0, len(events),
                     len(vs), len([1 for r in verses if (r[1] if lang == 'en' else r[2])])))
        index[pid] = ent
        json.dump(index, open(index_path, 'w', encoding='utf-8'),
                  ensure_ascii=False, separators=(',', ':'))
    total = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT) if f.endswith('.mp3'))
    print('완료 · mp3 %d개 · %.1fMB' % (
        len([f for f in os.listdir(OUT) if f.endswith('.mp3')]), total / 1048576.0))


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    asyncio.run(main(args or None))
