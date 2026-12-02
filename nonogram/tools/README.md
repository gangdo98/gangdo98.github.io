# 토실이 네모네모 — 도안 만들기

`puzzles-data.js` 와 `img/th`, `img/big` 는 아래 두 스크립트로 다시 만들 수 있다.
(둘 다 Python 3 + Pillow 필요)

```bash
cd nonogram

# 1) 공식 토실이 이미지 → 5·10·15·20칸 도안 + puzzles-data.js
python3 tools/build-puzzles.py            # 이어서 실행해도 된다(캐시 사용)
python3 tools/build-puzzles.py --check    # 모든 판이 유일해인지 검사

# 2) 도감·완료 화면용 작은 그림, 로비 대표 그림, 앱 아이콘, 놀이방 카드
python3 tools/make-images.py
```

## 새 토실이 그림을 더할 때

1. `assets/tosili/poses-100/` 처럼 `NNN.png`(투명 PNG, 글자 없음)를 넣고
   같은 폴더에 `manifest.json`(`poses` 배열: `{"id":101,"file":"101.png","title":"이름"}`)을 둔다.
2. `tools/build-puzzles.py` 를 다시 실행한다. 새 그림마다 10·15·20칸 판이 자동으로 생긴다.
   (5×5 손도안은 `ICONS_5` 목록에 직접 추가)
3. `tools/make-images.py` 로 그림 사본을 만든다.
4. `index.html` 의 `puzzles-data.js?v=...` 와 `game.js?v=...` 쿼리, 루트 `sw.js` 의
   `VERSION` 을 올려 폰 캐시를 갱신한다.

## 규칙

- 공식 낙서체 토실이만 쓴다. `assets/tosili/base/` 의 3D 시트와
  `tosili-chiikawa-*` 시안은 게임에 넣지 않는다.
- 새 판은 **행·열 힌트만으로 유일하게 풀리는지** `--check` 로 확인한다.
  (유일하지 않으면 `build-puzzles.py` 의 `repair()` 가 칸 하나를 고쳐 유일해로 만든다)
