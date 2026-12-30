"""Thư viện nhỏ vẽ sơ đồ SVG cho báo cáo: nhớ mọi đường nối và mọi dòng chữ để tự báo chỗ chữ đè đường."""
import html, math, os
from PIL import ImageFont
F = {b: 'C:/Windows/Fonts/' + f for b, f in ((0, 'arial.ttf'), (1, 'arialbd.ttf'))}
F[2] = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fonts', 'DejaVuSans.ttf')  # phông của sơ đồ use case
_c = {}
BOLD, DSH = ' font-weight="700"', ' stroke-dasharray="7 5"'
def tw(s, size=19, bold=0):
    k = (size, bold)
    if k not in _c: _c[k] = ImageFont.truetype(F[bold], size * 4)
    return _c[k].getlength(s) / 4
def wrap(s, w, size=19, bold=0):
    # chia dòng rồi thu hẹp dần để các dòng dài gần bằng nhau, tránh dòng cuối chỉ còn một chữ
    if '\n' in s: return [l for part in s.split('\n') for l in wrap(part, w, size, bold)]
    best = _wrap(s, w, size, bold); n = len(best); lim = w
    while n > 1 and lim > w * .45:
        lim -= 6; t = _wrap(s, lim, size, bold)
        if len(t) > n or max(tw(l, size, bold) for l in t) > w: break
        best = t
    return best
def _wrap(s, w, size=19, bold=0):
    out = []
    for part in s.split('\n'):
        cur = ''
        for t in part.split():
            if cur and tw(cur + ' ' + t, size, bold) > w: out.append(cur); cur = t
            else: cur = (cur + ' ' + t).strip()
        out.append(cur)
    return out
BLUE, FILL, GREEN, GFILL, INK, NOTE = '#1f5fa8', '#eaf4fe', '#2e8b57', '#e6f6ea', '#1b1b1b', '#96350f'
class D:
    font = 'Arial, sans-serif'
    def __init__(s, name, w, h): s.round = set(); s.name, s.w, s.h, s.bg, s.ln, s.sh, s.tx, s.seg, s.boxes, s.txt = name, w, h, [], [], [], [], [], [], []
    # ---- chữ
    def text(s, x, y, t, size=19, bold=0, anchor='middle', fill=INK, own=None, mono=0, chk=True):
        w = tw(t, size, bold)
        x0 = x - w / 2 if anchor == 'middle' else x - w if anchor == 'end' else x
        if chk: s.txt.append((x0, y - size * .78, x0 + w, y + size * .22, t, own))
        s.tx.append(f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" text-anchor="{anchor}" fill="{fill}"{BOLD if bold else ""}>{html.escape(t)}</text>')
    def lines(s, cx, cy, ls, size=19, bold=0, own=None, fill=INK, anchor='middle'):
        lh = size * 1.25; y = cy - (len(ls) - 1) * lh / 2 + size * .35
        for i, l in enumerate(ls): s.text(cx, y + i * lh, l, size, bold if not isinstance(bold, (list, tuple)) else (i in bold), anchor, fill, own)
    # ---- hình (tọa độ tâm)
    def _reg(s, id, cx, cy, w, h): s.boxes.append((id, cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2)); return id
    def box(s, id, cx, cy, w, t, h=None, kind='b', size=19, bold=0, rx=6):
        ls = wrap(t, w - 16, size, 1 if bold == 1 else 0); h = h or len(ls) * size * 1.25 + 20
        f, c = {'b': (FILL, BLUE), 'g': (GFILL, GREEN), 'y': ('#fff6da', '#b98500'), 'w': ('#fff', '#666'), 'n': ('#f7f7f7', '#999')}[kind]
        s.sh.append(f'<rect x="{cx-w/2}" y="{cy-h/2}" width="{w}" height="{h}" rx="{rx}" fill="{f}" stroke="{c}" stroke-width="1.6"/>')
        s._reg(id, cx, cy, w, h); s.lines(cx, cy, ls, size, bold, id); return id
    def oval(s, id, cx, cy, w, t, h=58, size=18, kind='b'):
        ls = wrap(t, w * .8, size); f, c = (FILL, BLUE) if kind == 'b' else (GFILL, GREEN)
        s.sh.append(f'<ellipse cx="{cx}" cy="{cy}" rx="{w/2}" ry="{h/2}" fill="{f}" stroke="{c}" stroke-width="1.6"/>')
        s._reg(id, cx, cy, w, h); s.round.add(id); s.lines(cx, cy, ls, size, 0, id)
    def dia(s, id, cx, cy, w, h, t, size=19):
        s.sh.append(f'<polygon points="{cx},{cy-h/2} {cx+w/2},{cy} {cx},{cy+h/2} {cx-w/2},{cy}" fill="{FILL}" stroke="{BLUE}" stroke-width="1.6"/>')
        s._reg(id, cx, cy, w, h); s.lines(cx, cy, wrap(t, w * .62, size), size, 0, id)
    def dot(s, id, cx, cy, end=0):
        s.sh.append(f'<circle cx="{cx}" cy="{cy}" r="9" fill="{INK}"/>' if not end else f'<circle cx="{cx}" cy="{cy}" r="12" fill="#fff" stroke="{INK}" stroke-width="1.6"/><circle cx="{cx}" cy="{cy}" r="7" fill="{INK}"/>')
        r = 12 if end else 9; s._reg(id, cx, cy, 2 * r, 2 * r)
    def actor(s, id, cx, cy, t):
        s.sh.append(f'<g fill="none" stroke="{INK}" stroke-width="2"><circle cx="{cx}" cy="{cy-34}" r="13"/><path d="M{cx} {cy-21}V{cy+12}M{cx-22} {cy-8}H{cx+22}M{cx} {cy+12}L{cx-18} {cy+38}M{cx} {cy+12}L{cx+18} {cy+38}"/></g>')
        ls = wrap(t, 70, 19, 1); s._reg(id, cx, cy - 4, 46, 86)
        for i, l in enumerate(ls): s.text(cx, cy + 62 + i * 23, l, 19, 1)
    # ---- đường
    def line(s, pts, arrow=1, dash=0, head='solid', both=0, width=1.6, color=INK):
        for a, b in zip(pts, pts[1:]): s.seg.append((*a, *b))
        mk = {'solid': 'a', 'open': 'o', 'tri': 't'}[head]
        me, ms = f' marker-end="url(#{mk})"', f' marker-start="url(#{mk})"'
        d = 'M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in pts)
        s.ln.append(f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{width}"{DSH if dash else ""}{me if arrow else ""}{ms if both else ""}/>')
    def group(s, x, y, w, h, title=None, dash=1, fill='none', anchor='start', color='#777', size=19):
        s.bg.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="8" fill="{fill}" stroke="{color}" stroke-width="1.5"{DSH if dash else ""}/>')
        for a in ((x, y, x + w, y), (x, y + h, x + w, y + h), (x, y, x, y + h), (x + w, y, x + w, y + h)): s.seg.append((*a, 'g'))
        if title: s.text(x + (14 if anchor == 'start' else w / 2 if anchor == 'middle' else w - 14), y + 26, title, size, 1, anchor, '#17406f')
    # ---- kiểm tra
    def check(s):
        bad = []
        for i, (x0, y0, x1, y1, t, own) in enumerate(s.txt):
            if x0 < 0 or y0 < 0 or x1 > s.w or y1 > s.h: bad.append(f'ra ngoài khung: {t}')
            for g in s.seg:
                if hit(g[:4], x0 + 1, y0 + 1, x1 - 1, y1 - 1): bad.append(f'chữ đè đường: {t} {tuple(round(v) for v in g[:4])}'); break
            for b in s.boxes:
                if own == b[0]:
                    if x0 < b[1] or x1 > b[3] or y0 < b[2] or y1 > b[4]: bad.append(f'chữ tràn hộp: {t}')
                elif x0 < b[3] and x1 > b[1] and y0 < b[4] and y1 > b[2]: bad.append(f'chữ đè hộp {b[0]}: {t}')
            for (a0, b0, a1, b1, t2, _) in s.txt[i + 1:]:
                if x0 < a1 and a0 < x1 and y0 < b1 and b0 < y1: bad.append(f'chữ đè chữ: {t} / {t2}')
        for i, a in enumerate(s.boxes):
            for b in s.boxes[i + 1:]:
                if a[1] < b[3] and b[1] < a[3] and a[2] < b[4] and b[2] < a[4]: bad.append(f'hộp chồng hộp: {a[0]} / {b[0]}')
        for g in s.seg:
            if len(g) == 5: continue
            for b in s.boxes:
                if in_oval(g, b) if b[0] in s.round else hit(g, b[1] + 4, b[2] + 4, b[3] - 4, b[4] - 4): bad.append(f'đường xuyên hộp {b[0]}: {tuple(round(v) for v in g)}')
        return bad
    def save(s):
        mk = lambda i, p, f: f'<marker id="{i}" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="11" markerHeight="11" orient="auto-start-reverse" markerUnits="userSpaceOnUse"><path d="{p}" fill="{f}" stroke="{INK}" stroke-width="1.4"/></marker>'
        o = f'<svg xmlns="http://www.w3.org/2000/svg" width="{s.w}" height="{s.h}" viewBox="0 0 {s.w} {s.h}" font-family="{s.font}"><defs>{mk("a","M1 1.5L11 6L1 10.5Z",INK)}{mk("o","M1 1.5L11 6L1 10.5","none")}<marker id="t" viewBox="0 0 18 18" refX="17" refY="9" markerWidth="18" markerHeight="18" orient="auto" markerUnits="userSpaceOnUse"><path d="M1 1L17 9L1 17Z" fill="#fff" stroke="{INK}" stroke-width="1.5"/></marker></defs><rect width="100%" height="100%" fill="#fff"/>' + ''.join(s.bg + s.ln + s.sh + s.tx) + '</svg>'
        open(f'svg/{s.name}.svg', 'w', encoding='utf8').write(o)
        b = s.check(); print(s.name, f'{s.w}x{s.h}', 'OK' if not b else ''); [print('   ', m) for m in b]
def in_oval(g, b):
    # đoạn thẳng có cắt vào trong hình bầu dục không: đưa về hình tròn đơn vị rồi đo khoảng cách tới tâm
    cx, cy, rx, ry = (b[1] + b[3]) / 2, (b[2] + b[4]) / 2, (b[3] - b[1]) / 2, (b[4] - b[2]) / 2
    ax, ay, bx, by = (g[0] - cx) / rx, (g[1] - cy) / ry, (g[2] - cx) / rx, (g[3] - cy) / ry
    dx, dy = bx - ax, by - ay; n = dx * dx + dy * dy; t = max(0, min(1, -(ax * dx + ay * dy) / n)) if n else 0
    return math.hypot(ax + t * dx, ay + t * dy) < .96
def hit(g, x0, y0, x1, y1):
    # đoạn thẳng có đi vào hình chữ nhật không (Liang-Barsky)
    ax, ay, bx, by = g; dx, dy = bx - ax, by - ay; t0, t1 = 0, 1
    for p, q in ((-dx, ax - x0), (dx, x1 - ax), (-dy, ay - y0), (dy, y1 - ay)):
        if p == 0:
            if q <= 0: return False
        else:
            r = q / p
            if p < 0: t0 = max(t0, r)
            else: t1 = min(t1, r)
    return t0 < t1

# ---------------- use case theo kiểu Visual Paradigm: nền trắng, chỉ hình bầu dục tô xanh, đường thẳng
SKY, K, FS, SYS = '#7fd3f7', '#111111', 14.5, 'Hệ thống khuyến khích tự học qua hình thức trò chơi hóa'
class UC(D):
    font = 'UCFont, DejaVu Sans, Verdana, sans-serif'
    def __init__(s, name, w, h, x0, x1, title=SYS):
        super().__init__(name, w, h); s.todo = []; s.pos = {}
        s.bg.append(f'<rect x="{x0}" y="6" width="{x1-x0}" height="{h-12}" fill="#fff" stroke="{K}" stroke-width="1.2"/>')
        for a in ((x0, 6, x1, 6), (x0, h - 6, x1, h - 6), (x0, 6, x0, h - 6), (x1, 6, x1, h - 6)): s.seg.append((*a, 'g'))
        s.text((x0 + x1) / 2, 30, title, 16)
    def text(s, x, y, t, size=FS, bold=0, anchor='middle', fill=K, own=None, mono=0, chk=True):
        w = tw(t, size, 2); s.txt.append((x - w / 2, y - size * .78, x + w / 2, y + size * .22, t, own))
        s.tx.append(f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" text-anchor="middle" fill="{K}">{html.escape(t)}</text>')
    def line(s, pts, arrow=1, dash=0, **k):
        super().line(pts, arrow, dash, 'open', width=1.05, color=K)
        if dash: s.ln[-1] = s.ln[-1].replace('"7 5"', '"5 3"')
    def uc(s, id, x, cy, t, side='l', size=FS, maxw=240):
        """bầu dục cao đều nhau, rộng theo chữ nhưng không hẹp hơn mức tối thiểu; x là mép trái (l), mép phải (r) hoặc tâm (c)"""
        ls = wrap(t, maxw, size, 2); n = len(ls); w = max(136, max(tw(l, size, 2) for l in ls) * (1.16 if n == 1 else 1.3) + 26); h = 42 if n == 1 else 56
        cx = {'l': x + w / 2, 'r': x - w / 2, 'c': x}[side]
        s.sh.append(f'<ellipse cx="{cx:.1f}" cy="{cy}" rx="{w/2:.1f}" ry="{h/2}" fill="{SKY}" stroke="{K}" stroke-width="1.05"/>')
        s._reg(id, cx, cy, w, h); s.round.add(id); s.lines(cx, cy, ls, size, 0, id); s.pos[id] = (cx, cy, w / 2, h / 2); return id
    def man(s, id, cx, cy, t, dx=0):  # dx: dịch tên ra xa chùm đường nối
        s.sh.append(f'<g stroke="{K}" stroke-width="1.3"><circle cx="{cx}" cy="{cy-34}" r="10.5" fill="#fff"/><path fill="none" d="M{cx} {cy-23.5}V{cy+8}M{cx-20} {cy-10}H{cx+20}M{cx} {cy+8}L{cx-15} {cy+36}M{cx} {cy+8}L{cx+15} {cy+36}"/></g>')
        s._reg(id, cx, cy - 4, 40, 82); s.text(cx + dx, cy + 55, t, FS); s.pos[id] = (cx, cy, 22, 0)
    def assoc(s, a, u):
        ax, ay, r, _ = s.pos[a]; ux, uy, w, _ = s.pos[u]; k = 1 if ux > ax else -1
        s.line([(ax + k * (r + 3), ay - 2), (ux - k * w, uy)], 0)
    def inherit(s, con, cha):
        """kế thừa giữa hai tác nhân đứng thẳng hàng: từ đầu tác nhân con lên dưới tên tác nhân cha, mũi tên tam giác rỗng"""
        x, y, *_ = s.pos[con]; D.line(s, [(x, y - 46), (x, s.pos[cha][1] + 66)], head='tri', width=1.05, color=K)
    def edge(s, u, x, y, dy=0):
        # điểm trên viền bầu dục, lệch dy so với tâm, phía hướng tới x
        cx, cy, w, h = s.pos[u]; k = 1 if x > cx else -1; return cx + k * w * math.sqrt(max(0, 1 - (dy / h) ** 2)), cy + dy
    def rel(s, base, sub, kind, dy=0):
        """include: từ use case chính tới phụ; extend: từ phụ về chính"""
        bx, by, _, _ = s.pos[base]; ux, uy, _, _ = s.pos[sub]
        a, b = s.edge(base, ux, uy, dy), s.edge(sub, bx, by)
        s.line([a, b] if kind == 'i' else [b, a], 1, 1); s.todo.append((a, b, '<<Include>>' if kind == 'i' else '<<Extend>>'))
    def save(s):
        # đặt nhãn sau cùng: thử lần lượt vị trí dọc theo đường, trên rồi dưới, tới khi không chạm đường, hộp hay chữ nào
        for (ax, ay), (bx, by), t in s.todo:
            w = tw(t, 12.5, 2); best = None
            # đường đi lên hoặc ngang: ưu tiên nhãn phía trên; đường đi xuống: phía dưới, để nhãn nằm sát đúng đường của nó
            for sg in ((1, -1) if by > ay + 3 else (-1, 1)):
                for f in (.6, .66, .54, .72, .48, .78, .84, .42, .9):
                    x = ax + (bx - ax) * f; y = ay + (by - ay) * f; half = abs((by - ay) / (bx - ax)) * w / 2
                    yy = y - half - 5 if sg < 0 else y + half + 13
                    r = (x - w / 2, yy - 10.5, x + w / 2, yy + 3.5)
                    if any(hit(g[:4], *r) for g in s.seg) or any(r[0] < q[3] and r[2] > q[1] and r[1] < q[4] and r[3] > q[2] for q in s.boxes) or any(r[0] < q[2] + 4 and r[2] > q[0] - 4 and r[1] < q[3] and r[3] > q[1] for q in s.txt): continue
                    best = (x, yy); break
                if best: break
            s.text(*(best or ((ax + bx) / 2, (ay + by) / 2 - 6)), t, 12.5)
        super().save()
def usecase(name, actor, rows, W=1000, gap=62):
    """rows = [(use case, [('i'|'e', use case phụ), ...])]"""
    pos, y = [], 82
    for t, subs in rows:
        ys = [y + i * gap for i in range(max(1, len(subs)))]; pos.append((t, (ys[0] + ys[-1]) / 2, list(zip(subs, ys)))); y = ys[-1] + gap + 4
    H = y - gap + 42; d = UC(name, W, max(H, 190), 132, W - 8)
    d.man('A', 62, max(60, (pos[0][1] + pos[-1][1]) / 2), actor)
    for i, (t, by, subs) in enumerate(pos):
        d.uc(f'L{i}', 232, by, t); n = len(subs)
        for j, ((k, v), yy) in enumerate(subs):
            d.uc(f'R{i}_{j}', 664, yy, v)
        for j, ((k, v), yy) in enumerate(subs): d.rel(f'L{i}', f'R{i}_{j}', k, 0 if n == 1 else (j - (n - 1) / 2) * min(9, 26 / (n - 1)))
    for i in range(len(pos)): d.assoc('A', f'L{i}')
    d.save(); return d

# ---------------- tuần tự
def seq(name, lanes, steps, W=1000):
    """lanes = [(x, tên)]; bước: ('m',a,b,chữ[,nét đứt]) ('s',a,chữ) ('f',tên,x0,x1,[bước]) ('alt',x0,x1,[(điều kiện,[bước])...])"""
    d = D(name, W, 10); y = [96]; n = [0]; S = 17.5
    def num(x, yy):
        n[0] += 1; d.sh.append(f'<circle cx="{x}" cy="{yy}" r="12.5" fill="{INK}"/>'); d.text(x, yy + 5, str(n[0]), 14, 1, 'middle', '#fff', chk=False)
    def run(st):
        for q in st:
            if q[0] == 'm':
                _, a, b, t = q[:4]; dash = len(q) > 4; xa, xb = lanes[a][0], lanes[b][0]; nb = lanes[a + (1 if b > a else -1)][0]
                ls = wrap(t, abs(nb - xa) - 34, S); y[0] += len(ls) * 22 + 16
                lo, hi = sorted((xa, nb)); cx = (lo + hi) / 2 + (6 if b > a else -6)
                for i, l in enumerate(ls): d.text(cx, y[0] - 9 - (len(ls) - 1 - i) * 22, l, S)
                d.line([(xa, y[0]), (xb - (1 if b > a else -1), y[0])], 1, dash, 'open' if dash else 'solid'); num(xa, y[0]); y[0] += 14
            elif q[0] == 's':
                _, a, t = q; x = lanes[a][0]; nb = lanes[a + 1][0] if a + 1 < len(lanes) else W
                ls = wrap(t, nb - x - 74, S); h = max(34, len(ls) * 22 + 6); y[0] += 16
                d.line([(x, y[0]), (x + 38, y[0]), (x + 38, y[0] + h - 8), (x + 2, y[0] + h - 8)])
                for i, l in enumerate(ls): d.text(x + 50, y[0] + (h - 8) / 2 + 6 + (i - (len(ls) - 1) / 2) * 22, l, S, 0, 'start')
                num(x, y[0]); y[0] += h + 4
            elif q[0] == 'f':
                _, t, x0, x1, inner = q; y[0] += 14; top = y[0]
                ls = wrap(t, 118, 16, 1)
                for i, l in enumerate(ls): d.text(x0 + 10, top + 22 + i * 20, l, 16, 1, 'start', '#17406f')
                run(inner); y[0] += 14; d.group(x0, top, x1 - x0, y[0] - top)
            elif q[0] == 'alt':
                _, x0, x1, parts = q; y[0] += 14; top = y[0]
                for k, (c, inner) in enumerate(parts):
                    if k: y[0] += 14; d.line([(x0, y[0]), (x1, y[0])], 0, 1, width=1, color='#777')
                    ls = wrap(c, 104, 16)
                    for i, l in enumerate(ls): d.text(x0 + 10, y[0] + 22 + i * 20, l, 16, 0, 'start', NOTE)
                    y1 = y[0]; run(inner); y[0] = max(y[0], y1 + len(ls) * 20 + 8)
                y[0] += 14; d.group(x0, top, x1 - x0, y[0] - top, dash=0, color='#999')
    run(steps); du = 0 if steps[-1][0] == 'f' else 24  # bước cuối là khung thì đường sống dừng ngay mép dưới khung
    H = y[0] + du + 10; d.h = int(H)
    for i, (x, t) in enumerate(lanes):
        d.box(f'lane{i}', x, 42, min(150, 2 * x - 8, 2 * (W - x) - 8), t, 56, 'b', 18, 1); d.line([(x, 70), (x, H - 10)], 0, width=1.3, color='#5b7fa6')
    # đường sống đi qua hộp khung không phải lỗi: bỏ các hộp khỏi kiểm tra xuyên hộp
    d.save(); return d
