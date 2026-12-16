# CLAUDE.md

Study Garden: hệ thống khuyến khích tự học qua hình thức trò chơi hóa (đồ án của SV Nguyễn Thị Ngọc Thương, GVHD ThS. Phạm Thị Trúc Mai). Người học tự đặt mục tiêu, học theo phiên Pomodoro, nhận XP/xu và chăm thú cưng ảo + khu vườn 3D. Cài đặt và tài khoản demo xem [README.md](README.md).

**Phạm vi (theo đề cương, mục 7.2):** hệ thống tập trung vào quản lý mục tiêu, phiên học và tạo động lực bằng trò chơi hóa; **không cung cấp nội dung học tập** (bài giảng, đề kiểm tra). Người học tự học ở nguồn ngoài, hệ thống chỉ ghi nhận và thưởng. Mọi tính năng mới phải giữ đúng nguyên tắc này. Hệ thống không có khái niệm khóa học.

## Trạng thái và tiến độ
Thiết kế CSDL đích là sơ đồ CDM đã chốt gồm 13 thực thể: Người Dùng, Vai Trò, Cấp Độ, Cài Đặt Pomodoro, Mục Tiêu, Nhiệm Vụ, Phiên Học, Phần Thưởng, Thú Cưng, Cây Trồng, Vật Phẩm, Loại Vật Phẩm, Giao Dịch Mua (không có khóa học, huy hiệu, thử thách, bạn bè, mini-game). Chỉ số người dùng (XP, xu, chuỗi ngày) nằm trong Người Dùng. `schema.sql` đã khớp CDM; code server/client mới hiện thực một phần; bảng dưới là căn cứ để biết việc gì thuộc đợt nào. Không làm trước phạm vi của đợt sau nếu không được yêu cầu.

| Đợt | Thời gian | Nội dung | Trạng thái |
|---|---|---|---|
| 1 | 19–25/10/2026 | Khung dự án, CSDL (đã cập nhật theo CDM 13 thực thể, 15 bảng), kết nối MySQL, cảnh 3D thú cưng + vườn (dữ liệu mẫu), giao diện mục tiêu xem trước | Đang hoàn thiện |
| 2 | 09–15/11/2026 | Đăng ký/đăng nhập JWT, vai trò, hồ sơ, cài đặt Pomodoro; mục tiêu, nhiệm vụ, phiên Pomodoro; XP/xu/cấp độ/chuỗi ngày, phần thưởng | Đã làm, đã kiểm thử API; giao diện chưa kiểm thử trên trình duyệt |
| 3 | 30/11–06/12/2026 | Thú cưng + vườn 3D theo dữ liệu thật, cửa hàng, vật phẩm sở hữu/trang bị, giao dịch mua; kiểm thử lần 1 với GVHD | Chưa làm |
| 4 | 21–27/12/2026 | Thống kê ngày/tuần (tính từ phiên học và phần thưởng, không có bảng riêng), hoàn thiện; kiểm thử lần 2, hoàn thiện báo cáo | Chưa làm |

Việc phân đợt là đề xuất sau đề cương; nếu GVHD góp ý khác thì cập nhật bảng này.

## Công nghệ
- Client: React (Vite), React Router, Axios, Tailwind CSS, React Three Fiber + drei.
- Server: Node ≥ 20.12, Express 5, mysql2, bcryptjs, jsonwebtoken.
- CSDL: MySQL/MariaDB chạy bằng XAMPP. Cả hai phía dùng ES modules.

## Lệnh
```bash
npm run dev                     # ở thư mục gốc: chạy cả server và client (scripts/dev.js)
cd server && npm run dev        # API http://localhost:5000 (node --watch)
cd server && npm run seed:demo  # tạo tài khoản demo (mật khẩu 123456)
cd server && npm test           # node --test (tests/*.test.js, các hàm luật thuần)
cd client && npm run dev        # http://localhost:5173, Vite proxy /api -> :5000
```
- Dựng CSDL: dán `database/schema.sql` rồi `database/seed.sql` vào phpMyAdmin. **`schema.sql` DROP rồi tạo lại `study_garden`**, mất toàn bộ dữ liệu; không chạy lại khi chưa hỏi người dùng.
- Kiểm tra kết nối: `GET /api/health`. Cấu hình môi trường: sao chép `server/.env.example` thành `server/.env` (không commit).

## Kiến trúc
- Server `server/src/`: `routes/` → `controllers/` → (Đợt 2+) `services/`, `models/`. Cấu hình ở `config/` (`env.js`, `db.js`, `gamification.config.js`). Route gom ở `routes/index.js`, gắn dưới `/api` trong `app.js`.
- Lỗi: ném `ApiError` ([server/src/utils/ApiError.js](server/src/utils/ApiError.js)). Express 5 tự bắt lỗi của hàm async nên controller không cần try/catch. `errorHandler` trả `{ message, details }`.
- Xác thực: `middlewares/auth.js` có `authenticate` (đọc Bearer JWT, nạp người dùng từ CSDL để tài khoản bị khóa mất hiệu lực ngay, gắn `req.user = { id, status, role }`) và `requireRole('admin')` cho các route quản trị (vật phẩm, loại vật phẩm: Đợt 3). Chỉ có access token (hạn `JWT_EXPIRES_IN`, mặc định 7 ngày); CDM không có thực thể phiên đăng nhập hay mã xác thực nên không thu hồi token được, đăng xuất chỉ xóa token ở client. Xác minh email và đặt lại mật khẩu dùng token ký có hạn (`purpose` khác nhau; token đặt lại mang đoạn băm mật khẩu nên dùng được một lần). Chưa có dịch vụ gửi email: ngoài `NODE_ENV=production`, API trả `verificationToken`/`resetToken` trong phản hồi và in link ra console.
- API Đợt 2 (dưới `/api`): `auth/{register,login,verify-email,resend-verification,forgot-password,reset-password,change-password}`; `users/me` (GET/PATCH), `users/me/settings` (GET/PUT), `users/me/rewards`; `goals` (CRUD) và `goals/:id/tasks`; `tasks/:id` (PATCH/DELETE); `sessions` (POST bắt đầu, GET lịch sử, GET `current`, POST `:id/finish`, POST `:id/cancel`). Dữ liệu vào đi qua `utils/validate.js`, lỗi 400 kèm `details` theo trường.
- Trò chơi hóa nằm ở `services/gamification.service.js` (cần `conn` trong transaction): `applyReward` ghi `rewards`, cộng XP/xu, tự lên cấp và thưởng xu theo `levels.bonus_coins`; `finishSession` tính số phút từ giờ server (không tin client), dưới 5 phút thì hủy phiên không thưởng, cộng chuỗi ngày và thưởng mốc. Xong nhiệm vụ +10 XP, xong mục tiêu +50 XP, mỗi nguồn thưởng đúng một lần (UNIQUE của `rewards`). Mục tiêu tự hoàn thành khi mọi nhiệm vụ xong. Hàm thuần (chuỗi ngày, cấp, thưởng phiên) ở `utils/rules.js` có test.
- Client `client/src/`: `api/` (`http.js` là axios dùng chung, gắn `Bearer` token từ localStorage và xóa token khi gặp 401; mỗi nhóm API một file `*.api.js`), `context/AuthContext.jsx` (`useAuth`: user, settings, login/logout; `useStats`: chỉ số cho giao diện), `components/` (`RequireAuth` bọc mọi trang trừ đăng nhập/đăng ký/quên mật khẩu/xác minh email), `pages/`, `three/`, `data/` (`useGoals` gọi API; thú cưng và vườn vẫn dùng dữ liệu mẫu tới Đợt 3).

### Thú cưng và khu vườn
- Khu **Thú cưng** và khu **Vườn** là hai khu vực riêng, mỗi khu một cảnh 3D và một trang: `/pet` (`PetPage` + `PetScene` + `Pet`) và `/garden` (`GardenPage` + `GardenScene` + `Plant`). Không vẽ chung pet và cây trong một cảnh.
- Trang thú cưng theo phong cách pastel (ảnh tham khảo: sân nhà mái hồng, cây anh đào, đài phun nước, bồn hoa): cảnh ở `PetScene`, giao diện phủ trên cảnh (tên, độ no, cấp và tiến độ lên cấp, nút chăm sóc) ở `PetPage`, dữ liệu mẫu `SAMPLE_PET`.
- Khu vườn là một mảnh đất **hình chữ nhật** (bố cục theo ảnh tham khảo), tối đa 15×9 ô. Luôn vẽ đủ lớn; số ô **mở khóa** là vùng chữ nhật cols×rows ở giữa, tăng theo cấp độ, phần còn lại là ô khóa (tối màu, mỗi ô có một vật cản kiểu nông trại: đá tảng, gốc cây, khúc gỗ, bụi gai, cây chết, vũng lầy, thùng gỗ, cỏ dại; xem `three/Obstacles.jsx`), ngăn bằng hàng rào gỗ có biển "Cấp N" cho đến khi đủ cấp. Không dùng sương mù vì che khuất cây ở phía trước.
- Tọa độ `slot_x/slot_y` tính từ tâm khu vườn (slot_x 0..14, slot_y 0..8) nên ô cũ không bị dời khi mở thêm. Bảng mốc ở `plant.expansion` trong gamification.config.js, bản sao phía client ở `client/src/data/gardenExpansion.js` (hai nơi phải khớp). Server phải từ chối trồng cây vào ô chưa mở khóa.
- Ngoài khu chính còn 4 **khu vực mở rộng** bị khóa (Hồ nước cấp 10, Rừng thông cấp 12, Đồi hoa cấp 15, Núi đá cấp 20) nối bằng cầu gỗ, khai báo ở `client/src/data/gardenZones.js` (khớp `plant.zones` trong config) và vẽ bằng `three/Zones.jsx`; khi bị khóa có hàng rào, cổng chắn cầu, vật cản và nhãn cấp. Đợt 3 bảng `plants` thêm cột `zone` (mặc định khu chính) và đổi UNIQUE thành (user_id, zone, slot_x, slot_y).
- Công trình trang trí (`three/Landmarks.jsx`) lộ ra khi đảo đủ rộng và chặn các ô sát nó. Mùa xuân/thu/đông chỉ là chủ đề màu, không lưu CSDL.
- Camera tự do nhiều góc: `GardenScene` có `CameraRig` nhận lệnh đổi góc (preset Góc chéo/Chính diện/Bên cạnh/Từ trên, xoay, nghiêng, zoom, tự quay, đổi chế độ kéo dời/xoay) từ bảng "Góc nhìn" trong `GardenPage`.
- Mỗi loại hạt (`items.model_key`) có model trong `three/Plant.jsx`. Trồng cây bằng kéo thả, không có nút "Trồng": nút Túi đồ mở bảng số lượng từng loại hạt; bấm vào ô trống đã mở khóa thì hiện khay hạt, kéo hạt thả vào ô trống (ô sáng xanh là hợp lệ, đỏ là không) để gieo. `GardenScene` có `SlotPicker` đổi vị trí con trỏ thành ô (x, y) qua `pickRef`. Hiện chỉ làm cho khu chính, số hạt là dữ liệu mẫu `SAMPLE_BAG` và chưa lưu CSDL.

## Giao diện
Giao diện tối kiểu ứng dụng học gamification (lộ trình uốn lượn, nút nổi khối). Màu và class dùng chung nằm trong `client/src/index.css`: token `ink-*` (nền/viền), `grass`/`sky`/`grape`/`gold`/`flame`/`berry` (màu nhấn), class `.card`, `.btn`, `.btn-green|blue|ghost`. Dùng các token này, không thêm màu hex rời.

Bố cục bám theo ảnh mẫu của người dùng, tràn hết chiều ngang màn hình (không giới hạn `max-w-lg`); trang nhiều nội dung chia hai cột từ `lg` (Trang chủ, Mục tiêu: Pomodoro bên trái, danh sách mục tiêu bên phải). Trên điện thoại vẫn một cột. `components/Layout.jsx` có thanh chỉ số trên cùng và thanh tab chữ (không dùng biểu tượng) ở dưới: Trang chủ, Mục tiêu, Thú cưng, Khu vườn, Hồ sơ. **Trang chủ `/` là bảng điều khiển giao diện sáng** (nền kem, thẻ trắng viền mảnh, thanh nút xanh than, token `paper`/`navy`/`cobalt`/`sun`; ảnh tham khảo là một trang chủ học lập trình), `Layout` tự chuyển sang giao diện sáng khi ở `/`; các trang còn lại giữ giao diện tối. Chỉ thêm thành phần giao diện khi ảnh mẫu có, không tự thêm panel khác. Dữ liệu mẫu của thú cưng ở `client/src/data/sampleData.js` cho đến Đợt 3. Thanh tab dưới: Trang chủ, Mục tiêu, Thú cưng, Khu vườn, Hồ sơ.

## CSDL
Thiết kế đích: CDM 13 thực thể đã chốt (`docs/CDM_StudyGarden.png`). `docs/erd.dbml` là bản PDM cũ, chỉ để tham khảo. Tên bảng/cột dùng tiếng Anh số nhiều theo quy ước.

| Thực thể CDM | Bảng | Ghi chú |
|---|---|---|
| Người Dùng | `users` | Gồm XP, xu, chuỗi ngày, `role_id`, `level_id`, `status` (pending/active/locked) |
| Vai Trò | `roles` | learner, admin |
| Cấp Độ | `levels` | `min_xp`, `bonus_coins`; dữ liệu 30 cấp trong `seed.sql` |
| Cài Đặt Pomodoro | `pomodoro_settings` | 1-1 với users |
| Mục Tiêu | `goals` | |
| Nhiệm Vụ | `tasks` | `estimated_pomodoros`, `done_pomodoros` |
| Phiên Học | `study_sessions` | `task_id` có thể NULL |
| Phần Thưởng | `rewards` | UNIQUE (user_id, source_type, source_id) |
| Thú Cưng | `pets` | `growth_points` (điểm phát triển) |
| Cây Trồng | `plants` | `status` growing/withered, `last_watered_at` |
| Vật Phẩm | `items` | `category_id` |
| Loại Vật Phẩm | `item_categories` | food, accessory, seed |
| Giao Dịch Mua | `purchases` | một giao dịch một vật phẩm |
| (Sở hữu) | `inventories` | bảng nối user-item, `quantity` |
| (Trang bị) | `pet_items` | bảng nối pet-item, `in_use` |

Schema hiện tại đã khớp CDM (13 thực thể, 15 bảng). Đợt 3 chỉ thêm cột `zone` cho `plants`.

**Quan hệ trong CDM (user = Người Dùng):**
- user N–1 Vai Trò; user N–1 Cấp Độ; user 1–1 Cài Đặt Pomodoro.
- user 1–N Mục Tiêu 1–N Nhiệm Vụ; user 1–N Phiên Học; Nhiệm Vụ 0..N–0..1 Phiên Học (phiên có thể không gắn nhiệm vụ).
- user 1–N Phần Thưởng; user 0..1 Thú Cưng; user 1–N Cây Trồng; Cây Trồng N–1 Vật Phẩm (hạt giống).
- **Sở hữu** user N–N Vật Phẩm kèm `SoLuong` (bảng `inventories`); **Trang bị** Thú Cưng N–N Vật Phẩm kèm `DangSuDung` (bảng `pet_items`, thay cho `pets.equipped_accessory_id`).
- user 1–N Giao Dịch Mua N–1 Vật Phẩm; Vật Phẩm N–1 Loại Vật Phẩm.
- Chỉ số người dùng (XP, xu, chuỗi ngày hiện tại/dài nhất, ngày học gần nhất) nằm trong `users`; tổng phút học tính từ `study_sessions`.

**Ràng buộc quan trọng:**
- `study_sessions` là nguồn của mọi phần thưởng học tập.
- `rewards` có UNIQUE (user_id, source_type, source_id) để chống thưởng trùng; `source_type`: session/task/goal/streak/level_up/pet_milestone.
- `plants` UNIQUE (user_id, slot_x, slot_y) (Đợt 3 thêm `zone`); `pets` UNIQUE theo user_id.
- Cập nhật chỉ số người dùng, `rewards`, `inventories`/`purchases` (trừ xu) phải nằm trong cùng một transaction.
- Thống kê ngày/tuần tính bằng truy vấn tổng hợp `study_sessions`; không có bảng thống kê riêng.

## Luật trò chơi hóa
Mọi hằng số ở [server/src/config/gamification.config.js](server/src/config/gamification.config.js); **không hard-code số trong code xử lý**, cần chỉnh luật thì sửa file này (khi thêm luật mới thì thêm nhóm hằng số tương ứng vào đây). Giá trị hiện tại:
- Phiên mặc định 25 phút; dừng sớm dưới 5 phút không tính.
- 1 XP/phút (trần 300 XP/ngày từ phiên), +10 XP/nhiệm vụ, +50 XP/mục tiêu.
- 5 phút học = 1 xu; thưởng chuỗi ngày: 3 ngày +10, 7 ngày +30, 30 ngày +100 xu.
- Tổng XP để đạt cấp n = 50·n·(n−1). Dữ liệu cấp độ nằm ở bảng `levels` (`min_xp`, `bonus_coins` = 5·n); `seed.sql` sinh theo công thức này, Đợt 2 server đọc bảng `levels` làm nguồn chính, sửa công thức thì sửa lại seed.
- Thú cưng: no tối đa 100, giảm 20/ngày, +10/phiên, đói khi <30, buồn sau 2 ngày không học; cấp = 1 + giờ học (hoursPerLevel 1), đạt cấp mốc thì nhận quà (`pet.milestones`; phụ kiện quà là vật phẩm `is_active = 0` trong seed, không bán ở cửa hàng). `pets.growth_points` là tổng phút học tính cho thú cưng; `pets.stage` (trứng → trưởng thành) chỉ là giá trị suy ra từ cấp qua `pet.stageMinLevel`, server cập nhật khi cấp đổi, giao diện vẫn hiển thị theo cấp.
- Cây: giai đoạn theo số phiên tưới (seed 0, sprout 2, young 6, mature 12, bloom 20); héo sau 3 ngày, thụt giai đoạn sau 5 ngày không học.

## Quy ước
- Comment, thông báo lỗi, giao diện: tiếng Việt. Tên biến, hàm, file, bảng, cột: tiếng Anh.
- Đặt tên file: `*.routes.js`, `*.controller.js`, `*.api.js`; component React `PascalCase.jsx`.
- Viết theo phong cách code hiện có, comment ngắn nói *vì sao*.
- Không tự commit hoặc push nếu người dùng không yêu cầu.
