"""Vẽ mô hình dữ liệu vật lý (PDM) kiểu PowerDesigner sinh từ CDM: python pdm.py OUT.svg [vang]   (vang: bảng màu vàng)
Tên bảng/cột tiếng Việt như CDM, đối chiếu với tên thật trong CSDL ở NAMES; tên khóa ngoại đặt theo cách của PowerDesigner.
Cột, kiểu, khóa đọc từ information_schema; ở đây chỉ khai báo chỗ đặt bảng và đường nối. Thiếu bảng hay khóa ngoại thì báo lỗi."""
import sys, html, subprocess, unicodedata
from PIL import ImageFont
from layout import fan, path, crosses
DB, MYSQL = 'study_garden', 'C:/xampp/mysql/bin/mysql.exe'
def q(sql):
    r = subprocess.run([MYSQL, '-uroot', '--default-character-set=utf8mb4', '-N', 'information_schema', '-e', sql], capture_output=True, check=True)
    return [l.split('\t') for l in r.stdout.decode('utf8').splitlines()]
COLS, FK, KEY = {}, {}, {}
for t, c, typ, dt in q(f"SELECT table_name,column_name,column_type,data_type FROM columns WHERE table_schema='{DB}' ORDER BY table_name,ordinal_position"):
    if dt == 'enum': typ = 'enum'
    elif dt in ('int', 'tinyint', 'smallint') and typ != 'tinyint(1)': typ = dt + (' unsigned' if 'unsigned' in typ else '')
    COLS.setdefault(t, []).append((c, typ))
for t, c, ref, name in q(f"SELECT table_name,column_name,referenced_table_name,constraint_name FROM key_column_usage WHERE table_schema='{DB}' AND referenced_table_name IS NOT NULL"):
    FK[(t, ref)] = (c, name)
for t, name, c in q(f"SELECT table_name,constraint_name,column_name FROM key_column_usage WHERE table_schema='{DB}' AND referenced_table_name IS NULL"):
    KEY.setdefault((t, c), set()).add('pk' if name == 'PRIMARY' else 'ak')
# bảng thật: (tên trong CDM, 'cột thật=tên trong CDM ...'); cột khóa ngoại mang tên khóa chính của bảng cha
NAMES = {
 'users': ('Người Dùng', 'id=MaNguoiDung role_id=MaVaiTro level_id=MaCapDo email=Email password_hash=MatKhau display_name=TenHienThi avatar=AnhDaiDien daily_goal_minutes=SoPhutMucTieuNgay total_xp=TongXP coins=SoXu water=LuongNuoc current_streak=ChuoiNgayHienTai longest_streak=ChuoiNgayDaiNhat last_study_date=NgayHocGanNhat status=TrangThaiTaiKhoan created_at=NgayTao updated_at=NgayCapNhat garden_theme=PhongCanhVuon pet_theme=PhongCanhSan'),
 'roles': ('Vai Trò', 'id=MaVaiTro name=TenVaiTro description=MoTa'),
 'levels': ('Cấp Độ', 'id=MaCapDo name=TenCapDo min_xp=XPToiThieu bonus_coins=XuThuongLenCap'),
 'pomodoro_settings': ('Cài Đặt Pomodoro', 'id=MaCaiDat user_id=MaNguoiDung focus_minutes=SoPhutHoc short_break_minutes=SoPhutNghiNgan long_break_minutes=SoPhutNghiDai sessions_before_long_break=SoPhienTruocNghiDai sound_enabled=BatAmThanh'),
 'goals': ('Mục Tiêu', 'id=MaMucTieu user_id=MaNguoiDung title=TieuDe description=MoTa target_minutes=SoPhutMucTieu deadline=HanHoanThanh status=TrangThaiMucTieu completed_at=ThoiDiemHoanThanh created_at=NgayTao'),
 'tasks': ('Nhiệm Vụ', 'id=MaNhiemVu goal_id=MaMucTieu title=TieuDe estimated_pomodoros=SoPomodoroUocTinh done_pomodoros=SoPomodoroDaHoc status=TrangThaiNhiemVu completed_at=ThoiDiemHoanThanh created_at=NgayTao'),
 'study_sessions': ('Phiên Học', 'id=MaPhienHoc user_id=MaNguoiDung task_id=MaNhiemVu planned_minutes=SoPhutDuKien actual_minutes=SoPhutThucTe started_at=ThoiDiemBatDau last_active_at=LanHoatDongCuoi paused_at=ThoiDiemTamDung paused_seconds=SoGiayTamDung ended_at=ThoiDiemKetThuc status=TrangThaiPhien'),
 'rewards': ('Phần Thưởng', 'id=MaPhanThuong user_id=MaNguoiDung source_type=LoaiNguon source_id=MaNguon xp=XPNhan coins=XuNhan content=NoiDung created_at=ThoiDiem'),
 'pets': ('Thú Cưng', 'id=MaThuCung user_id=MaNguoiDung name=TenThuCung species=Loai is_carried=DangMangTheo stage=GiaiDoan growth_points=DiemPhatTrien satiety=DoNo mood=TamTrang last_fed_at=LanChoAnGanNhat created_at=NgayTao'),
 'pet_items': ('Trang bị', 'pet_id=MaThuCung item_id=MaVatPham in_use=DangSuDung'),
 'inventories': ('Sở hữu', 'user_id=MaNguoiDung item_id=MaVatPham quantity=SoLuong'),
 'items': ('Vật Phẩm', 'id=MaVatPham category_id=MaLoai name=TenVatPham description=MoTa price=Gia effect_value=GiaTriHieuUng model_key=MaMoHinh3D is_active=DangBan'),
 'item_categories': ('Loại Vật Phẩm', 'id=MaLoai code=KyHieuLoai name=TenLoai description=MoTa'),
 'pet_decors': ('Vị Trí Trang Trí Sân', 'id=MaViTri user_id=MaNguoiDung spot=ChoDat item_id=MaVatPham placed_at=NgayDat'),
 'pet_landmarks': ('Công Trình Sân', 'id=MaCongTrinhSan user_id=MaNguoiDung slot=ChoDat variant=MauDangDung updated_at=NgayCapNhat'),
 'garden_decors': ('Công Trình Vườn', 'id=MaCongTrinh user_id=MaNguoiDung item_id=MaVatPham zone=KhuVuc slot_x=ViTriX slot_y=ViTriY placed_at=NgayDat'),
 'purchases': ('Giao Dịch Mua', 'id=MaGiaoDich user_id=MaNguoiDung item_id=MaVatPham quantity=SoLuong unit_price=DonGia total_price=TongTien created_at=NgayMua'),
 'plants': ('Cây Trồng', 'id=MaCayTrong user_id=MaNguoiDung seed_item_id=MaVatPham zone=KhuVuc slot_x=ViTriX slot_y=ViTriY stage=GiaiDoanCay watered_sessions=SoLanTuoi harvests=SoLanThuHoach status=TrangThaiCay last_watered_at=LanTuoiGanNhat planted_at=NgayTrong'),
 'gift_events': ('Đợt Quà Sự Kiện', 'id=MaDotQua title=TieuDe coins=SoXu item_id=MaVatPham quantity=SoLuong recipients=SoNguoiNhan created_by=MaNguoiDung created_at=NgayTao'),
 'produce_sales': ('Giao Dịch Bán Nông Sản', 'id=MaGiaoDichBan user_id=MaNguoiDung item_id=MaVatPham quantity=SoLuong unit_price=DonGia total_coins=TongXu created_at=NgayBan'),
 'ad_campaigns': ('Chiến Dịch Quảng Cáo', 'id=MaChienDich partner=DoiTac title=TieuDe video_url=DuongDanVideo duration_seconds=ThoiLuongGiay coins_per_view=XuMoiLuot max_views=SoLuotToiDa starts_on=NgayBatDau ends_on=NgayKetThuc is_active=DangChay created_at=NgayTao'),
 'ad_views': ('Lượt Xem Quảng Cáo', 'id=MaLuotXem user_id=MaNguoiDung campaign_id=MaChienDich started_at=ThoiDiemBatDau completed_at=ThoiDiemXemXong coins=XuNhan'),
 'coin_packages': ('Gói Xu', 'id=MaGoi name=TenGoi price_vnd=GiaTien coins=SoXu bonus_coins=XuTang is_active=DangBan created_at=NgayTao'),
 'topups': ('Giao Dịch Nạp Xu', 'id=MaGiaoDichNap user_id=MaNguoiDung package_id=MaGoi code=MaDon amount_vnd=SoTien coins=SoXu status=TrangThai method=CachThanhToan pay_url=DuongDanThanhToan gateway_trans_id=MaGiaoDichCong note=GhiChu created_at=NgayTao paid_at=NgayThanhToan'),
 'ad_inquiries': ('Yêu Cầu Quảng Cáo', 'id=MaYeuCau company=CongTy contact_name=NguoiLienHe email=Email phone=DienThoai budget=NganSach message=NoiDung status=TrangThai admin_note=GhiChuQuanTri ip=DiaChiIP created_at=NgayTao updated_at=NgayCapNhat'),
 'ad_inquiry_replies': ('Thư Trả Lời', 'id=MaThuTraLoi inquiry_id=MaYeuCau admin_id=MaNguoiDung to_email=EmailNhan subject=TieuDe body=NoiDung sent_at=ThoiDiemGui'),
}
# tên mối kết hợp trong CDM của từng khóa ngoại
REL = {('rewards','users'):'Nhận thưởng',('pomodoro_settings','users'):'Thiết lập',('goals','users'):'Đặt',('tasks','goals'):'Gồm',('study_sessions','tasks'):'Học cho',
 ('study_sessions','users'):'Thực hiện',('users','roles'):'Thuộc',('users','levels'):'Đạt cấp',('pet_landmarks','users'):'Chọn mẫu',('pets','users'):'Nuôi',
 ('inventories','users'):'Sở hữu',('inventories','items'):'Sở hữu2',('pet_items','pets'):'Trang bị',('pet_items','items'):'Trang bị2',('items','item_categories'):'Thuộc loại',
 ('pet_decors','users'):'Trang trí',('pet_decors','items'):'Đặt món',('garden_decors','users'):'Xây',('garden_decors','items'):'Theo mẫu',('purchases','users'):'Mua',('purchases','items'):'Được mua',
 ('plants','users'):'Trồng',('plants','items'):'Gieo từ',('gift_events','users'):'Phát quà',('gift_events','items'):'Tặng kèm',('produce_sales','users'):'Bán',('produce_sales','items'):'Được bán',
 ('ad_inquiry_replies','users'):'Gửi thư',('ad_inquiry_replies','ad_inquiries'):'Được trả lời',('ad_views','users'):'Xem',('ad_views','ad_campaigns'):'Thuộc chiến dịch',('topups','users'):'Nạp',('topups','coin_packages'):'Theo gói'}
def code(x): return ''.join(c for c in unicodedata.normalize('NFD', x.replace('Đ','D').replace('đ','d')) if not unicodedata.combining(c)).upper().replace(' ', '_')
def fkname(c, p): return f"FK_{code(NAMES[c][0])[:8]}_{code(REL[(c, p)])[:9]}_{code(NAMES[p][0])[:8].rstrip('_')}"
VI = {t: dict(x.split('=') for x in m.split()) for t, (_, m) in NAMES.items()}
assert {t: set(m) for t, m in VI.items()} == {t: {c for c, _ in r} for t, r in COLS.items()}, 'NAMES không khớp cột trong CSDL'
assert set(REL) == set(FK) and len({fkname(*k) for k in FK}) == len(FK), 'REL không khớp khóa ngoại hoặc trùng tên khóa'
for (t, p), (c, _) in FK.items(): assert VI[t][c] == VI[p]['id'], (t, c)
def fks(t): return [x for x, _ in COLS[t] if any(tt == t and cc == x for (tt, _), (cc, _) in FK.items())]
def tag(t, c):
    out = (['pk'] if 'pk' in KEY.get((t, c), ()) else []) + ([f'fk{fks(t).index(c)+1}' if len(fks(t)) > 1 else 'fk'] if c in fks(t) else [])
    return f"<{','.join(out)}>" if out else ''
for t in COLS: COLS[t].sort(key=lambda r: ('pk' not in tag(t, r[0]), r[0] not in fks(t)))   # khóa chính, khóa ngoại, rồi cột thường
F = ImageFont.truetype('C:/Windows/Fonts/arial.ttf', 22); FC = ImageFont.truetype('C:/Windows/Fonts/arial.ttf', 17)
YEL = len(sys.argv) > 2
STY = ('#a8841a', 'gy', '#a8841a', 'gy') if YEL else ('#00a0a0', 'g', '#8080ff', 'gn')   # viền, nền của bảng thường / bảng nối
def dims(t):
    rows = COLS[t]
    return (max(F.getlength(VI[t][c]) for c, _ in rows), max(F.getlength(y) for _, y in rows), max(F.getlength(tag(t, c)) for c, _ in rows))
def width(*ts): return int(max(sum(dims(t)) for t in ts) + 24 + 24)
LH, HEAD, E, svg = 25, 40, {}, []
def table(t, x, y, w, minh=0):
    rows = COLS[t]; h = max(minh, HEAD + 12 + len(rows) * LH); E[t] = (x, y, w, h)
    n, ty, k = dims(t); gap = (w - 24 - n - ty - k) / 2; tx = x + 12 + n + gap
    bd, fill = STY[2:] if all('pk' in tag(t, c) for c in fks(t)) and fks(t) else STY[:2]
    svg.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="url(#{fill})" stroke="{bd}" stroke-width="2"/>'
               f'<text x="{x+w/2}" y="{y+25}" text-anchor="middle" class="a">{NAMES[t][0]}</text><line x1="{x}" y1="{y+HEAD-4}" x2="{x+w}" y2="{y+HEAD-4}" stroke="{bd}" stroke-width="2"/>')
    for i, (c, typ) in enumerate(rows):
        yy = y + HEAD + 16 + i * LH; g = tag(t, c); u = ' text-decoration="underline"' if 'pk' in g else ''
        svg.append(f'<text x="{x+12}" y="{yy}" class="a"{u}>{VI[t][c]}</text><text x="{tx}" y="{yy}" class="a">{typ}</text><text x="{x+w-12}" y="{yy}" text-anchor="end" class="a"{u}>{html.escape(g)}</text>')
# Khổ ngang, năm cột: C1 C2 | Người Dùng | M | Vật Phẩm. Mỗi bảng cao đúng bằng số cột
C1, C2 = ['roles', 'goals', 'tasks', 'ad_campaigns', 'coin_packages'], ['rewards', 'pomodoro_settings', 'study_sessions', 'ad_views', 'topups']
N, V_ = ['levels', 'users', 'ad_inquiry_replies', 'ad_inquiries'], ['item_categories', 'items', 'pet_items', 'pets']
M = ['pet_decors', 'garden_decors', 'purchases', 'inventories', 'plants', 'gift_events', 'produce_sales', 'pet_landmarks']
CH, CF = 214, 310   # khoảng trống giữa hai cột: thường / có đường gom vào bảng
w1, w2, wu, wm, wi = width(*C1), width(*C2), width(*N), width(*M), width(*V_)
x1 = 40; x2 = x1 + w1 + CH; xu = x2 + w2 + CF; xm = xu + wu + CF; xi = xm + wm + CF
def ht(t): return HEAD + 12 + len(COLS[t]) * LH
def column(x, w, y, ks, gap):
    mid = []; first = True
    for k in ks:
        if isinstance(k, int): mid.append(y + k / 2); y += k; first = True; continue
        if not first: y += gap
        table(k, x, y, w); y += ht(k); first = False
    return mid
yMT, = column(x2, w2, 110, ['rewards', 'pomodoro_settings', 64, 'study_sessions', 'ad_views', 'topups'], 44)
yNU, = column(xm, wm, 40, [*M[:-1], 64, 'pet_landmarks'], 26)
for t, y in (('roles', 40), ('goals', yMT - 240), ('tasks', yMT + 120), ('ad_campaigns', yMT + 390), ('coin_packages', yMT + 730)): table(t, x1, y, w1)
for t, y in (('levels', 210), ('users', 470), ('ad_inquiry_replies', 1090), ('ad_inquiries', 1390)): table(t, xu, y, wu)
for t, y in (('item_categories', 330), ('items', 600), ('pet_items', 950), ('pets', yNU - 260)): table(t, xi, y, wi)
done, lines, texts, boxes, segs = set(), [], [], [], []
def split(n):
    # ngắt tên khóa ở dấu _ gần giữa nhất để khoảng trống giữa hai cột hẹp lại
    i = min((i for i, c in enumerate(n) if c == '_' and i > 3), key=lambda i: abs(i - len(n) / 2)); return [n[:i], n[i:]]
def ref(child, parent, pts, lab, anchor='middle'):
    # mũi tên chỉ vào bảng cha, như PowerDesigner
    done.add((child, parent)); d = f'M{pts[0][0]},{pts[0][1]}'
    for (x0, y0), (x1, y1), (x2, y2) in zip(pts, pts[1:], pts[2:]):   # bo góc chỗ rẽ
        sg = lambda a, b: (a > b) - (a < b); r = 14
        d += f' L{x1-r*sg(x1,x0)},{y1-r*sg(y1,y0)} Q{x1},{y1} {x1+r*sg(x2,x1)},{y1+r*sg(y2,y1)}'
    d += f' L{pts[-1][0]},{pts[-1][1]}'; name = fkname(child, parent)
    lines.append(f'<path d="{d}" fill="none" stroke="#6666ee" stroke-width="2" marker-end="url(#m)"/>')
    part = split(name)
    for i, tx in enumerate(part):
        ly = lab[1] - 19 * (len(part) - 1 - i); wl = FC.getlength(tx); lx0 = lab[0] - {'start': 0, 'middle': wl / 2}[anchor]
        texts.append(f'<text x="{lab[0]}" y="{ly}" text-anchor="{anchor}" class="c">{tx}</text>'); boxes.append((tx, lx0, ly - 14, lx0 + wl, ly + 3))
    segs.extend((name, *a, *b) for a, b in zip(pts, pts[1:]))
    ex, ey = pts[-1]; segs.append((name + ' (mũi tên)', ex - 14, ey - 6, ex + 14, ey + 6))
def V(c, p, x):
    a, b = E[c], E[p]; y1, y2 = (a[1] + a[3], b[1]) if a[1] < b[1] else (a[1], b[1] + b[3])
    ref(c, p, [(x, y1), (x, y2)], (x + 9, (y1 + y2) / 2 + 5), 'start')
def H(c, p, y): ref(c, p, [(E[c][0], y), (E[p][0] + E[p][2], y)], ((E[c][0] + E[p][0] + E[p][2]) / 2, y - 11))
def ov(a, b): return (max(E[a][1], E[b][1]) + min(E[a][1] + E[a][3], E[b][1] + E[b][3])) / 2
def span(t): return (t, E[t][1], E[t][1] + E[t][3])
def lab(x, r): return (x, r[0] - 11)
L = fan(E['users'], 'l', [('roles', 90, 90), span('rewards'), span('pomodoro_settings'), ('goals', yMT, yMT), *map(span, ('study_sessions', 'ad_views', 'topups'))], first=46, step=16)
Rn = fan(E['users'], 'r', [*map(span, M[:-1]), ('pets', yNU, yNU), span('pet_landmarks')], first=46, step=16)
Rv = fan(E['items'], 'l', [*map(span, M[:-1])], first=46, step=16)
g12, gl = x2 - CH / 2, 98   # gl: tâm tên khóa cách bảng con
ref('users', 'roles', path(x1 + w1, xu, L['roles'])[::-1], lab(g12, L['roles'])); ref('goals', 'users', path(x1 + w1, xu, L['goals']), lab(g12, L['goals']))
for t in C2: ref(t, 'users', path(x2 + w2, xu, L[t]), lab(x2 + w2 + gl, L[t]))
for t in M: ref(t, 'users', path(xm, xu + wu, Rn[t]), lab(xm - gl, Rn[t]))
for t in M[:-1]: ref(t, 'items', path(xm + wm, xi, Rv[t]), lab(xm + wm + gl, Rv[t]))
ref('pets', 'users', path(xi, xu + wu, Rn['pets']), lab(xi - gl - 40, Rn['pets']))
for c, p in (('study_sessions', 'tasks'), ('ad_views', 'ad_campaigns'), ('topups', 'coin_packages')): H(c, p, ov(c, p))
V('tasks', 'goals', x1 + w1 / 2); V('users', 'levels', xu + wu / 2); V('ad_inquiry_replies', 'users', xu + wu / 2); V('ad_inquiry_replies', 'ad_inquiries', xu + wu / 2)
V('items', 'item_categories', xi + wi / 2); V('pet_items', 'items', xi + wi / 2); V('pet_items', 'pets', xi + wi / 2)
# Chữ không được đè lên đường nối, bảng hay chữ khác
bad = []
for i, (n, x0, y0, x1, y1) in enumerate(boxes):
    hit = lambda a0, b0, a1, b1, p=3: x0 - p < a1 and a0 < x1 + p and y0 - p < b1 and b0 < y1 + p
    bad += [(n, 'đường', m) for m, a, b, c, d in segs if hit(min(a, c), min(b, d), max(a, c), max(b, d))]
    bad += [(n, 'bảng', t) for t, (a, b, w, h) in E.items() if hit(a, b, a + w, b + h)]
    bad += [(n, 'chữ', m) for m, a, b, c, d in boxes[i+1:] if hit(a, b, c, d, 0)]
bad += [(m, 'xuyên bảng', t) for m, a, b, c, d in segs if 'mũi tên' not in m for t, (x, y, w, h) in E.items() if min(a, c) < x + w - 2 and max(a, c) > x + 2 and min(b, d) < y + h - 2 and max(b, d) > y + 2]
bad += [(s, 'chồng', t) for s in E for t in E if s < t and E[s][0] < E[t][0] + E[t][2] and E[t][0] < E[s][0] + E[s][2] and E[s][1] < E[t][1] + E[t][3] + 8 and E[t][1] < E[s][1] + E[s][3] + 8]
only = [x for x in segs if 'mũi tên' not in x[0]]
bad += [(a[0], 'cắt', b[0]) for i, a in enumerate(only) for b in only[i+1:] if a[0] != b[0] and crosses(a[1:], b[1:])]
print('chữ đè:', bad or 'không có')
assert set(E) == set(COLS), set(COLS) ^ set(E)
assert done == set(FK), set(FK) ^ done
W, H_ = int(max([xi + wi] + [b[3] for b in boxes]) + 40), int(max(y + h for _, y, _, h in E.values()) + 40)
open(sys.argv[1], 'w', encoding='utf8').write(f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H_}" viewBox="0 0 {W} {H_}"><defs>
<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#a4ffff"/></linearGradient>
<linearGradient id="gn" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d4d4ff"/></linearGradient>
<linearGradient id="gy" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fffff2"/><stop offset="1" stop-color="#ffe27a"/></linearGradient>
<marker id="m" markerWidth="16" markerHeight="12" refX="14" refY="6" orient="auto" markerUnits="userSpaceOnUse"><path d="M0,0 L14,6 L0,12 z" fill="#6666ee"/></marker>
<style>text{{font-family:Arial,sans-serif}} .a{{font-size:22px;fill:#000}} .c{{font-size:17px;fill:#000}}</style></defs>
<rect width="100%" height="100%" fill="#fff"/>{''.join(lines)}{''.join(texts)}{''.join(svg)}</svg>''')
print(len(E), 'bảng', len(done), 'khóa ngoại', W, H_)
