import http from './http.js';

// "Thêm xu": xem quảng cáo nhận xu, nạp xu (thanh toán giả lập)
export const getCoinsOverview = () => http.get('/coins').then((r) => r.data);
export const startAd = (campaignId) => http.post(`/coins/ads/${campaignId}/start`).then((r) => r.data);
// Trả { coins, adsLeft, user }
export const completeAd = (viewId) => http.post(`/coins/ads/views/${viewId}/complete`).then((r) => r.data);
export const createTopup = (packageId) => http.post('/coins/topups', { packageId }).then((r) => r.data.topup);
// Trả { topup, user }
export const confirmTopup = (id) => http.post(`/coins/topups/${id}/confirm`).then((r) => r.data);
export const cancelTopup = (id) => http.post(`/coins/topups/${id}/cancel`).then((r) => r.data.topup);
