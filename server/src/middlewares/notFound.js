/**
 * TẬP TIN: middlewares/notFound.js – VAI TRÒ: trả 404 cho mọi đường dẫn không có route nào khớp.
 */
export default function notFound(req, res) {
  res.status(404).json({ message: `Không tìm thấy ${req.method} ${req.originalUrl}` });
}
