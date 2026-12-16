import http from './http.js';

// Các hàm sửa mục tiêu/nhiệm vụ trả về { goal, task, reward }: reward là XP/xu vừa nhận (nếu có)
export const listGoals = () => http.get('/goals').then((r) => r.data.goals);
export const createGoal = (data) => http.post('/goals', data).then((r) => r.data.goal);
export const updateGoal = (id, data) => http.patch(`/goals/${id}`, data).then((r) => r.data);
export const deleteGoal = (id) => http.delete(`/goals/${id}`);
// Xóa nhiều mục tiêu một lần, trả số mục tiêu đã xóa
export const deleteGoals = (ids) => http.post('/goals/delete', { ids }).then((r) => r.data.deleted);
export const createTask = (goalId, data) => http.post(`/goals/${goalId}/tasks`, data).then((r) => r.data.task);
export const updateTask = (id, data) => http.patch(`/tasks/${id}`, data).then((r) => r.data);
export const deleteTask = (id) => http.delete(`/tasks/${id}`);
