import sys, html
from layout import fan, path, crosses
HL = sys.argv[1] == 'hl'          # hl: tô màu phần cập nhật; clean: bản để in báo cáo
OUT = sys.argv[2]
W, H = 2860, 1680
LH, HEAD = 24.5, 40
E = {}   # tên -> (x, y, w, h)
svg = []
def esc(s): return html.escape(s)
def entity(key, title, x, y, w, attrs, new=False, minh=0):
    # minh: kéo cao bảng để các đường nối ngang đi thẳng
    # attrs: chuỗi; '+' đầu chuỗi = thuộc tính mới; thuộc tính đầu là định danh <pi>
    h = max(minh, HEAD + 12 + len(attrs) * LH)
    E[key] = (x, y, w, h)
    grad = 'gNew' if (new and HL) else 'g'
    svg.append(f'<rect x="{x+4}" y="{y+4}" width="{w}" height="{h}" fill="#c9c9c9"/>')
    svg.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="url(#{grad})" stroke="#4a8a96" stroke-width="1.4"/>')
    svg.append(f'<text x="{x+w/2}" y="{y+26}" text-anchor="middle" class="t">{esc(title)}</text>')
    svg.append(f'<line x1="{x}" y1="{y+HEAD-4}" x2="{x+w}" y2="{y+HEAD-4}" stroke="#4a8a96" stroke-width="1.2"/>')
    for i, a in enumerate(attrs):
        add = a.startswith('+'); a = a.lstrip('+')
        ty = y + HEAD + 16 + i * LH
        cls = 'a nw' if (add and HL and not new) else 'a'
        if i == 0:
            svg.append(f'<text x="{x+12}" y="{ty}" class="{cls}" text-decoration="underline">{esc(a)}</text>')
            svg.append(f'<text x="{x+w-12}" y="{ty}" text-anchor="end" class="a">&lt;pi&gt;</text>')
        else:
            svg.append(f'<text x="{x+12}" y="{ty}" class="{cls}">{esc(a)}</text>')
def P(key, side, t=0.5):
    # điểm trên cạnh: side in l r t b, t = tỉ lệ hoặc tọa độ tuyệt đối nếu > 1
    x, y, w, h = E[key]
    if side in 'lr':
        yy = t if t > 1 else y + h * t
        return (x if side == 'l' else x + w, yy)
    xx = t if t > 1 else x + w * t
    return (xx, y if side == 't' else y + h)
links = []
def rel(name, pts, pill, ca, cb, attrs=(), new=False, card_pos=None):
    links.append((name, pts, pill, ca, cb, attrs, new, card_pos))
def draw_links():
    for name, pts, pill, ca, cb, attrs, new, cp in links:
        col = '#b5402a' if (new and HL) else '#222'
        d = ' '.join(f'{x},{y}' for x, y in pts)
        svg.append(f'<polyline points="{d}" fill="none" stroke="{col}" stroke-width="1.5"/>')
        for (x0, y0), (x1, y1), c in ((pts[0], pts[1], ca), (pts[-1], pts[-2], cb)):
            dx, dy = (x1 > x0) - (x1 < x0), (y1 > y0) - (y1 < y0)
            if dx: lx, ly, anc = x0 + dx * 8, y0 - 6, 'start' if dx > 0 else 'end'
            else: lx, ly, anc = x0 + 9, y0 + dy * 22 + (6 if dy < 0 else 0), 'start'
            if cp and c is ca and dy: ly += cp
            redc = '#b5402a' if not (HL and c.startswith('*')) else '#d40000'
            txt = c.lstrip('*')
            fw = ' font-weight="bold"' if (HL and c.startswith('*')) else ''
            svg.append(f'<text x="{lx}" y="{ly}" text-anchor="{anc}" class="c"{fw} fill="{redc}" stroke="#fff" stroke-width="3" paint-order="stroke">{txt}</text>')
        px, py = pill
        w = max(len(name), *(len(a) for a in attrs)) * 12.6 + 34 if attrs else len(name) * 10.7 + 28
        h = 38 + len(attrs) * 26 + (6 if attrs else 0)
        fill = 'url(#pNew)' if (new and HL) else 'url(#p)'
        svg.append(f'<rect x="{px-w/2+4}" y="{py-19+4}" width="{w}" height="{h}" rx="19" fill="#c9c9c9"/>')
        svg.append(f'<rect x="{px-w/2}" y="{py-19}" width="{w}" height="{h}" rx="19" fill="{fill}" stroke="#7a72b8" stroke-width="1.3"/>')
        svg.append(f'<text x="{px}" y="{py+6}" text-anchor="middle" class="r">{esc(name)}</text>')
        if attrs:
            svg.append(f'<line x1="{px-w/2+14}" y1="{py+16}" x2="{px+w/2-14}" y2="{py+16}" stroke="#7a72b8"/>')
            for i, a in enumerate(attrs):
                svg.append(f'<text x="{px}" y="{py+40+i*26}" text-anchor="middle" class="a">{esc(a)}</text>')

# ---------------- Thực thể ----------------
# Khổ ngang, năm cột: hai cột trái | Người Dùng | cột giữa | Vật Phẩm. Mỗi bảng cao đúng bằng số thuộc tính.
X1, X2, XN, XM, XV = 40, 610, 1230, 1870, 2500
ATT = {
  'PT': ('Phần Thưởng', ['MaPhanThuong','LoaiNguon','MaNguon','XPNhan','XuNhan','NoiDung','ThoiDiem'], False),
  'VT': ('Vai Trò', ['MaVaiTro','TenVaiTro','MoTa'], False),
  'CD': ('Cấp Độ', ['MaCapDo','TenCapDo','XPToiThieu','XuThuongLenCap'], False),
  'CDP': ('Cài Đặt Pomodoro', ['MaCaiDat','SoPhutHoc','SoPhutNghiNgan','SoPhutNghiDai','SoPhienTruocNghiDai','BatAmThanh'], False),
  'ND': ('Người Dùng', ['MaNguoiDung','Email','MatKhau','TenHienThi','AnhDaiDien','SoPhutMucTieuNgay','TongXP','SoXu','+LuongNuoc','ChuoiNgayHienTai','ChuoiNgayDaiNhat','NgayHocGanNhat','+PhongCanhVuon','+PhongCanhSan','TrangThaiTaiKhoan','NgayTao','NgayCapNhat'], False),
  'MT': ('Mục Tiêu', ['MaMucTieu','TieuDe','MoTa','SoPhutMucTieu','HanHoanThanh','TrangThaiMucTieu','ThoiDiemHoanThanh','NgayTao'], False),
  'NV': ('Nhiệm Vụ', ['MaNhiemVu','TieuDe','SoPomodoroUocTinh','SoPomodoroDaHoc','TrangThaiNhiemVu','ThoiDiemHoanThanh','NgayTao'], False),
  'PH': ('Phiên Học', ['MaPhienHoc','SoPhutDuKien','SoPhutThucTe','ThoiDiemBatDau','+LanHoatDongCuoi','+ThoiDiemTamDung','+SoGiayTamDung','ThoiDiemKetThuc','TrangThaiPhien'], False),
  'TC': ('Thú Cưng', ['MaThuCung','TenThuCung','+Loai','GiaiDoan','DiemPhatTrien','DoNo','TamTrang','+DangMangTheo','LanChoAnGanNhat','NgayTao'], False),
  'VP': ('Vật Phẩm', ['MaVatPham','TenVatPham','MoTa','Gia','GiaTriHieuUng','MaMoHinh3D','DangBan'], False),
  'LVP': ('Loại Vật Phẩm', ['MaLoai','KyHieuLoai','TenLoai','MoTa'], False),
  'GDM': ('Giao Dịch Mua', ['MaGiaoDich','SoLuong','DonGia','TongTien','NgayMua'], False),
  'CT': ('Cây Trồng', ['MaCayTrong','+KhuVuc','ViTriX','ViTriY','GiaiDoanCay','+SoLanTuoi','+SoLanThuHoach','TrangThaiCay','LanTuoiGanNhat','NgayTrong'], False),
  'CTS': ('Công Trình Sân', ['MaCongTrinhSan','ChoDat','MauDangDung','NgayCapNhat'], True),
  'CTV': ('Công Trình Vườn', ['MaCongTrinh','KhuVuc','ViTriX','ViTriY','NgayDat'], True),
  'GDB': ('Giao Dịch Bán Nông Sản', ['MaGiaoDichBan','SoLuong','DonGia','TongXu','NgayBan'], True),
  'CDQ': ('Chiến Dịch Quảng Cáo', ['MaChienDich','DoiTac','TieuDe','DuongDanVideo','ThoiLuongGiay','XuMoiLuot','SoLuotToiDa','NgayBatDau','NgayKetThuc','DangChay','NgayTao'], True),
  'LXQ': ('Lượt Xem Quảng Cáo', ['MaLuotXem','ThoiDiemBatDau','ThoiDiemXemXong','XuNhan'], True),
  'DQ': ('Đợt Quà Sự Kiện', ['MaDotQua','TieuDe','SoXu','SoLuong','SoNguoiNhan','NgayTao'], True),
  'GDN': ('Giao Dịch Nạp Xu', ['MaGiaoDichNap','MaDon','SoTien','SoXu','TrangThai','CachThanhToan','DuongDanThanhToan','MaGiaoDichCong','GhiChu','NgayTao','NgayThanhToan'], True),
  'GX': ('Gói Xu', ['MaGoi','TenGoi','GiaTien','SoXu','XuTang','DangBan','NgayTao'], True),
  'YC': ('Yêu Cầu Quảng Cáo', ['MaYeuCau','CongTy','NguoiLienHe','Email','DienThoai','NganSach','NoiDung','TrangThai','GhiChuQuanTri','DiaChiIP','NgayTao','NgayCapNhat'], True),
  'VTS': ('Vị Trí Trang Trí Sân', ['MaViTri','ChoDat','NgayDat'], True),
  'TTL': ('Thư Trả Lời', ['MaThuTraLoi','EmailNhan','TieuDe','NoiDung','ThoiDiemGui'], True),
}
def hh(k): return HEAD + 12 + len(ATT[k][1]) * LH
def put(k, x, y, w): entity(k, ATT[k][0], x, y, w, ATT[k][1], new=ATT[k][2])
def column(x, w, y, ks, gap=36):
    # xếp từ trên xuống; số trong danh sách = khoảng trống riêng, trả tâm các khoảng đó (chỗ cho đường nối đi xuyên cột)
    mid = []; first = True
    for k in ks:
        if isinstance(k, int): mid.append(y + k / 2); y += k; first = True; continue
        if not first: y += gap
        put(k, x, y, w); y += hh(k); first = False
    return mid
yMT, = column(X2, 280, 120, ['PT', 'CDP', 60, 'PH', 'LXQ', 'GDN'], 44)
ySH, yNU = column(XM, 300, 40, ['VTS', 'CTV', 'GDM', 116, 'CT', 'DQ', 'GDB', 64, 'CTS'])
for k, y in (('VT', 40), ('MT', yMT - 210), ('NV', yMT + 144), ('CDQ', yMT + 398), ('GX', yMT + 752)): put(k, X1, y, 280)
for k, y in (('CD', 146), ('ND', 420), ('TTL', 1000), ('YC', 1286)): put(k, XN, y, 300)
for k, y in (('LVP', 224), ('VP', 523), ('TC', yNU - 200)): put(k, XV, y, 300)

def h(a, b, y): return [P(a,'r',y), P(b,'l',y)]            # nối thẳng ngang, a bên trái b
def v(a, b, x): return [P(a,'b',x), P(b,'t',x)]            # nối thẳng dọc, a ở trên b
def span(k): return (k, E[k][1], E[k][1] + E[k][3])
def ov(a, b): return (max(E[a][1], E[b][1]) + min(E[a][1] + E[a][3], E[b][1] + E[b][3])) / 2   # giữa phần hai bảng cùng cao độ
c12, xn, xv = 465, XN + 150, XV + 150
L = fan(E['ND'], 'l', [('VT', 103, 103), span('PT'), span('CDP'), ('MT', yMT, yMT), span('PH'), span('LXQ'), span('GDN')])
Rn = fan(E['ND'], 'r', [span('VTS'), span('CTV'), span('GDM'), ('SH', ySH, ySH), span('CT'), span('DQ'), span('GDB'), ('NU', yNU, yNU), span('CTS')], {'SH': ySH})
Rv = fan(E['VP'], 'l', [span('VTS'), span('CTV'), span('GDM'), ('SH', ySH, ySH), span('CT'), span('DQ'), span('GDB')], {'SH': ySH})
def left(name, k, ca, cb, px=None, new=False):              # bảng bên trái -> Người Dùng
    x = E[k][0] + E[k][2]; rel(name, path(x, XN, L[k]), (px or x + 130, L[k][0]), ca, cb, new=new)
def right(name, k, ca, cb, new=False, card='0,n'):          # Người Dùng -> cột giữa
    rel(name, path(XM, XN + 300, Rn[k]), (XM - 125, Rn[k][0]), cb, ca, new=new)
def item(name, k, ca, cb, new=False):                       # cột giữa -> Vật Phẩm
    rel(name, path(XM + 300, XV, Rv[k]), (XM + 425, Rv[k][0]), ca, cb, new=new)
left('Thuộc', 'VT', '0,n', '1,1', c12)
left('Nhận thưởng', 'PT', '1,1', '0,n')
left('Thiết lập', 'CDP', '1,1', '1,1')
left('Đặt', 'MT', '1,1', '0,n', c12)
left('Thực hiện', 'PH', '1,1', '0,n')
left('Xem', 'LXQ', '1,1', '0,n', new=True)
left('Nạp', 'GDN', '1,1', '0,n', new=True)
rel('Đạt cấp', v('CD','ND',xn), (xn, (E['CD'][1]+E['CD'][3]+420)/2), '0,n', '1,1')
rel('Gửi thư', v('ND','TTL',xn), (xn, (420+hh('ND')+1000)/2), '0,n', '0,1', new=True)
rel('Được trả lời', [P('YC','t',xn), P('TTL','b',xn)], (xn, (1000+hh('TTL')+1286)/2), '0,n', '1,1', new=True)
rel('Gồm', v('MT','NV',180), (180, (E['MT'][1]+E['MT'][3]+E['NV'][1])/2), '0,n', '1,1')
for n, a, b, new in (('Học cho','NV','PH',False), ('Thuộc chiến dịch','CDQ','LXQ',True), ('Theo gói','GX','GDN',True)):
    rel(n, h(a, b, ov(a, b)), (c12, ov(a, b)), '0,n', '0,1' if a == 'NV' else '1,1', new=new)
right('Trang trí', 'VTS', '0,n', '1,1', True); item('Đặt món', 'VTS', '1,1', '0,n', True)
right('Xây', 'CTV', '0,n', '1,1', True); item('Theo mẫu', 'CTV', '1,1', '0,n', True)
right('Mua', 'GDM', '0,n', '1,1'); item('Được mua', 'GDM', '1,1', '0,n')
right('Trồng', 'CT', '0,n', '1,1'); item('Gieo từ', 'CT', '1,1', '0,n')
right('Phát quà', 'DQ', '0,n', '0,1', True); item('Tặng kèm', 'DQ', '0,1', '0,n', True)
right('Bán', 'GDB', '0,n', '1,1', True); item('Được bán', 'GDB', '1,1', '0,n', True)
right('Chọn mẫu', 'CTS', '0,n', '1,1', True)
rel('Sở hữu', h('ND','VP',ySH), (XM+150, ySH-15), '0,n', '0,n', attrs=['SoLuong'])
rel('Nuôi', path(XV, XN+300, Rn['NU']), (XM+150, yNU), '1,1', '*0,n')
rel('Thuộc loại', [P('VP','t',xv), P('LVP','b',xv)], (xv, (E['LVP'][1]+E['LVP'][3]+523)/2), '1,1', '0,n')
rel('Trang bị', v('VP','TC',xv), (xv, (523+hh('VP')+E['TC'][1])/2-15), '0,n', '0,n', attrs=['DangSuDung'])

# Tự kiểm tra: đường không cắt nhau, không xuyên bảng, không đè lên tên mối kết hợp khác
seg = [(l[0], (*a, *b)) for l in links for a, b in zip(l[1], l[1][1:])]
bad = [(m, 'cắt', n) for i, (m, a) in enumerate(seg) for n, b in seg[i+1:] if m != n and crosses(a, b)]
bad += [(m, 'xuyên bảng', k) for m, a in seg for k, (x, y, w, h_) in E.items() if crosses(a, (x+2, y+2, x+w-2, y+h_-2))]
for l in links:
    w = max(map(len, (l[0], *l[5]))) * 10.8 + 34; box = (l[2][0]-w/2-6, l[2][1]-22, l[2][0]+w/2+6, l[2][1]+22+len(l[5])*32)
    bad += [(l[0], 'đè đường', m) for m, a in seg if m != l[0] and crosses(a, box)] + [(l[0], 'đè bảng', k) for k, (x, y, w2, h_) in E.items() if crosses(box, (x, y, x+w2, y+h_))]
bad += [(a, 'chồng', b) for a in E for b in E if a < b and crosses((E[a][0], E[a][1], E[a][0]+E[a][2], E[a][1]+E[a][3]+8), (E[b][0], E[b][1], E[b][0]+E[b][2], E[b][1]+E[b][3]+8))]
print('lỗi:', bad or 'không có', '| đáy', max(y + h_ for _, y, _, h_ in E.values()))

draw_links()
legend = ''
if HL:
    legend = (f'<g transform="translate(2500,40)"><rect width="340" height="150" fill="#fff" stroke="#999"/>'
      '<text x="14" y="28" class="a" font-weight="bold">Chú thích phần cập nhật</text>'
      '<rect x="14" y="44" width="34" height="22" fill="url(#gNew)" stroke="#4a8a96"/><text x="58" y="61" class="a">Thực thể mới</text>'
      '<text x="14" y="94" class="a nw">TenThuocTinh</text><text x="160" y="94" class="a">thuộc tính mới</text>'
      '<line x1="14" y1="122" x2="48" y2="122" stroke="#b5402a" stroke-width="2"/><text x="58" y="128" class="a">kết hợp mới / bản số đổi</text></g>')
head = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">
<defs>
<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#8fe0e6"/></linearGradient>
<linearGradient id="gNew" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#ffd59a"/></linearGradient>
<linearGradient id="p" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f2ff"/><stop offset="1" stop-color="#c9c3f0"/></linearGradient>
<linearGradient id="pNew" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff4f0"/><stop offset="1" stop-color="#f6c8b8"/></linearGradient>
<style>text{{font-family:"DejaVu Sans","Segoe UI",Arial,sans-serif}} .t{{font-size:23px;font-weight:bold;fill:#111}} .a{{font-size:21.5px;fill:#222}}
.nw{{fill:#c0392b;font-weight:bold}} .r{{font-size:22px;font-weight:bold;fill:#111}} .c{{font-size:20px}}</style></defs>
<rect width="100%" height="100%" fill="#fff"/>'''
# vẽ đường trước, hộp sau để hộp đè lên đầu đường
ents=[x for x in svg if 'class="t"' in x or True]
open(OUT,'w',encoding='utf8').write(head+''.join(svg)+legend+'</svg>')
