// Tạo dữ liệu mẫu cho tab Quảng cáo và Liên hệ QC của trang quản trị (và ô Lượt xem quảng cáo ở Tổng quan).
// Chạy: npm run seed:ads   (chạy lại được: chiến dịch mẫu, lượt xem của tài khoản mẫu và yêu cầu liên hệ mẫu bị xóa và tạo lại)
// Nên chạy sau seed:test và seed:leaderboard (người xem là các tài khoản @studygarden.vn đang hoạt động).
//   - 4 chiến dịch mẫu thêm vào 2 chiến dịch có sẵn, mỗi chiến dịch một trạng thái: đã kết thúc, đã đủ lượt, tạm dừng, sắp chạy;
//   - lượt xem 60 ngày qua trên mọi chiến dịch đang mở lúc đó, đúng giới hạn lượt/ngày, có lượt bỏ dở (không thưởng);
//     lượt xem xong có phần thưởng loại ad trong rewards (không cộng xu vào tài khoản);
//     test@ và demo-nhanh@ không có lượt hôm nay để vẫn thử xem quảng cáo được;
//   - 8 yêu cầu thuê quảng cáo (email @example.com) ở đủ trạng thái mới, đã liên hệ, đã đóng.
// Video dùng lại hai video minh họa trong client/public/ads; đối tác đều là đối tác hư cấu.
import pool, { withTransaction } from '../src/config/db.js';
import config from '../src/config/gamification.config.js';

const SAMPLE_DOMAIN = '@studygarden.vn';
const INQUIRY_DOMAIN = '@example.com';
const HISTORY_DAYS = 60;
const DAY = 24 * 60 * 60 * 1000;
const NO_TODAY = ['test@studygarden.vn', ...config.demo.emails]; // giữ lượt xem hôm nay cho người kiểm thử

// [đối tác, tiêu đề, video, thời lượng giây, xu mỗi lượt, tối đa lượt, bắt đầu (ngày tính từ hôm nay), kết thúc, đang bật]
const CAMPAIGNS = [
  ['Trung tâm Anh ngữ Mặt Trời (đối tác mẫu)', 'Tiếng Anh giao tiếp cho sinh viên', '/ads/demo-books.webm', 20, 8, null, -60, -20, 1],
  ['Balo Sao Mai (đối tác mẫu)', 'Balo học sinh chống gù', '/ads/demo-stationery.webm', 15, 5, 200, -45, null, 1],
  ['Đèn Ánh Dương (đối tác mẫu)', 'Đèn học chống cận', '/ads/demo-books.webm', 30, 10, null, -40, null, 0],
  ['Giấy Mây Trắng (đối tác mẫu)', 'Sổ tay kế hoạch 2027', '/ads/demo-stationery.webm', 15, 5, 500, 5, 60, 1],
];
const PAUSED_DAYS_AGO = 10; // chiến dịch tạm dừng đã chạy tới cách đây bấy nhiêu ngày

// [công ty, người liên hệ, tên email, điện thoại, ngân sách, nội dung, trạng thái, ghi chú admin, cách đây mấy ngày]
const INQUIRIES = [
  ['Công ty Sách Cánh Diều Xanh', 'Nguyễn Văn Lâm', 'lam.nguyen', '0901234567', '5to20m', 'Chúng tôi muốn chạy video giới thiệu bộ sách ôn thi đại học trong tháng 1.', 'new', null, 0],
  ['Trung tâm Tin học Bình Minh', 'Trần Thị Hồng', 'hong.tran', null, 'under5m', 'Xin báo giá quảng cáo khóa học Excel cơ bản cho sinh viên năm nhất.', 'new', null, 1],
  ['Cửa hàng Văn phòng phẩm Mực Tím', 'Lê Minh Châu', 'chau.le', '0912345678', 'under5m', 'Muốn quảng cáo bút và sổ tay đầu học kỳ, thời lượng video 15 giây.', 'new', null, 3],
  ['Ứng dụng Từ vựng Mỗi Ngày', 'Phạm Quốc Việt', 'viet.pham', '0987654321', '20to50m', 'Hợp tác dài hạn 3 tháng, cần số liệu lượt xem theo tuần.', 'contacted', 'Đã gửi bảng giá và số liệu lượt xem, hẹn gọi lại thứ Hai.', 6],
  ['Nhà sách Hạt Đậu', 'Võ Thanh Tâm', 'tam.vo', '0934567890', '5to20m', 'Gia hạn chiến dịch "Sách hay mùa thi" thêm 1 tháng.', 'contacted', 'Đồng ý gia hạn, chờ gửi video mới.', 10],
  ['Thương hiệu Balo Sao Mai', 'Đỗ Hải Yến', 'yen.do', null, 'unknown', 'Chiến dịch đã đủ lượt, muốn mở thêm 200 lượt.', 'contacted', 'Đã báo giá gói 200 lượt.', 14],
  ['Quán cà phê học bài Góc Nhỏ', 'Huỳnh Gia Phúc', 'phuc.huynh', '0945678901', 'under5m', 'Muốn quảng cáo không gian học nhóm gần trường.', 'closed', 'Không phù hợp: nội dung quảng cáo địa điểm, khách hàng chưa có video.', 20],
  ['Công ty Đồ chơi Vui Vẻ', 'Bùi Thu Trang', 'trang.bui', '0956789012', 'over50m', 'Quảng cáo đồ chơi trẻ em dịp Tết.', 'closed', 'Từ chối: sản phẩm không dành cho người học.', 27],
];

// Số ngẫu nhiên có hạt giống để chạy lại ra cùng một bộ số liệu
function seededRandom(seed) {
  let x = seed;
  return () => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return x / 2147483648;
  };
}
const rand = seededRandom(20261228);
const dateOnly = (d) => d.toLocaleDateString('sv-SE');
const dayAt = (daysFromToday) => new Date(Date.now() + daysFromToday * DAY);

async function seed() {
  const [learners] = await pool.query(
    `SELECT u.id, u.email FROM users u JOIN roles r ON r.id = u.role_id
      WHERE r.name = 'learner' AND u.status = 'active' AND u.email LIKE ? ORDER BY u.id`,
    [`%${SAMPLE_DOMAIN}`],
  );
  if (!learners.length) throw new Error('Chưa có tài khoản mẫu - hãy chạy seed:test và seed:leaderboard trước');
  const titles = CAMPAIGNS.map((c) => c[1]);
  const learnerIds = learners.map((u) => u.id);

  await withTransaction(async (conn) => {
    // Dọn dữ liệu mẫu cũ: lượt xem của tài khoản mẫu và của chiến dịch mẫu (kèm thưởng), chiến dịch mẫu, yêu cầu mẫu
    const [old] = await conn.query(
      `SELECT v.id FROM ad_views v JOIN ad_campaigns c ON c.id = v.campaign_id WHERE v.user_id IN (?) OR c.title IN (?)`,
      [learnerIds, titles],
    );
    if (old.length) {
      const ids = old.map((v) => v.id);
      await conn.query("DELETE FROM rewards WHERE source_type = 'ad' AND source_id IN (?)", [ids]);
      await conn.query('DELETE FROM ad_views WHERE id IN (?)', [ids]);
    }
    await conn.query('DELETE FROM ad_campaigns WHERE title IN (?)', [titles]);
    await conn.query('DELETE FROM ad_inquiries WHERE email LIKE ?', [`%${INQUIRY_DOMAIN}`]);

    for (const [partner, title, video, seconds, coins, maxViews, startDay, endDay, active] of CAMPAIGNS) {
      await conn.query(
        `INSERT INTO ad_campaigns (partner, title, video_url, duration_seconds, coins_per_view, max_views, starts_on, ends_on, is_active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [partner, title, video, seconds, coins, maxViews, startDay == null ? null : dateOnly(dayAt(startDay)),
          endDay == null ? null : dateOnly(dayAt(endDay)), active, dayAt(Math.min(startDay ?? 0, 0) - 2)],
      );
    }
    const [campaigns] = await conn.query('SELECT * FROM ad_campaigns ORDER BY id');
    const done = Object.fromEntries(campaigns.map((c) => [c.id, 0])); // lượt xem xong đã tạo, để không vượt max_views
    const [[existing]] = await conn.query('SELECT COUNT(*) AS n FROM ad_views'); // lượt thật còn lại (của tài khoản khác)
    const [counts] = await conn.query('SELECT campaign_id, COUNT(*) AS n FROM ad_views WHERE completed_at IS NOT NULL GROUP BY campaign_id');
    for (const r of counts) done[r.campaign_id] = Number(r.n);

    // Chiến dịch mở vào ngày d (ngày tính từ hôm nay, âm là quá khứ): bắt đầu/kết thúc, chưa đủ lượt; chiến dịch tạm dừng
    // chỉ chạy tới PAUSED_DAYS_AGO ngày trước
    const openOn = (c, d) => {
      const day = dateOnly(dayAt(d));
      if (c.starts_on && day < dateOnly(new Date(c.starts_on))) return false;
      if (c.ends_on && day > dateOnly(new Date(c.ends_on))) return false;
      if (!c.is_active && d > -PAUSED_DAYS_AGO) return false;
      return c.max_views == null || done[c.id] < c.max_views;
    };

    let views = 0;
    for (let d = -HISTORY_DAYS; d <= 0; d++) {
      for (const u of learners) {
        if (d === 0 && NO_TODAY.includes(u.email.toLowerCase())) continue;
        if (rand() < 0.45) continue; // không phải ngày nào cũng xem
        const n = 1 + Math.floor(rand() * config.ads.maxViewsPerDay);
        let rewarded = 0;
        for (let k = 0; k < n + 1 && rewarded < n; k++) {
          const open = campaigns.filter((c) => openOn(c, d));
          if (!open.length) break;
          const c = open[Math.floor(rand() * open.length)];
          const start = dayAt(d);
          start.setHours(7 + Math.floor(rand() * 15), Math.floor(rand() * 60), Math.floor(rand() * 60));
          if (start.getTime() > Date.now() - 10 * 60 * 1000) start.setTime(Date.now() - (k + 1) * 20 * 60 * 1000);
          const finished = rand() > 0.12; // khoảng 1/8 lượt bỏ dở giữa chừng
          const completed = finished ? new Date(start.getTime() + (c.duration_seconds + 1 + rand() * 3) * 1000) : null;
          const [v] = await conn.query('INSERT INTO ad_views (user_id, campaign_id, started_at, completed_at, coins) VALUES (?, ?, ?, ?, ?)', [
            u.id, c.id, start, completed, finished ? c.coins_per_view : 0,
          ]);
          views++;
          if (!finished) continue;
          rewarded++;
          done[c.id]++;
          await conn.query("INSERT INTO rewards (user_id, source_type, source_id, xp, coins, content, created_at) VALUES (?, 'ad', ?, 0, ?, ?, ?)", [
            u.id, v.insertId, c.coins_per_view, `Xem quảng cáo: ${c.title}`, completed,
          ]);
        }
      }
    }

    for (const [company, name, user, phone, budget, message, status, note, daysAgo] of INQUIRIES) {
      const created = dayAt(-daysAgo);
      created.setHours(9 + Math.floor(rand() * 9), Math.floor(rand() * 60));
      if (created.getTime() > Date.now()) created.setTime(Date.now() - 30 * 60 * 1000);
      await conn.query(
        `INSERT INTO ad_inquiries (company, contact_name, email, phone, budget, message, status, admin_note, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [company, name, `${user}${INQUIRY_DOMAIN}`, phone, budget, message, status, note, created,
          status === 'new' ? created : new Date(created.getTime() + DAY)],
      );
    }
    console.log(`Đã tạo ${CAMPAIGNS.length} chiến dịch mẫu, ${views} lượt xem cho ${learners.length} tài khoản mẫu `
      + `(${existing.n} lượt của tài khoản khác giữ nguyên) và ${INQUIRIES.length} yêu cầu liên hệ mẫu`);
  });
}

try {
  await seed();
} catch (err) {
  console.error('Seed thất bại:', err.code || err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
