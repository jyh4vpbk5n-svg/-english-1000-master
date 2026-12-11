/* ============================================================
   Daily Bread — 한국어 성경 주석 (DBCOMM)
   · books   : 주석을 제공하는 권 목록
   · chapters: 'bookKey-장' → { title, summary, context, verses[], apply }
   권별 본문은 아래 파일들에서 이 객체에 이어 붙인다.
     commentary-genesis.js · commentary-exodus.js · commentary-leviticus.js
     commentary-numbers.js · commentary-deuteronomy.js · commentary-joshua.js
     commentary-judges.js · commentary-ruth.js · commentary-1-samuel.js
     commentary-2-samuel.js · commentary-matthew.js
     commentary-mark.js · commentary-luke.js · commentary-john.js
     commentary-acts.js · commentary-romans.js · commentary-1corinthians.js
     commentary-2corinthians.js · commentary-galatians.js · commentary-ephesians.js
     commentary-philippians.js · commentary-colossians.js · commentary-1thessalonians.js
     commentary-2thessalonians.js · commentary-1-timothy.js · commentary-2-timothy.js
     commentary-titus.js · commentary-philemon.js · commentary-hebrews.js
     commentary-james.js · commentary-1peter.js · commentary-2peter.js
     commentary-1john.js · commentary-2john.js · commentary-3john.js
     commentary-jude.js · commentary-revelation.js
   (구약 10권 291장 + 신약 27권 260장 = 37권 551장)
   ============================================================ */
(function () {
  'use strict';

  var C = window.DBCOMM = window.DBCOMM || { books: {}, chapters: {} };

  C.books = {
    genesis:         { nr: 1, ko: '창세기', en: 'Genesis', chapters: 50 },
    exodus:          { nr: 2, ko: '출애굽기', en: 'Exodus', chapters: 40 },
    leviticus:       { nr: 3, ko: '레위기', en: 'Leviticus', chapters: 27 },
    numbers:         { nr: 4, ko: '민수기', en: 'Numbers', chapters: 36 },
    deuteronomy:     { nr: 5, ko: '신명기', en: 'Deuteronomy', chapters: 34 },
    joshua:          { nr: 6, ko: '여호수아', en: 'Joshua', chapters: 24 },
    judges:          { nr: 7, ko: '사사기', en: 'Judges', chapters: 21 },
    ruth:            { nr: 8, ko: '룻기', en: 'Ruth', chapters: 4 },
    '1-samuel':      { nr: 9, ko: '사무엘상', en: '1 Samuel', chapters: 31 },
    '2-samuel':      { nr: 10, ko: '사무엘하', en: '2 Samuel', chapters: 24 },
    matthew:         { nr: 40, ko: '마태복음', en: 'Matthew', chapters: 28 },
    mark:            { nr: 41, ko: '마가복음', en: 'Mark', chapters: 16 },
    luke:            { nr: 42, ko: '누가복음', en: 'Luke', chapters: 24 },
    john:            { nr: 43, ko: '요한복음', en: 'John', chapters: 21 },
    acts:            { nr: 44, ko: '사도행전', en: 'Acts', chapters: 28 },
    romans:          { nr: 45, ko: '로마서', en: 'Romans', chapters: 16 },
    '1corinthians':  { nr: 46, ko: '고린도전서', en: '1 Corinthians', chapters: 16 },
    '2corinthians':  { nr: 47, ko: '고린도후서', en: '2 Corinthians', chapters: 13 },
    galatians:       { nr: 48, ko: '갈라디아서', en: 'Galatians', chapters: 6 },
    ephesians:       { nr: 49, ko: '에베소서', en: 'Ephesians', chapters: 6 },
    philippians:     { nr: 50, ko: '빌립보서', en: 'Philippians', chapters: 4 },
    colossians:      { nr: 51, ko: '골로새서', en: 'Colossians', chapters: 4 },
    '1thessalonians':{ nr: 52, ko: '데살로니가전서', en: '1 Thessalonians', chapters: 5 },
    '2thessalonians':{ nr: 53, ko: '데살로니가후서', en: '2 Thessalonians', chapters: 3 },
    '1-timothy':     { nr: 54, ko: '디모데전서', en: '1 Timothy', chapters: 6 },
    '2-timothy':     { nr: 55, ko: '디모데후서', en: '2 Timothy', chapters: 4 },
    titus:           { nr: 56, ko: '디도서', en: 'Titus', chapters: 3 },
    philemon:        { nr: 57, ko: '빌레몬서', en: 'Philemon', chapters: 1 },
    hebrews:         { nr: 58, ko: '히브리서', en: 'Hebrews', chapters: 13 },
    james:           { nr: 59, ko: '야고보서', en: 'James', chapters: 5 },
    '1peter':        { nr: 60, ko: '베드로전서', en: '1 Peter', chapters: 5 },
    '2peter':        { nr: 61, ko: '베드로후서', en: '2 Peter', chapters: 3 },
    '1john':         { nr: 62, ko: '요한일서', en: '1 John', chapters: 5 },
    '2john':         { nr: 63, ko: '요한이서', en: '2 John', chapters: 1 },
    '3john':         { nr: 64, ko: '요한삼서', en: '3 John', chapters: 1 },
    jude:            { nr: 65, ko: '유다서', en: 'Jude', chapters: 1 },
    revelation:      { nr: 66, ko: '요한계시록', en: 'Revelation', chapters: 22 }
  };

  /* 제공 중인 권 이름을 정경 순서대로 */
  C.order = [
    'genesis', 'exodus', 'leviticus', 'numbers', 'deuteronomy', 'joshua', 'judges', 'ruth',
    '1-samuel', '2-samuel',
    'matthew', 'mark', 'luke', 'john', 'acts', 'romans', '1corinthians', '2corinthians',
    'galatians', 'ephesians', 'philippians', 'colossians', '1thessalonians', '2thessalonians', '1-timothy', '2-timothy',
    'titus', 'philemon', 'hebrews', 'james', '1peter', '2peter', '1john', '2john',
    '3john', 'jude', 'revelation'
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
