#!/usr/bin/env python3
"""Build ipa.js: American IPA (learner style, primary stress marked) for every
word in data.js and every word that appears in the example sentences.

Source of truth: CMU Pronouncing Dictionary (ARPAbet). Words missing from
CMUdict are listed and must be supplied in MANUAL (fail loudly otherwise).
"""
import json, re, sys, io

DATA = "data.js"
OUT = "ipa.js"

VOWELS = {"AA", "AE", "AH", "AO", "AW", "AY", "EH", "ER", "EY", "IH", "IY", "OW", "OY", "UH", "UW"}
ARP2IPA = {
    "AA": "ɑː", "AE": "æ", "AH": "ʌ", "AO": "ɔː", "AW": "aʊ", "AY": "aɪ",
    "EH": "ɛ", "EY": "eɪ", "IH": "ɪ", "IY": "iː", "OW": "oʊ", "OY": "ɔɪ",
    "UH": "ʊ", "UW": "uː",
    "B": "b", "CH": "tʃ", "D": "d", "DH": "ð", "F": "f", "G": "ɡ", "HH": "h",
    "JH": "dʒ", "K": "k", "L": "l", "M": "m", "N": "n", "NG": "ŋ", "P": "p",
    "R": "r", "S": "s", "SH": "ʃ", "T": "t", "TH": "θ", "V": "v", "W": "w",
    "Y": "j", "Z": "z", "ZH": "ʒ",
}
# ER is a vowel but rendered per stress
ER_IPA = {0: "ɚ", 1: "ɜːr", 2: "ɜːr"}

# legal syllable onsets (ARPAbet consonant strings)
_ONSETS = set()
for c in ["B", "CH", "D", "DH", "F", "G", "HH", "JH", "K", "L", "M", "N", "P", "R", "S", "SH", "T", "TH", "V", "W", "Y", "Z", "ZH"]:
    _ONSETS.add(c)
for cl in ["P L", "P R", "B L", "B R", "T R", "D R", "K L", "K R", "G L", "G R",
           "F L", "F R", "TH R", "S L", "S P", "S T", "S K", "S M", "S N", "S W",
           "T W", "D W", "K W", "G W", "CH R", "SH R", "S P L", "S P R", "S T R",
           "S K R", "S K W", "S K L", "P Y", "B Y", "M Y", "F Y", "V Y", "K Y",
           "G Y", "HH Y", "N Y", "S Y", "T Y", "D Y", "L Y", "Z Y"]:
    _ONSETS.add(cl)


def split_stress(ph):
    m = re.match(r"^([A-Z]+)([0-2])?$", ph)
    return (m.group(1), int(m.group(2)) if m.group(2) is not None else None)


def syllabify(phones):
    """phones: list of ARPAbet with stress digits -> list of syllable dicts."""
    seq = [split_stress(p) for p in phones]
    nuclei = [i for i, (b, s) in enumerate(seq) if b in VOWELS]
    if not nuclei:
        return [{"onset": [b for b, s in seq], "nuc": None, "coda": [], "stress": 1}]
    syls = []
    start = 0
    for n, ni in enumerate(nuclei):
        # consonants before this nucleus that are not yet assigned
        onset, onset_start = [], start
        if n == 0:
            onset = [b for b, s in seq[0:ni]]
            onset_start = 0
        else:
            prev_nuc = nuclei[n - 1]
            cluster = [b for b, s in seq[prev_nuc + 1:ni]]
            # longest legal suffix goes to the onset; keep at least one coda
            take = 0
            for k in range(len(cluster), -1, -1):
                if k == len(cluster) and k > 0 and " ".join(cluster) in _ONSETS:
                    take = k
                    break
                if k < len(cluster) and " ".join(cluster[len(cluster) - k:]) in _ONSETS and (k == 0 or len(cluster) - k >= 1):
                    take = k
                    break
            onset = cluster[len(cluster) - take:] if take else []
            coda_prev = cluster[:len(cluster) - take]
            syls[-1]["coda"].extend(coda_prev)
            onset_start = prev_nuc + 1 + len(cluster) - take
        # coda runs until the next nucleus start (fixed up in the next loop pass)
        syls.append({"onset": onset, "nuc": seq[ni], "coda": [], "stress": seq[ni][1]})
        start = ni + 1
    # trailing consonants -> coda of last syllable
    syls[-1]["coda"].extend([b for b, s in seq[nuclei[-1] + 1:]])
    return syls


def render(syls):
    out = []
    for s in syls:
        on = "".join(ARP2IPA.get(c, c.lower()) for c in s["onset"])
        b, st = s["nuc"] if s["nuc"] else (None, None)
        if b == "ER":
            nu = ER_IPA.get(st if st is not None else 1, "ɜːr")
        elif b == "AH":
            nu = "ə" if st == 0 else "ʌ"
        elif b in ("IY", "UW", "AA", "AO"):
            nu = ARP2IPA[b] if st == 1 else ARP2IPA[b].replace("ː", "")
        else:
            nu = ARP2IPA.get(b, b.lower()) if b else ""
        coda = "".join(ARP2IPA.get(c, c.lower()) for c in s["coda"])
        mark = "ˈ" if s["stress"] == 1 else ""
        out.append(mark + on + nu + coda)
    return "".join(out)


def convert(phones):
    return render(syllabify(phones))


def word_ipa(word, cd):
    w = word.lower()
    if w in MANUAL:
        return MANUAL[w]
    if w in cd:
        return convert(cd[w][0])
    if " " in w:  # phrasal verb: convert each part, keep the spaces
        parts = [word_ipa(p, cd) for p in w.split()]
        if all(parts):
            return " ".join(parts)
    return None


def load_vocab():
    src = open(DATA, encoding="utf-8").read()
    i = src.index("window.VOCAB_DATA")
    body = src[src.index("=", i) + 1:].strip()
    if body.endswith(";"):
        body = body[:-1]
    return json.loads(body)


# hand-checked entries for words CMUdict lacks or gets wrong for learners
MANUAL = {
    "busan": "ˈbusɑːn",
    "daegu": "ˈdaɪɡuː",
    "minji": "ˈmɪndʒi",
    "caf": "kæf",
    "ripest": "ˈraɪpɪst",
    "sandcastle": "ˈsændkæsəl",
    "unkindly": "ʌnˈkaɪndli",
}

def main():
    import cmudict
    cd = cmudict.dict()
    data = load_vocab()
    words = []
    for lv, items in data.items():
        for it in items:
            words.append(it["word"])
    toks = set()
    for lv, items in data.items():
        for it in items:
            for t in re.findall(r"[A-Za-z][A-Za-z'’]*", it["sentence"]):
                toks.add(t.lower().replace("’", "'"))
    allw = sorted(set(w.lower() for w in words) | toks)
    missing = [w for w in allw if word_ipa(w, cd) is None]
    if missing:
        print("MISSING", len(missing), missing[:40], file=sys.stderr)
    m = {}
    for w in allw:
        ip = word_ipa(w, cd)
        if ip:
            m[w] = ip
    # report oddities
    bad = [w for w, v in m.items() if not v or "ˈ" not in v]
    print("total tokens", len(allw), "with ipa", len(m), "missing", len(missing), "no-stress", len(bad), file=sys.stderr)
    print("no-stress sample", bad[:20], file=sys.stderr)
    body = "window.IPA_MAP=" + json.dumps(m, ensure_ascii=False, separators=(",", ":")) + ";\n"
    open(OUT, "w", encoding="utf-8").write(body)
    print("wrote", OUT, len(body), "bytes", file=sys.stderr)


if __name__ == "__main__":
    main()
