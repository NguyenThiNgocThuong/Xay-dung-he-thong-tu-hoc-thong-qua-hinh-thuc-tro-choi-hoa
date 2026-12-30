"""Sơ đồ của bản báo cáo rút gọn (12/2026). Các hình cùng tên trong so_do.py đã được thay bằng bản ở đây."""
from ve import *
# ---- use case: hình tổng quát không có include/extend, các hình theo từng vai trò mới có
def tong_quat():
    H = 880; d = UC('uc_tongquat', 1180, H, 122, 1044)
    d.man('K', 58, 96, 'Khách'); d.man('N', 58, 400, 'Người học', -7); d.man('Q', 1116, 400, 'Quản trị viên', 10); d.inherit('N', 'K')
    for i, t in enumerate(['Đăng ký tài khoản', 'Xác minh email', 'Gửi yêu cầu thuê quảng cáo']): d.uc(f'k{i}', 232, 72 + i * 48, t, maxw=280); d.assoc('K', f'k{i}')
    for i, t in enumerate(['Đăng nhập', 'Quên mật khẩu', 'Đăng xuất', 'Quản lý hồ sơ']): d.uc(f's{i}', 640, 178 + i * 52, t, 'c'); d.assoc('N', f's{i}'); d.assoc('Q', f's{i}')
    for i, t in enumerate(['Quản lý mục tiêu', 'Quản lý nhiệm vụ', 'Thực hiện phiên học', 'Chăm sóc thú cưng', 'Chăm sóc khu vườn', 'Mua vật phẩm', 'Nhận xu', 'Xem thống kê', 'Xem bảng xếp hạng']): d.uc(f'l{i}', 232, 436 + i * 50, t); d.assoc('N', f'l{i}')
    for i, t in enumerate(['Xem tổng quan, doanh thu', 'Quản lý tài khoản', 'Quản lý vật phẩm', 'Quản lý quảng cáo', 'Trả lời liên hệ quảng cáo', 'Quản lý nạp xu', 'Phát quà sự kiện']): d.uc(f'r{i}', 962, 436 + i * 50, t, 'r', maxw=260); d.assoc('Q', f'r{i}')
    d.save()
tong_quat()
usecase('uc_khach', 'Khách', [('Đăng ký tài khoản', [('i', 'Kiểm tra email chưa tồn tại'), ('i', 'Gửi mã xác minh qua email')]), ('Xác minh email', [('i', 'Kiểm tra mã 6 chữ số'), ('e', 'Gửi lại mã xác minh')]), ('Gửi yêu cầu thuê quảng cáo', [('i', 'Kiểm tra dữ liệu nhập')])], gap=52)
usecase('uc_hoctap', 'Người học', [('Quản lý mục tiêu', [('e', 'Xóa nhiều mục tiêu')]), ('Quản lý nhiệm vụ', [('e', 'Đánh dấu hoàn thành')]), ('Thực hiện phiên học', [('i', 'Kiểm tra phiên đang chạy'), ('i', 'Cộng phần thưởng'), ('e', 'Tạm dừng và tiếp tục'), ('e', 'Hủy phiên học')]),
    ('Xem thống kê', [('i', 'So sánh với tuần trước'), ('e', 'Xem chi tiết một ngày')]), ('Xem bảng xếp hạng', [('i', 'Xác định thứ hạng của mình')])], gap=52)
usecase('uc_trochoi', 'Người học', [('Chăm sóc thú cưng', [('e', 'Cho ăn'), ('e', 'Đeo phụ kiện'), ('e', 'Nhận quà mốc')]), ('Chăm sóc khu vườn', [('e', 'Gieo hạt'), ('e', 'Tưới cây'), ('e', 'Thu hoạch và bán nông sản')]),
    ('Mua vật phẩm', [('i', 'Kiểm tra số dư xu'), ('i', 'Thêm vật phẩm vào kho đồ')]), ('Nhận xu', [('e', 'Xem quảng cáo'), ('e', 'Nạp xu theo gói')])], gap=52)
usecase('uc_quantri', 'Quản trị viên', [('Xem tổng quan, doanh thu', [('i', 'So sánh với kỳ trước')]), ('Quản lý tài khoản', [('e', 'Khóa, mở khóa, đổi vai trò')]), ('Quản lý vật phẩm', [('i', 'Kiểm tra điều kiện mở bán')]), ('Quản lý quảng cáo', [('e', 'Tạm dừng, chạy lại chiến dịch')]),
    ('Trả lời liên hệ quảng cáo', [('i', 'Gửi thư qua Gmail')]), ('Quản lý nạp xu', [('e', 'Xác nhận hoặc hoàn tiền')]), ('Phát quà sự kiện', [('i', 'Ghi phần thưởng cho người học')])], gap=52)
# ---- JWT
seq('tt_jwt', [(110, 'Máy khách'), (470, 'Máy chủ'), (850, 'CSDL')], [
    ('f', '', 30, 970, [('m', 0, 1, 'Gửi email và mật khẩu'), ('m', 1, 2, 'Tìm người dùng theo email'), ('m', 2, 1, 'Mật khẩu đã băm', 1), ('s', 1, 'So khớp mật khẩu bằng bcrypt, ký JWT'), ('m', 1, 0, 'Trả về JWT', 1)]),
    ('f', '', 30, 970, [('m', 0, 1, 'Gửi yêu cầu kèm JWT'), ('s', 1, 'Kiểm tra chữ ký và thời hạn'), ('m', 1, 2, 'Đọc trạng thái, vai trò'), ('m', 2, 1, 'Thông tin người dùng', 1), ('m', 1, 0, 'Dữ liệu hoặc mã 401', 1)])])
# ---- hoạt động: mỗi sơ đồ đúng một nút kết thúc
def hd_phien():
    d = D('hd_phienhoc', 1090, 850); L, R, W = 230, 700, 290
    d.dot('s', L, 20); d.box('a', L, 85, W, 'Người học chọn nhiệm vụ hoặc học tự do'); d.box('b', L, 175, W, 'Tạo phiên học theo giờ máy chủ', kind='g'); d.box('c', L, 255, W, 'Học trong phiên, đồng hồ đếm ngược')
    d.dia('d1', L, 355, 230, 96, 'Hủy giữa chừng?'); d.box('e', L, 470, W, 'Máy chủ tính số phút học thực tế', kind='g'); d.dia('d2', L, 580, 230, 96, 'Đủ 5 phút?'); d.box('x', L, 710, 240, 'Phiên bị hủy, không có thưởng', kind='g')
    d.box('f', R, 100, W, 'Cộng XP, xu, nước, chuỗi ngày và thú cưng', kind='g'); d.box('g', R, 190, W, 'Hiện phần thưởng'); d.dia('d3', R, 290, 230, 96, 'Học tiếp hay nghỉ?'); d.dia('d4', R, 425, 230, 96, 'Từ phiên liên tiếp thứ ba?')
    d.box('k', R, 540, W, 'Hỏi còn học không, chờ 60 giây'); d.dia('d5', R, 640, 230, 90, 'Xác nhận kịp?'); d.box('n', R, 750, 260, 'Chuyển sang giờ nghỉ'); d.box('t', 985, 425, 170, 'Mở phiên kế tiếp', kind='g'); d.dot('z', 465, 820, 1)
    B = {q[0]: q for q in d.boxes}; T = lambda x, y, t, a='start': d.text(x, y, t, 18, 0, a, NOTE)
    for o, X in ((['s', 'a', 'b', 'c', 'd1', 'e', 'd2', 'x'], L), (['f', 'g', 'd3', 'd4', 'k', 'd5', 'n'], R)):
        for p, q in zip(o, o[1:]): d.line([(X, B[p][4]), (X, B[q][2])])
    T(L + 10, 425, 'Không'); T(L + 10, 652, 'Không'); T(R + 10, 360, 'Học tiếp'); T(R + 10, 496, 'Có'); T(R + 10, 708, 'Không')
    d.line([(L - 115, 355), (50, 355), (50, 710), (L - 120, 710)]); T(82, 345, 'Có', 'middle'); d.line([(L + 115, 580), (475, 580), (475, 100), (R - W / 2, 100)]); T(410, 570, 'Có', 'middle')
    d.line([(R - 115, 290), (520, 290), (520, 750), (R - 130, 750)]); T(552, 280, 'Nghỉ', 'middle'); d.line([(R + 115, 425), (900, 425)]); T(857, 415, 'Không', 'middle')
    d.line([(R + 115, 640), (985, 640), (985, B['t'][4])]); T(890, 630, 'Có', 'middle'); d.line([(985, B['t'][2]), (985, 30), (425, 30), (425, 175), (L + W / 2, 175)])
    d.line([(L, B['x'][4]), (L, 820), (453, 820)]); d.line([(R, B['n'][4]), (R, 820), (477, 820)]); d.save()
hd_phien()
def cot(name, W, H, X, w, items, extra):
    d = D(name, W, H); prev = None
    for k, id, y, t in items:
        if k in ('dot', 'end'): d.dot(id, X, y, k == 'end')
        elif k == 'dia': d.dia(id, X, y, 250 if len(t) < 34 else 300, 100 if len(t) < 34 else 116, t)
        else: d.box(id, X, y, w, t, kind=k)
        b = d.boxes[-1]
        if prev: d.line([(X, prev[4]), (X, b[2])])
        prev = b
    extra(d, lambda x, y, t, a='start': d.text(x, y, t, 18, 0, a, NOTE)); d.save()
def e1(d, T):
    d.box('l1', 700, 285, 230, 'Báo lỗi: Ngừng bán, đã có hoặc vượt giới hạn'); d.box('l2', 700, 490, 230, 'Báo lỗi không đủ xu, hủy giao dịch')
    d.line([(450, 285), (585, 285)]); T(515, 275, 'Không', 'middle'); d.line([(425, 490), (585, 490)]); T(505, 480, 'Không', 'middle'); T(310, 364, 'Có'); T(310, 558, 'Có')
    d.line([(815, 285), (840, 285), (840, 800), (312, 800)]); d.line([(815, 490), (840, 490)], 0)
cot('hd_mua', 860, 825, 300, 340, [('dot', 's', 20, ''), ('b', 'a', 85, 'Người học chọn vật phẩm và số lượng, bấm Mua'), ('g', 'b', 180, 'Mở giao dịch, khóa bản ghi người dùng'), ('dia', 'd1', 285, 'Vật phẩm còn bán, số lượng hợp lệ?'), ('g', 'c', 396, 'Tính tổng tiền, đọc số xu'), ('dia', 'd2', 490, 'Đủ xu?'),
    ('g', 'e', 605, 'Trừ xu, ghi giao dịch mua, cộng vật phẩm vào kho'), ('b', 'f', 700, 'Thông báo kết quả, cập nhật số xu'), ('end', 'z', 800, '')], e1)
def e3(d, T):
    d.box('q', 765, 290, 210, 'Hiện mã QR minh họa, người dùng tự xác nhận'); d.box('h', 115, 720, 200, 'Hủy giao dịch, không cộng xu', kind='g'); B = {q[0]: q for q in d.boxes}
    d.line([(555, 290), (660, 290)]); T(607, 280, 'Giả lập', 'middle'); T(440, 359, 'ZaloPay hoặc MoMo'); d.line([(765, B['q'][4]), (765, 720), (590, 720)])
    d.line([(305, 600), (115, 600), (115, B['h'][2])]); T(205, 590, 'Thất bại, hết hạn', 'middle'); T(440, 670, 'Đã trả đủ tiền'); d.line([(115, B['h'][4]), (115, 900), (418, 900)])
    d.line([(555, 600), (680, 600), (680, 500), (590, 500)]); T(612, 590, 'Chưa trả', 'middle')
cot('hd_napxu', 885, 925, 430, 320, [('dot', 's', 20, ''), ('b', 'a', 80, 'Người học chọn gói xu và cách thanh toán'), ('g', 'b', 180, 'Tạo giao dịch chờ, hạn 15 phút'), ('dia', 'd1', 290, 'Cách thanh toán?'), ('b', 'c', 405, 'Chuyển sang trang thử của cổng để trả tiền'), ('g', 'e', 500, 'Máy chủ hỏi cổng trạng thái đơn hàng'),
    ('dia', 'd2', 600, 'Kết quả?'), ('g', 'k', 720, 'Khóa giao dịch, kiểm tra chưa được cộng xu'), ('g', 'f', 810, 'Ghi đã thanh toán, cộng xu một lần'), ('end', 'z', 900, '')], e3)
# ---- trạng thái cây: một trạng thái ghép chứa năm giai đoạn, một nút bắt đầu, một nút kết thúc
def cay():
    d = D('st_cay', 1000, 470); N = lambda x, y, t, a='middle': d.text(x, y, t, 18, 0, a, NOTE); d.group(8, 60, 984, 230, 'Cây đang lớn', anchor='end')
    st = ['Hạt giống', 'Nảy mầm', 'Cây non', 'Trưởng thành', 'Ra hoa']; X = [80, 285, 490, 695, 900]
    for i, t in enumerate(st): d.box(f'g{i}', X[i], 210, 120, t, 62, 'g' if i == 4 else 'b', rx=14)
    d.dot('s', 200, 25); d.line([(191, 25), (80, 25), (80, 179)]); N(90, 135, 'gieo hạt', 'start')
    for i, n in enumerate((1, 3, 6, 10)): d.line([(X[i] + 60, 210), (X[i + 1] - 60, 210)]); m = (X[i] + X[i + 1]) / 2 - 3; N(m, 200, f'tưới đủ'); N(m, 234, f'{n} lần')
    d.line([(900, 179), (900, 120), (490, 120), (490, 179)]); N(695, 110, 'thu hoạch')
    d.box('w', 285, 410, 290, 'Héo: Ngừng lớn, cứ 3 ngày lùi một giai đoạn', 66, 'y', rx=14); d.box('c', 700, 410, 130, 'Cây chết', 60, 'y', rx=14); d.dot('z', 900, 410, 1)
    d.line([(215, 290), (215, 377)]); N(205, 340, '3 ngày không tưới', 'end'); d.line([(355, 377), (355, 290)]); N(365, 340, 'được tưới', 'start')
    d.line([(430, 410), (635, 410)]); N(530, 400, 'hết giai đoạn'); N(530, 434, 'để lùi'); d.line([(765, 410), (888, 410)]); N(824, 400, 'dọn đi'); d.line([(900, 290), (900, 398)]); N(890, 345, 'nhổ cây', 'end'); d.save()
cay()
