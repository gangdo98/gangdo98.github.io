/* 토실이 태교 및 놀이방 — 화면에 쓰는 고정 목록
   동화책: https://fairytalez.com/ko/short-fairy-tales-for-kids/ 페이지에 실제로 실린
           한국어 짧은 동화 32편 (2026-11-30 확인, 주소 모두 200). 가짜 링크 없음.
   음악  : 유튜브 '검색' 주소로 연결 (특정 영상이 사라져도 검색 결과는 남음)          */
window.PLAYROOM = {
  fairyTalez: 'https://fairytalez.com/ko/short-fairy-tales-for-kids/',

  groups: [
    { id: 'five', name: '5분짜리 이야기', note: '저녁 먹기 전, 집을 나서기 전에 후딱' },
    { id: 'ten', name: '10분짜리 이야기', note: '조금 더 길게, 이야기에 푹' },
    { id: 'classic', name: '누구나 아는 고전 10편', note: '읽는 시간이 조금 더 걸려요' },
    { id: 'night', name: '잠자리 동화', note: '무섭거나 폭력적인 장면 없이 잔잔하게' }
  ],

  stories: [
    /* ── 5분짜리 ── */
    { id: 'shepherd-boy', group: 'five', title: '양치기 소년', author: '이솝 우화', min: 1,
      line: '거짓말을 하면 결국 아무도 믿어 주지 않아요.',
      url: 'https://fairytalez.com/ko/양치기-소년/' },
    { id: 'lion-mouse', group: 'five', title: '사자와 쥐', author: '이솝 우화', min: 1,
      line: '작은 쥐가 거대한 사자의 은혜를 갚습니다.',
      url: 'https://fairytalez.com/ko/사자와-쥐/' },
    { id: 'hare-tortoise', group: 'five', title: '토끼와 거북이', author: '이솝 우화', min: 1,
      line: '빠름보다 꾸준함이 이기는 이야기.',
      url: 'https://fairytalez.com/ko/토끼와-거북이/' },
    { id: 'ant-grasshopper', group: 'five', title: '개미와 메뚜기', author: '이솝 우화', min: 1,
      line: '미리 준비하는 마음에 대한 우화.',
      url: 'https://fairytalez.com/ko/개미와-메뚜기/' },
    { id: 'princess-pea', group: 'five', title: '공주와 완두콩', author: '한스 크리스티안 안데르센', min: 2,
      line: '완두콩 하나가 진짜 공주임을 증명할 수 있을까요?',
      url: 'https://fairytalez.com/ko/공주와-완두콩/' },
    { id: 'elves-shoemaker', group: 'five', title: '엘프와 제화공', author: '그림 형제', min: 4,
      line: '밤새 신발을 지어 주는 착한 엘프들.',
      url: 'https://fairytalez.com/ko/엘프와-구두-수선공/' },
    { id: 'red-hood-perrault', group: 'five', title: '빨간 모자', author: '샤를 페로', min: 4,
      line: '숲길에 소녀와 간식 바구니, 그리고 늑대 한 마리.',
      url: 'https://fairytalez.com/ko/작은-빨간-승마-후드/' },
    { id: 'three-pigs', group: 'five', title: '아기 돼지 삼형제', author: '조셉 제이콥스', min: 5,
      line: '집 세 채, 늑대 한 마리, 그리고 튼튼한 집의 교훈.',
      url: 'https://fairytalez.com/ko/아기-돼지-삼형제-이야기/' },

    /* ── 10분짜리 ── */
    { id: 'match-girl', group: 'ten', title: '성냥팔이 소녀', author: '한스 크리스티안 안데르센', min: 6,
      line: '추운 겨울밤, 희망을 노래하는 이야기.',
      url: 'https://fairytalez.com/ko/성냥팔이-소녀/' },
    { id: 'gingerbread-man', group: 'ten', title: '진저브레드맨', author: '미국 민담', min: 6,
      line: '"달려, 달려, 최대한 빨리!" 절대 잡히지 않을 쿠키.',
      url: 'https://fairytalez.com/ko/진저브레드맨/' },
    { id: 'bremen', group: 'ten', title: '브레멘 음악대', author: '그림 형제', min: 7,
      line: '늙은 동물 넷이 음악가가 되려고 길을 나섭니다.',
      url: 'https://fairytalez.com/ko/브레멘-음악대/' },
    { id: 'emperors-clothes', group: 'ten', title: '황제의 새 옷', author: '한스 크리스티안 안데르센', min: 7,
      line: '사기꾼 둘, 황제 하나, 그리고 정직한 아이 하나.',
      url: 'https://fairytalez.com/ko/황제의-새-옷/' },
    { id: 'rumpelstiltskin', group: 'ten', title: '럼펠스틸츠킨', author: '그림 형제', min: 7,
      line: '방앗간 주인의 딸과 수수께끼 같은 작은 남자.',
      url: 'https://fairytalez.com/ko/럼펠스틸츠킨/' },
    { id: 'goldilocks', group: 'ten', title: '곰 세 마리 이야기', author: '조셉 제이콥스', min: 8,
      line: '골디락스 원작 — 「금발의 미녀와 세 마리 곰들」과 같은 이야기예요.',
      url: 'https://fairytalez.com/ko/세-마리-곰-이야기/' },
    { id: 'rapunzel', group: 'ten', title: '라푼젤', author: '그림 형제', min: 8,
      line: '아주 긴 머리카락을 가진 소녀가 탑에 갇혀 있어요.',
      url: 'https://fairytalez.com/ko/라푼젤/' },
    { id: 'puss-in-boots', group: 'ten', title: '장화 신은 고양이', author: '샤를 페로', min: 10,
      line: '영리한 고양이가 주인을 후작으로 만들어 줍니다.',
      url: 'https://fairytalez.com/ko/마스터-캣-푸스-부츠/' },
    { id: 'tin-soldier', group: 'ten', title: '용감한 주석 병정', author: '한스 크리스티안 안데르센', min: 10,
      line: '다리가 하나뿐인 장난감 병정의 조용한 여정.',
      url: 'https://fairytalez.com/ko/굳건한-양철-병정/' },
    { id: 'golden-goose', group: 'ten', title: '황금 거위', author: '앤드류 랭', min: 10,
      line: '만지는 사람을 꼼짝 못 하게 만드는 황금 거위.',
      url: 'https://fairytalez.com/ko/황금-거위/' },

    /* ── 고전 10편 ── */
    { id: 'cinderella', group: 'classic', title: '신데렐라', author: '앤드류 랭', min: 14,
      line: '요정 대모, 호박 마차, 그리고 유리 구두.',
      url: 'https://fairytalez.com/ko/신데렐라의-작은-유리-구두/' },
    { id: 'snow-white', group: 'classic', title: '백설 공주', author: '그림 형제', min: 17,
      line: '마법 거울과 숲 속의 일곱 난쟁이.',
      url: 'https://fairytalez.com/ko/작은-백설-공주/' },
    { id: 'red-hood-grimm', group: 'classic', title: '빨간 모자 (그림 형제 판)', author: '그림 형제', min: 8,
      line: '사냥꾼이 소녀와 할머니를 구해 주는 판본.',
      url: 'https://fairytalez.com/ko/빨간-모자-그림/' },
    { id: 'hansel-gretel', group: 'classic', title: '헨젤과 그레텔', author: '그림 형제', min: 16,
      line: '숲에서 길을 잃은 남매가 만난 빵과 케이크의 집.',
      url: 'https://fairytalez.com/ko/헨젤과-그레텔/' },
    { id: 'jack-beanstalk', group: 'classic', title: '잭과 콩나무', author: '조셉 제이콥스', min: 14,
      line: '마법의 콩, 구름 속 왕국, 그리고 거인.',
      url: 'https://fairytalez.com/ko/잭과-콩나무/' },
    { id: 'briar-rose', group: 'classic', title: '잠자는 숲속의 공주', author: '그림 형제', min: 7,
      line: '저주, 백 년의 잠, 가시덤불 뒤의 성.',
      url: 'https://fairytalez.com/ko/브라-이어-로즈/' },
    { id: 'beauty-beast', group: 'classic', title: '미녀와 야수', author: '앤드류 랭', min: 40,
      line: '겉모습 너머의 진짜 모습을 보는 이야기 (조금 길어요).',
      url: 'https://fairytalez.com/ko/미녀-야수/' },
    { id: 'frog-prince', group: 'classic', title: '개구리 왕자', author: '그림 형제', min: 8,
      line: '황금 공을 우물에 빠뜨린 공주와 개구리.',
      url: 'https://fairytalez.com/ko/개구리-왕-또는-철의-헨리/' },
    { id: 'ugly-duckling', group: 'classic', title: '미운 오리 새끼', author: '한스 크리스티안 안데르센', min: 22,
      line: '놀림받던 새가 자라서 아름다운 백조가 됩니다.',
      url: 'https://fairytalez.com/ko/미운-오리새끼/' },

    /* ── 잠자리 동화 ── */
    { id: 'little-red-hen', group: 'night', title: '작은 빨간 암탉', author: '미국 민담', min: 7,
      line: '빵을 먹을 때가 되기 전까지는 아무도 돕지 않아요.',
      url: 'https://fairytalez.com/ko/작은-붉은-암탉/' },
    { id: 'henny-penny', group: 'night', title: '치킨 리틀 (헤니페니)', author: '조셉 제이콥스', min: 4,
      line: '도토리 하나가 떨어지자 농장이 아수라장.',
      url: 'https://fairytalez.com/ko/헤니-페니/' },
    { id: 'stone-soup', group: 'night', title: '스톤 스프', author: '스웨덴 민화', min: 1,
      line: '못 하나로 시작해서 잔치를 벌이는 병사.',
      url: 'https://fairytalez.com/ko/돌멩이-수프--못-국물/' },
    { id: 'snow-rose', group: 'night', title: '흰눈이와 빨간 장미', author: '그림 형제', min: 10,
      line: '두 자매와 집 앞에 나타난 곰, 그리고 우정.',
      url: 'https://fairytalez.com/ko/백설과-장미-2/' },
    { id: 'fox-grapes', group: 'night', title: '여우와 포도', author: '이솝 우화', min: 1,
      line: '손이 닿지 않는 포도는 탐낼 가치가 없다고?',
      url: 'https://fairytalez.com/ko/the-fox-and-the-grapes/' }
  ],

  /* 아빠 태담 동화 — 새싹이 아빠의 이야기 보따리 */
  daddyStory: {
    name: '새싹이 아빠의 이야기 보따리',
    url: 'https://new-baby.net/',
    note: '3~5분 아빠 태담 동화 · 태명 맞춤 · 자동 스크롤',
    desc: '아빠 목소리로 읽어 주기 좋게 다듬은 전래동화. 태명을 넣으면 이야기 속에서 토실이를 불러 줘요.'
  },

  /* 게임존 — 앞으로 계속 추가 */
  games: [
    {
      id: 'hit-stay',
      name: 'HIT, STAY',
      emoji: '🎲',
      tag: '실시간 멀티 2~5인',
      desc: '방 코드로 2~5인, AI 봇과 혼자 대전',
      url: 'https://gangdo98.github.io/hit-stay/',
      cta: '게임 열기',
      live: true
    },
    {
      id: 'find-diff',
      name: '달라진 그림 찾기',
      emoji: '🔍',
      tag: '데블스 플랜3 유배지 · 실시간 대전',
      desc: '3분 관찰 뒤 달라진 5곳, 방 코드 대전',
      url: 'https://gangdo98.github.io/find-diff/',
      cta: '게임 열기',
      live: true
    },
    {
      id: 'spot-diff',
      name: '그냥 틀린그림찾기',
      emoji: '🕹️',
      tag: '오락실 · 생명 5개 · 2인 온라인 대전',
      desc: '생명 5개로 틀린그림 2인 대전',
      url: 'https://gangdo98.github.io/spot-diff/',
      cta: '게임 열기',
      live: true
    },
    {
      id: 'tosildoku',
      name: '토실도쿠',
      emoji: '🧩',
      tag: '논리 퍼즐 · 5,500판 · 데일리 · 2인 온라인',
      desc: '한 줄·한 칸·한 색에 토실이 한 마리, 서로 닿지 않게',
      url: 'https://gangdo98.github.io/tosildoku/',
      cta: '게임 열기',
      live: true
    },
    {
      id: 'memory-card',
      name: '토실이 메모리 카드',
      emoji: '🃏',
      tag: '같은 그림 짝맞추기 · 혼자/둘이/온라인',
      desc: '짝 맞추기, 한 폰서 번갈아·두 폰 대전',
      url: 'https://gangdo98.github.io/memory-card/',
      cta: '게임 열기',
      live: true
    },
    {
      id: 'shooter',
      name: '토실이 비행기 슈팅',
      emoji: '✈️',
      tag: '하늘 슈팅 · 장비 업그레이드 · 2인 온라인',
      desc: '구름 몬스터를 물리치고 별젤리로 장비를 키워요',
      url: 'https://gangdo98.github.io/shooter/',
      cta: '게임 열기',
      live: true
    },
    {
      id: 'defense',
      name: '토실이 디펜스',
      emoji: '🛡️',
      tag: '타워 디펜스 · 별똥별 필살기 · 2인 온라인',
      desc: '텃밭 길을 지켜라, 토실이 타워 5종과 슬롯 보너스',
      url: 'https://gangdo98.github.io/defense/',
      cta: '게임 열기',
      live: true
    },
    {
      id: 'jump-action',
      name: '토실이 점프 액션',
      emoji: '🐣',
      tag: '횡스크롤 플랫포머 · 별젤리 · 2인 레이스',
      desc: '폴짝폴짝 아기방까지, 같은 들판에서 둘이 레이스',
      url: 'https://gangdo98.github.io/jump-action/',
      cta: '게임 열기',
      live: true
    },
    {
      id: 'pocket-sort',
      name: '토실이 포켓 정렬',
      emoji: '🪙',
      tag: '코인 정리 퍼즐 · 1,200판 · 데일리 · 2인 온라인',
      desc: '같은 색 코인 10개를 모아 사르르 합치기',
      url: 'https://gangdo98.github.io/pocket-sort/',
      cta: '게임 열기',
      live: true
    },
    {
      id: 'sudoku',
      name: '토실이 클래식 스도쿠',
      emoji: '🔢',
      tag: '클래식 9×9 · 5,400판 · 데일리 · 2인 온라인',
      desc: '쉬움·보통·어려움, 메모·힌트·무제한 되돌리기',
      url: 'https://gangdo98.github.io/sudoku/',
      cta: '게임 열기',
      live: true
    },
    {
      id: 'nonogram',
      name: '토실이 네모네모',
      emoji: '⬛',
      tag: '노노그램 · 416판 · 데일리 · 2인 온라인',
      desc: '숫자 힌트로 토실이 그림 완성, 다 풀면 축하 그림',
      url: 'https://gangdo98.github.io/nonogram/',
      cta: '게임 열기',
      live: true
    }
  ],

  /* 태교 음악 — 테마별 대표 영상(임베드 재생 확인) + 검색 링크
     videos[0] 이 기본 재생, '다른 영상'을 누르면 다음 것으로.
     id 는 youtube oembed(200) 로 임베드 허용을 확인한 것만 넣는다. */
  playlists: [
    { id: 'classic', emoji: '🎻', name: '클래식 태교', desc: '모차르트·비발디, 맑고 잔잔한 현악',
      q: '태교 클래식 모차르트 비발디 모음',
      videos: [
        { id: 'fxk00Cvb3Go', title: '아기를 위한 모차르트', ch: 'HALIDONMUSIC', len: '2시간 16분' },
        { id: 'BO845oTooT4', title: '비발디 클래식 4시간', ch: '엘빈즈', len: '4시간 48분' }
      ] },
    { id: 'lullaby', emoji: '🌙', name: '자장가', desc: '브람스 자장가·한국 자장가 모음',
      q: '자장가 모음 브람스 한국 자장가',
      videos: [
        { id: 'ZKKUyeJx1pA', title: '클래식 자장가 피아노 3시간', ch: 'Piano Latte', len: '3시간' },
        { id: 'VEAwa0GAjic', title: '브람스 자장가 1시간', ch: '이도니 DONNI', len: '1시간 1분' }
      ] },
    { id: 'nature', emoji: '🌧️', name: '빗소리 · 파도', desc: '백색소음, 잠들기 좋은 자연 소리',
      q: '빗소리 파도소리 백색소음 1시간',
      videos: [
        { id: 'PkeY-DLVBLM', title: '잠드는 빗소리 1시간', ch: '수면연구소', len: '1시간' },
        { id: 'HFdvqNrL-7M', title: '파도소리 백색소음 1시간', ch: '소리의 정원', len: '1시간' }
      ] },
    { id: 'piano', emoji: '🎹', name: '아빠와 듣는 피아노', desc: '잔잔한 피아노 연주, 저녁 시간에',
      q: '잔잔한 피아노 연주 모음 태교',
      videos: [
        { id: 'U34kLXjdw90', title: '지브리 피아노 OST 3시간', ch: 'Soothing Piano Relaxing', len: '3시간 8분' },
        { id: '01XpV4LH3no', title: '조용한 클래식 피아노 명곡', ch: '퓨얼리 피아노 클래식', len: '3시간 6분' }
      ] },
    { id: 'jazz', emoji: '☕', name: '재즈 · 보사노바', desc: '카페 같은 오후, 가볍게 흐르는 음악',
      q: '보사노바 재즈 카페 음악 모음',
      videos: [
        { id: 'R2sYaJyFETM', title: '카페 보사노바 재즈 6시간', ch: 'MONKEY BGM', len: '6시간 34분' },
        { id: 'BshkGKR5iL8', title: '시원한 보사노바 재즈', ch: 'JazzNe', len: '10시간 9분' }
      ] },
    { id: 'orgel', emoji: '🎠', name: '오르골 · 동요', desc: '오르골 자장가와 태교 동요',
      q: '오르골 자장가 태교 동요 모음',
      videos: [
        { id: '9wBqKu8W-wI', title: '예쁜 오르골 자장가', ch: 'CEPA MuziKart Rodem', len: '1시간 3분' },
        { id: '6alsv8bEzIE', title: '동요 자장가 모음', ch: 'DanalEntertainment', len: '1시간 34분' }
      ] }
  ],

  /* 산전요가 — 시기(D-day)별 대표 영상(임베드 oembed 200 확인) + 검색 링크
     videos[0] 이 기본 재생, 아래 영상 칩을 누르면 그 영상으로 바뀐다.
     2026-12-01 기준 조회수 실측 · oembed 200 확인분만 수록.
     출산예정일은 넣지 않고 D-130 같은 구간 라벨만 노출한다(공개 페이지). */
  yogaStages: [
    { id: 'd130', dday: 130, weeks: '21~22주', emoji: '🌱', name: '중기 초반 · 골반·허리',
      desc: '배가 나오기 시작하는 때. 골반 정렬과 허리 부담을 미리 풀어 두기',
      q: '임산부 요가 중기 허리 골반 스트레칭',
      videos: [
        { id: 't7j3p188jr4', title: '데일리 임산부 요가 20분', ch: '지음요가', len: '21분', views: '102만' },
        { id: '7IvMwzS6hvg', title: '중기 허리통증 15분', ch: '요가테라스', len: '15분', views: '20.7만' },
        { id: 'yeRl_4ixaFw', title: '환도·꼬리뼈 15분', ch: '빵느', len: '15분', views: '12.9만' }
      ] },
    { id: 'd100', dday: 100, weeks: '25~26주', emoji: '💧', name: '중기 후반 · 부종·순환',
      desc: '몸이 붓고 다리가 무거워지는 때. 하체 순환과 붓기 빼기',
      q: '임산부 부종 붓기 요가 하체순환',
      videos: [
        { id: 'Dehb96d3p5I', title: '다리붓기 20분', ch: '요가테라스', len: '20분', views: '16.3만' },
        { id: 'F96RPs4mC7M', title: '부종완화 15분', ch: '빵느', len: '15분', views: '8.4만' },
        { id: 'Zkx0qNYGjpk', title: '26주차 부종 마사지', ch: 'MYYOGA', len: '22분', views: '5.6만' }
      ] },
    { id: 'd70', dday: 70, weeks: '30주 전후', emoji: '🫧', name: '후기 초반 · 소화·숨',
      desc: '배가 위를 밀어올려 속이 답답한 때. 소화·가스·갈비뼈 이완',
      q: '임산부 소화불량 변비 요가 갈비뼈',
      videos: [
        { id: 'RvnkKM5qu0k', title: '변비·소화 13분', ch: '순산 필수 코스', len: '13분', views: '10.2만' },
        { id: 'FTwywPTtOWQ', title: '소화 잘 되는 요가 15분', ch: '요가테라스', len: '14분', views: '8.6만' },
        { id: '7ZF4duYp-mk', title: '소화불량·변비 10분', ch: '빵느', len: '10분', views: '6.4만' }
      ] },
    { id: 'd40', dday: 40, weeks: '34~35주', emoji: '🦴', name: '후기 · 골반 열기·치골통',
      desc: '골반이 느슨해져 치골통·환도선다가 오는 때. 골반 열기와 출산호흡 시작',
      q: '임산부 치골통 골반 열기 스트레칭',
      videos: [
        { id: 'Dfh4tCyuXlA', title: '골반 여는 스트레칭 15분', ch: '주부필라테스', len: '15분', views: '19.8만' },
        { id: '5PcOvDiIX1w', title: '막달 치골통 10분', ch: '둘라 로지아', len: '10분', views: '4.4만' },
        { id: 'fI_wuUvs6o8', title: 'Y존·치골 15분', ch: 'Jasmin', len: '15분', views: '3.2만' }
      ] },
    { id: 'd10', dday: 10, weeks: '37~40주', emoji: '🔥', name: '막달 · 순산·짐볼·호흡',
      desc: '아기가 내려오도록 골반을 열고, 짐볼로 하강을 돕고, 진통 호흡을 익히기',
      q: '순산요가 막달 짐볼 운동',
      videos: [
        { id: 'V793JNPVY1Q', title: '진통 부르는 막달운동', ch: '샤인킴', len: '17분', views: '82만' },
        { id: 'UW_xU6SnQH8', title: '15분 막달요가', ch: '지음요가', len: '16분', views: '57.9만' },
        { id: 'G1aw-t43KQM', title: '36주+ 짐볼 순산', ch: '요가테라스', len: '15분', views: '28.4만' },
        { id: 'VgehUHIfldc', title: '출산호흡 연습', ch: '둘라 로지아', len: '11분', views: '3.3만' }
      ] }
  ],

  /* 국내 산전요가 채널 6곳 — 맨 아래 링크 카드 */
  yogaChannels: [
    { name: '지음요가jiumyoga', url: 'https://www.youtube.com/@jiumyoga', subs: '10.5만', desc: '임신기 요가 32편 · 16~40주 증상별' },
    { name: '요가테라스 Yogaterrace', url: 'https://www.youtube.com/@Yogaterrace', subs: '18.3만', desc: '강사 15년 · 허리·붓기·소화·짐볼 세분화' },
    { name: '빵느', url: 'https://www.youtube.com/@bbangneu', subs: '78.4만', desc: '물리치료사 · 12~40주 부위별 10~25분' },
    { name: '샤인킴', url: 'https://www.youtube.com/@ShineKimEnglish', subs: '6.71만', desc: '산전·산후 전문 · 막달 짐볼·진통 유도' },
    { name: '둘라 로지아', url: 'https://www.youtube.com/@doula_loggia', subs: '3.66만', desc: '순산멘토 · 출산준비·치골통·출산호흡' },
    { name: '주부필라테스', url: 'https://www.youtube.com/@jubupilates', subs: '2.85만', desc: '산전·산후 필라테스 · 골반 여는 15분' }
  ],

  /* 문화·여가 위시 — 기본 목록 (부부가 추가·체크·삭제 가능) */
  wishDefaults: [
    { id: 'w1', kind: '영화', text: '영화의전당에서 영화 한 편 (부산)' },
    { id: 'w2', kind: '영화', text: '집에서 팝콘 + 애니메이션 정주행' },
    { id: 'w3', kind: '다큐', text: '다큐 「베이비즈(Babies)」 보기' },
    { id: 'w4', kind: '다큐', text: '아기 탄생 다큐 한 편 더' },
    { id: 'w5', kind: '산책', text: '광안리 야경 산책 + 커피' },
    { id: 'w6', kind: '산책', text: '이기대 해안산책로 걷기' },
    { id: 'w7', kind: '전시', text: '부산시립미술관 전시 보러 가기' },
    { id: 'w8', kind: '전시', text: '동네 작은 갤러리 구경' },
    { id: 'w9', kind: '나들이', text: '어린이대공원 미리 답사' },
    { id: 'w10', kind: '나들이', text: '소극장 연극 한 편' }
  ]
};
