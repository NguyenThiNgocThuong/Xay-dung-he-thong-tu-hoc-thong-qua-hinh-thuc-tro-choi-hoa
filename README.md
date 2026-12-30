# PomoGrow

**Đề tài:** Xây dựng hệ thống khuyến khích tự học qua hình thức trò chơi hóa
**Sinh viên:** Nguyễn Thị Ngọc Thương (110123053, DA23TTB) · **GVHD:** ThS. Phạm Thị Trúc Mai

Ứng dụng web giúp người học tự đặt mục tiêu, học theo phiên Pomodoro và theo dõi tiến độ qua thú cưng ảo và khu vườn 3D. Mỗi phút học thật được quy đổi thành XP, xu, cấp độ và chuỗi ngày; thú cưng vui khỏe và cây lớn lên khi người học duy trì việc học, và suy giảm khi việc học bị gián đoạn.

Hệ thống **không cung cấp nội dung học tập** (bài giảng, đề kiểm tra). Người học tự học ở nguồn ngoài; PomoGrow giúp đặt mục tiêu, giữ nhịp học và tạo động lực.

## Chức năng

| Nhóm | Chức năng | Đợt |
|---|---|---|
| Tài khoản | Đăng ký, đăng nhập (JWT), xác minh email, quên mật khẩu, hồ sơ, phân quyền người học / quản trị viên | 2 |
| Học tập | Mục tiêu và nhiệm vụ, phiên Pomodoro, cài đặt thời gian học/nghỉ | 2 |
| Trò chơi hóa | XP, xu, cấp độ, chuỗi ngày học liên tục, lịch sử phần thưởng | 2 |
| Thú cưng & khu vườn 3D | Thú cưng có độ no, tâm trạng, giai đoạn phát triển; khu vườn mở rộng theo cấp, cây lớn theo số phiên học | 3 |
| Cửa hàng | Mua thức ăn, phụ kiện, hạt giống bằng xu; vật phẩm sở hữu, trang bị cho thú cưng; lịch sử giao dịch | 3 |
| Quản trị | Quản lý danh mục vật phẩm có sẵn (giá, nội dung, mở/ngừng bán) | 3 |
| Thống kê | Thống kê thời gian học theo ngày/tuần | 4 |

## Công nghệ

| Tầng | Công nghệ |
|---|---|
| Front-end | ReactJS (Vite), React Router, Axios, Tailwind CSS |
| Đồ họa 3D | React Three Fiber, @react-three/drei, Three.js |
| Back-end | Node.js, Express (RESTful API), JWT (từ Đợt 2) |
| CSDL | MySQL / MariaDB (XAMPP) |

## Thiết kế dữ liệu

Mô hình dữ liệu mức quan niệm (CDM) gồm **13 thực thể** đã chốt: Người Dùng, Vai Trò, Cấp Độ, Cài Đặt Pomodoro, Mục Tiêu, Nhiệm Vụ, Phiên Học, Phần Thưởng, Thú Cưng, Cây Trồng, Vật Phẩm, Loại Vật Phẩm, Giao Dịch Mua.

![CDM PomoGrow](docs/CDM_StudyGarden.png)

`database/schema.sql` gồm 15 bảng: 13 thực thể (users, roles, levels, pomodoro_settings, goals, tasks, study_sessions, rewards, item_categories, items, pets, plants, purchases) và 2 bảng nối là `inventories` (Sở hữu), `pet_items` (Trang bị).

## Cấu trúc thư mục

```
├── client/                 # ReactJS
│   └── src/
│       ├── api/            # axios + hàm gọi API
│       ├── components/     # UI dùng chung (Layout, ThemeToggle...)
│       ├── data/           # biểu tượng vật phẩm, bản sao luật (mở rộng vườn, mốc thú cưng)
│       ├── pages/          # Home, Study (mục tiêu), Pet, Garden, Shop, Admin, Profile, đăng nhập...
│       └── three/          # PetScene + Pet (thú cưng), GardenScene + Plant (vườn)
├── server/                 # Node.js/Express
│   ├── scripts/            # seed-demo.js: tạo tài khoản demo
│   └── src/
│       ├── config/         # env, kết nối MySQL, luật trò chơi hóa
│       ├── routes/  controllers/  middlewares/  utils/
│       └── services/       # trò chơi hóa, thú cưng, khu vườn, kho đồ
├── database/               # schema.sql, seed.sql, migrations/ (nâng cấp CSDL cũ)
├── docs/                   # sơ đồ CDM (PNG, PDF)
└── scripts/dev.js          # chạy server + client bằng một lệnh
```

## Cài đặt và chạy (Windows + XAMPP)

Yêu cầu: Node.js ≥ 20.12, XAMPP (đã Start MySQL).

### 1. Tạo CSDL
Mở http://localhost/phpmyadmin → tab **SQL**:
1. dán nội dung `database/schema.sql` → **Go** (tạo CSDL `study_garden`)
2. dán tiếp `database/seed.sql` → **Go** (danh mục vật phẩm cửa hàng)

> `schema.sql` xóa và tạo lại CSDL `study_garden` từ đầu, chỉ chạy lại khi muốn làm mới toàn bộ dữ liệu.
>
> **Đã có CSDL từ Đợt 1–2?** Không cần chạy lại `schema.sql`: dán lần lượt `database/migrations/dot3_plants_zone.sql`, `dot3_pets_species.sql`, `dot3_pets_collection.sql` vào tab SQL, mỗi file một lần (thêm khu vực cho cây trồng, bộ sưu tập nhiều bé thú cưng, giữ nguyên dữ liệu), rồi chạy lại `npm run seed:demo` để tài khoản demo có kho đồ.

### 2. Cấu hình server
Sao chép `server/.env.example` thành `server/.env`, chỉnh `DB_USER` / `DB_PASSWORD` nếu MySQL của bạn khác mặc định (XAMPP: `root`, không mật khẩu).

**Gửi email thật (quên mật khẩu, xác minh email) qua Gmail:**
1. Dùng một tài khoản Gmail làm hộp thư gửi, bật **Xác minh 2 bước** cho tài khoản đó.
2. Vào https://myaccount.google.com/apppasswords, tạo **Mật khẩu ứng dụng** (16 ký tự).
3. Điền vào `server/.env`:
   ```
   SMTP_USER=hopthugui@gmail.com
   SMTP_PASS=xxxx xxxx xxxx xxxx
   MAIL_FROM="PomoGrow <hopthugui@gmail.com>"
   ```
4. Khởi động lại server, console hiện `[mail] Sẵn sàng gửi email từ ...` là được. Hiện `Không đăng nhập được SMTP (EAUTH)` là sai mật khẩu ứng dụng.

Để trống `SMTP_USER`/`SMTP_PASS` thì không gửi email: liên kết được in ra console và trang web hiện nút "(Chưa cấu hình email) Mở liên kết..." để thử trên máy.

**Nạp xu qua ZaloPay/MoMo sandbox:** không cần cấu hình gì (mặc định dùng khóa thử dùng chung, cần có mạng). Có khóa riêng thì điền `ZALOPAY_*`, `MOMO_*` trong `server/.env`. CSDL tạo trước đó phải chạy thêm `database/migrations/dot4_topup_gateway.sql` một lần. Không có tiền thật: chỉ dùng thẻ thử, không nhập thẻ thật. Với ZaloPay chọn "Thẻ/ tài khoản nội địa" rồi nhập `9704540000000062`, NGUYEN VAN A, 10/18, OTP `111111` ([thẻ thử khác](https://docs.zalopay.vn/docs/developer-tools/test-instructions/testing)). Sandbox MoMo hiện hay từ chối thẻ thử; cổng nào trục trặc thì chọn "Giả lập nhanh" để demo.

### 3. Chạy server
```bash
cd server
npm install
npm run seed:demo           # tạo tài khoản demo (mật khẩu 123456)
npm run dev                 # http://localhost:5000/api/health
```
Kiểm tra: mở http://localhost:5000/api/health → thấy `"status": "ok"` là đã kết nối CSDL.

### 4. Chạy client (mở terminal thứ hai)
```bash
cd client
npm install
npm run dev                 # http://localhost:5173
```

**Cách nhanh:** sau khi cài thư viện cho cả hai phần, chạy cả server và client bằng một lệnh ở thư mục gốc:
```bash
npm run install:all         # chỉ cần một lần
npm run dev                 # server :5000 + client :5173, Ctrl+C để dừng cả hai
```

**Xưởng Icon (tùy chọn):** icon 3D của vật phẩm và các nút nằm sẵn trong `client/public/icons/`. Muốn xem hoặc sửa thì mở `http://localhost:5173/icon-studio.html` khi client đang chạy. Sửa mô hình trong `client/src/iconStudio/icons.js`, rồi xuất lại cả bộ ảnh bằng `python scripts/export-icons.py` (cần Google Chrome).

## Đang có ở Đợt 3
- Thú cưng (`/pet`) theo dữ liệu thật: bộ sưu tập bốn bé lông xù 3D mở khóa theo cấp: **Thỏ Cúc Họa Mi** (cấp 1, +10% XP mỗi phiên), **Cún Bông** (cấp 3, thêm 2 giọt nước tưới mỗi 25 phút học), **Bé Hamster** (cấp 6, +50% xu mỗi phiên), **Mèo Bông Tuyết** (cấp 9, thú cưng lớn nhanh hơn 50%). Bé đang mang theo ngồi học cùng ở trang Pomodoro và dùng kỹ năng của mình. Đổi tên, độ no giảm dần theo thời gian, tâm trạng theo việc học, cấp theo giờ học, nhận quà mốc cấp. Cho ăn bằng thức ăn trong kho (bé còn non, dưới cấp 8, chỉ uống được sữa), đeo/tháo phụ kiện (hiện trên mô hình 3D).
- Khu vườn (`/garden`): cây lưu CSDL, kéo hạt từ túi đồ để gieo (cả khu chính và khu mở rộng đã mở), bấm vào cây để xem tình trạng hoặc nhổ. Học thì được nước để tự tưới cây và giúp thú cưng lớn thêm; thưởng tính theo số phút học cộng dồn nên học một phiên dài hay nhiều phiên ngắn đều được như nhau, nghỉ đúng giờ vẫn giữ chuỗi.
- Cửa hàng (`/shop`): mua thức ăn, phụ kiện, hạt giống bằng xu; kho đồ; lịch sử giao dịch.
- Quản trị (`/admin`, tài khoản admin): sửa tên, mô tả, giá, độ no và mở/ngừng bán các vật phẩm có sẵn. Vật phẩm mới gắn với mô hình 3D trong code nên do lập trình viên thêm.

## Đang có ở Đợt 2
- Đăng ký, đăng nhập (JWT), xác minh email, quên/đặt lại/đổi mật khẩu. Mã xác minh email (6 chữ số, nhập ở trang Xác minh email) và liên kết đặt lại mật khẩu được gửi tới Gmail thật (cấu hình SMTP ở bước 2 phần Cài đặt).
- Hồ sơ và cài đặt Pomodoro (`/profile`): tên, mục tiêu phút mỗi ngày, thời lượng học/nghỉ, tiếng chuông, đổi mật khẩu, lịch sử phần thưởng.
- Mục tiêu và nhiệm vụ (`/study`): thêm/sửa/xóa, đánh dấu xong; đồng hồ Pomodoro tạo phiên học thật, gắn được vào nhiệm vụ, tải lại trang vẫn giữ phiên đang chạy.
- XP, xu, cấp độ, chuỗi ngày và phần thưởng tính ở server (các hằng số nằm trong `server/src/config/gamification.config.js`).

## Đang có ở Đợt 1
- Trang chủ hiển thị trạng thái API/CSDL.
- Thú cưng (`/pet`): cảnh 3D pastel.
- Khu vườn (`/garden`): mảnh đất 15×9 ô, vùng mở khóa theo cấp, nhiều góc camera, 4 khu vực mở rộng bị khóa.


## Tài khoản demo

| Email | Mật khẩu | Ghi chú |
|---|---|---|
| demo@studygarden.vn | 123456 | Cấp 4, chuỗi 5 ngày, 3 cây trong vườn, 1 mục tiêu, có thức ăn/hạt giống/nơ đỏ trong kho, đang mang theo thỏ "Bé Bông" cấp 7 (2 quà mốc chưa nhận), nuôi thêm cún "Cún Con" cấp 2 ở nhà, Hamster cần cấp 6 |
| sinhvien@studygarden.vn | 123456 | Tài khoản mới, thú cưng còn là trứng |
| admin@studygarden.vn | 123456 | Quản trị viên (vai trò admin), vào tab Quản trị |

## Lỗi thường gặp

| Lỗi | Cách xử lý |
|---|---|
| `ECONNREFUSED` | XAMPP chưa Start MySQL |
| `ER_BAD_DB_ERROR` | Chưa chạy `database/schema.sql` |
| `ER_ACCESS_DENIED_ERROR` | Sai `DB_USER` / `DB_PASSWORD` trong `server/.env` |
| Trang báo "API server chưa chạy" | Chưa `npm run dev` trong thư mục `server` |
| "Không gửi được email lúc này" / `[mail] ... EAUTH` | Sai `SMTP_USER`/`SMTP_PASS`: phải dùng Mật khẩu ứng dụng, không phải mật khẩu Gmail |
| Không thấy email đặt lại mật khẩu | Xem mục Thư rác; tài khoản demo dùng đuôi `@studygarden.vn` không có hộp thư thật, hãy thử bằng tài khoản đăng ký bằng Gmail thật |

## Tiến độ

- [x] **Đợt 1** (19–25/10/2026): khung dự án, CSDL, kết nối MySQL, cảnh 3D thú cưng và khu vườn, thiết kế CDM
- [x] **Đợt 2** (09–15/11/2026): đăng ký/đăng nhập JWT, phân quyền, hồ sơ, cài đặt Pomodoro; mục tiêu, nhiệm vụ, phiên học; XP/xu/cấp độ/chuỗi ngày, phần thưởng
- [ ] **Đợt 3** (30/11–06/12/2026): thú cưng và khu vườn 3D theo dữ liệu thật, cửa hàng, vật phẩm, giao dịch mua, quản trị vật phẩm (đã làm, còn kiểm thử giao diện và kiểm thử lần 1 với GVHD)
- [ ] **Đợt 4** (21–27/12/2026): thống kê; kiểm thử lần 2, hoàn thiện báo cáo
