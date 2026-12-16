import http from './http.js';

// Phiên trả về kèm: paused, flow (đang học tiếp sau khi hết giờ), countedSeconds (số giây server đang tính),
// lastActiveAt (lần xác nhận còn học gần nhất), rules (maxMinutes, checkInEveryMinutes, checkInGraceMinutes, deepFocus)
export const startSession = (data = {}) => http.post('/sessions', data).then((r) => r.data.session);
export const getCurrentSession = () => http.get('/sessions/current').then((r) => r.data.session);
// Trả về { counted, actualMinutes, streak, reward, deepFocus, session, user }
export const finishSession = (id) => http.post(`/sessions/${id}/finish`).then((r) => r.data);
// Đổi nhiệm vụ của phiên đang chạy/tạm dừng (null = học tự do)
export const changeSessionTask = (id, taskId) => http.post(`/sessions/${id}/task`, { taskId }).then((r) => r.data.session);
export const cancelSession = (id) => http.post(`/sessions/${id}/cancel`).then((r) => r.data.session);
// Tạm dừng/tiếp tục được ghi trên server: thời gian dừng không được tính
export const pauseSession = (id) => http.post(`/sessions/${id}/pause`).then((r) => r.data.session);
export const resumeSession = (id) => http.post(`/sessions/${id}/resume`).then((r) => r.data.session);
// Xác nhận "vẫn đang học"; flow = true: hết giờ rồi mà muốn học tiếp (chế độ Dòng chảy)
export const checkInSession = (id, flow = false) => http.post(`/sessions/${id}/checkin`, { flow }).then((r) => r.data.session);
