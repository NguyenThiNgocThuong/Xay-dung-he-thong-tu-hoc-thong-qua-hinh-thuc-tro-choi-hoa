import http from './http.js';

// Vật phẩm có sẵn trong game (không thêm/xóa); saleLock: 'gift' | 'harvest' = không bán được, null = bật/tắt bán được
export const listItems = () => http.get('/admin/items').then((r) => r.data.items);
export const updateItem = (id, data) => http.patch(`/admin/items/${id}`, data).then((r) => r.data.item);

// Thống kê hệ thống
export const getSystemStats = () => http.get('/admin/stats').then((r) => r.data);

// Tài khoản
export const listUsers = (params) => http.get('/admin/users', { params }).then((r) => r.data);
export const getUser = (id) => http.get(`/admin/users/${id}`).then((r) => r.data);
export const updateUser = (id, data) => http.patch(`/admin/users/${id}`, data).then((r) => r.data.user);

// Quảng cáo
export const listAds = () => http.get('/admin/ads').then((r) => r.data);
export const createAd = (data) => http.post('/admin/ads', data).then((r) => r.data.ad);
export const updateAd = (id, data) => http.patch(`/admin/ads/${id}`, data).then((r) => r.data.ad);
// Chiến dịch đã có lượt xem thì chỉ tắt: trả { deactivated, ad } thay vì { deleted }
export const deleteAd = (id) => http.delete(`/admin/ads/${id}`).then((r) => r.data);

// Nạp xu
export const listPackages = () => http.get('/admin/coin-packages').then((r) => r.data.packages);
export const createPackage = (data) => http.post('/admin/coin-packages', data).then((r) => r.data.package);
export const updatePackage = (id, data) => http.patch(`/admin/coin-packages/${id}`, data).then((r) => r.data.package);
export const deletePackage = (id) => http.delete(`/admin/coin-packages/${id}`).then((r) => r.data);
export const listTopups = (params) => http.get('/admin/topups', { params }).then((r) => r.data);
export const confirmTopup = (id, note) => http.post(`/admin/topups/${id}/confirm`, { note }).then((r) => r.data.topup);
export const refundTopup = (id, note) => http.post(`/admin/topups/${id}/refund`, { note }).then((r) => r.data.topup);

// Quà sự kiện
export const listGifts = () => http.get('/admin/gifts').then((r) => r.data.gifts);
export const createGift = (data) => http.post('/admin/gifts', data).then((r) => r.data.gift);

// Liên hệ thuê quảng cáo: params { status?, page? }; status: new | contacted | closed
export const listInquiries = (params) => http.get('/admin/ad-inquiries', { params }).then((r) => r.data);
export const updateInquiry = (id, data) => http.patch(`/admin/ad-inquiries/${id}`, data).then((r) => r.data.inquiry);
export const replyInquiry = (id, data) => http.post(`/admin/ad-inquiries/${id}/reply`, data).then((r) => r.data);

// Doanh thu nạp xu theo kỳ: range = 7d | 30d | 90d | 12m
export const getRevenue = (range) => http.get('/admin/revenue', { params: { range } }).then((r) => r.data);
