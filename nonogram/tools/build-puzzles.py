#!/usr/bin/env python3
"""토실이 네모네모 — 퍼즐 도안 생성기

공식 낙서체 토실이 스티커(assets/tosili/stickers/NN.png)를 5·10·15·20 칸
네모네모(노노그램) 도안으로 바꾸고, 행/열 힌트로 유일하게 풀리는지 검사한 뒤
`puzzles-data.js` 를 만든다.

  python3 tools/build-puzzles.py            # 저장소 기본 경로로 생성
  python3 tools/build-puzzles.py --src DIR  # 다른 폴더의 스티커로 생성
  python3 tools/build-puzzles.py --check    # 생성된 데이터의 유일해 검사만

새 토실이 이미지(예: assets/tosili/poses-100/*.png)를 더하려면
  tools/extra-images.json 에 {"id":"101","name":"이름","file":"...png"} 를 넣고
다시 실행하면 된다. 32종 기본 스티커는 아래 STICKERS 목록에 들어 있다.
"""
import argparse
import json
import os
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.dirname(HERE)
REPO = os.path.dirname(GAME)
DEFAULT_SRC = os.path.join(REPO, 'assets', 'tosili', 'stickers')

# ─────────────────────────── 공식 스티커 32종 이름 ───────────────────────────
STICKERS = [
    ('01', '똥 성공'), ('02', '똥 마려'), ('03', '줄똥'), ('04', '배고파'),
    ('05', '우리 뭐 먹지?'), ('06', 'ㅇㅇ'), ('07', '캘린더 챌린지'), ('08', '귀여움'),
    ('09', '냐헷'), ('10', '토실토실'), ('11', '토실이에요!'), ('12', '안녕!'),
    ('13', '굿모닝'), ('14', '잘 자'), ('15', '고마워'), ('16', '미안해'),
    ('17', '화이팅!'), ('18', '출근…'), ('19', '퇴근!'), ('20', 'ㅋㅋㅋ'),
    ('21', '오케이!'), ('22', '반짝!'), ('23', '감동…'), ('24', '최고!'),
    ('25', '잠깐만!'), ('26', '???'), ('27', '확인!'), ('28', '사랑해'),
    ('29', '멍…'), ('30', '배불러'), ('31', '축하해!'), ('32', '알겠어'),
]

# 5×5 손도안 — 토실이 주변 소품(하트·별·응가…)을 5칸으로 줄인 것.
# (id, 이름, 도안, 이 도안을 완성했을 때 크게 보여 줄 스티커 번호)
ICONS_5 = [
    ('face', '토실이 얼굴', ['..#..', '.##..', '#####', '#.#.#', '.###.'], '11'),
    ('egg', '토실이 알', ['..#..', '.###.', '#####', '#####', '.###.'], '13'),
    ('heart', '하트', ['.#.#.', '#####', '#####', '.###.', '..#..'], '28'),
    ('star', '별', ['..#..', '#####', '.###.', '.#.#.', '.#.#.'], '24'),
    ('fish', '물고기', ['.....', '##.##', '#####', '##.##', '.....'], '04'),
    ('flower', '꽃', ['..#..', '.#.#.', '#####', '.#.#.', '..#..'], '08'),
    ('moon', '달', ['.###.', '##...', '##...', '##...', '.###.'], '14'),
    ('cloud', '구름', ['.....', '.#.#.', '#####', '#####', '.....'], '29'),
    ('sun', '해', ['#.#.#', '.###.', '##.##', '.###.', '#.#.#'], '21'),
    ('milk', '우유병', ['..#..', '.###.', '#.#.#', '#.#.#', '.###.'], '30'),
    ('foot', '발자국', ['.....', '.#.#.', '.#.#.', '##.##', '.....'], '19'),
    ('cake', '케이크', ['..#..', '.###.', '#####', '#.#.#', '#####'], '31'),
    ('gift', '선물', ['.###.', '#####', '##.##', '#####', '#####'], '20'),
    ('balloon', '풍선', ['.###.', '#####', '#####', '.###.', '..#..'], '22'),
    ('clover', '클로버', ['##.##', '##.##', '..#..', '##.##', '##.##'], '17'),
    ('apple', '사과', ['..#..', '.###.', '#####', '.###.', '..#..'], '05'),
    ('cup', '컵', ['.....', '#####', '#...#', '#...#', '.###.'], '15'),
    ('house', '집', ['..#..', '.###.', '#####', '.#.#.', '.#.#.'], '12'),
    ('crayon', '크레용', ['.....', '.###.', '#####', '#####', '.###.'], '18'),
    ('poop', '응가', ['..#..', '.###.', '#####', '#####', '##.##'], '01'),
]


# ─────────────────────────── 이미지 → 도안 ───────────────────────────
def char_crop(im):
    """스티커 아래쪽 글자(라벨)를 잘라 내고 캐릭터만 남긴다."""
    a = np.array(im.convert('RGBA'))
    alpha = a[:, :, 3] > 40
    h, w = alpha.shape
    rows = alpha.sum(axis=1)
    ys = np.where(rows > 2)[0]
    if len(ys) == 0:
        return im.convert('RGBA')
    top = ys[0]
    cut = h
    y = top
    while y < h:
        if rows[y] <= 2:
            y2 = y
            while y2 < h and rows[y2] <= 2:
                y2 += 1
            if y2 - y >= 6 and y2 < h - 4:
                cut = y
                break
            y = y2
        else:
            y += 1
    a = a[:cut]
    al = a[:, :, 3] > 40
    ys2, xs2 = np.where(al)
    if len(ys2) == 0:
        return Image.fromarray(a)
    return Image.fromarray(a[ys2.min():ys2.max() + 1, xs2.min():xs2.max() + 1])


def trim(im):
    """글자 없는 투명 이미지 — 알파 경계만 잘라 낸다."""
    a = np.array(im.convert('RGBA'))
    al = a[:, :, 3] > 40
    ys, xs = np.where(al)
    if len(ys) == 0:
        return im.convert('RGBA')
    return Image.fromarray(a[ys.min():ys.max() + 1, xs.min():xs.max() + 1])


def place(im, margin=0.05):
    a = np.array(im.convert('RGBA')).astype(np.float32)
    al = a[:, :, 3] / 255.0
    lum = 0.299 * a[:, :, 0] + 0.587 * a[:, :, 1] + 0.114 * a[:, :, 2]
    h, w = al.shape
    side = max(h, w)
    m = int(round(side * margin))
    size = side + 2 * m
    c1 = np.zeros((size, size), np.float32)
    c2 = np.zeros((size, size), np.float32)
    oy = (side - h) // 2 + m
    ox = (side - w) // 2 + m
    c1[oy:oy + h, ox:ox + w] = al
    c2[oy:oy + h, ox:ox + w] = np.where(al > 0.3, lum, 255)
    return c1, c2


def alpha_grid(im, n, th=0.45, margin=0.05):
    c1, c2 = place(im, margin)
    small = Image.fromarray((c1 * 255).astype(np.uint8)).resize((n, n), Image.LANCZOS)
    return np.array(small).astype(np.float32) / 255.0 >= th


def fill_holes(g):
    n = g.shape[0]
    outside = np.zeros_like(g)
    st = []
    for i in range(n):
        for j in (0, n - 1):
            if not g[i, j] and not outside[i, j]:
                outside[i, j] = True
                st.append((i, j))
    for j in range(n):
        for i in (0, n - 1):
            if not g[i, j] and not outside[i, j]:
                outside[i, j] = True
                st.append((i, j))
    while st:
        i, j = st.pop()
        for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            a, b = i + di, j + dj
            if 0 <= a < n and 0 <= b < n and not g[a, b] and not outside[a, b]:
                outside[a, b] = True
                st.append((a, b))
    return ~outside


def eye_cells(im, n, th=110, min_px=25):
    c1, c2 = place(im)
    mask = (c1 > 0.5) & (c2 < th)
    H, W = mask.shape
    seen = np.zeros_like(mask)
    out = []
    for i in range(H):
        for j in range(W):
            if mask[i, j] and not seen[i, j]:
                q = deque([(i, j)])
                seen[i, j] = True
                pts = []
                while q:
                    a, b = q.popleft()
                    pts.append((a, b))
                    for da in (-1, 0, 1):
                        for db in (-1, 0, 1):
                            x, y = a + da, b + db
                            if 0 <= x < H and 0 <= y < W and mask[x, y] and not seen[x, y]:
                                seen[x, y] = True
                                q.append((x, y))
                if min_px <= len(pts) < H * W * 0.25:
                    ci = sum(p[0] for p in pts) / len(pts)
                    cj = sum(p[1] for p in pts) / len(pts)
                    out.append((ci / H * n, cj / W * n, len(pts)))
    return out


def eyes_pair(im, n):
    bl = [b for b in eye_cells(im, n) if 25 <= b[2] <= 400]
    best = None
    for i in range(len(bl)):
        for j in range(i + 1, len(bl)):
            dr = abs(bl[i][0] - bl[j][0])
            dc = abs(bl[i][1] - bl[j][1])
            if dr < 1.6 and 1.0 < dc < 6:
                score = dr * 3 + abs(dc - 2.4)
                if best is None or score < best[0]:
                    best = (score, bl[i], bl[j])
    return best


def sil_pattern(im, n, th=0.45):
    """10칸용: 실루엣 + 눈 두 칸."""
    g = fill_holes(alpha_grid(im, n, th=th))
    ep = eyes_pair(im, n)
    if ep:
        for b in ep[1:]:
            r = min(n - 1, max(0, int(round(b[0]))))
            c = min(n - 1, max(0, int(round(b[1]))))
            if 0 < r < n - 1 and 0 < c < n - 1:
                g[r, c] = False
    return g


def raw_mask(im, th=140, margin=0.04, dilate=3):
    a = np.array(im.convert('RGBA')).astype(np.float32)
    al = a[:, :, 3] / 255.0
    lum = 0.299 * a[:, :, 0] + 0.587 * a[:, :, 1] + 0.114 * a[:, :, 2]
    mask = ((al > 0.4) & (lum < th)).astype(np.uint8)
    if dilate:
        mask = np.array(Image.fromarray(mask * 255).filter(ImageFilter.MaxFilter(dilate * 2 + 1))) / 255.0
    h, w = mask.shape
    side = max(h, w)
    m = int(side * margin)
    c = np.zeros((side + 2 * m, side + 2 * m), np.float32)
    oy = (side - h) // 2 + m
    ox = (side - w) // 2 + m
    c[oy:oy + h, ox:ox + w] = mask
    return c


def ink_pattern(im, n, th=140, dilate=3, cover=0.30):
    """15·20칸용: 크레용 선을 픽셀 선으로."""
    c = raw_mask(im, th=th, dilate=dilate)
    s = np.array(Image.fromarray((c * 255).astype(np.uint8)).resize((n, n), Image.BOX)).astype(np.float32) / 255.0
    return s >= cover


def clean(g):
    g = g.copy()
    n = g.shape[0]
    for i in range(n):
        for j in range(n):
            if g[i, j]:
                nb = sum(bool(g[i + di, j + dj]) for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1))
                         if 0 <= i + di < n and 0 <= j + dj < n)
                if nb == 0:
                    g[i, j] = False
    return g


# ─────────────────────────── 노노그램 힌트/해답 검사 ───────────────────────────
def line_clue(line):
    r = []
    c = 0
    for v in line:
        if v:
            c += 1
        elif c:
            r.append(c)
            c = 0
    if c:
        r.append(c)
    return r or [0]


def hints(g):
    n = len(g)
    return ([line_clue(g[i]) for i in range(n)],
            [line_clue([g[i][j] for i in range(n)]) for j in range(n)])


def _candidates(clue, n):
    clue = [c for c in clue if c > 0]
    if not clue:
        return [0]
    out = []
    k = len(clue)

    def rec(idx, pos, mask):
        if idx == k:
            out.append(mask)
            return
        remain = sum(clue[idx:]) + (k - idx - 1)
        for s in range(pos, n - remain + 1):
            m = mask
            for t in range(clue[idx]):
                m |= 1 << (s + t)
            if idx == k - 1:
                out.append(m)
            else:
                rec(idx + 1, s + clue[idx] + 1, m)
    rec(0, 0, 0)
    return list(dict.fromkeys(out))


def count_solutions(rows, cols, n, limit=2, cap_sec=2.0):
    import time
    t0 = time.time()
    rdom = [_candidates(c, n) for c in rows]
    cdom = [_candidates(c, n) for c in cols]
    if any(not d for d in rdom + cdom):
        return 0
    stack = [(rdom, cdom)]
    count = 0
    while stack:
        rd, cd = stack.pop()
        if time.time() - t0 > cap_sec:
            return -1
        # propagation
        for _ in range(n * 2):
            shr = False
            for orient in (0, 1):
                doms = rd if orient == 0 else cd
                other = cd if orient == 0 else rd
                for i in range(n):
                    d = doms[i]
                    forced1 = forced0 = 0
                    for j in range(n):
                        bit = 1 << i
                        vals = [bool(m & bit) for m in other[j]]
                        if all(vals):
                            forced1 |= 1 << j
                        elif not any(vals):
                            forced0 |= 1 << j
                    nd = [m for m in d if (m & forced0) == 0 and (m & forced1) == forced1]
                    if not nd:
                        break
                    if len(nd) != len(d):
                        doms[i] = nd
                        shr = True
                if any(len(d) == 0 for d in doms):
                    break
            if not shr:
                break
        if any(len(d) == 0 for d in rd + cd):
            continue
        pick = None
        for orient, doms in ((0, rd), (1, cd)):
            for i, d in enumerate(doms):
                if len(d) > 1 and (pick is None or len(d) < len(pick[2])):
                    pick = (orient, i, d)
        if pick is None:
            count += 1
            if count >= limit:
                return count
            continue
        orient, i, d = pick
        j = -1
        for jj in range(n):
            v0 = bool(d[0] & (1 << jj))
            if any(bool(m & (1 << jj)) != v0 for m in d):
                j = jj
                break
        for v in (1, 0):
            nrd = [list(x) for x in rd]
            ncd = [list(x) for x in cd]
            doms = nrd if orient == 0 else ncd
            doms[i] = [m for m in doms[i] if bool(m & (1 << j)) == bool(v)]
            if doms[i]:
                stack.append((nrd, ncd))
    return count


def is_unique(g, cap=2.0):
    rows, cols = hints(g.astype(int).tolist())
    return count_solutions(rows, cols, g.shape[0], cap_sec=cap) == 1


def repair(g, max_tries=40):
    """유일해가 아닐 때, 칸 하나를 살짝 바꿔 유일해로 만든다."""
    if is_unique(g):
        return g, True, 0
    n = g.shape[0]
    cands = []
    for i in range(1, n - 1):
        for j in range(1, n - 1):
            nb = sum(bool(g[a, b]) for a, b in ((i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1)))
            cands.append((0 if nb else 1, not g[i, j], i, j))
    cands.sort()
    for k, (_, _, i, j) in enumerate(cands[:max_tries]):
        g2 = g.copy()
        g2[i, j] = ~g2[i, j]
        if is_unique(g2):
            return g2, True, k + 1
    return g, False, 0


def pick_ink(im, n, base=(140, 3, 0.30)):
    """n칸 선도안 — 기본 설정에서 시작해 유일해가 되는 설정을 찾는다."""
    th0, dil0, cov0 = base
    cfgs = []
    for dil in (dil0, dil0 + 1, dil0 - 1):
        for th in (th0, th0 + 12, th0 - 12):
            for dc in (0, 0.05, -0.05, 0.10, -0.10, 0.16):
                cfgs.append((th, dil, round(cov0 + dc, 2)))
    cfgs.sort(key=lambda c: abs(c[0] - th0) + 1.5 * abs(c[1] - dil0) + 2 * abs(c[2] - cov0))
    for cap in (2.0, 6.0):
        for th, dil, cov in cfgs:
            if cov <= 0.1 or cov >= 0.8 or dil < 1:
                continue
            g = clean(ink_pattern(im, n, th=th, dilate=dil, cover=cov))
            if g.sum() < 12:
                continue
            if is_unique(g, cap=cap):
                return g, (th, dil, cov), True
        if cap > 2.0:
            break
        # 넓은 2차 탐색
        broad = []
        for dil in range(2, 7):
            for th in (115, 125, 135, 145, 155, 165):
                for cov in (0.18, 0.24, 0.30, 0.36, 0.42, 0.50, 0.58):
                    broad.append((th, dil, cov))
        cfgs = broad
    return None, base, False


# ─────────────────────────── 생성 ───────────────────────────
def rows_to_str(g):
    return [''.join('#' if v else '.' for v in row) for row in g]


def sources(src_dir):
    """퍼즐 원본 목록 — 낙서체 스티커 32종 + 크레용 포즈 100종."""
    out = []
    for num, name in STICKERS:
        f = os.path.join(src_dir, num + '.png')
        if os.path.exists(f):
            out.append({'key': 's' + num, 'name': name, 'crop': char_crop, 'file': f,
                        'art': '../assets/tosili/stickers/%s.png' % num})
    poses_dir = os.path.join(os.path.dirname(src_dir), 'poses-100')
    man = os.path.join(poses_dir, 'manifest.json')
    if os.path.exists(man):
        with open(man, encoding='utf-8') as fh:
            data = json.load(fh)
        for pose in data.get('poses', []):
            fn = pose['file']
            f = os.path.join(poses_dir, fn)
            if not os.path.exists(f):
                continue
            pid = int(pose['id'])
            out.append({'key': 'p%03d' % pid, 'name': pose.get('title') or pose.get('name') or fn,
                        'crop': trim, 'file': f,
                        'art': '../assets/tosili/poses-100/%s' % fn})
    return out


def build(src_dir, out_path, cache_path=None, limit_sec=240):
    import time
    t0 = time.time()
    cache = {}
    if cache_path and os.path.exists(cache_path):
        with open(cache_path, encoding='utf-8') as fh:
            cache = json.load(fh)

    def save_cache():
        if cache_path:
            with open(cache_path, 'w', encoding='utf-8') as fh:
                json.dump(cache, fh)

    entries = []
    stats = {'easy': 0, 'normal': 0, 'hard': 0, 'expert': 0}
    report = []
    srcs = sources(src_dir)
    by_key = {s['key']: s for s in srcs}

    # 5×5 — 손도안
    for pid, name, art5, sticker in ICONS_5:
        g = np.array([[c == '#' for c in r] for r in art5])
        src = by_key.get('s' + sticker, {})
        entries.append({
            'id': 'e-' + pid, 'size': 5, 'level': 'easy', 'name': name,
            'art': src.get('art', ''), 'tag': src.get('name', ''),
            'grid': rows_to_str(g),
        })
        stats['easy'] += 1
        if not is_unique(g):
            report.append('5x5 %s 유일해 아님' % pid)

    def get(size, level, s, maker):
        cid = '%s-%d' % (s['key'], size)
        if cid in cache:
            g = np.array([[c == '#' for c in r] for r in cache[cid]])
            if g.sum() >= 8:
                return g, True
        g = maker()
        if g is not None and g.sum() >= 8:
            cache[cid] = rows_to_str(g)
            save_cache()
        return g, False

    for s in srcs:
        if time.time() - t0 > limit_sec:
            report.append('시간 제한 — %s 부터 다음 실행에서' % s['key'])
            break
        try:
            im = s['crop'](Image.open(s['file']))
        except Exception as e:  # noqa
            report.append('%s 이미지 오류 %s' % (s['key'], e))
            continue

        def mk10(im=im):
            g, ok, _ = repair(sil_pattern(im, 10))
            return g

        def mkink(size, im=im):
            g, cfg, ok = pick_ink(im, size)
            if g is None:
                g, ok, _ = repair(sil_pattern(im, size, th=0.5))
            return g

        for size, level in ((10, 'normal'), (15, 'hard'), (20, 'expert')):
            maker = (lambda im=im: mk10()) if size == 10 else (lambda s=size, im=im: mkink(s, im))
            g, cached = get(size, level, s, maker)
            if g is None:
                report.append('%dx%d %s 도안 실패' % (size, size, s['key']))
                continue
            if not cached and not is_unique(g):
                report.append('%dx%d %s 유일해 아님' % (size, size, s['key']))
            entries.append({
                'id': ('n-' if size == 10 else 'h-' if size == 15 else 'x-') + s['key'],
                'size': size, 'level': level, 'name': s['name'],
                'art': s['art'], 'tag': s['name'], 'grid': rows_to_str(g),
            })
            stats[level] += 1

    # 그림 사본 경로 (tools/make-images.py 가 만든 것)
    art_key = {}
    for s2 in srcs:
        art_key[s2['art']] = s2['key']
    for e in entries:
        k2 = art_key.get(e.get('art'))
        if k2:
            e['thumb'] = 'img/th/%s.webp' % k2
            e['big'] = 'img/big/%s.webp' % k2

    data = {
        'version': '2026-12-02b',
        'note': '공식 낙서체 토실이 스티커·포즈에서 만든 네모네모 도안. tools/build-puzzles.py 로 다시 만들 수 있다.',
        'levels': [
            {'id': 'easy', 'name': '쉬움', 'size': 5, 'color': '#7BC96A'},
            {'id': 'normal', 'name': '보통', 'size': 10, 'color': '#4FA3F7'},
            {'id': 'hard', 'name': '어려움', 'size': 15, 'color': '#F2994A'},
            {'id': 'expert', 'name': '전문가', 'size': 20, 'color': '#B06AF5'},
        ],
        'puzzles': entries,
    }
    js = '/* 자동 생성 — %s */\nwindow.TOSIL_NONOGRAM = %s;\n' % (
        'tools/build-puzzles.py', json.dumps(data, ensure_ascii=False, separators=(',', ':')))
    with open(out_path, 'w', encoding='utf-8') as f:
        f.write(js)
    save_cache()
    return stats, report


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', default=DEFAULT_SRC)
    ap.add_argument('--out', default=os.path.join(GAME, 'puzzles-data.js'))
    ap.add_argument('--cache', default=os.path.join(HERE, '.cache-patterns.json'))
    ap.add_argument('--limit', type=int, default=240)
    ap.add_argument('--check', action='store_true')
    args = ap.parse_args()

    if args.check:
        with open(args.out, encoding='utf-8') as f:
            txt = f.read()
        js = txt.split('window.TOSIL_NONOGRAM = ', 1)[1].rstrip().rstrip(';')
        data = json.loads(js)
        bad = 0
        for p in data['puzzles']:
            g = np.array([[c == '#' for c in r] for r in p['grid']])
            if not is_unique(g):
                bad += 1
                print('not unique:', p['id'], p['name'])
        print('puzzles', len(data['puzzles']), 'non-unique', bad)
        return 0 if bad == 0 else 1

    stats, report = build(args.src, args.out, args.cache, args.limit)
    print('생성:', stats, 'cache', len(json.load(open(args.cache)) ))
    for r in report:
        print(' -', r)
    return 0


if __name__ == '__main__':
    sys.exit(main())
