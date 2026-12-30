from ve import *
# ================= USE CASE =================
def tong_quat():
    H = 1096; d = UC('uc_tongquat', 1350, H, 122, 1190)
    d.man('K', 58, 100, 'Khách'); d.man('N', 58, 440, 'Người học', -7); d.man('Q', 1286, 440, 'Quản trị viên', 13); d.inherit('N', 'K')
    for i, t in enumerate(['Đăng ký tài khoản', 'Xác minh email', 'Gửi yêu cầu thuê quảng cáo']): d.uc(f'k{i}', 262, 78 + i * 52, t, maxw=280); d.assoc('K', f'k{i}')
    d.uc('gm', 610, 78, 'Gửi mã xác minh qua email', maxw=280); d.rel('k0', 'gm', 'i')
    for i, t in enumerate(['Đăng nhập', 'Quên mật khẩu', 'Đăng xuất', 'Quản lý hồ sơ']): d.uc(f's{i}', 640, 190 + i * 54, t, 'c'); d.assoc('N', f's{i}'); d.assoc('Q', f's{i}')
    L = ['Quản lý mục tiêu', 'Quản lý nhiệm vụ', 'Cài đặt Pomodoro', 'Thực hiện phiên học', 'Chăm sóc thú cưng 3D', 'Chăm sóc khu vườn 3D', 'Bán nông sản ở chợ', 'Mua vật phẩm', 'Nhận xu', 'Xem thống kê', 'Xem bảng xếp hạng']
    for i, t in enumerate(L): d.uc(f'l{i}', 262, 474 + i * 58, t); d.assoc('N', f'l{i}')
    for i, t in enumerate(['Cộng phần thưởng', 'Cập nhật chuỗi ngày', 'Tăng điểm phát triển thú cưng', 'Thêm nước tưới']): d.uc(f'i{i}', 640, 561 + i * 66, t, maxw=150 if i == 2 else 240); d.rel('l3', f'i{i}', 'i', (i - 1.2) * 7)
    for i, t in enumerate(['Xem tổng quan, doanh thu', 'Quản lý tài khoản', 'Quản lý vật phẩm', 'Quản lý quảng cáo', 'Trả lời liên hệ quảng cáo', 'Quản lý nạp xu', 'Phát quà sự kiện']): d.uc(f'r{i}', 1112, 474 + i * 58, t, 'r', maxw=260); d.assoc('Q', f'r{i}')
    d.save()
tong_quat()
usecase('uc_dangky', 'Khách', [('Đăng ký tài khoản', [('i', 'Kiểm tra email chưa tồn tại'), ('i', 'Gửi mã xác minh qua email')]), ('Xác minh email', [('i', 'Kiểm tra mã 6 chữ số'), ('e', 'Gửi lại mã xác minh')])])
usecase('uc_phienhoc', 'Người học', [('Thực hiện phiên học', [('i', 'Kiểm tra phiên đang chạy'), ('e', 'Đổi nhiệm vụ của phiên'), ('e', 'Tạm dừng và tiếp tục'), ('e', 'Hủy phiên học')]),
    ('Hoàn thành phiên học', [('i', 'Cộng phần thưởng'), ('i', 'Cập nhật chuỗi ngày'), ('i', 'Tăng điểm phát triển thú cưng'), ('i', 'Thêm nước tưới'), ('e', 'Xác nhận vẫn đang học')])])
usecase('uc_mua', 'Người học', [('Mua vật phẩm', [('i', 'Kiểm tra số dư xu'), ('i', 'Thêm vật phẩm vào kho đồ'), ('i', 'Ghi giao dịch mua'), ('e', 'Mua đồ trang trí tại khay Trang trí')]), ('Xem kho đồ', []), ('Xem lịch sử giao dịch', [])])
usecase('uc_thucung', 'Người học', [('Xem thông tin thú cưng', []), ('Chọn bé mang theo', [('i', 'Kiểm tra cấp mở khóa')]), ('Cho ăn', [('i', 'Kiểm tra món hợp loài và giai đoạn')]), ('Đeo phụ kiện', [('i', 'Kiểm tra phụ kiện hợp dáng')]),
    ('Nhận quà mốc', [('i', 'Kiểm tra quà chưa nhận')]), ('Chơi với bé', []), ('Trang trí sân', [('e', 'Đổi phong cảnh sân'), ('e', 'Đổi mẫu nhà, giếng, đài nước')])])
usecase('uc_khuvuon', 'Người học', [('Gieo hạt', [('i', 'Kiểm tra ô đã mở và còn trống'), ('e', 'Gieo hàng loạt')]), ('Dời cây, nhổ cây', []), ('Tưới cây', [('i', 'Kiểm tra lượng nước trong bình'), ('e', 'Tưới tất cả')]),
    ('Thu hoạch', [('i', 'Nhận nông sản và chậu hoa'), ('e', 'Thu hoạch tất cả')]), ('Bán nông sản ở chợ', [('i', 'Trừ kho và cộng xu')]), ('Trang trí khu vườn', [('e', 'Đặt công trình'), ('e', 'Đổi phong cảnh')])])
usecase('uc_thongke', 'Người học', [('Xem thống kê tuần', [('i', 'So sánh với tuần trước'), ('i', 'Tính thời gian theo mục tiêu'), ('e', 'Chuyển sang tuần khác'), ('e', 'Xem chi tiết một ngày')]), ('Xem tổng từ trước tới nay', []), ('Xem lịch học theo tháng', []),
    ('Xem bảng xếp hạng', [('i', 'Xác định thứ hạng của mình')])])
usecase('uc_nhanxu', 'Người học', [('Xem quảng cáo nhận xu', [('i', 'Kiểm tra số lượt trong ngày'), ('i', 'Kiểm tra thời gian đã xem')]), ('Nạp xu theo gói', [('i', 'Tạo giao dịch chờ'), ('i', 'Kiểm tra kết quả thanh toán'), ('e', 'Thanh toán qua ZaloPay, MoMo'), ('e', 'Thanh toán giả lập'), ('e', 'Hủy giao dịch')]), ('Xem lịch sử nạp xu', [])])
usecase('uc_vatpham', 'Quản trị viên', [('Xem danh mục vật phẩm', [('e', 'Tìm kiếm, lọc và sắp xếp')]), ('Sửa thông tin vật phẩm', [('i', 'Kiểm tra dữ liệu nhập')]), ('Mở bán, ngừng bán', [('i', 'Kiểm tra điều kiện mở bán')])])
usecase('uc_quantri', 'Quản trị viên', [('Xem tổng quan', []), ('Xem doanh thu', [('i', 'So sánh với kỳ trước')]), ('Quản lý tài khoản', [('e', 'Khóa, mở khóa tài khoản'), ('e', 'Đổi vai trò')]), ('Quản lý quảng cáo', [('e', 'Tạm dừng, chạy lại chiến dịch')]),
    ('Trả lời liên hệ', [('i', 'Gửi thư qua Gmail')]), ('Quản lý nạp xu', [('e', 'Xác nhận hoặc hoàn tiền'), ('e', 'Sửa gói xu')]), ('Phát quà sự kiện', [('i', 'Ghi phần thưởng cho từng người học')])])

# ================= HOẠT ĐỘNG =================
def hd_phien():
    d = D('hd_phienhoc', 860, 1330); X = 335; W = 300
    d.dot('s', X, 20); d.box('a', X, 80, W, 'Người học chọn nhiệm vụ hoặc học tự do, bấm Bắt đầu'); d.box('b', X, 175, W, 'Tạo phiên học, trạng thái running, theo giờ máy chủ', kind='g')
    d.box('c', X, 265, W, 'Học trong phiên, đồng hồ đếm ngược'); d.dia('d1', X, 370, 240, 104, 'Hủy giữa chừng?'); d.box('e', X, 485, W, 'Máy chủ tính số phút thực tế, trừ thời gian tạm dừng', kind='g')
    d.dia('d2', X, 600, 240, 104, 'Đủ 5 phút?'); d.box('f', X, 725, W, 'Trạng thái completed. Cộng XP, xu, nước, chuỗi ngày và thú cưng', kind='g'); d.box('g', X, 815, W, 'Hiện phần thưởng'); d.dia('d3', X, 920, 240, 104, 'Học tiếp hay nghỉ?')
    d.dia('d4', X, 1055, 240, 104, 'Từ phiên học liền thứ ba?'); d.box('k', X, 1180, W, 'Hỏi vẫn đang học chứ, chờ 60 giây'); d.dia('d5', X, 1275, 240, 90, 'Xác nhận kịp?')
    d.box('x', 90, 725, 156, 'Trạng thái cancelled, không thưởng', kind='g'); d.box('n', 90, 1080, 160, 'Nghỉ, quay lại đúng giờ thì giữ chuỗi'); d.dot('z', 90, 1230, 1); d.box('t', 690, 1055, 200, 'Đếm ngược 10 giây rồi tự mở phiên', kind='g')
    B = {q[0]: q for q in d.boxes}; o = ['s', 'a', 'b', 'c', 'd1', 'e', 'd2', 'f', 'g', 'd3', 'd4', 'k', 'd5']
    for p, q in zip(o, o[1:]): d.line([(X, B[p][4]), (X, B[q][2])])
    T = lambda x, y, t, a='start': d.text(x, y, t, 18, 0, a, NOTE)
    T(X + 10, 442, 'Không'); T(X + 10, 672, 'Có'); T(X + 10, 991, 'Học tiếp'); T(X + 10, 1132, 'Có')
    d.line([(X - 120, 370), (60, 370), (60, B['x'][2])]); T(140, 360, 'Có', 'middle'); d.line([(X - 120, 600), (120, 600), (120, B['x'][2])]); T(165, 590, 'Không', 'middle')
    d.line([(X - 120, 920), (90, 920), (90, B['n'][2])]); T(150, 910, 'Nghỉ', 'middle'); d.line([(X + 120, 1055), (590, 1055)]); T(520, 1045, 'Không', 'middle')
    d.line([(690, B['t'][2]), (690, 175), (485, 175)]); d.line([(X + 120, 1275), (830, 1275), (830, 145), (560, 145), (560, 163), (485, 163)]); T(520, 1265, 'Có', 'middle')
    d.line([(X - 120, 1275), (90, 1275), (90, 1242)]); T(150, 1265, 'Không', 'middle'); d.line([(90, B['n'][4]), (90, 1218)]); d.line([(12, 725), (4, 725), (4, 1230), (78, 1230)])
    d.save()
hd_phien()
def cot(name, W, H, X, w, items, extra):
    """cột dọc: items = [(loại, id, y, chữ)]"""
    d = D(name, W, H); prev = None
    for k, id, y, t in items:
        if k == 'dot': d.dot(id, X, y)
        elif k == 'end': d.dot(id, X, y, 1)
        elif k == 'dia': d.dia(id, X, y, 250 if len(t) < 34 else 300, 100 if len(t) < 34 else 116, t)
        else: d.box(id, X, y, w, t, kind=k)
        b = d.boxes[-1]
        if prev: d.line([(X, prev[4]), (X, b[2])])
        prev = b
    extra(d, lambda x, y, t, a='start': d.text(x, y, t, 18, 0, a, NOTE)); d.save()
def e1(d, T):
    d.box('l1', 700, 285, 230, 'Báo lỗi: Ngừng bán, đã có hoặc vượt giới hạn'); d.box('l2', 700, 490, 230, 'Báo lỗi không đủ xu, hủy giao dịch'); d.dot('z2', 700, 820, 1)
    d.line([(450, 285), (585, 285)]); T(515, 275, 'Không', 'middle'); d.line([(425, 490), (585, 490)]); T(505, 480, 'Không', 'middle'); T(310, 364, 'Có'); T(310, 558, 'Có')
    d.line([(815, 285), (840, 285), (840, 820), (712, 820)]); d.line([(700, 520), (700, 808)])
cot('hd_mua', 860, 850, 300, 340, [('dot', 's', 20, ''), ('b', 'a', 85, 'Người học chọn vật phẩm và số lượng, bấm Mua'), ('g', 'b', 180, 'Mở giao dịch, khóa bản ghi người dùng'), ('dia', 'd1', 285, 'Vật phẩm còn bán, số lượng hợp lệ?'), ('g', 'c', 396, 'Tính tổng tiền, đọc số xu'), ('dia', 'd2', 490, 'Đủ xu?'),
    ('g', 'e', 605, 'Trừ xu, ghi giao dịch mua, cộng vật phẩm vào kho'), ('b', 'f', 710, 'Thông báo kết quả, cập nhật số xu'), ('end', 'z', 820, '')], e1)
def e2(d, T):
    d.box('l1', 700, 180, 220, 'Báo lỗi theo từng trường'); d.box('l2', 700, 590, 220, 'Báo mã sai. Sai 5 lần thì khóa 15 phút'); d.box('l3', 700, 460, 220, 'Gửi lại mã, chờ 60 giây giữa hai lần')
    d.line([(425 if len('Dữ liệu hợp lệ, email chưa dùng?') < 34 else 450, 180), (590, 180)]); T(507, 170, 'Không', 'middle'); d.line([(425, 590), (590, 590)]); T(507, 580, 'Không', 'middle'); T(310, 246, 'Có'); T(310, 659, 'Có')
    B = {q[0]: q for q in d.boxes}; d.line([(700, B['l1'][2]), (700, 80), (470, 80)]); d.line([(700, B['l2'][2]), (700, B['l3'][4])]); d.line([(590, 460), (470, 460)])
    T(530, 450, 'Nhập lại', 'middle')
cot('hd_dangky', 860, 850, 300, 340, [('dot', 's', 20, ''), ('b', 'a', 80, 'Khách nhập email, tên, mật khẩu'), ('dia', 'd1', 180, 'Dữ liệu hợp lệ, email chưa dùng?'), ('g', 'b', 292, 'Băm mật khẩu, tạo tài khoản ở trạng thái pending'), ('g', 'c', 380, 'Gửi mã 6 chữ số qua Gmail'), ('b', 'e', 460, 'Người dùng nhập mã xác minh'),
    ('dia', 'd2', 590, 'Mã đúng và còn hạn?'), ('g', 'f', 710, 'Tài khoản chuyển sang trạng thái active'), ('end', 'z', 810, '')], e2)
def e3(d, T):
    d.box('q', 700, 290, 230, 'Hiện mã QR minh họa, người dùng tự xác nhận'); d.box('h', 700, 705, 230, 'Đánh dấu cancelled, không cộng xu', kind='g'); d.dot('z2', 700, 930, 1); B = {q[0]: q for q in d.boxes}
    d.line([(425, 290), (585, 290)]); T(505, 280, 'Giả lập', 'middle'); T(310, 359, 'ZaloPay hoặc MoMo')
    d.line([(815, 290), (845, 290), (845, 810), (470, 810)])
    d.line([(425, 600), (700, 600), (700, B['h'][2])]); T(560, 590, 'Thất bại, hết hạn', 'middle'); T(310, 670, 'Đã trả đủ tiền'); d.line([(700, B['h'][4]), (700, 918)])
    d.line([(175, 600), (60, 600), (60, 500), (130, 500)]); T(118, 590, 'Chưa trả', 'middle')
cot('hd_napxu', 860, 960, 300, 340, [('dot', 's', 20, ''), ('b', 'a', 80, 'Người học chọn gói xu và cách thanh toán'), ('g', 'b', 180, 'Tạo giao dịch pending, hạn 15 phút'), ('dia', 'd1', 290, 'Cách thanh toán?'), ('b', 'c', 405, 'Chuyển sang trang thử của cổng để trả tiền'), ('g', 'e', 500, 'Máy chủ hỏi cổng trạng thái đơn hàng'),
    ('dia', 'd2', 600, 'Kết quả?'), ('g', 'k', 720, 'Khóa giao dịch, kiểm tra chưa được cộng xu'), ('g', 'f', 810, 'Đánh dấu paid, cộng xu một lần'), ('end', 'z', 930, '')], e3)

# ================= TUẦN TỰ =================
L4 = [(70, 'Người học'), (285, 'Giao diện'), (610, 'Máy chủ'), (915, 'CSDL')]
seq('tt_hoanthanh', L4, [('s', 1, 'Đồng hồ về 00:00'), ('m', 1, 2, 'POST /api/sessions/:id/finish kèm token'), ('s', 2, 'Kiểm tra token, xác định người học'),
    ('f', 'Giao dịch CSDL', 470, 985, [('m', 2, 3, 'Khóa phiên học (FOR UPDATE)'), ('s', 2, 'Tính số phút theo giờ máy chủ'), ('m', 2, 3, 'Đánh dấu phiên completed'), ('m', 2, 3, 'Đọc các phiên trước để đếm chuỗi'), ('s', 2, 'Tính XP, xu theo số phút, kỹ năng và độ no của bé'),
        ('m', 2, 3, 'Ghi rewards, cộng XP và xu, xét lên cấp'), ('m', 2, 3, 'Tăng số phiên đã học của nhiệm vụ'), ('m', 2, 3, 'Cập nhật chuỗi ngày, thưởng mốc nếu có'), ('m', 2, 3, 'Cộng điểm phát triển và độ no cho thú cưng'), ('m', 2, 3, 'Cộng nước vào bình tưới'), ('m', 2, 3, 'COMMIT, có lỗi thì ROLLBACK')]),
    ('m', 2, 1, 'Phần thưởng, chuỗi phiên, thú cưng, nước', 1), ('m', 1, 0, 'Hiện phần thưởng', 1)])
seq('tt_mua', L4, [('m', 0, 1, 'Chọn vật phẩm, số lượng, bấm Mua'), ('m', 1, 2, 'POST /api/shop/purchases { itemId, quantity }'), ('s', 2, 'Kiểm tra token và dữ liệu'),
    ('f', 'Giao dịch CSDL', 465, 990, [('m', 2, 3, 'Đọc vật phẩm và loại vật phẩm'), ('m', 2, 3, 'Đọc và khóa số xu của người học (FOR UPDATE)'), ('m', 2, 3, 'Đọc số lượng đang có'), ('s', 2, 'Kiểm tra giới hạn mua và số xu'),
        ('alt', 475, 980, [('[không hợp lệ]', [('m', 2, 3, 'ROLLBACK, không đổi dữ liệu')]), ('[hợp lệ]', [('m', 2, 3, 'Trừ xu của người học'), ('m', 2, 3, 'Ghi giao dịch vào purchases'), ('m', 2, 3, 'Cộng vật phẩm vào inventories'), ('m', 2, 3, 'COMMIT')])])]),
    ('m', 2, 1, 'Mã 201 kèm kết quả, hoặc mã lỗi 400, 404, 409', 1), ('m', 1, 0, 'Thông báo, cập nhật số xu', 1)])
L5 = [(66, 'Người học'), (250, 'Giao diện'), (500, 'Máy chủ'), (735, 'CSDL'), (925, 'Cổng thanh toán')]
seq('tt_napxu', L5, [('m', 0, 1, 'Chọn gói xu và cổng'), ('m', 1, 2, 'POST /api/coins/topups { packageId, method }'), ('m', 2, 3, 'Ghi giao dịch pending'), ('m', 2, 4, 'Tạo đơn hàng, ký HMAC'), ('m', 4, 2, 'Địa chỉ trang thanh toán', 1), ('m', 2, 1, 'payUrl', 1),
    ('m', 1, 4, 'Chuyển trình duyệt sang trang của cổng'), ('m', 0, 4, 'Trả tiền bằng thẻ thử'), ('m', 4, 1, 'Đưa về /shop kèm mã giao dịch', 1), ('m', 1, 2, 'POST /api/coins/topups/:id/sync'), ('m', 2, 4, 'Hỏi trạng thái đơn hàng'), ('m', 4, 2, 'Kết quả và số tiền đã trả', 1),
    ('f', 'Giao dịch CSDL', 355, 800, [('m', 2, 3, 'Khóa giao dịch (FOR UPDATE)'), ('m', 2, 3, 'Chuyển sang paid, cộng xu')]), ('m', 2, 1, 'Trạng thái và số xu mới', 1), ('m', 1, 0, 'Thông báo kết quả', 1)])

# ================= TRẠNG THÁI =================
def tthai():
    N = lambda d, x, y, t, a='middle': d.text(x, y, t, 18, 0, a, NOTE)
    d = D('st_phien', 1000, 330); d.dot('s', 30, 160); d.box('r', 330, 160, 190, 'Đang học\n(running)', 70, rx=16); d.box('p', 330, 285, 190, 'Tạm dừng\n(paused_at khác NULL)', 66, rx=16, size=17); d.box('c', 840, 70, 210, 'Hoàn thành\n(completed)', 70, 'g', rx=16); d.box('x', 840, 250, 210, 'Đã hủy\n(cancelled)', 70, 'g', rx=16); d.dot('z', 978, 160, 1)
    d.line([(39, 160), (235, 160)]); N(d, 136, 150, 'Bắt đầu phiên'); d.line([(290, 195), (290, 252)]); N(d, 280, 230, 'Tạm dừng', 'end'); d.line([(370, 252), (370, 195)]); N(d, 380, 230, 'Tiếp tục', 'start')
    d.line([(425, 140), (560, 140), (560, 70), (735, 70)]); N(d, 648, 60, 'Đủ 5 phút trở lên'); d.line([(425 if len('Dữ liệu hợp lệ, email chưa dùng?') < 34 else 450, 180), (560, 180), (560, 250), (735, 250)]); N(d, 648, 215, 'Người học hủy'); N(d, 648, 238, 'hoặc dưới 5 phút')
    d.line([(945, 70), (978, 70), (978, 148)]); d.line([(945, 250), (978, 250), (978, 172)]); d.save()
    d = D('st_cay', 1000, 1000); d.group(6, 6, 565, 988, 'Giai đoạn phát triển'); d.group(590, 6, 404, 988, 'Tình trạng nước')
    X = 285; d.dot('s', X, 60)
    st = [('Hạt giống (seed)', 150), ('Nảy mầm (sprout)', 290), ('Cây non (young)', 430), ('Trưởng thành (mature)', 570), ('Ra hoa (bloom)', 710)]
    for i, (t, y) in enumerate(st): d.box(f'g{i}', X, y, 230, t, 50, 'g' if i == 4 else 'b', rx=14)
    d.line([(X, 69), (X, 125)]); N(d, X + 10, 103, 'Gieo hạt từ túi đồ', 'start')
    for i, n in enumerate((1, 3, 6, 10)):
        y = st[i][1]; d.line([(X - 40, y + 25), (X - 40, y + 115)]); N(d, X - 50, y + 76, f'đủ {n} lần tưới', 'end')
        if i: d.line([(X + 40, y + 115), (X + 40, y + 25)], 1, 1); N(d, X + 50, y + 65, 'héo thêm', 'start'); N(d, X + 50, y + 87, '3 ngày', 'start')
    d.line([(X + 115, 720), (535, 720), (535, 430), (X + 115, 430)]); N(d, 525, 500, 'Thu hoạch', 'end')
    d.box('dead', X, 850, 230, 'Cây chết', 50, 'y', rx=14); d.dot('z', X, 950, 1); d.line([(X, 735), (X, 825)]); N(d, X + 10, 775, 'bỏ héo quá lâu', 'start'); N(d, X + 10, 797, '(mọi giai đoạn)', 'start'); d.line([(X, 875), (X, 938)]); N(d, X + 10, 913, 'dọn đi, mất hạt', 'start')
    Y = 760; d.dot('s2', Y, 60); w = [('Ẩm', 150), ('Bình thường', 330), ('Khát nước', 510), ('Héo', 690)]
    for i, (t, y) in enumerate(w): d.box(f'w{i}', Y, y, 170, t, 50, 'y' if i == 3 else 'b', rx=14)
    d.line([(Y, 69), (Y, 125)]); N(d, Y + 10, 103, 'tưới lần đầu', 'start')
    for i, t in enumerate(('sau 24 giờ', 'đủ 2 ngày chưa tưới', 'đủ 3 ngày chưa tưới')):
        y = w[i][1]; d.line([(Y - 40, y + 25), (Y - 40, y + 155)]); N(d, Y - 30, y + 96, t, 'start')
    d.line([(Y + 85, 330), (960, 330)], 0); d.line([(Y + 85, 510), (960, 510)], 0); d.line([(Y + 85, 690), (960, 690), (960, 150), (Y + 85, 150)]); N(d, 950, 142, 'tưới nước', 'end')
    d.save()
    d = D('st_nap', 1000, 400); d.dot('s', 30, 170); d.box('p', 330, 170, 190, 'Chờ thanh toán\n(pending)', 70, rx=16); d.box('c', 830, 70, 200, 'Đã thanh toán\n(paid)', 70, 'g', rx=16); d.box('r', 830, 210, 200, 'Đã hoàn tiền\n(refunded)', 70, 'y', rx=16); d.box('h', 830, 340, 200, 'Đã hủy\n(cancelled)', 70, 'y', rx=16); d.dot('z', 978, 275, 1)
    d.line([(39, 170), (235, 170)]); N(d, 137, 160, 'Tạo giao dịch'); d.line([(425, 155), (480, 155), (480, 70), (730, 70)]); N(d, 605, 38, 'Cổng báo đã trả đủ tiền'); N(d, 605, 60, 'hoặc xác nhận giả lập')
    d.line([(425, 185), (480, 185), (480, 340), (730, 340)]); N(d, 605, 285, 'Người học hủy,'); N(d, 605, 307, 'quá 15 phút'); N(d, 605, 329, 'hoặc cổng báo thất bại')
    d.line([(830, 105), (830, 175)]); N(d, 820, 146, 'Quản trị viên hoàn tiền', 'end'); d.line([(930, 210), (978, 210), (978, 263)]); d.line([(930, 340), (978, 340), (978, 287)]); d.save()
tthai()
