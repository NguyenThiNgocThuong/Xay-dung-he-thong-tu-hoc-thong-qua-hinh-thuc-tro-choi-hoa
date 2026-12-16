import http from './http.js';

export const startSession = (data = {}) => http.post('/sessions', data).then((r) => r.data.session);
export const getCurrentSession = () => http.get('/sessions/current').then((r) => r.data.session);
// Trả về { counted, actualMinutes, streak, reward, session, user }
export const finishSession = (id) => http.post(`/sessions/${id}/finish`).then((r) => r.data);
export const cancelSession = (id) => http.post(`/sessions/${id}/cancel`).then((r) => r.data.session);
export const listSessions = (limit = 20) => http.get('/sessions', { params: { limit } }).then((r) => r.data.sessions);
