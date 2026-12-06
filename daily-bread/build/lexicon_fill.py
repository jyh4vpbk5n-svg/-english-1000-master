#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Daily Bread lexicon.js 빈칸 채우기.
- bible-offline.js 40개 장의 모든 영어 단어를 뽑아
  lib/dict.js(BASIC_DICT/BASIC_DICT_LEMMA) + js/lexicon.js 로 조회하고
  빠진 단어를 Open English-Korean Dictionary(CC BY-SA 4.0) + 인명/지명 표에서 채운다.
실행: python3 build/lexicon_fill.py  (daily-bread 폴더 기준)
"""
import json, re, sys, os

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EKDICT = os.environ.get('EK_DICT', '/workspace/downloads/dict/ek.json')

POS = {'noun': '명', 'verb': '동', 'adjective': '형', 'adverb': '부', 'preposition': '전',
       'pronoun': '대', 'conjunction': '접', 'determiner': '관', 'interjection': '감',
       'numeral': '수', 'other': '어', 'article': '관'}

NAMES = {
    # 인명
    'abba': '아빠, 아버지 (기도할 때 부르는 아람어 호칭)',
    'abraham': '아브라함 (믿음의 조상)',
    'abram': '아브람 (아브라함의 옛 이름)',
    'ahab': '아합 (북이스라엘 왕)',
    'alphaeus': '알패오 (마태와 맹인 바디매오의 아버지)',
    'anna': '안나 (성전에서 기다리던 과부 선지자)',
    'barak': '바락 (드보라와 함께 싸운 사사)',
    'barsabbas': '바사바 (요셉·유다의 별명)',
    'bethuel': '브두엘 (리브가의 아버지)',
    'buz': '부스 (나홀의 아들)',
    'cephas': '게바 (베드로의 아람어 이름, 반석)',
    'clement': '글레멘스 (빌립보의 동역자)',
    'david': '다윗 (이스라엘의 왕)',
    'elasah': '엘라사 (베냐민 지파 사람)',
    'enoch': '에녹 (하나님과 동행한 사람)',
    'epaphroditus': '에바브로디도 (빌립보에서 바울에게 보낸 사람)',
    'esau': '에서 (야곱의 쌍둥이 형)',
    'euodia': '유오디아 (빌립보 교회의 여성)',
    'gaham': '가함 (나홀의 아들)',
    'gemariah': '그마랴 (여호야김 시대 서기관의 아들)',
    'gideon': '기드온 (미디안을 이긴 사사)',
    'hazo': '하소 (나홀의 아들)',
    'hilkiah': '힐기야 (요시야 때 대제사장)',
    'jeconiah': '여고냐 (유다 왕)',
    'jehoiada': '여호야다 (제사장)',
    'jephthah': '입다 (사사)',
    'jethro': '이드로 (모세의 장인)',
    'jidlaph': '이들랍 (나홀의 아들)',
    'john': '요한 (세례 요한·사도 요한)',
    'joseph': '요셉 (야곱의 아들·마리아의 남편)',
    'judas': '유다 (가룟 유다, 예수님의 형제 유다)',
    'justus': '유스도 (바사바의 별명)',
    'kemuel': '그무엘 (아브라함의 조카)',
    'kolaiah': '골라야 (거짓 선지자 아합의 아버지)',
    'maacah': '마아가 (다윗의 아내)',
    'maaseiah': '마아세야 (여러 인물의 이름)',
    'mary': '마리아 (예수님의 어머니·막달라 마리아)',
    'milcah': '밀가 (나홀의 아내)',
    'nahor': '나홀 (아브라함의 형제)',
    'nebuchadnezzar': '느부갓네살 (바벨론 왕)',
    'nicodemus': '니고데모 (밤에 예수님을 찾아온 바리새인)',
    'phanuel': '바누엘 (안나의 아버지)',
    'pildash': '빌다스 (나홀의 아들)',
    'quirinius': '구레뇨 (수리아 총독)',
    'raca': '라가 (경멸의 욕설, 바보)',
    'rahab': '라합 (여리고의 여인)',
    'reumah': '르우마 (나홀의 첩)',
    'sarai': '사래 (사라의 옛 이름)',
    'shaphan': '사반 (요시야 때 서기관)',
    'shemaiah': '스마야 (여러 인물의 이름)',
    'simon': '시몬 (베드로·가룟인 시몬·바리새인 시몬)',
    'syntyche': '순두게 (빌립보 교회의 여성)',
    'theophilus': '데오빌로 (누가복음의 수신자)',
    'timothy': '디모데 (바울의 동역자)',
    # 지명
    'aenon': '애논 (살렘 근처 물이 많은 곳)',
    'akeldama': '아겔다마 (피밭)',
    'anathoth': '아나돗 (베냐민 지파의 성읍, 예레미야의 고향)',
    'aram': '아람 (시리아 지방)',
    'bethsaida': '벳새다 (갈릴리 호수 북쪽 어촌)',
    'bithynia': '비두니아 (소아시아 북부 지방)',
    'canaanites': '가나안 사람들',
    'cappadocia': '갑바도기아 (소아시아 동부 지방)',
    'chorazin': '고라신 (갈릴리 호수 북쪽 마을)',
    'galatia': '갈라디아 (소아시아 중부 지방)',
    'galileans': '갈릴리 사람들',
    'haran': '하란 (아브라함이 머문 곳)',
    'horeb': '호렙 산 (시내 산의 다른 이름)',
    'israel': '이스라엘 (하나님의 백성·이스라엘 땅)',
    'israelite': '이스라엘 사람',
    'israelites': '이스라엘 사람들',
    'jebusites': '여부스 사람들',
    'judean': '유대 사람, 유대인의',
    'mesopotamia': '메소포타미아 (두 강 사이의 땅)',
    'midian': '미디안 (아라비아 북서부)',
    'moreh': '모레 (세겜 근처의 상수리나무)',
    'moriah': '모리아 (이삭을 바친 산)',
    'nazareth': '나사렛 (예수님이 자라신 마을)',
    'negev': '네게브 (남부 광야 지방)',
    'nehelamite': '느헬람 사람 (거짓 선지자 스마야)',
    'pamphylia': '밤빌리아 (소아시아 남부 해안)',
    'pontus': '본도 (소아시아 북부 해안)',
    'salim': '살림 (애논 근처)',
    'samaria': '사마리아',
    'shechem': '세겜 (사마리아의 옛 성읍)',
    'thessalonica': '데살로니가 (마게도냐의 도시)',
    'uz': '우스 (욥의 고향)',
    'babylon': '바벨론',
    # 보석·기타 고유어
    'sardonyx': '홍마노 (보석)',
    'tahash': '다하스 (가죽 재료가 된 동물, 오소리류로 번역)',
    'tebah': '테바 (노아 방주의 재료, 잣나무류)',
    'chesed': '헤세드 (하나님의 언약적 사랑·인애)',
}

WORDS = {
    'admirable': ('형', '존경할 만한, 훌륭한'),
    'adorned': ('형', '단장한, 꾸민'),
    'apostleship': ('명', '사도직'),
    'atop': ('전', '~위에'),
    'bearable': ('형', '견딜 만한'),
    'befall': ('동', '일어나다, 닥치다'),
    'bereft': ('형', '잃은, 상실한'),
    'blameless': ('형', '흠 없는, 나무랄 데 없는'),
    'bridle': ('명', '재갈 / 동 재갈을 물리다'),
    'circumcised': ('형', '할례를 받은'),
    'clanging': ('형', '요란하게 울리는'),
    'cloak': ('명', '겉옷, 망토'),
    'compels': ('동', '강요하다, 억지로 시키다'),
    'contrite': ('형', '통회하는, 상한 마음의'),
    'craftsmen': ('명', '장인, 기능공'),
    'craves': ('동', '갈망하다, 몹시 원하다'),
    'demon-possessed': ('형', '귀신 들린'),
    'denounce': ('동', '규탄하다, 고발하다'),
    'detest': ('동', '몹시 싫어하다, 혐오하다'),
    'disfigure': ('동', '얼굴을 망가뜨리다, 흉하게 하다'),
    'double-minded': ('형', '두 마음을 품은, 마음이 갈린'),
    'drunkard': ('명', '술꾼, 주정뱅이'),
    'dwelt': ('동', '거하다(dwell)의 과거'),
    'edict': ('명', '칙령, 포고령'),
    'eighty-four': ('수', '여든넷'),
    'empty-handed': ('형', '빈손의'),
    'encumbered': ('형', '무거운 짐을 진, 얽매인'),
    'enthroned': ('형', '왕좌에 앉으신, 즉위한'),
    'exult': ('동', '크게 기뻐하다'),
    'father-in-law': ('명', '시아버지, 장인'),
    'fathom': ('명', '길(수심 단위, 약 1.8m)'),
    'firstfruits': ('명', '첫 열매, 첫 수확'),
    'fishers': ('명', '어부들'),
    'forefathers': ('명', '조상들'),
    'foreknew': ('동', '미리 아셨다 (foreknow의 과거)'),
    'full-grown': ('형', '다 자란, 성숙한'),
    'futility': ('명', '헛됨, 무익함'),
    'gladness': ('명', '기쁨, 즐거움'),
    'goatskins': ('명', '염소 가죽'),
    'god-fearing': ('형', '하나님을 경외하는'),
    'gratify': ('동', '만족시키다, 채우다'),
    'hivites': ('명', '히위 사람들'),
    'imperishable': ('형', '썩지 않는'),
    'indulging': ('동', '방종하다(indulge)의 현재분사'),
    'joyful': ('형', '기쁜, 즐거운'),
    'like-minded': ('형', '같은 마음을 가진'),
    'liken': ('동', '비교하다, 비유하다'),
    'madman': ('명', '미치광이'),
    'magdalene': ('명', '막달라 사람 (마리아의 별칭)'),
    'maidservant': ('명', '여종'),
    'maidservants': ('명', '여종들'),
    'meditates': ('동', '묵상하다 (meditate의 3인칭)'),
    'meek': ('형', '온유한'),
    'menservants': ('명', '남종들'),
    'metalsmiths': ('명', '금속 세공인'),
    'metalworker': ('명', '금속 세공인'),
    'mistreated': ('동', '학대하다(mistreat)의 과거'),
    'mockers': ('명', '조롱하는 자들'),
    'mother-in-law': ('명', '시어머니, 장모'),
    'nakedness': ('명', '벌거벗음, 수치'),
    'ninety-nine': ('수', '아흔아홉'),
    'o': ('감', '오 (부르는 말)'),
    'outdo': ('동', '능가하다, 앞서다'),
    'outrage': ('명', '격분, 폭행'),
    'overjoyed': ('형', '몹시 기뻐하는'),
    'perishable': ('형', '썩을, 사라질'),
    'powerless': ('형', '무력한'),
    'predestined': ('동', '미리 정하신 (predestine의 과거)'),
    'prophetess': ('명', '여선지자'),
    'repaid': ('동', '갚았다 (repay의 과거)'),
    'salty': ('형', '짠'),
    'seed-bearing': ('형', '씨를 맺는'),
    'self-control': ('명', '자제, 절제'),
    'self-seeking': ('명', '이기심, 자기 추구'),
    'seventy-five': ('수', '일흔다섯'),
    'shaken': ('동', '흔들린 (shake의 과거분사)'),
    'shone': ('동', '빛났다 (shine의 과거)'),
    'shriek': ('동', '비명을 지르다 / 명 비명'),
    'so-called': ('형', '소위, 이른바'),
    'sober-minded': ('형', '정신이 맑은, 근신하는'),
    'sonship': ('명', '아들의 신분'),
    'sown': ('동', '뿌려진 (sow의 과거분사)'),
    'squandered': ('동', '탕진한 (squander의 과거)'),
    'squandering': ('동', '탕진하는'),
    'swaddling': ('명', '강보 (아기를 싸는 천)'),
    'thicket': ('명', '덤불'),
    'three-day': ('형', '사흘 동안의'),
    'transgressors': ('명', '범법자들'),
    'twelfth': ('수', '열두째'),
    'unafraid': ('형', '두려워하지 않는'),
    'uncircumcised': ('형', '할례 받지 않은'),
    'unfading': ('형', '시들지 않는'),
    'unpunished': ('형', '벌을 받지 않은'),
    'unrighteousness': ('명', '불의'),
    'weakened': ('동', '약해진 (weaken의 과거)'),
    'well-pleasing': ('형', '기뻐하시는, 흡족한'),
    'workmanship': ('명', '만든 작품, 솜씨'),
    'bridegroom': ('명', '신랑'),
    'amorites': ('명', '아모리 사람들'),
    'perizzites': ('명', '브리스 사람들'),
    'co-heirs': ('명', '함께 상속받는 자들, 공동 상속자'),
    'camel': ('명', '낙타'),
    'child': ('명', '아이, 자녀'),
    'christ': ('명', '그리스도 (기름 부음 받은 자, 메시아)'),
    'everyone': ('대', '모든 사람'),
    'lamb': ('명', '어린 양'),
    'lord': ('명', '주, 주님'),
    'man': ('명', '사람, 남자'),
    'men': ('명', '사람들 (man의 복수)'),
    'neighbor': ('명', '이웃'),
    'pharaoh': ('명', '바로 (애굽 왕)'),
    'ram': ('명', '숫양'),
}


def load_json_file(path, start_marker=None, end_marker=None):
    src = open(path, encoding='utf-8').read()
    if start_marker:
        src = src[src.index(start_marker):]
    src = src[src.index('{', src.index('=')):src.rindex('}') + 1]
    return json.loads(src)


def forms(s):
    s = s.replace("'s", "")
    out = []

    def add(x):
        if x and len(x) > 1 and x not in out:
            out.append(x)

    if s.endswith('ies'):
        add(s[:-3] + 'y')
    if s.endswith('ied'):
        add(s[:-3] + 'y')
    if s.endswith('ily'):
        add(s[:-3] + 'y')
    if s.endswith('es'):
        add(s[:-2])
    if s.endswith('s'):
        add(s[:-1])
    if s.endswith('ing'):
        a = s[:-3]
        add(a + 'e'); add(a)
        if a.endswith('ee'):
            add(a[:-1])
        if len(a) > 2 and a[-1] == a[-2]:
            add(a[:-1])
    if s.endswith('ed'):
        b = s[:-2]
        add(b + 'e'); add(b)
        if len(b) > 2 and b[-1] == b[-2]:
            add(b[:-1])
    if s.endswith('ly'):
        add(s[:-2] + 'e'); add(s[:-2])
    if s.endswith('er'):
        add(s[:-2] + 'e'); add(s[:-2])
    if s.endswith('est'):
        add(s[:-3] + 'e'); add(s[:-3])
    return out


def main():
    from gloss_overrides import OVERRIDES
    offline = load_json_file(os.path.join(HERE, 'js', 'bible-offline.js'))
    lexicon = load_json_file(os.path.join(HERE, 'js', 'lexicon.js'))
    ek = json.load(open(EKDICT, encoding='utf-8'))

    # dict.js의 BASIC_DICT / BASIC_DICT_LEMMA
    dsrc = open(os.path.join(HERE, 'lib', 'dict.js'), encoding='utf-8').read()
    def grab(name):
        i = dsrc.index('window.' + name)
        seg = dsrc[dsrc.index('{', i):]
        depth = 0
        for k, ch in enumerate(seg):
            if ch == '{':
                depth += 1
            elif ch == '}':
                depth -= 1
                if depth == 0:
                    return json.loads(seg[:k + 1])
        raise ValueError(name)
    basic = grab('BASIC_DICT')
    blemma = grab('BASIC_DICT_LEMMA')

    token_re = re.compile(r"[A-Za-z]+(?:['’][A-Za-z]+)*(?:-[A-Za-z]+)*")
    words = set()
    for ch in offline.values():
        for row in ch['verses']:
            for m in token_re.finditer(row[1]):
                words.add(m.group(0).lower().replace('’', "'"))

    def known(w):
        if w in lexicon or w in basic or w in blemma:
            return True
        for f in forms(w):
            if f in lexicon or f in basic or f in blemma:
                return True
        return False

    def ek_hit(w):
        if w in ek:
            return w, ek[w]
        for f in forms(w):
            if f in ek:
                return f, ek[f]
        return None, None

    added = {}
    unresolved = []
    for w in sorted(words):
        if known(w):
            continue
        if w in lexicon:
            continue
        # 인명·지명
        base = w.replace("'s", '')
        if base in NAMES and base not in lexicon:
            added[base] = {'p': '명', 'm': NAMES[base]}
        if w in NAMES and w not in lexicon:
            added[w] = {'p': '명', 'm': NAMES[w]}
        if w in added:
            continue
        if w in WORDS:
            p, m = WORDS[w]
            added[w] = {'p': p, 'm': m}
            continue
        lemma, entry = ek_hit(w)
        if entry:
            p = POS.get((entry.get('pos') or '').lower(), '어')
            m = (entry.get('meaning_ko') or '').strip()
            m = re.sub(r'\s+', ' ', m)
            if len(m) > 60:
                m = m[:60].rsplit(',', 1)[0]
            if m:
                added[w] = {'p': p, 'm': m}
                continue
        if base in WORDS:
            p, m = WORDS[base]
            added[base] = {'p': p, 'm': m}
            continue
        if base in NAMES:
            added[base] = {'p': '명', 'm': NAMES[base]}
            continue
        lemma, entry = ek_hit(base)
        if entry:
            p = POS.get((entry.get('pos') or '').lower(), '어')
            m = re.sub(r'\s+', ' ', (entry.get('meaning_ko') or '').strip())
            if m:
                added[base] = {'p': p, 'm': m[:60]}
                continue
        unresolved.append(w)

    merged = dict(lexicon)
    for k, v in added.items():
        if k not in merged:
            merged[k] = v
    # 성경 문맥에 맞춘 수동 뜻이 있으면 우선한다 (원래 lexicon.js에 있던 항목은 건드리지 않음)
    for k, (p, m) in OVERRIDES.items():
        if k in lexicon:
            continue
        merged[k] = {'p': p, 'm': m}

    out = 'window.BIBLE_LEX = ' + json.dumps(merged, ensure_ascii=False, separators=(',', ':')) + ';\n'
    open(os.path.join(HERE, 'js', 'lexicon.js'), 'w', encoding='utf-8').write(out)

    # 최종 검증
    def known2(w):
        if w in merged or w in basic or w in blemma:
            return True
        for f in forms(w):
            if f in merged or f in basic or f in blemma:
                return True
        return False

    still = [w for w in sorted(words) if not known2(w)]
    print('단어 수:', len(words), '| 새로 추가:', len(added), '| 남은 누락:', len(still))
    if still:
        print('누락:', ', '.join(still))


if __name__ == '__main__':
    main()
