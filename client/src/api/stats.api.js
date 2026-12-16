import http from './http.js';

// Thống kê (Đợt 4): server tính từ study_sessions và rewards lúc đọc
export const getOverview = () => http.get('/stats/overview').then((r) => r.data);
// Tuần T2–CN chứa `date` (mặc định tuần này): days, totals, previous, change, byGoal
export const getWeek = (date) => http.get('/stats/week', { params: { date } }).then((r) => r.data);
// Chi tiết một ngày: các phiên, thưởng theo nguồn
export const getDay = (date) => http.get('/stats/day', { params: { date } }).then((r) => r.data);
// Từng ngày trong khoảng [from, to] (tối đa 92 ngày)
export const getDays = (from, to) => http.get('/stats/days', { params: { from, to } }).then((r) => r.data);
