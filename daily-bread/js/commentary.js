/* ============================================================
   Daily Bread — 한국어 성경 주석 (DBCOMM)
   · books   : 주석을 제공하는 권 목록
   · chapters: 'bookKey-장' → { title, summary, context, verses[], apply }
   권별 본문은 아래 파일들에서 이 객체에 이어 붙인다.
     commentary-genesis.js · commentary-exodus.js · commentary-leviticus.js
     commentary-numbers.js · commentary-deuteronomy.js · commentary-joshua.js
     commentary-judges.js · commentary-ruth.js · commentary-1-samuel.js
     commentary-2-samuel.js · commentary-1kings.js · commentary-2kings.js
     commentary-1chronicles.js · commentary-2chronicles.js · commentary-ezra.js
     commentary-nehemiah.js · commentary-esther.js · commentary-job.js
     commentary-psalms.js · commentary-proverbs.js · commentary-ecclesiastes.js
     commentary-song-of-solomon.js · commentary-isaiah.js · commentary-jeremiah.js
     commentary-lamentations.js · commentary-ezekiel.js · commentary-daniel.js
     commentary-hosea.js · commentary-joel.js · commentary-amos.js
     commentary-obadiah.js · commentary-jonah.js · commentary-micah.js
     commentary-nahum.js · commentary-habakkuk.js · commentary-zephaniah.js
     commentary-haggai.js · commentary-zechariah.js · commentary-malachi.js
     commentary-matthew.js · commentary-mark.js · commentary-luke.js
     commentary-john.js · commentary-acts.js · commentary-romans.js
     commentary-1corinthians.js · commentary-2corinthians.js · commentary-galatians.js
     commentary-ephesians.js · commentary-philippians.js · commentary-colossians.js
     commentary-1thessalonians.js · commentary-2thessalonians.js · commentary-1-timothy.js
     commentary-2-timothy.js · commentary-titus.js · commentary-philemon.js
     commentary-hebrews.js · commentary-james.js · commentary-1peter.js
     commentary-2peter.js · commentary-1john.js · commentary-2john.js
     commentary-3john.js · commentary-jude.js · commentary-revelation.js
   (성경 66권 전체 1,189장 = 구약 39권 929장 + 신약 27권 260장)
   ============================================================ */
(function () {
  'use strict';

  var C = window.DBCOMM = window.DBCOMM || { books: {}, chapters: {} };

  C.books = {
    genesis:          { nr:  1, ko: '창세기',   en: 'Genesis',        chapters: 50 },
    exodus:           { nr:  2, ko: '출애굽기', en: 'Exodus',         chapters: 40 },
    leviticus:        { nr:  3, ko: '레위기',   en: 'Leviticus',      chapters: 27 },
    numbers:          { nr:  4, ko: '민수기',   en: 'Numbers',        chapters: 36 },
    deuteronomy:      { nr:  5, ko: '신명기',   en: 'Deuteronomy',    chapters: 34 },
    joshua:           { nr:  6, ko: '여호수아', en: 'Joshua',         chapters: 24 },
    judges:           { nr:  7, ko: '사사기',   en: 'Judges',         chapters: 21 },
    ruth:             { nr:  8, ko: '룻기',     en: 'Ruth',           chapters: 4 },
    '1-samuel':       { nr:  9, ko: '사무엘상', en: '1 Samuel',       chapters: 31 },
    '2-samuel':       { nr: 10, ko: '사무엘하', en: '2 Samuel',       chapters: 24 },
    '1-kings':        { nr: 11, ko: '열왕기상', en: '1 Kings',        chapters: 22 },
    '2-kings':        { nr: 12, ko: '열왕기하', en: '2 Kings',        chapters: 25 },
    '1-chronicles':   { nr: 13, ko: '역대상',   en: '1 Chronicles',   chapters: 29 },
    '2-chronicles':   { nr: 14, ko: '역대하',   en: '2 Chronicles',   chapters: 36 },
    ezra:             { nr: 15, ko: '에스라',   en: 'Ezra',           chapters: 10 },
    nehemiah:         { nr: 16, ko: '느헤미야', en: 'Nehemiah',       chapters: 13 },
    esther:           { nr: 17, ko: '에스더',   en: 'Esther',         chapters: 10 },
    job:              { nr: 18, ko: '욥기',     en: 'Job',            chapters: 42 },
    psalms:           { nr: 19, ko: '시편',     en: 'Psalms',         chapters: 150 },
    proverbs:         { nr: 20, ko: '잠언',     en: 'Proverbs',       chapters: 31 },
    ecclesiastes:     { nr: 21, ko: '전도서',   en: 'Ecclesiastes',   chapters: 12 },
    'song-of-solomon': { nr: 22, ko: '아가',     en: 'Song of Solomon', chapters: 8 },
    isaiah:           { nr: 23, ko: '이사야',   en: 'Isaiah',         chapters: 66 },
    jeremiah:         { nr: 24, ko: '예레미야', en: 'Jeremiah',       chapters: 52 },
    lamentations:     { nr: 25, ko: '예레미야애가', en: 'Lamentations',   chapters: 5 },
    ezekiel:          { nr: 26, ko: '에스겔',   en: 'Ezekiel',        chapters: 48 },
    daniel:           { nr: 27, ko: '다니엘',   en: 'Daniel',         chapters: 12 },
    hosea:            { nr: 28, ko: '호세아',   en: 'Hosea',          chapters: 14 },
    joel:             { nr: 29, ko: '요엘',     en: 'Joel',           chapters: 3 },
    amos:             { nr: 30, ko: '아모스',   en: 'Amos',           chapters: 9 },
    obadiah:          { nr: 31, ko: '오바댜',   en: 'Obadiah',        chapters: 1 },
    jonah:            { nr: 32, ko: '요나',     en: 'Jonah',          chapters: 4 },
    micah:            { nr: 33, ko: '미가',     en: 'Micah',          chapters: 7 },
    nahum:            { nr: 34, ko: '나훔',     en: 'Nahum',          chapters: 3 },
    habakkuk:         { nr: 35, ko: '하박국',   en: 'Habakkuk',       chapters: 3 },
    zephaniah:        { nr: 36, ko: '스바냐',   en: 'Zephaniah',      chapters: 3 },
    haggai:           { nr: 37, ko: '학개',     en: 'Haggai',         chapters: 2 },
    zechariah:        { nr: 38, ko: '스가랴',   en: 'Zechariah',      chapters: 14 },
    malachi:          { nr: 39, ko: '말라기',   en: 'Malachi',        chapters: 4 },
    matthew:          { nr: 40, ko: '마태복음', en: 'Matthew',        chapters: 28 },
    mark:             { nr: 41, ko: '마가복음', en: 'Mark',           chapters: 16 },
    luke:             { nr: 42, ko: '누가복음', en: 'Luke',           chapters: 24 },
    john:             { nr: 43, ko: '요한복음', en: 'John',           chapters: 21 },
    acts:             { nr: 44, ko: '사도행전', en: 'Acts',           chapters: 28 },
    romans:           { nr: 45, ko: '로마서',   en: 'Romans',         chapters: 16 },
    '1corinthians':   { nr: 46, ko: '고린도전서', en: '1 Corinthians',  chapters: 16 },
    '2corinthians':   { nr: 47, ko: '고린도후서', en: '2 Corinthians',  chapters: 13 },
    galatians:        { nr: 48, ko: '갈라디아서', en: 'Galatians',      chapters: 6 },
    ephesians:        { nr: 49, ko: '에베소서', en: 'Ephesians',      chapters: 6 },
    philippians:      { nr: 50, ko: '빌립보서', en: 'Philippians',    chapters: 4 },
    colossians:       { nr: 51, ko: '골로새서', en: 'Colossians',     chapters: 4 },
    '1thessalonians': { nr: 52, ko: '데살로니가전서', en: '1 Thessalonians', chapters: 5 },
    '2thessalonians': { nr: 53, ko: '데살로니가후서', en: '2 Thessalonians', chapters: 3 },
    '1-timothy':      { nr: 54, ko: '디모데전서', en: '1 Timothy',      chapters: 6 },
    '2-timothy':      { nr: 55, ko: '디모데후서', en: '2 Timothy',      chapters: 4 },
    titus:            { nr: 56, ko: '디도서',   en: 'Titus',          chapters: 3 },
    philemon:         { nr: 57, ko: '빌레몬서', en: 'Philemon',       chapters: 1 },
    hebrews:          { nr: 58, ko: '히브리서', en: 'Hebrews',        chapters: 13 },
    james:            { nr: 59, ko: '야고보서', en: 'James',          chapters: 5 },
    '1peter':         { nr: 60, ko: '베드로전서', en: '1 Peter',        chapters: 5 },
    '2peter':         { nr: 61, ko: '베드로후서', en: '2 Peter',        chapters: 3 },
    '1john':          { nr: 62, ko: '요한일서', en: '1 John',         chapters: 5 },
    '2john':          { nr: 63, ko: '요한이서', en: '2 John',         chapters: 1 },
    '3john':          { nr: 64, ko: '요한삼서', en: '3 John',         chapters: 1 },
    jude:             { nr: 65, ko: '유다서',   en: 'Jude',           chapters: 1 },
    revelation:       { nr: 66, ko: '요한계시록', en: 'Revelation',     chapters: 22 }
  };

  /* 제공 중인 권 이름을 정경 순서대로 */
  C.order = [
    'genesis', 'exodus', 'leviticus', 'numbers', 'deuteronomy', 'joshua', 'judges', 'ruth',
    '1-samuel', '2-samuel', '1-kings', '2-kings', '1-chronicles', '2-chronicles', 'ezra', 'nehemiah',
    'esther', 'job', 'psalms', 'proverbs', 'ecclesiastes', 'song-of-solomon', 'isaiah', 'jeremiah',
    'lamentations', 'ezekiel', 'daniel', 'hosea', 'joel', 'amos', 'obadiah', 'jonah',
    'micah', 'nahum', 'habakkuk', 'zephaniah', 'haggai', 'zechariah', 'malachi', 'matthew',
    'mark', 'luke', 'john', 'acts', 'romans', '1corinthians', '2corinthians', 'galatians',
    'ephesians', 'philippians', 'colossians', '1thessalonians', '2thessalonians', '1-timothy', '2-timothy', 'titus',
    'philemon', 'hebrews', 'james', '1peter', '2peter', '1john', '2john', '3john',
    'jude', 'revelation'
  ];

  C.bookList = function () {
    return C.order.map(function (k) { return C.books[k].ko; });
  };

  /* '창세기·출애굽기·마가복음' */
  C.bookNames = function () { return C.bookList().join('·'); };

  C.get = function (key) { return (C.chapters && C.chapters[key]) || null; };

  C.has = function (key) { return !!C.get(key); };

  C.count = function () { return Object.keys(C.chapters || {}).length; };
})();
