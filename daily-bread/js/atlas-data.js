/* ============================================================
   Daily Bread Atlas — 성경 인물 여정 지도 · 관계도 데이터
   - journeys: 인물 이동 지도 (번호별 지명·사건·성경 구절)
   - people / edges: 원형 인물 관계도 (양방향 라벨 포함)
   ============================================================ */
window.DB_ATLAS = {
  types: {
    family:  { ko: '가족',        color: '#b0a695', line: '#b6aa96', dash: false, bg: '#f7e7de', ink: '#9a6049' },
    friend:  { ko: '친구·동료',   color: '#3f8a5b', line: '#3f8a5b', dash: false, bg: '#e7f1e1', ink: '#41744d' },
    enemy:   { ko: '적·원수',     color: '#b5413a', line: '#b5413a', dash: true,  bg: '#f9e1e3', ink: '#a04548' },
    prophet: { ko: '선지자와 왕', color: '#7b6fb0', line: '#7b6fb0', dash: false, bg: '#ece9f4', ink: '#6a5f92' },
    mentor:  { ko: '스승·제자',   color: '#b08b57', line: '#b08b57', dash: false, bg: '#f9efd9', ink: '#93713e' },
    promise: { ko: '약속·예표',   color: '#4f83a8', line: '#4f83a8', dash: true,  bg: '#e4eef4', ink: '#46718d' }
  },
  typeOrder: ['family', 'friend', 'enemy', 'prophet', 'mentor', 'promise'],

  /* ------------------------------------------------------------
     인물 이동 지도
     stops: n 번호 / place 지명 / lat,lng / event 핵심 사건 /
            ref 성경 구절 / book,ch,v = 본문으로 열 장·절
     (같은 place 이름은 지도에서 "1·4"처럼 묶어 표시)
     ------------------------------------------------------------ */
  journeys: [
    {
      id: 'abraham', ko: '아브라함', en: 'Abraham',
      role: '믿음의 조상',
      alias: ['아브람', 'Abram', 'Abraham'],
      intro: '갈대아 우르에서 부르심을 받아 가나안으로 온 사람. 세겜에서 브엘세바까지 여러 곳에 제단을 쌓으며 하나님의 약속을 따라 살았습니다.',
      stops: [
        { n: 1, place: '세겜', lat: 32.213, lng: 35.281, event: '가나안에 들어가 세겜에서 제단을 쌓음', ref: '창 12:6-7', book: 1, ch: 12, v: 6 },
        { n: 2, place: '벧엘', lat: 31.93, lng: 35.222, event: '벧엘과 아이 사이에 장막을 치고 제단을 쌓음', ref: '창 12:8', book: 1, ch: 12, v: 8 },
        { n: 3, place: '헤브론', lat: 31.5327, lng: 35.0998, event: '마므레 상수리나무 곁에 제단을 쌓고 언약을 받음', ref: '창 13:18; 15:1-6', book: 1, ch: 13, v: 18 },
        { n: 4, place: '브엘세바', lat: 31.2519, lng: 34.7913, event: '아비멜렉과 언약하고 브엘세바에 우물을 팜', ref: '창 21:22-31', book: 1, ch: 21, v: 22 },
        { n: 5, place: '모리아산', lat: 31.778, lng: 35.235, event: '이삭을 번제로 드리려 했으나 숫양이 대신함', ref: '창 22:1-14', book: 1, ch: 22, v: 1 },
        { n: 6, place: '헤브론', lat: 31.5327, lng: 35.0998, event: '사라를 막벨라 굴에 장사함', ref: '창 23:19', book: 1, ch: 23, v: 19 }
      ]
    },
    {
      id: 'isaac', ko: '이삭', en: 'Isaac',
      role: '약속의 아들',
      alias: ['Isaac'],
      intro: '아브라함과 사라가 늦은 나이에 얻은 약속의 아들. 모리아산에서 제물로 드려질 뻔했으나 숫양이 대신했습니다.',
      stops: [
        { n: 1, place: '브엘세바', lat: 31.2519, lng: 34.7913, event: '아브라함과 사라가 늦은 나이에 얻은 아들', ref: '창 21:1-7', book: 1, ch: 21, v: 1 },
        { n: 2, place: '모리아산', lat: 31.778, lng: 35.235, event: '번제로 드려질 뻔했으나 숫양이 대신함', ref: '창 22:1-14', book: 1, ch: 22, v: 1 },
        { n: 3, place: '그랄', lat: 31.4, lng: 34.45, event: '그랄에서 아비멜렉과 리브가로 인해 다툼', ref: '창 26:1-11', book: 1, ch: 26, v: 1 },
        { n: 4, place: '브엘세바', lat: 31.2519, lng: 34.7913, event: '우물을 되찾고 제단을 쌓음', ref: '창 26:23-25', book: 1, ch: 26, v: 23 },
        { n: 5, place: '헤브론', lat: 31.5327, lng: 35.0998, event: '야곱과 함께 헤브론에 정착, 180세에 세상을 떠남', ref: '창 35:27-29', book: 1, ch: 35, v: 27 }
      ]
    },
    {
      id: 'jacob', ko: '야곱', en: 'Jacob',
      role: '이스라엘의 조상',
      alias: ['이스라엘', 'Jacob', 'Israel'],
      intro: '이름이 이스라엘로 바뀐 사람. 하란에서 20년을 지낸 뒤 고향 가나안으로 돌아와 얍복나루에서 하나님과 씨름했습니다.',
      stops: [
        { n: 1, place: '브엘세바', lat: 31.2519, lng: 34.7913, event: '아버지 이삭의 축복을 받고 떠남', ref: '창 28:1-5', book: 1, ch: 28, v: 1 },
        { n: 2, place: '벧엘', lat: 31.93, lng: 35.222, event: '하란으로 가는 길에 돌베개를 베고 사다리 꿈을 봄', ref: '창 28:10-22', book: 1, ch: 28, v: 10 },
        { n: 3, place: '마하나임', lat: 32.21, lng: 35.78, event: '가나안으로 돌아가며 하나님의 천사들과 마주침', ref: '창 32:1-2', book: 1, ch: 32, v: 1 },
        { n: 4, place: '얍복나루', lat: 32.16, lng: 35.62, event: '하나님과 씨름하여 이름이 이스라엘로 바뀜', ref: '창 32:22-28', book: 1, ch: 32, v: 22 },
        { n: 5, place: '세겜', lat: 32.213, lng: 35.281, event: '세겜에 장막을 치고 제단을 쌓음', ref: '창 33:18-20', book: 1, ch: 33, v: 18 },
        { n: 6, place: '베들레헴', lat: 31.7054, lng: 35.2024, event: '라헬이 베냐민을 낳고 숨을 거둠', ref: '창 35:16-19', book: 1, ch: 35, v: 16 },
        { n: 7, place: '헤브론', lat: 31.5327, lng: 35.0998, event: '아버지 이삭을 장사함', ref: '창 35:27-29', book: 1, ch: 35, v: 27 }
      ]
    },
    {
      id: 'joseph', ko: '요셉', en: 'Joseph',
      role: '애굽의 총리',
      alias: ['Joseph'],
      intro: '형들에게 팔려 애굽으로 갔으나 바로의 총리가 되어 가족을 살린 사람. 하나님께서 모든 것을 선으로 바꾸셨습니다.',
      stops: [
        { n: 1, place: '도단', lat: 32.41, lng: 35.24, event: '형들에게 미움을 받아 구덩이에 던져지고 팔려감', ref: '창 37:17-28', book: 1, ch: 37, v: 18 },
        { n: 2, place: '애굽', lat: 26.8, lng: 30.8, event: '보디발의 집에서 충성했으나 모함으로 옥에 갇힘', ref: '창 39:1-20', book: 1, ch: 39, v: 1 },
        { n: 3, place: '애굽', lat: 26.8, lng: 30.8, event: '바로의 꿈을 해석하고 애굽의 총리가 됨', ref: '창 41:14-45', book: 1, ch: 41, v: 14 },
        { n: 4, place: '고센', lat: 30.7, lng: 31.7, event: '형들과 아버지를 만나 고센 땅에 정착시킴', ref: '창 45:9-11', book: 1, ch: 45, v: 9 }
      ]
    },
    {
      id: 'moses', ko: '모세', en: 'Moses',
      role: '출애굽의 지도자',
      alias: ['Moses'],
      intro: '애굽의 궁정에서 자라 미디안 광야에서 부르심을 받은 사람. 이스라엘을 출애굽시켜 시내산에서 언약을 받았습니다.',
      stops: [
        { n: 1, place: '고센', lat: 30.7, lng: 31.7, event: '바로의 딸에게 건지어져 애굽의 궁정에서 자람', ref: '출 2:1-10', book: 2, ch: 2, v: 1 },
        { n: 2, place: '미디안', lat: 28.5, lng: 35.0, event: '애굽 사람을 죽이고 미디안으로 도망하여 양을 침', ref: '출 2:15-22', book: 2, ch: 2, v: 15 },
        { n: 3, place: '시내산', lat: 28.5392, lng: 33.975, event: '호렙산 떨기나무 불꽃 가운데 부르심을 받음', ref: '출 3:1-10', book: 2, ch: 3, v: 1 },
        { n: 4, place: '라암셋', lat: 30.8, lng: 31.2, event: '열 재앙과 유월절, 라암셋에서 출애굽', ref: '출 12:31-42', book: 2, ch: 12, v: 31 },
        { n: 5, place: '홍해', lat: 29.3, lng: 32.75, event: '홍해가 갈라져 마른 땅으로 건넘', ref: '출 14:21-31', book: 2, ch: 14, v: 21 },
        { n: 6, place: '시내산', lat: 28.5392, lng: 33.975, event: '십계명과 언약을 받음', ref: '출 20:1-17', book: 2, ch: 20, v: 1 },
        { n: 7, place: '가데스바네아', lat: 30.68, lng: 34.53, event: '정탐꾼의 불신으로 40년 광야 생활이 시작됨', ref: '민 13:1-33', book: 4, ch: 13, v: 1 },
        { n: 8, place: '느보산', lat: 31.768, lng: 35.725, event: '모압 땅에서 가나안을 바라보고 세상을 떠남', ref: '신 34:1-5', book: 5, ch: 34, v: 1 }
      ]
    },
    {
      id: 'joshua', ko: '여호수아', en: 'Joshua',
      role: '약속의 땅 정복자',
      alias: ['Joshua', '호세아'],
      intro: '모세의 후계자. 요단을 건너 가나안을 정복하고 땅을 나누어 주었습니다.',
      stops: [
        { n: 1, place: '요단강', lat: 31.84, lng: 35.55, event: '요단강 물이 갈라져 마른 땅으로 건넘', ref: '수 3:14-17', book: 6, ch: 3, v: 14 },
        { n: 2, place: '여리고', lat: 31.8568, lng: 35.4443, event: '여리고 성벽이 무너지고 라합의 집을 살림', ref: '수 6:1-25', book: 6, ch: 6, v: 1 },
        { n: 3, place: '아이성', lat: 31.92, lng: 35.27, event: '아이성을 정복함', ref: '수 8:1-29', book: 6, ch: 8, v: 1 },
        { n: 4, place: '기브온', lat: 31.846, lng: 35.186, event: '기브온과 언약하고 아모리 5왕을 격파, 해가 머묾', ref: '수 10:6-14', book: 6, ch: 10, v: 12 },
        { n: 5, place: '헤브론', lat: 31.5327, lng: 35.0998, event: '헤브론을 비롯한 남부 지역을 정복', ref: '수 10:36-37', book: 6, ch: 10, v: 36 },
        { n: 6, place: '세겜', lat: 32.213, lng: 35.281, event: '언약을 갱신하며 "오직 여호와만 섬기겠노라" 다짐', ref: '수 24:1-28', book: 6, ch: 24, v: 15 }
      ]
    },
    {
      id: 'david', ko: '다윗', en: 'David',
      role: '이스라엘의 위대한 왕',
      alias: ['David', '다윗 왕'],
      intro: '베들레헴의 목동에서 이스라엘의 왕이 된 사람. 하나님의 마음에 합한 자라 불렸고, 많은 시편을 남겼습니다.',
      stops: [
        { n: 1, place: '베들레헴', lat: 31.7054, lng: 35.2024, event: '목동 소년으로 사무엘에게 기름부음을 받음', ref: '삼상 16:1-13', book: 9, ch: 16, v: 13 },
        { n: 2, place: '엘라 골짜기', lat: 31.7, lng: 34.96, event: '골리앗을 물매 돌 하나로 쓰러뜨림', ref: '삼상 17:45-50', book: 9, ch: 17, v: 45 },
        { n: 3, place: '엔게디', lat: 31.452, lng: 35.385, event: '사울의 옷자락을 베고도 그를 죽이지 않음', ref: '삼상 24:1-7', book: 9, ch: 24, v: 4 },
        { n: 4, place: '헤브론', lat: 31.5327, lng: 35.0998, event: '유다 사람들의 왕으로 기름부음을 받음', ref: '삼하 2:1-4', book: 10, ch: 2, v: 1 },
        { n: 5, place: '예루살렘', lat: 31.7784, lng: 35.2354, event: '시온을 점령하고 언약궤를 옮겨 예루살렘을 수도로 삼음', ref: '삼하 5:6-10; 6:12-15', book: 10, ch: 6, v: 12 },
        { n: 6, place: '예루살렘', lat: 31.7784, lng: 35.2354, event: '압살롬의 난을 지나 왕으로 복귀함', ref: '삼하 19:9-15', book: 10, ch: 19, v: 9 }
      ]
    },
    {
      id: 'solomon', ko: '솔로몬', en: 'Solomon',
      role: '이스라엘의 왕 · 지혜의 왕',
      alias: ['Solomon'],
      intro: '다윗의 아들로 왕이 되어 성전을 지은 사람. 하나님께 지혜를 구해 이스라엘을 번성케 했으나 말년에 우상을 섬겼습니다.',
      stops: [
        { n: 1, place: '예루살렘', lat: 31.7784, lng: 35.2354, event: '성전을 짓고 완성하여 하나님께 봉헌', ref: '왕상 6:1-14; 8:22-30', book: 11, ch: 8, v: 22 },
        { n: 2, place: '에시온게벨', lat: 29.55, lng: 34.98, event: '홍해 에시온게벨에서 배를 만들어 오빌의 금을 실어옴', ref: '왕상 9:26-28', book: 11, ch: 9, v: 26 },
        { n: 3, place: '예루살렘', lat: 31.7784, lng: 35.2354, event: '시바의 여왕이 지혜를 듣고 감탄, 말년에 우상을 섬김', ref: '왕상 10:1-13; 11:1-13', book: 11, ch: 10, v: 1 }
      ]
    },
    {
      id: 'elijah', ko: '엘리야', en: 'Elijah',
      role: '불과 비의 선지자',
      alias: ['Elijah'],
      intro: '갈멜산에서 바알 선지자들과 대결한 선지자. 회리바람에 휩쓸려 승천하고, 변형산에서 모세와 함께 나타났습니다.',
      stops: [
        { n: 1, place: '그릿 시냇가', lat: 32.7, lng: 35.9, event: '요단 동편 그릿 시냇가에서 까마귀가 떡과 고기를 물어다 줌', ref: '왕상 17:2-7', book: 11, ch: 17, v: 2 },
        { n: 2, place: '사렙다', lat: 33.44, lng: 35.36, event: '사렙다 과부의 가루와 기름이 떨어지지 않고 아들을 살림', ref: '왕상 17:8-24', book: 11, ch: 17, v: 8 },
        { n: 3, place: '갈멜산', lat: 32.73, lng: 35.04, event: '바알 선지자 450명과 대결, 하늘에서 불이 내림', ref: '왕상 18:20-40', book: 11, ch: 18, v: 20 },
        { n: 4, place: '호렙산', lat: 28.5392, lng: 33.975, event: '세미한 소리 가운데 하나님을 만나고 엘리사를 부름', ref: '왕상 19:8-21', book: 11, ch: 19, v: 8 },
        { n: 5, place: '요단 동편', lat: 31.86, lng: 35.58, event: '엘리사와 요단을 건너 회리바람에 휩쓸려 승천', ref: '왕하 2:9-13', book: 12, ch: 2, v: 9 }
      ]
    },
    {
      id: 'jonah', ko: '요나', en: 'Jonah',
      role: '니느웨로 간 선지자',
      alias: ['Jonah'],
      intro: '다시스로 도망하다 물고기 뱃속에서 회개하고 니느웨로 간 선지자. 그의 선포를 듣고 니느웨가 회개했습니다.',
      stops: [
        { n: 1, place: '욥바', lat: 32.0533, lng: 34.752, event: '다시스로 도망하려고 배를 탄 항구', ref: '욘 1:1-3', book: 32, ch: 1, v: 3 },
        { n: 2, place: '큰 바다', lat: 34.4, lng: 29.8, event: '풍랑을 만나 물고기 뱃속에서 사흘 동안 기도', ref: '욘 1:4-17', book: 32, ch: 1, v: 17 },
        { n: 3, place: '니느웨', lat: 36.3594, lng: 43.152, event: '니느웨에서 40일 후 멸망을 선포, 왕과 백성이 회개', ref: '욘 3:1-10', book: 32, ch: 3, v: 1 },
        { n: 4, place: '니느웨', lat: 36.3594, lng: 43.152, event: '니느웨 동편 언덕에서 박 넝쿨 그늘로 하나님의 긍휼을 배움', ref: '욘 4:5-11', book: 32, ch: 4, v: 5 }
      ]
    },
    {
      id: 'jesus', ko: '예수', en: 'Jesus',
      role: '구원자 · 하나님의 아들',
      alias: ['예수님', '예수 그리스도', '그리스도', '메시아', 'Jesus', 'Christ'],
      intro: '베들레헴에서 태어나 십자가에서 죽으시고 사흘 만에 부활하신 구원자. "나는 길이요 진리요 생명이다"(요 14:6).',
      stops: [
        { n: 1, place: '베들레헴', lat: 31.7054, lng: 35.2024, event: '탄생 — 목자와 동방 박사의 경배', ref: '눅 2:1-20', book: 42, ch: 2, v: 1 },
        { n: 2, place: '나사렛', lat: 32.6996, lng: 35.3035, event: '나사렛에서 자라시며 회당에서 이사야의 글을 읽으심', ref: '눅 2:39-40; 4:16-21', book: 42, ch: 4, v: 16 },
        { n: 3, place: '요단강', lat: 31.84, lng: 35.55, event: '세례 요한에게 세례를 받으시고 하늘이 열림', ref: '마 3:13-17', book: 40, ch: 3, v: 13 },
        { n: 4, place: '가버나움', lat: 32.8808, lng: 35.575, event: '제자들을 부르시고 갈릴리 사역의 중심으로 삼음', ref: '마 4:18-22', book: 40, ch: 4, v: 18 },
        { n: 5, place: '예루살렘', lat: 31.7784, lng: 35.2354, event: '나귀를 타고 예루살렘에 입성하심(종려주일)', ref: '요 12:12-16', book: 43, ch: 12, v: 12 },
        { n: 6, place: '예루살렘', lat: 31.7784, lng: 35.2354, event: '십자가에 달리시고 사흘 만에 부활하심', ref: '눅 23:44-49; 24:1-7', book: 42, ch: 24, v: 1 },
        { n: 7, place: '예루살렘', lat: 31.7784, lng: 35.2354, event: '감람산에서 제자들이 보는 가운데 승천하심', ref: '행 1:9-11', book: 44, ch: 1, v: 9 }
      ]
    },
    {
      id: 'peter', ko: '베드로', en: 'Peter',
      role: '수제자 · 사도',
      alias: ['시몬', '게바', 'Simon', 'Peter', '사도 베드로'],
      intro: '갈릴리 어부 시몬. "주는 그리스도시요 살아 계신 하나님의 아들이시니이다"라고 고백하고 초대 교회의 사도가 되었습니다.',
      stops: [
        { n: 1, place: '가버나움', lat: 32.8808, lng: 35.575, event: '장모의 열병을 고침 받고 갈릴리 사역의 중심이 됨', ref: '마 8:14-15', book: 40, ch: 8, v: 14 },
        { n: 2, place: '가이사랴 빌립보', lat: 33.25, lng: 35.69, event: '"주는 그리스도시요 살아 계신 하나님의 아들이시니이다"', ref: '마 16:13-19', book: 40, ch: 16, v: 16 },
        { n: 3, place: '예루살렘', lat: 31.7784, lng: 35.2354, event: '예수를 세 번 부인함', ref: '눅 22:54-62', book: 42, ch: 22, v: 54 },
        { n: 4, place: '예루살렘', lat: 31.7784, lng: 35.2354, event: '오순절 성령 강림, 설교하여 삼천 명이 세례를 받음', ref: '행 2:1-41', book: 44, ch: 2, v: 1 },
        { n: 5, place: '욥바', lat: 32.0533, lng: 34.752, event: '다비다를 살리며 욥바에서 머묾', ref: '행 9:36-43', book: 44, ch: 9, v: 36 },
        { n: 6, place: '가이사랴', lat: 32.5, lng: 34.891, event: '고넬료의 집에서 이방인에게 복음을 전함', ref: '행 10:1-48', book: 44, ch: 10, v: 1 }
      ]
    },
    {
      id: 'paul', ko: '바울', en: 'Paul',
      role: '이방인의 사도',
      alias: ['사도 바울', '사울(바울)', 'Paul', 'Saul'],
      intro: '교회를 박해하던 사울이 다메섹 길에서 부활하신 예수를 만나 회심한 뒤, 이방인의 사도가 되어 복음을 전했습니다.',
      stops: [
        { n: 1, place: '예루살렘', lat: 31.7784, lng: 35.2354, event: '대제사장의 공문을 받아 다메섹으로 향함', ref: '행 9:1-2', book: 44, ch: 9, v: 1 },
        { n: 2, place: '다메섹', lat: 33.5138, lng: 36.2765, event: '길에서 부활하신 예수님을 만나 회심', ref: '행 9:3-19', book: 44, ch: 9, v: 3 },
        { n: 3, place: '아라비아', lat: 29.4, lng: 35.45, event: '아라비아로 갔다가 다시 다메섹으로 돌아옴', ref: '갈 1:15-17', book: 48, ch: 1, v: 15 },
        { n: 4, place: '안디옥', lat: 36.2021, lng: 36.1603, event: '바나바와 1년 동안 가르침 — "그리스도인"이라 처음 불림', ref: '행 11:25-26', book: 44, ch: 11, v: 25 },
        { n: 5, place: '구브로', lat: 35.1, lng: 33.2, event: '바나바와 1차 전도여행 — 구브로 섬에서 복음을 전함', ref: '행 13:4-12', book: 44, ch: 13, v: 4 },
        { n: 6, place: '루스드라', lat: 37.58, lng: 32.35, event: '앉은뱅이를 고치고 돌에 맞음', ref: '행 14:8-20', book: 44, ch: 14, v: 8 },
        { n: 7, place: '빌립보', lat: 41.0134, lng: 24.2864, event: '옥중에서 기도하고 찬양하니 간수가 회심', ref: '행 16:11-34', book: 44, ch: 16, v: 25 },
        { n: 8, place: '고린도', lat: 37.906, lng: 22.879, event: '천막을 만들며 1년 6개월 사역', ref: '행 18:1-11', book: 44, ch: 18, v: 1 },
        { n: 9, place: '에베소', lat: 37.9411, lng: 27.3417, event: '두란노 서원에서 날마다 강론', ref: '행 19:8-20', book: 44, ch: 19, v: 8 },
        { n: 10, place: '예루살렘', lat: 31.7784, lng: 35.2354, event: '성전에서 체포되어 백성 앞에서 변호', ref: '행 22:1-21', book: 44, ch: 22, v: 1 },
        { n: 11, place: '멜리데', lat: 35.898, lng: 14.514, event: '그레데 미항을 떠나 난파, 멜리데 섬에 상륙', ref: '행 28:1-6', book: 44, ch: 28, v: 1 },
        { n: 12, place: '로마', lat: 41.9028, lng: 12.4964, event: '로마에 이르러 셋집에 머물며 담대히 가르침', ref: '행 28:16-31', book: 44, ch: 28, v: 16 }
      ]
    }
  ],

  /* ------------------------------------------------------------
     인물 관계도 — 노드
     ------------------------------------------------------------ */
  people: {
    adam: { ko: '아담', role: '첫 사람', alias: ['Adam'], intro: '하나님이 흙으로 지으신 첫 사람. 한 사람의 불순종으로 죄가 세상에 들어왔습니다.' },
    noah: { ko: '노아', role: '의인 · 방주를 지은 자', alias: ['Noah'], intro: '은혜를 입어 방주를 지은 사람. 홍수 뒤 하나님께서 무지개로 언약을 세우셨습니다.' },
    abraham: { ko: '아브라함', role: '믿음의 조상', alias: ['아브람', 'Abram', 'Abraham'], intro: '갈대아 우르를 떠나 하나님이 약속한 가나안으로 간 사람. "여호와를 믿으니 그것을 의로 여기셨다"(창 15:6).', journey: true },
    sarah: { ko: '사라', role: '아브라함의 아내', alias: ['사래', 'Sarah', 'Sarai'], intro: '90세에 약속의 아들 이삭을 낳아 웃게 하였습니다. 히브리서 11장이 믿음의 어머니로 이름을 올립니다.' },
    isaac: { ko: '이삭', role: '약속의 아들', alias: ['Isaac'], intro: '아브라함과 사라가 늦은 나이에 얻은 약속의 아들. 모리아산에서 제물로 드려질 뻔했으나 숫양이 대신했습니다.', journey: true },
    rebecca: { ko: '리브가', role: '이삭의 아내', alias: ['Rebekah', 'Rebecca'], intro: '메소포타미아에서 우물가의 기도 응답으로 이삭에게 시집온 여인. 야곱과 에서의 어머니입니다.' },
    jacob: { ko: '야곱', role: '이스라엘의 조상', alias: ['이스라엘', 'Jacob', 'Israel'], intro: '이름이 이스라엘로 바뀐 사람. 얍복나루에서 하나님과 씨름했고 열두 아들의 아버지입니다.', journey: true },
    esau: { ko: '에서', role: '야곱의 쌍둥이 형', alias: ['Esau'], intro: '장자의 명분을 한 그릇 죽으로 판 사람. 에돔 족속의 조상입니다.' },
    rachel: { ko: '라헬', role: '야곱의 사랑한 아내', alias: ['Rachel'], intro: '야곱이 14년을 수고해 얻은 아내. 요셉과 베냐민의 어머니입니다.' },
    leah: { ko: '레아', role: '야곱의 첫째 아내', alias: ['Leah'], intro: '라헬의 언니. 야곱의 아내가 되어 르우벤부터 유다까지 여섯 아들과 딸 디나를 낳았습니다.' },
    joseph: { ko: '요셉', role: '애굽의 총리', alias: ['Joseph'], intro: '형들에게 팔려 애굽으로 갔으나 바로의 총리가 되어 가족을 살린 사람. 하나님께서 모든 것을 선으로 바꾸셨습니다.', journey: true },
    judah: { ko: '유다', role: '야곱의 넷째 아들 · 유다 지파의 조상', alias: ['Judah', '유다 지파'], intro: '레아가 낳은 야곱의 넷째 아들. 유다 지파의 조상으로 다윗과 예수 그리스도의 족보가 이어집니다.' },
    moses: { ko: '모세', role: '출애굽의 지도자', alias: ['Moses'], intro: '애굽의 궁정에서 자라 미디안 광야에서 부르심을 받은 사람. 이스라엘을 출애굽시켜 시내산에서 언약을 받았습니다.', journey: true },
    aaron: { ko: '아론', role: '모세의 형 · 첫 대제사장', alias: ['Aaron'], intro: '모세의 말을 대신한 형. 이스라엘의 첫 대제사장입니다.' },
    miriam: { ko: '미리암', role: '모세의 누나 · 선지자', alias: ['Miriam'], intro: '홍해를 건넌 뒤 노래로 하나님을 찬양한 선지자. 모세의 누나입니다.' },
    pharaoh: { ko: '바로', role: '출애굽 때의 애굽 왕', alias: ['Pharaoh', '애굽 왕'], intro: '이스라엘을 억압한 애굽 왕. 열 재앙 뒤에야 이스라엘을 보내게 됩니다.' },
    joshua: { ko: '여호수아', role: '약속의 땅 정복자', alias: ['Joshua', '호세아'], intro: '모세의 후계자. 요단을 건너 가나안을 정복하고 땅을 나누어 주었습니다.', journey: true },
    caleb: { ko: '갈렙', role: '믿음의 정탐꾼', alias: ['Caleb'], intro: '가데스바네아에서 홀로 "올라가서 차지하자"고 한 정탐꾼. 85세에 헤브론을 얻었습니다.' },
    samuel: { ko: '사무엘', role: '마지막 사사 · 선지자', alias: ['Samuel'], intro: '한나의 기도로 태어난 선지자. 이스라엘의 마지막 사사이며 사울과 다윗에게 기름을 부었습니다.' },
    saul: { ko: '사울', role: '이스라엘 초대 왕', alias: ['Saul', '사울 왕'], intro: '이스라엘의 첫 왕. 겸손하게 시작했으나 불순종으로 왕위를 잃었고, 다윗을 시기하여 쫓아다녔습니다.' },
    jonathan: { ko: '요나단', role: '사울의 아들 · 다윗의 벗', alias: ['Jonathan'], intro: '왕의 아들이지만 다윗을 사랑하여 겉옷과 칼까지 내어 준 친구. "그의 사랑은 여인의 사랑보다 놀라웠다."' },
    david: { ko: '다윗', role: '이스라엘의 위대한 왕', alias: ['David', '다윗 왕'], intro: '베들레헴의 목동에서 이스라엘의 왕이 된 사람. 하나님의 마음에 합한 자라 불렸고, 많은 시편을 남겼습니다.', journey: true },
    jesse: { ko: '이새', role: '다윗의 아버지', alias: ['Jesse'], intro: '베들레헴 사람. 아들 여덟 중 막내 다윗이 사무엘에게 기름부음을 받았습니다.' },
    goliath: { ko: '골리앗', role: '블레셋의 거인 장수', alias: ['Goliath'], intro: '가드 출신의 블레셋 장수. 40일간 이스라엘을 위협했으나 소년 다윗의 돌팔매에 쓰러졌습니다.' },
    michal: { ko: '미갈', role: '사울의 딸 · 다윗의 아내', alias: ['Michal'], intro: '다윗을 사랑해 창문으로 달아나게 도왔으나, 후에는 언약궤 앞에서 춤추는 다윗을 업신여긴 사울의 딸.' },
    abigail: { ko: '아비가일', role: '다윗의 아내', alias: ['Abigail'], intro: '나발의 아내였으나 지혜롭게 다윗을 만나 그를 말렸고, 후에 다윗의 아내가 된 갈멜의 여인.' },
    nabal: { ko: '나발', role: '갈멜의 부유한 목축업자', alias: ['Nabal'], intro: '다윗의 부탁을 거절하고 모욕한 미련한 부자. 아내 아비가일의 지혜로 재앙을 면했습니다.' },
    bathsheba: { ko: '밧세바', role: '다윗의 아내 · 솔로몬의 어머니', alias: ['Bathsheba'], intro: '헷 사람 우리아의 아내였으나 다윗과 통간한 뒤 솔로몬을 낳았습니다. 후에 아들 솔로몬의 왕위를 위해 나섰습니다.' },
    uriah: { ko: '우리아', role: '헷 사람 군인', alias: ['Uriah'], intro: '다윗의 충성스러운 부하 장교. 아내 밧세바를 탐낸 다윗의 계략으로 전장에서 죽었습니다.' },
    nathan: { ko: '나단', role: '선지자', alias: ['Nathan'], intro: '다윗의 죄를 "당신이 그 사람이라"고 책망한 선지자. 밧세바를 통해 솔로몬의 왕위를 도왔습니다.' },
    absalom: { ko: '압살롬', role: '다윗의 아들', alias: ['Absalom'], intro: '용모가 준수한 다윗의 아들. 반역하여 아버지를 쫓았으나, 상수리나무에 머리카락이 걸려 죽었습니다.' },
    joab: { ko: '요압', role: '다윗의 군대 장관', alias: ['Joab'], intro: '다윗을 도와 이스라엘을 통일한 군대 장관. 압살롬을 죽이고, 끝내 솔로몬에 의해 처형되었습니다.' },
    solomon: { ko: '솔로몬', role: '이스라엘의 왕 · 지혜의 왕', alias: ['Solomon'], intro: '다윗의 아들로 왕이 되어 성전을 지은 사람. 하나님께 지혜를 구해 이스라엘을 번성케 했으나 말년에 우상을 섬겼습니다.', journey: true },
    ahab: { ko: '아합', role: '북이스라엘의 왕', alias: ['Ahab'], intro: '이세벨을 아내로 맞아 바알 숭배를 들여온 북왕국의 왕. 엘리야와 맞섰습니다.' },
    jezebel: { ko: '이세벨', role: '아합의 아내', alias: ['Jezebel'], intro: '시돈 왕의 딸. 바알을 섬기게 하고 엘리야를 죽이려 한 왕비입니다.' },
    naboth: { ko: '나봇', role: '포도원 주인', alias: ['Naboth', '나봇의 포도원'], intro: '조상의 기업을 지키려다 이세벨의 궤계로 돌에 맞아 죽은 이스라엘 사람.' },
    elijah: { ko: '엘리야', role: '불과 비의 선지자', alias: ['Elijah'], intro: '갈멜산에서 바알 선지자들과 대결한 선지자. 회리바람에 휩쓸려 승천하고, 변형산에서 모세와 함께 나타났습니다.', journey: true },
    elisha: { ko: '엘리사', role: '엘리야의 후계자', alias: ['Elisha'], intro: '엘리야의 겉옷을 받은 선지자. 갑절의 영감으로 많은 이적을 행하며 북이스라엘에서 사역했습니다.' },
    ahaz: { ko: '아하스', role: '남유다의 왕', alias: ['Ahaz'], intro: '이사야가 임마누엘 예언을 전한 유다의 왕. 앗수르를 의지하려 했습니다.' },
    hezekiah: { ko: '히스기야', role: '남유다의 선한 왕', alias: ['Hezekiah'], intro: '산 위의 히스기야라 불린 선한 왕. 기도로 병을 고침 받고 이사야의 말을 들었습니다.' },
    isaiah: { ko: '이사야', role: '복음의 선지자', alias: ['Isaiah'], intro: '메시아의 고난과 영광을 가장 많이 예언한 선지자. "처녀가 잉태하여 아들을 낳으리니"(사 7:14).' },
    jeremiah: { ko: '예레미야', role: '눈물의 선지자', alias: ['Jeremiah'], intro: '유다의 멸망을 예언하며 눈물로 외친 선지자. 새 언약을 예고했습니다(렘 31:31).' },
    daniel: { ko: '다니엘', role: '포로 시대의 선지자', alias: ['Daniel'], intro: '바벨론 포로로 끌려가 왕의 꿈을 해석하고, 사자 굴에서도 하나님을 의지한 선지자.' },
    jesus: { ko: '예수', role: '구원자 · 하나님의 아들', alias: ['예수님', '예수 그리스도', '그리스도', '메시아', 'Jesus', 'Christ'], intro: '베들레헴에서 태어나 십자가에서 죽으시고 사흘 만에 부활하신 구원자. "나는 길이요 진리요 생명이다"(요 14:6).', journey: true },
    mary: { ko: '마리아', role: '예수의 어머니', alias: ['예수의 어머니', 'Mary'], intro: '성령으로 잉태하여 예수를 낳은 나사렛의 여인. 순종의 어머니입니다.' },
    john_baptist: { ko: '세례 요한', role: '광야의 소리', alias: ['세례 요한', 'John the Baptist'], intro: '요단강에서 회개와 세례를 전하며 예수님을 "하나님의 어린양"으로 가리킨 선지자.' },
    peter: { ko: '베드로', role: '수제자 · 사도', alias: ['시몬', '게바', 'Simon', 'Peter', '사도 베드로'], intro: '갈릴리 어부 시몬. "주는 그리스도시요 살아 계신 하나님의 아들이시니이다"라고 고백하고 초대 교회의 사도가 되었습니다.', journey: true },
    andrew: { ko: '안드레', role: '베드로의 형제 · 첫 제자', alias: ['Andrew'], intro: '세례 요한의 제자였다가 예수를 따랐고, 형 시몬 베드로를 예수께 인도한 사람.' },
    john: { ko: '사도 요한', role: '사랑하시는 제자', alias: ['요한', 'John', '사도 요한'], intro: '세베대의 아들. 요한복음과 세 편의 서신, 요한계시록을 기록했고 예수께서 그에게 어머니를 부탁했습니다.' },
    james: { ko: '사도 야고보', role: '세베대의 아들', alias: ['야고보', 'James', '세베대의 아들'], intro: '사도 요한의 형제. 예수님의 열두 제자 중 한 사람으로, 초대 교회 첫 순교자입니다.' },
    judas: { ko: '가룟 유다', role: '예수를 판 제자', alias: ['가룟 유다', '유다', 'Judas'], intro: '예수를 은 삼십에 넘기고 스스로 목숨을 끊은 열둘 중 하나. 제자들 사이에서 돈궤를 맡았습니다.' },
    caiaphas: { ko: '가야바', role: '대제사장', alias: ['Caiaphas', '대제사장'], intro: '예수를 신성모독으로 정죄하고 빌라도에게 넘긴 그 해의 대제사장.' },
    mary_magdalene: { ko: '막달라 마리아', role: '부활의 첫 목격자', alias: ['막달라 마리아', 'Magdalene', 'Mary Magdalene'], intro: '일곱 귀신이 나간 뒤 예수를 좇은 여인. 부활하신 예수를 처음으로 만나 소식을 전했습니다.' },
    paul: { ko: '바울', role: '이방인의 사도', alias: ['사도 바울', '사울(바울)', 'Paul', 'Saul'], intro: '교회를 박해하던 사울이 다메섹 길에서 부활하신 예수를 만나 회심한 뒤, 이방인의 사도가 되어 복음을 전했습니다.', journey: true },
    barnabas: { ko: '바나바', role: '위로의 아들 · 바울의 동역자', alias: ['Barnabas'], intro: '본명 요셉. 제자들에게 재산을 나누어 준 위로의 사람. 회심한 사울을 사도들에게 소개하고 전도여행을 함께했습니다.' },
    silas: { ko: '실라', role: '바울의 동역자', alias: ['Silas', '실바누스'], intro: '예루살렘 교회가 바울과 함께 보낸 선지자. 빌립보 옥중에서 기도하며 찬양했고, 바울과 2차 전도여행을 함께했습니다.' },
    timothy: { ko: '디모데', role: '바울의 영적인 아들', alias: ['Timothy'], intro: '루스드라 출신의 젊은 제자. 할머니 로이스와 어머니 유니게의 믿음을 이어받아 바울의 동역자가 되었습니다.' },
    stephen: { ko: '스데반', role: '첫 순교자', alias: ['Stephen'], intro: '얼굴이 천사의 얼굴 같았던 집사. 산헤드린 앞에서 증언하고 돌에 맞아 순교한 첫 순교자입니다.' },
    gamaliel: { ko: '가말리엘', role: '바리새인 율법 교사', alias: ['Gamaliel'], intro: '바울의 스승. 사도들을 죽이지 말고 기다려 보라고 권한 존경받는 율법 교사입니다.' }
  },

  /* ------------------------------------------------------------
     인물 관계도 — 연결(엣지)
     [a, b, 종류, a에서 본 b의 관계, b에서 본 a의 관계]
     ------------------------------------------------------------ */
  edges: [
    /* --- 족장 가문 --- */
    ['adam', 'noah', 'family', '10대손', '조상 아담'],
    ['noah', 'abraham', 'family', '10대손', '조상 노아'],
    ['adam', 'jesus', 'promise', '마지막 아담', '첫 사람 아담'],
    ['abraham', 'sarah', 'family', '아내', '남편'],
    ['abraham', 'isaac', 'family', '아들', '아버지'],
    ['abraham', 'jacob', 'family', '손자', '할아버지'],
    ['abraham', 'joseph', 'family', '증손자', '조상 아브라함'],
    ['sarah', 'isaac', 'family', '아들', '어머니'],
    ['sarah', 'jacob', 'family', '손자', '할머니'],
    ['isaac', 'rebecca', 'family', '아내', '남편'],
    ['isaac', 'jacob', 'family', '아들', '아버지'],
    ['isaac', 'esau', 'family', '아들', '아버지'],
    ['rebecca', 'jacob', 'family', '아들', '어머니'],
    ['rebecca', 'esau', 'family', '아들', '어머니'],
    ['jacob', 'esau', 'family', '쌍둥이 형', '쌍둥이 동생'],
    ['jacob', 'rachel', 'family', '아내', '남편'],
    ['jacob', 'leah', 'family', '아내', '남편'],
    ['rachel', 'leah', 'family', '언니', '동생'],
    ['jacob', 'joseph', 'family', '아들', '아버지'],
    ['rachel', 'joseph', 'family', '아들', '어머니'],
    ['leah', 'judah', 'family', '아들', '어머니'],
    ['jacob', 'judah', 'family', '아들', '아버지'],
    ['joseph', 'judah', 'family', '형', '동생'],

    /* --- 모세와 출애굽 --- */
    ['aaron', 'moses', 'family', '동생 모세', '형 아론'],
    ['miriam', 'moses', 'family', '동생 모세', '누나 미리암'],
    ['miriam', 'aaron', 'family', '동생 아론', '누나 미리암'],
    ['moses', 'joshua', 'mentor', '후계자 여호수아', '스승 모세'],
    ['moses', 'caleb', 'friend', '믿음의 정탐꾼', '출애굽의 지도자'],
    ['joshua', 'caleb', 'friend', '믿음의 동역자', '믿음의 동역자'],
    ['moses', 'pharaoh', 'enemy', '자신을 대적한 왕', '출애굽의 지도자'],
    ['aaron', 'pharaoh', 'enemy', '자신이 대적한 왕', '모세를 대신한 형'],

    /* --- 사울 · 다윗 시대 --- */
    ['samuel', 'saul', 'prophet', '기름부은 왕', '기름부은 선지자'],
    ['samuel', 'david', 'prophet', '기름부은 왕', '기름부은 선지자'],
    ['saul', 'david', 'enemy', '쫓아낸 사위', '자신을 쫓은 장인'],
    ['saul', 'jonathan', 'family', '아들', '아버지'],
    ['saul', 'michal', 'family', '딸', '아버지'],
    ['jonathan', 'michal', 'family', '여동생', '오빠'],
    ['david', 'jonathan', 'friend', '가장 가까운 벗', '가장 가까운 벗'],
    ['david', 'jesse', 'family', '아버지', '아들'],
    ['jesse', 'solomon', 'family', '손자', '할아버지 이새'],
    ['david', 'goliath', 'enemy', '쓰러뜨린 장수', '자신을 이긴 소년'],
    ['saul', 'goliath', 'enemy', '두려워한 장수', '이스라엘의 왕'],
    ['david', 'michal', 'family', '아내', '남편'],
    ['david', 'abigail', 'family', '아내', '남편'],
    ['abigail', 'nabal', 'family', '남편', '아내'],
    ['david', 'nabal', 'enemy', '자신을 욕한 부자', '죽이려 한 다윗'],
    ['david', 'bathsheba', 'family', '아내', '남편'],
    ['bathsheba', 'uriah', 'family', '남편', '아내'],
    ['david', 'uriah', 'enemy', '죽게 한 부하 장교', '자신을 죽게 한 왕'],
    ['david', 'absalom', 'family', '아들', '아버지'],
    ['david', 'solomon', 'family', '아들', '아버지'],
    ['bathsheba', 'solomon', 'family', '아들', '어머니'],
    ['absalom', 'solomon', 'family', '이복 형', '이복 동생'],
    ['david', 'nathan', 'prophet', '책망한 선지자', '책망한 선지자'],
    ['nathan', 'bathsheba', 'prophet', '솔로몬의 어머니', '왕위를 알려 준 이'],
    ['nathan', 'solomon', 'prophet', '왕위를 도운 왕', '왕위를 도운 이'],
    ['david', 'joab', 'friend', '군대 장관', '주군 다윗'],
    ['joab', 'absalom', 'enemy', '반역한 왕자', '자기를 죽인 장군'],
    ['solomon', 'joab', 'enemy', '처형한 군대장관', '자신을 처형한 왕'],
    ['david', 'jesus', 'promise', '다윗의 자손', '조상 다윗'],

    /* --- 왕국과 선지자들 --- */
    ['ahab', 'jezebel', 'family', '아내', '남편'],
    ['elijah', 'ahab', 'prophet', '자신을 대적한 왕', '맞선 선지자'],
    ['elisha', 'ahab', 'prophet', '스승을 대적한 왕', '엘리야의 후계자'],
    ['elijah', 'jezebel', 'enemy', '자신을 쫓은 왕비', '맞선 선지자'],
    ['elisha', 'jezebel', 'enemy', '스승을 쫓은 왕비', '아합 집의 심판자'],
    ['ahab', 'naboth', 'enemy', '탐낸 포도원 주인', '포도원을 탐낸 왕'],
    ['jezebel', 'naboth', 'enemy', '죽인 포도원 주인', '자신을 죽인 왕비'],
    ['elijah', 'elisha', 'mentor', '후계자 엘리사', '스승 엘리야'],
    ['isaiah', 'ahaz', 'prophet', '예언을 받은 왕', '임마누엘 예언자'],
    ['ahaz', 'hezekiah', 'family', '아들', '아버지'],
    ['isaiah', 'hezekiah', 'prophet', '기도를 전한 왕', '병 고침을 전한 이'],
    ['isaiah', 'jesus', 'prophet', '예언한 메시아', '메시아 예언자'],
    ['jeremiah', 'daniel', 'friend', '뜻 깨달은 후배', '예언의 선배'],
    ['jeremiah', 'jesus', 'prophet', '새 언약의 주', '새 언약 예언자'],
    ['daniel', 'jesus', 'prophet', '인자로 오시는 이', '인자를 본 선지자'],

    /* --- 예수와 제자들 --- */
    ['jesus', 'mary', 'family', '어머니', '아들'],
    ['jesus', 'john_baptist', 'prophet', '광야의 소리', '하나님의 어린양'],
    ['john_baptist', 'elijah', 'prophet', '엘리야로 온 자', '오리라 한 엘리야'],
    ['john_baptist', 'andrew', 'mentor', '먼저 따른 제자', '처음 따른 스승'],
    ['jesus', 'peter', 'mentor', '수제자 베드로', '스승 예수'],
    ['jesus', 'andrew', 'mentor', '베드로의 형제', '스승 예수'],
    ['jesus', 'john', 'mentor', '사랑하시는 제자', '스승 예수'],
    ['jesus', 'james', 'mentor', '세베대의 아들', '스승 예수'],
    ['jesus', 'mary_magdalene', 'mentor', '부활의 증인', '스승 예수'],
    ['jesus', 'paul', 'mentor', '이방인의 사도', '길에서 부르신 주'],
    ['jesus', 'stephen', 'mentor', '첫 순교자', '자신을 영접한 주'],
    ['jesus', 'caiaphas', 'enemy', '정죄한 대제사장', '정죄한 예수'],
    ['jesus', 'judas', 'enemy', '예수를 판 제자', '자신이 판 스승'],
    ['andrew', 'peter', 'family', '동생 시몬', '형 안드레'],
    ['james', 'john', 'family', '동생 요한', '형 야고보'],
    ['john', 'mary', 'friend', '예수의 어머니', '부탁받은 제자'],
    ['mary', 'mary_magdalene', 'friend', '십자가 곁의 여인', '십자가 곁의 여인'],
    ['peter', 'john', 'friend', '사랑하시는 제자', '교회의 동역자'],
    ['judas', 'caiaphas', 'enemy', '찾아간 대제사장', '예수를 판 제자'],

    /* --- 초대 교회 --- */
    ['paul', 'gamaliel', 'mentor', '율법의 스승', '가르친 제자 사울'],
    ['gamaliel', 'peter', 'friend', '공회에 선 사도', '사도를 살린 교사'],
    ['paul', 'stephen', 'enemy', '박해한 순교자', '박해자 사울'],
    ['paul', 'barnabas', 'friend', '나를 소개한 이', '전도여행 동역자'],
    ['barnabas', 'peter', 'friend', '예루살렘의 사도', '위로의 아들'],
    ['peter', 'paul', 'friend', '이방인의 사도', '할례자의 사도'],
    ['paul', 'silas', 'friend', '전도여행 동역자', '나를 이끈 사도'],
    ['peter', 'silas', 'friend', '편지를 기록한 이', '나를 보낸 사도'],
    ['paul', 'timothy', 'friend', '영적인 아들', '스승 사도 바울'],
    ['silas', 'timothy', 'friend', '전도여행 동료', '전도여행의 선배']
  ]
};
