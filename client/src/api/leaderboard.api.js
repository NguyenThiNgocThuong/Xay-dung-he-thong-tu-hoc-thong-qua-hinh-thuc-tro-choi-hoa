import http from './http.js';

// Bảng xếp hạng: board = week (phút học tuần này) | xp (tổng XP) | streak (chuỗi ngày)
export const getLeaderboard = (board) => http.get('/leaderboard', { params: { board } }).then((r) => r.data);
