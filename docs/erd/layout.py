"""Gom nhiều đường nối vào một cạnh của bảng có chiều cao bình thường, dùng chung cho cdm.py và pdm.py."""
def fan(box, side, items, fixed=(), first=56, step=20):
    """items: [(khóa, y trên, y dưới)] của bảng vệ tinh, xếp từ trên xuống; fixed: {khóa: y} điểm vào bắt buộc.
    Trả {khóa: (y ở vệ tinh, y ở bảng, x chỗ rẽ hoặc None nếu đi thẳng)}. Đường xa nhất rẽ sát bảng nhất nên không đường nào cắt nhau."""
    x, y, w, h = box; n = len(items); fixed = dict(fixed); ports = [None] * n
    marks = [(-1, y + 26)] + [(i, fixed[k]) for i, (k, _, _) in enumerate(items) if k in fixed] + [(n, y + h - 6)]
    for (i, a), (j, b) in zip(marks, marks[1:]):
        for k in range(i + 1, j): ports[k] = a + (b - a) * (k - i) / (j - i)
        if j < n: ports[j] = b
    sy = [p if lo + 16 <= p <= hi - 16 or p == lo == hi else (lo + hi) / 2 for (_, lo, hi), p in zip(items, ports)]
    turn = lambda k: x - first - step * k if side == 'l' else x + w + first + step * k
    xs = [None] * n
    for k, i in enumerate([i for i in range(n) if sy[i] < ports[i]]): xs[i] = turn(k)
    for k, i in enumerate([i for i in range(n)[::-1] if sy[i] > ports[i]]): xs[i] = turn(k)
    return {items[i][0]: (sy[i], ports[i], xs[i]) for i in range(n)}
def path(xs, xb, r):
    """Các điểm từ cạnh vệ tinh (x = xs) tới cạnh bảng (x = xb)."""
    sy, p, t = r
    return [(xs, sy), (xb, p)] if t is None else [(xs, sy), (t, sy), (t, p), (xb, p)]
def crosses(a, b):
    """Hai đoạn vuông góc có cắt nhau không."""
    (x0, y0, x1, y1), (x2, y2, x3, y3) = a, b
    return max(min(x0, x1), min(x2, x3)) <= min(max(x0, x1), max(x2, x3)) and max(min(y0, y1), min(y2, y3)) <= min(max(y0, y1), max(y2, y3))
