# 토실이 공식 이미지 (assets/tosili)

강도완 님 가족의 마스코트 **토실이**의 공식 이미지 모음입니다. 사이트·게임·스티커·문서 어디서든 아래 URL로 바로 불러 쓸 수 있습니다.

- 목록(JSON): <https://gangdo98.github.io/assets/tosili/manifest.json>
- 기본 주소: `https://gangdo98.github.io/assets/tosili/`

## 폴더

| 폴더 | 개수 | 내용 |
| --- | --- | --- |
| `base/` | 8 | 캐릭터 기준 이미지 — 3D 4방향 시트 2종, 2D 둥근 일러스트, 크레용 손그림, **낙서체(공식 기준)**, 펜선 계열 3종 |
| `stickers/` | 36 | 낙서체 스티커 32종(`01.png`~`32.png`) + `main.png`, `tab.png`, `preview-32-light.png`, `preview-32-dark.png` |
| `3d-poses-100/` | 100 | 3D 토실이 표정·포즈 100종(`001.png`~`100.png`) + `preview-100.png` 미리보기 |
| `banners/` | 5 | 사이트별 상단 배너 1200×675 — `banner-home`(포털) `banner-fukuoka` `banner-tosil` `banner-playroom` `banner-timeline` |
| `poses-kakao-orig/` | 32 | 카톡 제출용 손그림 32종 **원본** (`001.png`~`032.png`, 1080×1080 투명 PNG). 바깥 흰 배경만 투명화하고, 위/아래에 글씨 넣을 여백을 남김 |
| `poses-kakao-submit/` | 32 | 같은 손그림 32종 **축소본** (`001.png`~`032.png`, 360×360 투명 PNG, 카톡 정지형 규격) |

## 캐릭터 기준

- 생김새: 세이지 민트 몸에 크림색 배, 뾰족한 깃털, 노란 부리와 발인 병아리.
- **공식 기준 그림은 `base/tosili-2d-scribble.png`(낙서체)** 입니다. 2026-11-30 12:16 "다 낙서체로만 하구 3d는하지마" 이후 사이트 배너·히어로·스티커·게임 아이콘은 모두 이 낙서체를 씁니다.
- 3D 4방향 시트(`base/tosili-mid-4views.png`)는 확정된 체형 기록용으로 남겨 둡니다.

## 스티커 32종 문구

| # | 문구 | # | 문구 | # | 문구 | # | 문구 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 01 | 똥 성공 | 09 | 데헷 | 17 | 화이팅! | 25 | 잠깐만! |
| 02 | 똥 마려 | 10 | 토실토실 | 18 | 출근... | 26 | ??? |
| 03 | 즐똥 | 11 | 토실이에요! | 19 | 퇴근! | 27 | 확인! |
| 04 | 배고파 | 12 | 안녕! | 20 | ㅋㅋㅋ | 28 | 사랑해 |
| 05 | 우리 머머거? | 13 | 굿모닝 | 21 | 오케이! | 29 | 멍... |
| 06 | ㅇㅇ | 14 | 잘 자 | 22 | 깜짝! | 30 | 배불러 |
| 07 | 캘린더 췤 | 15 | 고마워 | 23 | 감동... | 31 | 축하해! |
| 08 | 귀여움 | 16 | 미안해 | 24 | 최고! | 32 | 알겠어 |

스티커 원본 크기는 370×320(투명 PNG)입니다. 미리보기 두 장은 32종 전체를 번호와 함께 펼친 그림입니다.

## 쓰는 법

```html
<img src="https://gangdo98.github.io/assets/tosili/stickers/28.png" alt="토실이 사랑해" width="120">
```

```css
.hero { background-image: url("https://gangdo98.github.io/assets/tosili/banners/banner-tosil.png"); }
```

```js
const manifest = await fetch('https://gangdo98.github.io/assets/tosili/manifest.json').then(r => r.json());
const hearts = manifest.files.filter(f => f.category === 'sticker' && f.caption === '사랑해');
```

`manifest.json`의 각 항목에는 `path`, `category`, `title`, `description`, `url`, `width`, `height`, `bytes`가 들어 있고, 스티커에는 `index`·`caption`, 배너에는 `theme`이 더 붙습니다.

## 규칙

- 이 저장소는 공개되어 있습니다. 새 그림을 올릴 때 실명·연락처 같은 개인정보가 그림에 들어가지 않게 해 주세요.
- 기존 사이트의 HTML·JS·`sw.js`는 건드리지 않고 이 폴더만 추가했습니다. 그림을 바꾸면 같은 경로의 파일을 덮어쓰면 되고, 캐시 때문에 바로 안 보이면 주소 뒤에 `?v=날짜`를 붙이세요.
