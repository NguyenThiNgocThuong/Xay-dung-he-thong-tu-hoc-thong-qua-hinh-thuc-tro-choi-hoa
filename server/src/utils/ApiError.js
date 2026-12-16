/**
 * TẬP TIN: utils/ApiError.js – VAI TRÒ: lớp lỗi nghiệp vụ.
 * HOẠT ĐỘNG: controller/service `throw new ApiError(mã, thông báo, chi tiết)`; Express 5 chuyển lỗi tới errorHandler.
 */
// Lỗi nghiệp vụ có mã HTTP, ví dụ: throw new ApiError(404, 'Không tìm thấy mục tiêu')
export default class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}
