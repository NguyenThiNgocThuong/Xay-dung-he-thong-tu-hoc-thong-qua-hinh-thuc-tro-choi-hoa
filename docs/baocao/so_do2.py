"""CDM theo từng phần, kiến trúc, cây thư mục, cảnh 3D và bố cục trang."""
import re, ast, os, sys
from ve import *
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
ATT = {}
sys.path.insert(0, ROOT + '/docs/erd')
from layout import fan, path
for m in re.finditer(r"^  '(\w+)': \('([^']+)', (\[.*?\])", open(ROOT + '/docs/erd/cdm.py', encoding='utf8').read(), re.M):
    ATT[m[1]] = (m[2], [a.lstrip('+') for a in ast.literal_eval(m[3])])
G = '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#a9e6ea"/></linearGradient><linearGradient id="p" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7f5ff"/><stop offset="1" stop-color="#d3cdf4"/></linearGradient></defs>'
class C(D):
    """Kiểu CDM: hộp thực thể, bầu dục mối kết hợp nằm giữa đường, bản số bên cạnh đường"""
    def __init__(s, *a): super().__init__(*a); s.bg.append(G); s.E = {}
    def ent(s, k, x, y, w, h=0, full=1):
        t, at = ATT[k]; LH = 21.5
        if not full: at = at[:1]   # thực thể thuộc phần khác: chỉ ghi thuộc tính định danh
        h = max(h, 44 + len(at) * LH)
        s.E[k] = (x, y, w, h); s._reg(k, x + w / 2, y + h / 2, w, h)
        s.sh.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="url(#g)" stroke="#3f7f8c" stroke-width="1.5"/>')
        s.text(x + w / 2, y + 23, t, 18, 1, own=k); s.sh.append(f'<path d="M{x} {y+33}h{w}" stroke="#3f7f8c" stroke-width="1.2"/>')
        for i, a in enumerate(at):
            yy = y + 52 + i * LH; s.text(x + 10, yy, a, 16.5, 0, 'start', own=k)
            if i == 0: s.sh.append(f'<path d="M{x+10} {yy+3}h{tw(a, 16.5)}" stroke="{INK}"/>'); s.text(x + w - 8, yy, '<pi>', 15, 0, 'end', own=k)
    def rel(s, a, b, t, ca, cb, y=None, x=None, at=None, attr=None):
        A, B = s.E[a], s.E[b]
        if x is None: p = [(A[0] + A[2], y), (B[0], y)]; mx, my = (p[0][0] + p[1][0]) / 2, y
        else: p = [(x, A[1] + A[3]), (x, B[1])]; mx, my = x, (p[0][1] + p[1][1]) / 2
        if at: mx = at
        h = 27 + (20 if attr else 0); w = max(tw(t, 16, 1), tw(attr, 15) if attr else 0) + 22
        s.sh.append(f'<rect x="{mx-w/2}" y="{my-h/2}" width="{w}" height="{h}" rx="13" fill="url(#p)" stroke="#7a72b8" stroke-width="1.3"/>'); s._reg('rel' + t, mx, my, w, h)
        s.text(mx, my + 5.5 - (10 if attr else 0), t, 16, 1, own='rel' + t)
        if attr: s.text(mx, my + 15, attr, 15, own='rel' + t)
        if x is None:
            for q in ((p[0][0], mx - w / 2), (mx + w / 2, p[1][0])): s.line([(q[0], y), (q[1], y)], 0)
            s.text(p[0][0] + 5, y - 7, ca, 15, 0, 'start', NOTE); s.text(p[1][0] - 5, y - 7, cb, 15, 0, 'end', NOTE)
        else:
            for q in ((p[0][1], my - h / 2), (my + h / 2, p[1][1])): s.line([(x, q[0]), (x, q[1])], 0)
            s.text(x + 7, p[0][1] + 17, ca, 15, 0, 'start', NOTE); s.text(x + 7, p[1][1] - 7, cb, 15, 0, 'start', NOTE)
def _join(d, pts, t, ca, cb, mx, attr=None):
    # pts từ bảng vệ tinh tới bảng gom đường; mối kết hợp nằm trên đoạn đầu, tại x = mx
    y = pts[0][1]; h = 27 + (20 if attr else 0); w = max(tw(t, 16, 1), tw(attr, 15) if attr else 0) + 22; g = 1 if pts[-1][0] > pts[0][0] else -1
    d.sh.append(f'<rect x="{mx-w/2}" y="{y-h/2}" width="{w}" height="{h}" rx="13" fill="url(#p)" stroke="#7a72b8" stroke-width="1.3"/>'); d._reg('rel' + t, mx, y, w, h)
    d.text(mx, y + 5.5 - (10 if attr else 0), t, 16, 1, own='rel' + t)
    if attr: d.text(mx, y + 15, attr, 15, own='rel' + t)
    d.line([pts[0], (mx - g * w / 2, y)], 0); d.line([(mx + g * w / 2, y), *pts[1:]], 0)
    for (x, yy), c, k in ((pts[0], ca, g), (pts[-1], cb, -g)): d.text(x + 5 * k, yy - 7, c, 15, 0, 'start' if k > 0 else 'end', NOTE)
def _span(d, k): return (k, d.E[k][1], d.E[k][1] + d.E[k][3])
def pA():
    d = C('cdm_hoctap', 1060, 860); d.ent('VT', 10, 10, 225); d.ent('CD', 10, 160, 225); d.ent('CDP', 10, 330, 225); d.ent('ND', 405, 10, 235, 510)
    d.ent('PT', 842, 10, 212); d.ent('MT', 842, 250, 212); d.ent('NV', 842, 560, 212, 250); d.ent('PH', 405, 600, 235)
    d.rel('VT', 'ND', 'Thuộc', '0,n', '1,1', 60); d.rel('CD', 'ND', 'Đạt cấp', '0,n', '1,1', 225); d.rel('CDP', 'ND', 'Thiết lập', '1,1', '1,1', 420); d.rel('ND', 'PT', 'Nhận thưởng', '0,n', '1,1', 100); d.rel('ND', 'MT', 'Đặt', '0,n', '1,1', 350)
    d.rel('MT', 'NV', 'Gồm', '0,n', '1,1', x=948); d.rel('ND', 'PH', 'Thực hiện', '0,n', '1,1', x=522); d.rel('PH', 'NV', 'Học cho', '0,1', '0,n', 710); d.save()
pA()
XA, WA, XB, XC = 10, 165, 425, 915   # Người Dùng (rộng WA) | cột giữa | cột phải; hai khoảng trống 250 đủ chỗ cho mối kết hợp và đường gom
def pB2():
    d = C('cdm_vatpham', 1160, 812); d.ent('ND', XA, 315, WA, 172, 0); d.ent('LVP', XC, 100, 235); d.ent('VP', XC, 320, 235)
    for k, y in (('TC', 10), ('GDM', 299), ('VTS', 481), ('CTS', 670)): d.ent(k, XB, y, 235)
    S = [_span(d, k) for k in ('TC', 'GDM', 'VTS')] + [('SH', 630, 630)]; a = fan(d.E['ND'], 'r', S + [_span(d, 'CTS')], first=44, step=18); b = fan(d.E['VP'], 'l', S, first=44, step=18)
    d.rel('LVP', 'VP', 'Thuộc loại', '0,n', '1,1', x=XC + 117)
    for k, t in (('TC', 'Nuôi'), ('GDM', 'Mua'), ('VTS', 'Trang trí'), ('CTS', 'Chọn mẫu')): _join(d, path(XB, XA + WA, a[k]), t, '1,1', '0,n', XB - 95)
    for k, t, c, at in (('TC', 'Trang bị', '0,n', 'DangSuDung'), ('GDM', 'Được mua', '1,1', None), ('VTS', 'Đặt món', '1,1', None)): _join(d, path(XB + 235, XC, b[k]), t, c, '0,n', XB + 335, at)
    # Sở hữu nối thẳng hai bảng gom, đi qua khoảng trống của cột giữa
    l, r = path(XB, XA + WA, a['SH']), path(XB, XC, b['SH']); w = tw('SoLuong', 15) + 26; mx = XB + 117
    d.sh.append(f'<rect x="{mx-w/2}" y="606.5" width="{w}" height="47" rx="13" fill="url(#p)" stroke="#7a72b8" stroke-width="1.3"/>'); d._reg('sh', mx, 630, w, 47); d.text(mx, 625.5, 'Sở hữu', 16, 1, own='sh'); d.text(mx, 645, 'SoLuong', 15, own='sh')
    d.line([(mx - w / 2, 630), *l[1:]], 0); d.line([(mx + w / 2, 630), *r[1:]], 0); d.text(l[-1][0] + 5, l[-1][1] - 7, '0,n', 15, 0, 'start', NOTE); d.text(r[-1][0] - 5, r[-1][1] - 7, '0,n', 15, 0, 'end', NOTE); d.save()
pB2()
def pC():
    d = C('cdm_khuvuon', 1090, 645); d.ent('ND', XA, 303, WA, 126, 0); d.ent('VP', XC, 303, WA, 126, 0)
    for k, y in (('CT', 10), ('CTV', 300), ('GDB', 482)): d.ent(k, XB, y, 240)
    S = [_span(d, k) for k in ('CT', 'CTV', 'GDB')]; a = fan(d.E['ND'], 'r', S, first=44, step=18); b = fan(d.E['VP'], 'l', S, first=44, step=18)
    for k, t, u in (('CT', 'Trồng', 'Gieo từ'), ('CTV', 'Xây', 'Theo mẫu'), ('GDB', 'Bán', 'Được bán')): _join(d, path(XB, XA + WA, a[k]), t, '1,1', '0,n', XB - 95); _join(d, path(XB + 240, XC, b[k]), u, '1,1', '0,n', XB + 335)
    d.save()
pC()
def pD():
    d = C('cdm_quantri', 1160, 1190); X = 915; d.ent('ND', XA, 520, WA, 150, 0)
    for k, y in (('LXQ', 90), ('GDN', 320), ('DQ', 640), ('TTL', 930)): d.ent(k, XB, y, 235)
    for k, y in (('CDQ', 10), ('GX', 360), ('YC', 870)): d.ent(k, X, y, 235)
    d.ent('VP', X, 690, 235, 0, 0); L = (('LXQ', 150, 'Xem', '1,1', 'CDQ', 'Thuộc chiến dịch', '1,1', '0,n'), ('GDN', 460, 'Nạp', '1,1', 'GX', 'Theo gói', '1,1', '0,n'), ('DQ', 725, 'Phát quà', '0,1', 'VP', 'Tặng kèm', '0,1', '0,n'), ('TTL', 1005, 'Gửi thư', '0,1', 'YC', 'Được trả lời', '1,1', '0,n'))
    a = fan(d.E['ND'], 'r', [(t[0], t[1], t[1]) for t in L], first=44, step=18)
    for k, y, t, c, k2, u, e, f in L: _join(d, path(XB, XA + WA, a[k]), t, c, '0,n', XB - 95); d.rel(k, k2, u, e, f, y)
    d.save()
pD()
# ================= KIẾN TRÚC =================
def kientruc():
    d = D('kientruc', 1000, 1050); hb = lambda *a, **k: d.box(*a, bold=[0], size=18, **k)
    d.group(8, 8, 984, 270, 'Lớp giao diện: Trình duyệt (ReactJS)'); d.group(8, 368, 984, 350, 'Lớp xử lý: Node.js, Express (REST API, tiền tố /api)', anchor='end'); d.group(8, 812, 984, 230); d.text(350, 838, 'Lớp dữ liệu và dịch vụ ngoài', 19, 1, fill='#17406f')
    hb('ui', 130, 150, 220, 'Trang và thành phần\nReact Router, Tailwind CSS'); hb('ba', 380, 150, 220, 'Cảnh 3D\nReact Three Fiber, Three.js'); hb('au', 630, 150, 220, 'AuthContext\nJWT trong localStorage'); hb('ap', 870, 150, 210, 'api/*.api.js\nAxios dùng chung')
    d.text(500, 256, 'Giao diện chỉ hiển thị và gửi yêu cầu, không tự tính phần thưởng', 17, fill='#555')
    d.line([(870, 150 + d.boxes[-1][4] - 150), (870, 325), (120, 325), (120, 440)]); d.text(495, 313, 'HTTP/JSON, Authorization: Bearer JWT', 18, fill=NOTE)
    hb('ro', 120, 490, 180, 'routes\n14 nhóm đường dẫn', h=96); hb('mi', 370, 490, 210, 'middlewares\nauthenticate, requireRole, learnerOnly', h=96); hb('co', 620, 490, 190, 'controllers\nkiểm tra dữ liệu, trả JSON', h=96); hb('se', 870, 490, 200, 'services\ngamification, coins, pet, garden, market...', h=96)
    for a, b in ((210, 265), (475, 525), (715, 770)): d.line([(a, 490), (b, 490)])
    hb('ru', 500, 640, 440, 'utils/rules.js và gamification.config.js\nHàm luật thuần và hằng số của luật trò chơi hóa', kind='y'); d.line([(840, 538), (840, 640), (720, 640)])
    d.sh.append(f'<path d="M60 890v90a130 20 0 0 0 260 0v-90" fill="{FILL}" stroke="{BLUE}" stroke-width="1.6"/><ellipse cx="190" cy="890" rx="130" ry="20" fill="{FILL}" stroke="{BLUE}" stroke-width="1.6"/>'); d._reg('db', 190, 935, 260, 130)
    d.lines(190, 945, ['MySQL / MariaDB (XAMPP)', 'study_garden, 26 bảng'], 18, [0], 'db'); hb('gm', 510, 940, 240, 'Gmail (SMTP)\nmã xác minh, thư trả lời', kind='g', h=84); hb('pa', 820, 940, 250, 'ZaloPay, MoMo\nmôi trường thử (sandbox)', kind='g', h=84)
    d.line([(890, 538), (890, 765), (190, 765), (190, 870)]); d.text(345, 753, 'mysql2: Truy vấn tham số hóa, giao dịch', 18, fill=NOTE)
    d.line([(920, 538), (920, 898)]); d.line([(945, 538), (945, 790), (510, 790), (510, 898)]); d.text(520, 860, 'nodemailer', 18, 0, 'start', NOTE); d.text(910, 860, 'HTTPS, ký HMAC', 18, 0, 'end', NOTE); d.save()
kientruc()
def canh():
    d = D('canh_vuon', 1000, 900); d.group(415, 8, 285, 884, 'Thành phần trong Canvas', 0, '#fafafa', 'middle'); 
    d.box('pg', 90, 460, 165, 'GardenPage\n(trang /garden) gọi API, các khay và thẻ', size=17, bold=[0]); d.box('gs', 325, 460, 130, 'GardenScene\n<Canvas>', size=17, bold=[0]); d.line([(172, 460), (260, 460)]); 
    for i, t in enumerate(('plants,', 'decors,', 'theme')): d.text(216, 398 + i * 22, t, 16, fill=NOTE)
    it = ['Precompile: Biên dịch shader trước', 'PresetLights, SoftEnvironment: Ánh sáng', 'Clouds, FloraWind: Mây, gió', 'ShadowOnce: Bóng đổ vẽ một lần', 'Đảo chính và Zones: Bốn khu mở rộng, cầu gỗ', 'PlotField: Ô trồng, luống đất', 'Plant: Cây theo loại hạt và giai đoạn', 'Công trình trang trí', 'SlotPicker: Chọn ô, kéo thả (dò tia)', 'CameraRig, OrbitControls: Góc nhìn']
    ys = [76 + i * 85 for i in range(len(it))]
    for i, (t, y) in enumerate(zip(it, ys)): d.box(f'c{i}', 562, y, 240, t, 54, size=17); d.line([(390, 460), (402, 460), (402, y), (442, y)] if abs(y - 460) > 1 else [(390, 460), (442, 460)])
    for i, t in ((4, 'StaticBake, IslandBase\ngộp phần tĩnh thành ít mesh'), (5, 'InstancedMesh\nvẽ nhiều ô trong một lần gọi'), (6, 'flora.js\ncreateTree, createTulip...'), (7, 'gardenDecor.js\nnhà gỗ, cối xay gió...')): d.box(f'x{i}', 868, ys[i], 236, t, 58, 'g', 17, [0]); d.line([(682, ys[i]), (750, ys[i])])
    d.save()
canh()
def bocuc():
    N = dict(size=18, rx=8)
    d = D('bc_home', 1000, 640); d.box('t', 500, 34, 976, 'Thanh chỉ số: cấp độ, chuỗi ngày, xu, XP, đổi giao diện sáng tối', 48, 'n', **N); d.box('g', 320, 150, 616, 'Mục tiêu hôm nay: số phút đã học trên mục tiêu ngày, cấp độ, thanh XP, nút Bắt đầu học', 150, 'b', **N)
    for i, t in enumerate(('Chuỗi ngày', 'Số xu', 'Tổng XP')): d.box(f'c{i}', 111 + i * 209, 276, 198, t, 70, 'n', **N)
    d.box('b', 320, 442, 616, 'Biểu đồ phút học mỗi ngày: tuần này cạnh tuần trước, nút Xem chi tiết', 230, 'b', **N); d.box('l', 814, 316, 348, 'Lịch học theo tháng, tô màu ngày có học', 482, 'b', **N); d.box('n', 500, 602, 976, 'Thanh điều hướng: Trang chủ, Mục tiêu, Thú cưng, Khu vườn, Cửa hàng, Xếp hạng, Hồ sơ', 52, 'n', **N); d.save()
    d = D('bc_study', 1000, 690); d.box('t', 500, 34, 976, 'Thanh chỉ số', 48, 'n', **N); d.group(12, 72, 390, 540, 'Khung Pomodoro', 0, '#fbfdff', color=BLUE)
    for id, y, t, h, k in (('a', 165, 'Đồng hồ đếm ngược', 90, 'b'), ('b', 255, 'Ô chọn nhiệm vụ hoặc học tự do', 52, 'n'), ('c', 325, 'Bắt đầu, tạm dừng, đặt lại, bỏ qua', 52, 'n'), ('e', 402, 'Chuỗi phiên, thanh tiến độ tới mốc 25 phút', 66, 'n'), ('f', 525, 'Bé thú cưng ngồi học cùng, bong bóng lời nhắc', 140, 'g')): d.box(id, 207, y, 360, t, h, k, **N)
    d.box('r', 700, 98, 576, 'Thông báo phần thưởng sau phiên học', 50, 'y', **N); d.group(412, 134, 576, 478, 'Mục tiêu của bạn', 0, '#fbfdff', color=BLUE)
    for id, y, t, h, k in (('h', 196, 'Thêm mục tiêu mới, sắp xếp, kho lưu trữ, chọn nhiều để xóa', 48, 'n'), ('i', 298, 'Thẻ mục tiêu: hạn, thanh tiến độ, các nhiệm vụ kèm số phiên, nút thêm nhiệm vụ', 136, 'b'), ('j', 449, 'Thẻ mục tiêu kế tiếp', 136, 'b'), ('k', 566, 'Phân trang, 4 mục tiêu mỗi trang', 52, 'n')): d.box(id, 700, y, 544, t, h, k, **N)
    d.box('n', 500, 652, 976, 'Thanh điều hướng', 50, 'n', **N); d.save()
bocuc()
# ================= CÂY THƯ MỤC =================
def cay(name, path, title, cols, skip=(), fold={}):
    rows = [(title, 1)]
    def walk(p, pre):
        es = [e for e in os.listdir(p) if e not in skip and not e.startswith('.git')]
        es.sort(key=lambda e: (not os.path.isdir(p + '/' + e), e.lower()))
        for i, e in enumerate(es):
            last = i == len(es) - 1; dd = os.path.isdir(p + '/' + e); rows.append((pre + ('└── ' if last else '├── ') + e + ('/' if dd else ''), dd))
            if dd and e not in fold: walk(p + '/' + e, pre + ('    ' if last else '│   '))
    walk(path, ''); n = -(-len(rows) // cols); W = 1000; LH = 23; H = 62 + n * LH; cw = W / cols
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}"><rect width="100%" height="100%" fill="#fff"/><rect x=".7" y=".7" width="{W-1.4}" height="{H-1.4}" fill="none" stroke="#c8ccd2" stroke-width="1.4"/><rect x="1" y="1" width="{W-2}" height="34" fill="#f0f2f5"/><rect x="1" y="1" width="{tw(title,17)+40}" height="34" fill="#fff"/><rect x="1" y="1" width="{tw(title,17)+40}" height="3" fill="{BLUE}"/><text x="20" y="24" font-family="Arial" font-size="17">{title}</text>']
    f = ImageFont.truetype('C:/Windows/Fonts/consola.ttf', 72); mx = 0
    for i, (t, dd) in enumerate(rows):
        c, r = divmod(i, n); x, y = 18 + c * cw, 58 + r * LH; k = len(t) - len(t.lstrip('│├└─ ')); a, b = t[:k], t[k:]; cwid = 8.8
        mx = max(mx, len(t) * cwid + 18)
        o.append(f'<text xml:space="preserve" x="{x}" y="{y}" font-family="Consolas, monospace" font-size="16"><tspan fill="#9aa0a8">{a}</tspan><tspan fill="{"#7a4d00" if dd else "#1b1b1b"}"{BOLD if dd else ""}>{html.escape(b)}</tspan></text>')
    open(f'svg/{name}.svg', 'w', encoding='utf8').write(''.join(o) + '</svg>'); print(name, len(rows), 'dòng', f'{W}x{H}', 'OK' if mx <= cw else f'dòng dài {mx} > cột {cw}')
cay('tree_server', ROOT + '/server', 'server/', 3, ('node_modules', '.env', 'package-lock.json'))
cay('tree_client', ROOT + '/client/src', 'client/src/', 3)
