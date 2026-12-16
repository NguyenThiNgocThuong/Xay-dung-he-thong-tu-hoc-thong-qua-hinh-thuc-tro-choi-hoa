# Study Garden

**Đề tài:** Xây dựng hệ thống khuyến khích tự học qua hình thức trò chơi hóa
**Sinh viên:** Nguyễn Thị Ngọc Thương (110123053, DA23TTB) · **GVHD:** ThS. Phạm Thị Trúc Mai

Ứng dụng web giúp người học tự đặt mục tiêu, học theo phiên Pomodoro và theo dõi tiến độ qua thú cưng ảo và khu vườn 3D. Mỗi phút học thật được quy đổi thành XP, xu, cấp độ và chuỗi ngày; thú cưng vui khỏe và cây lớn lên khi người học duy trì việc học, và suy giảm khi việc học bị gián đoạn.

Hệ thống **không cung cấp nội dung học tập** (bài giảng, đề kiểm tra). Người học tự học ở nguồn ngoài; Study Garden giúp đặt mục tiêu, giữ nhịp học và tạo động lực.

## Chức năng

| Nhóm | Chức năng | Đợt |
|---|---|---|
| Tài khoản | Đăng ký, đăng nhập (JWT), xác minh email, quên mật khẩu, hồ sơ, phân quyền người học / quản trị viên | 2 |
| Học tập | Mục tiêu và nhiệm vụ, phiên Pomodoro, cài đặt thời gian học/nghỉ | 2 |
| Trò chơi hóa | XP, xu, cấp độ, chuỗi ngày học liên tục, lịch sử phần thưởng | 2 |
| Thú cưng & khu vườn 3D | Thú cưng có độ no, tâm trạng, giai đoạn phát triển; khu vườn mở rộng theo cấp, cây lớn theo số phiên học | 3 |
| Cửa hàng | Mua thức ăn, phụ kiện, hạt giống bằng xu; vật phẩm sở hữu, trang bị cho thú cưng; lịch sử giao dịch | 3 |
| Quản trị | Quản lý vật phẩm và loại vật phẩm | 3 |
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

![CDM Study Garden](docs/CDM_StudyGarden.png)

`database/schema.sql` gồm 15 bảng: 13 thực thể (users, roles, levels, pomodoro_settings, goals, tasks, study_sessions, rewards, item_categories, items, pets, plants, purchases) và 2 bảng nối là `inventories` (Sở hữu), `pet_items` (Trang bị).

## Cấu trúc thư mục

```
├── client/                 # ReactJS
│   └── src/
│       ├── api/            # axios + hàm gọi API
│       ├── components/     # UI dùng chung (Layout, ThemeToggle...)
│       ├── data/           # dữ liệu mẫu cho tới khi có API
│       ├── pages/          # Home, Study (mục tiêu), Pet, Garden
│       └── three/          # PetScene + Pet (thú cưng), GardenScene + Plant (vườn)
├── server/                 # Node.js/Express
│   ├── scripts/            # seed-demo.js: tạo tài khoản demo
│   └── src/
│       ├── config/         # env, kết nối MySQL, luật trò chơi hóa
│       ├── routes/  controllers/  middlewares/  utils/
│       └── (Đợt 2+) services/  models/
├── database/               # schema.sql, seed.sql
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

### 2. Cấu hình server
Sao chép `server/.env.example` thành `server/.env`, chỉnh `DB_USER` / `DB_PASSWORD` nếu MySQL của bạn khác mặc định (XAMPP: `root`, không mật khẩu).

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

## Đang có ở Đợt 2
- Đăng ký, đăng nhập (JWT), xác minh email, quên/đặt lại/đổi mật khẩu. Chưa có dịch vụ gửi email nên ở môi trường thử, trang tự dẫn tới liên kết xác minh/đặt lại.
- Hồ sơ và cài đặt Pomodoro (`/profile`): tên, mục tiêu phút mỗi ngày, thời lượng học/nghỉ, tiếng chuông, đổi mật khẩu, lịch sử phần thưởng.
- Mục tiêu và nhiệm vụ (`/study`): thêm/sửa/xóa, đánh dấu xong; đồng hồ Pomodoro tạo phiên học thật, gắn được vào nhiệm vụ, tải lại trang vẫn giữ phiên đang chạy.
- XP, xu, cấp độ, chuỗi ngày và phần thưởng tính ở server (xem CLAUDE.md, mục Luật trò chơi hóa).

## Đang có ở Đợt 1
- Trang chủ hiển thị trạng thái API/CSDL.
- Thú cưng (`/pet`): cảnh 3D pastel, đổi cảm xúc để xem trước.
- Khu vườn (`/garden`): mảnh đất 15×9 ô, vùng mở khóa theo cấp, kéo thả hạt để gieo, nhiều góc camera, 4 khu vực mở rộng bị khóa.


## Tài khoản demo

| Email | Mật khẩu | Ghi chú |
|---|---|---|
| demo@studygarden.vn | 123456 | Cấp 4, chuỗi 5 ngày, 3 cây trong vườn, 1 mục tiêu |
| sinhvien@studygarden.vn | 123456 | Tài khoản mới, thú cưng còn là trứng |
| admin@studygarden.vn | 123456 | Quản trị viên (vai trò admin) |

## Lỗi thường gặp

| Lỗi | Cách xử lý |
|---|---|
| `ECONNREFUSED` | XAMPP chưa Start MySQL |
| `ER_BAD_DB_ERROR` | Chưa chạy `database/schema.sql` |
| `ER_ACCESS_DENIED_ERROR` | Sai `DB_USER` / `DB_PASSWORD` trong `server/.env` |
| Trang báo "API server chưa chạy" | Chưa `npm run dev` trong thư mục `server` |

## Tiến độ

- [x] **Đợt 1** (19–25/10/2026): khung dự án, CSDL, kết nối MySQL, cảnh 3D thú cưng và khu vườn, thiết kế CDM
- [x] **Đợt 2** (09–15/11/2026): đăng ký/đăng nhập JWT, phân quyền, hồ sơ, cài đặt Pomodoro; mục tiêu, nhiệm vụ, phiên học; XP/xu/cấp độ/chuỗi ngày, phần thưởng
- [ ] **Đợt 3** (30/11–06/12/2026): thú cưng và khu vườn 3D theo dữ liệu thật, cửa hàng, vật phẩm, giao dịch mua; kiểm thử lần 1
- [ ] **Đợt 4** (21–27/12/2026): thống kê; kiểm thử lần 2, hoàn thiện báo cáo
