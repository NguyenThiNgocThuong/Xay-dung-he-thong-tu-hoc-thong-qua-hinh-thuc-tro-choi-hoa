import http from './http.js';

export const register = (data) => http.post('/auth/register', data).then((r) => r.data);
export const login = (data) => http.post('/auth/login', data).then((r) => r.data);
// Mã 6 chữ số trong email xác minh (phải đăng nhập); trả { message, user }
export const verifyEmail = (code) => http.post('/auth/verify-email', { code }).then((r) => r.data);
export const resendVerification = () => http.post('/auth/resend-verification').then((r) => r.data);
export const forgotPassword = (email) => http.post('/auth/forgot-password', { email }).then((r) => r.data);
export const resetPassword = (token, password) => http.post('/auth/reset-password', { token, password }).then((r) => r.data);
export const changePassword = (data) => http.post('/auth/change-password', data).then((r) => r.data);
