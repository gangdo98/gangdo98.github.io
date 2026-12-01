/* 토실이 메모리 카드 — 카드 그림 목록
   그림은 전부 이 페이지에서 직접 그린(crayon) 일러스트를 크롭해 WebP 로 담았다.
   · items : 아기용품 10종
   · tosil : 토실이 캐릭터 이모티콘 12종 (같은 캐릭터의 표정 차이라 고급에서 헷갈린다) */
window.MEMORYCARD = {
  levels: {
    easy: {
      id: 'easy', name: '초급', emoji: '🍼', pairs: 6,
      desc: '아기용품 6쌍 · 12장',
      mix: { items: 6, tosil: 0 }
    },
    mid: {
      id: 'mid', name: '중급', emoji: '🐣', pairs: 8,
      desc: '토실이 + 아기용품 8쌍 · 16장',
      mix: { items: 4, tosil: 4 }
    },
    hard: {
      id: 'hard', name: '고급', emoji: '😵', pairs: 12,
      desc: '토실이 표정만 12쌍 · 24장',
      mix: { items: 0, tosil: 12 }
    }
  },

  cards: {
    items: [
      { id: 'bottle',   name: '젖병',       img: 'img/i01-bottle.webp' },
      { id: 'stroller', name: '유모차',     img: 'img/i02-stroller.webp' },
      { id: 'carseat',  name: '카시트',     img: 'img/i03-carseat.webp' },
      { id: 'pacifier', name: '공갈젖꼭지', img: 'img/i04-pacifier.webp' },
      { id: 'rattle',   name: '딸랑이',     img: 'img/i05-rattle.webp' },
      { id: 'bib',      name: '턱받이',     img: 'img/i06-bib.webp' },
      { id: 'diaper',   name: '기저귀',     img: 'img/i07-diaper.webp' },
      { id: 'onesie',   name: '배냇저고리', img: 'img/i08-onesie.webp' },
      { id: 'socks',    name: '아기양말',   img: 'img/i09-socks.webp' },
      { id: 'formula',  name: '분유통',     img: 'img/i10-formula.webp' }
    ],
    tosil: [
      { id: 'smile',      name: '웃는 토실이',     img: 'img/t00-smile.webp' },
      { id: 'heart',      name: '하트 토실이',     img: 'img/t01-heart.webp' },
      { id: 'sleepy',     name: '졸린 토실이',     img: 'img/t02-sleepy.webp' },
      { id: 'surprised',  name: '놀란 토실이',     img: 'img/t03-surprised.webp' },
      { id: 'wink',       name: '윙크 토실이',     img: 'img/t04-wink.webp' },
      { id: 'hungry',     name: '배고픈 토실이',   img: 'img/t05-hungry.webp' },
      { id: 'angry',      name: '화난 토실이',     img: 'img/t06-angry.webp' },
      { id: 'teary',      name: '울먹 토실이',     img: 'img/t07-teary.webp' },
      { id: 'cheer',      name: '만세 토실이',     img: 'img/t08-cheer.webp' },
      { id: 'laugh',      name: '까르르 토실이',   img: 'img/t09-laugh.webp' },
      { id: 'sunglasses', name: '선글라스 토실이', img: 'img/t10-sunglasses.webp' },
      { id: 'shy',        name: '부끄러운 토실이', img: 'img/t11-shy.webp' }
    ]
  },

  /* 2인 대결에서 쓰는 이름 (놀이방 룰렛과 같은 호칭) */
  players: [
    { name: '토실빠', emoji: '🧔' },
    { name: '토실맘', emoji: '🤰' }
  ]
};
