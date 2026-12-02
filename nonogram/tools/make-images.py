#!/usr/bin/env python3
"""토실이 네모네모 — 그림 크기 줄이기

공식 원본(assets/tosili/**)은 그대로 두고, 게임에 쓰는 작은 사본만 만든다.
  img/th/{s01..s32,p001..p100}.webp   도감·미리보기 176px
  img/big/{...}.webp                  완료 화면 460px
  img/hero.webp                       로비 대표 그림
  ../playroom/assets/game-nonogram.webp  놀이방 카드(순백 바탕)
  icon-192.png, icon-512.png, apple-touch-icon.png

  python3 tools/make-images.py
"""
import os
import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.dirname(HERE)
REPO = os.path.dirname(GAME)
A = os.path.join(REPO, 'assets', 'tosili')


def white_bg(im, size):
    im = im.convert('RGBA')
    canvas = Image.new('RGBA', (size, size), (255, 255, 255, 255))
    im.thumbnail((size, size), Image.LANCZOS)
    canvas.paste(im, ((size - im.width) // 2, (size - im.height) // 2), im)
    return canvas


def fit(im, size, margin=0.04):
    im = im.convert('RGBA')
    box = int(size * (1 - margin * 2))
    copy = im.copy()
    copy.thumbnail((box, box), Image.LANCZOS)
    canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    canvas.paste(copy, ((size - copy.width) // 2, (size - copy.height) // 2), copy)
    return canvas


def save_webp(im, path, q=86):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path, 'WEBP', quality=q, method=4)


def main():
    jobs = []
    st = os.path.join(A, 'stickers')
    for f in sorted(os.listdir(st)):
        if f.endswith('.png') and f[:2].isdigit():
            jobs.append(('s' + f[:2], os.path.join(st, f), 's'))
    po = os.path.join(A, 'poses-100')
    if os.path.isdir(po):
        for f in sorted(os.listdir(po)):
            if f.endswith('.png') and f[:3].isdigit():
                pid = int(f[:-4])
                jobs.append(('p%03d' % pid, os.path.join(po, f), 'p'))

    for key, path, kind in jobs:
        th = os.path.join(GAME, 'img', 'th', key + '.webp')
        big = os.path.join(GAME, 'img', 'big', key + '.webp')
        if os.path.exists(th) and os.path.exists(big):
            continue
        im = Image.open(path)
        if not os.path.exists(th):
            save_webp(fit(im, 176), th, 84)
        if not os.path.exists(big):
            save_webp(fit(im, 460), big, 88)
    print('그림 사본', len(jobs), '종')

    # 로비 대표 그림 — 공식 낙서체 기준 이미지
    base = Image.open(os.path.join(A, 'base', 'tosili-2d-scribble.png'))
    save_webp(fit(base, 560, 0.02), os.path.join(GAME, 'img', 'hero.webp'), 88)

    # 놀이방 카드 — 순백(#FFFFFF) 바탕에 공식 크레용 토실이
    card = white_bg(base, 400)
    save_webp(card, os.path.join(REPO, 'playroom', 'assets', 'game-nonogram.webp'), 90)

    # 앱 아이콘 — 크림 바탕 + 토실이 + 네모 격자
    for size, name in ((512, 'icon-512.png'), (192, 'icon-192.png'), (180, 'apple-touch-icon.png')):
        icon = Image.new('RGBA', (size, size), (247, 243, 234, 255))
        d = ImageDraw.Draw(icon)
        # 옅은 5×5 격자
        step = size / 5.0
        for i in range(6):
            w = max(1, int(size * 0.004))
            d.line([(i * step, 0), (i * step, size)], fill=(226, 217, 202, 255), width=w)
            d.line([(0, i * step), (size, i * step)], fill=(226, 217, 202, 255), width=w)
        # 칠한 칸 몇 개
        cells = [(0, 0), (0, 1), (1, 0), (3, 3), (3, 4), (4, 3), (4, 4), (1, 3)]
        for (r, c) in cells:
            d.rectangle([c * step + 1, r * step + 1, (c + 1) * step - 1, (r + 1) * step - 1],
                        fill=(46, 42, 51, 255))
        art = fit(base, int(size * 0.86), 0.02)
        icon.paste(art, ((size - art.width) // 2, (size - art.height) // 2), art)
        # 둥근 모서리
        mask = Image.new('L', (size, size), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, size - 1, size - 1], radius=int(size * 0.22), fill=255)
        out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
        out.paste(icon, (0, 0), mask)
        out.save(os.path.join(GAME, name))
    print('아이콘·카드·대표 그림 완료')


if __name__ == '__main__':
    main()
