import http from './http.js';

// Liên hệ thuê quảng cáo (công khai, không cần đăng nhập)
// Trả { learners, adsPerDay, budgets: [{ key, label }] }
export const getAdInfo = () => http.get('/contact/ads').then((r) => r.data);
export const sendAdInquiry = (data) => http.post('/contact/ads', data).then((r) => r.data);
