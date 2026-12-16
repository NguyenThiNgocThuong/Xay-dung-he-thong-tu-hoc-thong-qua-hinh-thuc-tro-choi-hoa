/**
 * TẬP TIN: utils/validate.js – VAI TRÒ: kiểm tra dữ liệu đầu vào của request.
 * HOẠT ĐỘNG: validate(body, rules) duyệt từng trường theo kiểu (string, int, bool, intList, date, enum), cắt khoảng
 *   trắng, kiểm tra min/max/pattern; có lỗi thì ném ApiError 400 với details = { tênTrường: lý do }; hợp lệ thì trả
 *   object chỉ gồm các trường đã khai báo (trường lạ bị bỏ). parseId kiểm tra :id trên URL.
 */
import ApiError from './ApiError.js';

// Kiểm tra dữ liệu đầu vào, lỗi gom lại thành 400 kèm chi tiết từng trường
export function validate(body, rules) {
  const errors = {};
  const out = {};
  const data = body && typeof body === 'object' ? body : {};

  for (const [name, rule] of Object.entries(rules)) {
    let value = data[name];
    const missing = value === undefined || value === null || value === '';

    if (missing) {
      if (rule.required) errors[name] = `${rule.label} là bắt buộc`;
      else if (value !== undefined) out[name] = rule.nullable ? null : undefined;
      continue;
    }

    if (rule.type === 'string') {
      if (typeof value !== 'string') {
        errors[name] = `${rule.label} không hợp lệ`;
        continue;
      }
      value = value.trim();
      if (rule.min && value.length < rule.min) errors[name] = `${rule.label} tối thiểu ${rule.min} ký tự`;
      else if (rule.max && value.length > rule.max) errors[name] = `${rule.label} tối đa ${rule.max} ký tự`;
      else if (rule.pattern && !rule.pattern.test(value)) errors[name] = `${rule.label} không hợp lệ`;
    } else if (rule.type === 'int') {
      value = Number(value);
      if (!Number.isInteger(value)) errors[name] = `${rule.label} phải là số nguyên`;
      else if (rule.min !== undefined && value < rule.min) errors[name] = `${rule.label} tối thiểu ${rule.min}`;
      else if (rule.max !== undefined && value > rule.max) errors[name] = `${rule.label} tối đa ${rule.max}`;
    } else if (rule.type === 'bool') {
      if (typeof value !== 'boolean') errors[name] = `${rule.label} phải là đúng/sai`;
    } else if (rule.type === 'intList') {
      // danh sách id số nguyên dương, bỏ trùng; rule.max = số phần tử tối đa
      if (!Array.isArray(value) || value.length === 0 || !value.every((v) => Number.isInteger(v) && v > 0)) {
        errors[name] = `${rule.label} phải là danh sách mã hợp lệ`;
      } else {
        value = [...new Set(value)];
        if (rule.max && value.length > rule.max) errors[name] = `${rule.label} tối đa ${rule.max} mục`;
      }
    } else if (rule.type === 'date') {
      if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) {
        errors[name] = `${rule.label} phải có dạng YYYY-MM-DD`;
      }
    } else if (rule.type === 'enum') {
      if (!rule.values.includes(value)) errors[name] = `${rule.label} phải là một trong: ${rule.values.join(', ')}`;
    }

    if (!errors[name]) out[name] = value;
  }

  if (Object.keys(errors).length > 0) throw new ApiError(400, 'Dữ liệu không hợp lệ', errors);
  return out;
}

// Id trên đường dẫn phải là số nguyên dương
export function parseId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(400, 'Mã không hợp lệ');
  return id;
}
