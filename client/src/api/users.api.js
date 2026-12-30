import http from './http.js';

export const getMe = () => http.get('/users/me').then((r) => r.data.user);
export const updateMe = (data) => http.patch('/users/me', data).then((r) => r.data.user);
export const getSettings = () => http.get('/users/me/settings').then((r) => r.data.settings);
export const updateSettings = (data) => http.put('/users/me/settings', data).then((r) => r.data.settings);
export const getRewards = (limit = 20) => http.get('/users/me/rewards', { params: { limit } }).then((r) => r.data.rewards);

// Tài khoản demo thời gian ảo: tua nhanh 1 ngày, trả hồ sơ mới
export const demoSkipDay = () => http.post('/users/me/demo/skip-day').then((r) => r.data.user);
export const demoRewindDay = () => http.post('/users/me/demo/rewind-day').then((r) => r.data.user);
