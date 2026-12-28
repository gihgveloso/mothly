"""Recorta as imagens de assets-src e grava os webp do app.

    pip install opencv-python-headless numpy
    python3 scripts/cortar-imagens.py assets-src src/art

Fundo verde vira transparência; nos signos, o traço claro sobre preto vira a máscara.
Só mexe no que existe em clima, blocos e signos, e nas poses da Lumi minimum, sem-conexao e lumi-*.
"""
import os
import sys

import cv2
import numpy as np


def cut(path):
    b, g, r = cv2.split(cv2.imread(path).astype(np.float32))
    m = np.maximum(r, b)
    spill = np.clip(g - m, 0, None)
    a = np.clip((np.clip(1 - spill / 235, 0, 1) - 0.06) / 0.90, 0, 1)
    a[spill < 6] = 1
    # A borda pega a cor do pixel sólido mais próximo, para não sobrar verde.
    solid = cv2.erode((a > 0.995).astype(np.uint8), np.ones((3, 3), np.uint8))
    _, lab = cv2.distanceTransformWithLabels(1 - solid, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.nonzero(solid)
    near = np.zeros((lab.max() + 1, 2), int)
    near[lab[ys, xs]] = np.c_[ys, xs]
    n = near[lab]
    rgb = cv2.merge([b, np.minimum(g, m), r])
    rgb = np.where((solid == 0)[..., None], rgb[n[..., 0], n[..., 1]], rgb)
    return np.dstack([rgb, a * 255])


def line(path):
    grey = cv2.imread(path).astype(np.float32).max(axis=2)
    # Engrossa o traço, senão ele some em 90 pixels.
    grey = cv2.dilate(grey, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    a = np.clip((grey - 24) / 170, 0, 1) * 255
    return np.dstack([np.full_like(a, 255)] * 3 + [a])


def box(o):
    y, x = np.nonzero(o[..., 3] > 20)
    return y.min(), y.max() + 1, x.min(), x.max() + 1


def save(o, bounds, out, size, margin=1.03):
    y0, y1, x0, x1 = bounds
    c = o[y0:y1, x0:x1].astype(np.float32)
    s = int(max(c.shape[:2]) * margin)
    q = np.zeros((s, s, 4), np.float32)
    oy, ox = (s - c.shape[0]) // 2, (s - c.shape[1]) // 2
    q[oy : oy + c.shape[0], ox : ox + c.shape[1]] = c
    q[..., :3] *= q[..., 3:] / 255
    q = cv2.resize(q, (size, size), interpolation=cv2.INTER_AREA)
    q[..., :3] = np.clip(q[..., :3] / (np.maximum(q[..., 3:], 1e-3) / 255), 0, 255)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    cv2.imwrite(out, q.round().astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 88])
    print(out)


def main(src, art):
    names = lambda d: sorted(f for f in os.listdir(f'{src}/{d}') if f.endswith('.png')) if os.path.isdir(f'{src}/{d}') else []
    for f in names('clima'):
        o, name = cut(f'{src}/clima/{f}'), f[6:-4]
        # A mesma moldura para todas, assim as nuvens ficam do mesmo tamanho.
        k = o.shape[0] / 2048
        frame = tuple(int(v * k) for v in (200, 1848, 200, 1848))
        save(o, box(o) if name == 'partly' else frame, f'{art}/clima/{name}.webp', 200)
    for f in names('blocos'):
        o = cut(f'{src}/blocos/{f}')
        if f == 'lumi-quest.png':
            save(o, box(o), f'{art}/mariposa/lumi-quest.webp', 400)
        elif f == 'lua.png':
            save(o, box(o), f'{art}/blocos/lua.webp', 480, 1.0)
        else:
            save(o, box(o), f'{art}/blocos/{f[6:-4]}.webp', 200)
    for f in names('mariposa'):
        if f in ('minimum.png', 'sem-conexao.png') or f.startswith('lumi-'):
            o = cut(f'{src}/mariposa/{f}')
            save(o, box(o), f'{art}/mariposa/{f}'.replace('.png', '.webp'), 400)
    for f in names('signos'):
        o = line(f'{src}/signos/{f}')
        save(o, box(o), f'{art}/signos/{f}'.replace('.png', '.webp'), 280)


main(*sys.argv[1:3])
