/**
 * TẬP TIN: config/db.js – kết nối MySQL/MariaDB (thư viện mysql2/promise).
 * VAI TRÒ: cung cấp pool kết nối dùng chung và hàm withTransaction cho các thao tác nhiều bước.
 * HOẠT ĐỘNG:
 *   - pool: tối đa 10 kết nối, dùng lại giữa các request; controller gọi pool.query() cho câu lệnh đơn lẻ.
 *   - withTransaction(work): lấy 1 kết nối, BEGIN -> chạy work(conn) -> COMMIT; có lỗi thì ROLLBACK rồi ném tiếp.
 *     Dùng cho mọi nghiệp vụ cộng/trừ XP, xu, nước, kho đồ để không bao giờ cộng nửa chừng.
 */
import mysql from 'mysql2/promise';
import env from './env.js';

// Pool kết nối dùng chung cho toàn bộ API
const pool = mysql.createPool({
  ...env.db,
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true, // trả DATE/DATETIME dạng chuỗi, tránh lệch múi giờ khi gửi về client
});

// Kiểm tra kết nối CSDL (dùng lúc khởi động và ở GET /api/health), trả về phiên bản MySQL
export async function pingDatabase() {
  const [rows] = await pool.query('SELECT VERSION() AS version');
  return rows[0].version;
}

// Chạy nhiều câu lệnh trong một transaction: cùng thành công hoặc cùng hủy
export async function withTransaction(work) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await work(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export default pool;
