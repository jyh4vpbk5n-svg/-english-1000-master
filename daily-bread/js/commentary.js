/* ============================================================
   Daily Bread — 한국어 성경 주석 (DBCOMM)
   · books   : 주석을 제공하는 권 목록
   · chapters: 'bookKey-장' → { title, summary, context, verses[], apply }
   권별 본문은 js/commentary-genesis.js · commentary-exodus.js ·
   commentary-leviticus.js · commentary-numbers.js · commentary-deuteronomy.js ·
   commentary-joshua.js · commentary-judges.js · commentary-ruth.js ·
   commentary-matthew.js · commentary-mark.js 에서 이 객체에 이어 붙인다.
   ============================================================ */
(function () {
  'use strict';

  var C = window.DBCOMM = window.DBCOMM || { books: {}, chapters: {} };

  C.books = {
    genesis: { nr: 1, ko: '창세기', en: 'Genesis', chapters: 50 },
    exodus: { nr: 2, ko: '출애굽기', en: 'Exodus', chapters: 40 },
    leviticus: { nr: 3, ko: '레위기', en: 'Leviticus', chapters: 27 },
    numbers: { nr: 4, ko: '민수기', en: 'Numbers', chapters: 36 },
    deuteronomy: { nr: 5, ko: '신명기', en: 'Deuteronomy', chapters: 34 },
    joshua: { nr: 6, ko: '여호수아', en: 'Joshua', chapters: 24 },
    judges: { nr: 7, ko: '사사기', en: 'Judges', chapters: 21 },
    ruth: { nr: 8, ko: '룻기', en: 'Ruth', chapters: 4 },
    matthew: { nr: 40, ko: '마태복음', en: 'Matthew', chapters: 28 },
    mark: { nr: 41, ko: '마가복음', en: 'Mark', chapters: 16 }
  };

  /* 제공 중인 권 이름을 순서대로 */
  C.order = ['genesis', 'exodus', 'leviticus', 'numbers', 'deuteronomy', 'joshua', 'judges', 'ruth', 'matthew', 'mark'];

  C.bookList = function () {
    return C.order.map(function (k) { return C.books[k].ko; });
  };

  /* '창세기·출애굽기·마가복음' */
  C.bookNames = function () { return C.bookList().join('·'); };

  C.get = function (key) { return (C.chapters && C.chapters[key]) || null; };

  C.has = function (key) { return !!C.get(key); };

  C.count = function () { return Object.keys(C.chapters || {}).length; };
})();
