/**
 * TẬP TIN: data/useGoals.js – VAI TRÒ: hook quản lý mục tiêu và nhiệm vụ cho trang Mục tiêu (StudyPage).
 * HOẠT ĐỘNG: nạp danh sách từ API, mỗi thao tác (thêm/sửa/xóa) gọi API rồi cập nhật state cục bộ; phản hồi có
 *   `reward` thì lưu để hiện thông báo thưởng và gọi refreshUser() cho thanh chỉ số cập nhật XP/xu.
 */
import { useCallback, useEffect, useState } from 'react';
import * as goalsApi from '../api/goals.api.js';
import { errorMessage } from '../api/http.js';
import { useAuth } from '../context/AuthContext.jsx';
import { celebrate, levelCheers } from './petCheer.js';

// Mục tiêu đã hoàn thành chưa
export const isGoalDone = (goal) => goal.status === 'completed';

// Mục tiêu và nhiệm vụ của người dùng lấy từ API /goals, /tasks.
// Thao tác nào nhận thưởng (xong nhiệm vụ/mục tiêu) thì `reward` giữ phần thưởng vừa nhận và chỉ số người dùng được nạp lại.
export function useGoals() {
  const { refreshUser } = useAuth();
  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reward, setReward] = useState(null);
  const [info, setInfo] = useState(''); // lời nhắc từ server (vd đánh dấu xong nhưng không có thưởng vì chưa học)

  const reload = useCallback(async () => {
    try {
      setGoals(await goalsApi.listGoals());
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const replaceGoal = (goal) => setGoals((list) => list.map((g) => (g.id === goal.id ? goal : g)));

  // Chạy một thao tác API; lỗi thì báo ra `error` thay vì ném tiếp.
  // cheers(result): thành tích để bé thú cưng ăn mừng (chỉ khi thật sự có thưởng, tự bấm xong để lấy thưởng thì không)
  const run = async (action, cheers = null) => {
    try {
      const result = await action();
      setError('');
      setInfo(result?.note ?? '');
      const earned = result?.reward;
      if (earned && (earned.xp > 0 || earned.coins > 0)) {
        setReward(earned);
        refreshUser();
        celebrate([...levelCheers(earned), ...(cheers?.(result) ?? [])]);
      }
      return result;
    } catch (err) {
      setError(errorMessage(err));
      return null;
    }
  };

  return {
    goals,
    loading,
    error,
    reward,
    info,
    clearInfo: () => setInfo(''),
    notifyInfo: setInfo, // lời nhắc đến từ nơi khác (vd phiên Pomodoro tự đánh dấu xong nhiệm vụ)
    clearReward: () => setReward(null),
    // Phần thưởng đến từ nơi khác (phiên Pomodoro hoàn thành) cũng hiện chung một thông báo
    notifyReward: (earned) => earned && (earned.xp > 0 || earned.coins > 0) && setReward(earned),
    reload,
    // trả mục tiêu vừa tạo để form đóng lại (trả undefined thì form không đóng, bấm Tạo lần nữa thành mục tiêu trùng)
    addGoal: (data) => run(async () => {
      const goal = await goalsApi.createGoal(data);
      setGoals((list) => [goal, ...list]);
      return goal;
    }),
    editGoal: (id, data) => run(async () => {
      const res = await goalsApi.updateGoal(id, data);
      replaceGoal(res.goal);
      return res;
    }, (res) => (data.status === 'completed' ? [{ kind: 'goal', text: `🏆 Hoàn thành mục tiêu "${res.goal.title}"! {name} ăn mừng rộn ràng` }] : [])),
    removeGoal: (id) => run(async () => {
      await goalsApi.deleteGoal(id);
      setGoals((list) => list.filter((g) => g.id !== id));
    }),
    removeGoals: (ids) => run(async () => {
      const deleted = await goalsApi.deleteGoals(ids);
      setGoals((list) => list.filter((g) => !ids.includes(g.id)));
      return { deleted };
    }),
    addTask: (goalId, data) => run(async () => {
      await goalsApi.createTask(goalId, data);
      setGoals(await goalsApi.listGoals()); // thêm nhiệm vụ có thể mở lại mục tiêu đã xong
    }),
    editTask: (id, data) => run(async () => {
      const res = await goalsApi.updateTask(id, data);
      replaceGoal(res.goal);
      return res;
    }, (res) => {
      if (data.status !== 'done') return [];
      const task = res.goal.tasks.find((t) => t.id === id);
      return [
        { kind: 'task', text: `✅ Xong nhiệm vụ "${task?.title ?? ''}"! {name} xoay vòng khen bạn` },
        res.goal.status === 'completed' && { kind: 'goal', text: `🏆 Hoàn thành mục tiêu "${res.goal.title}"! {name} ăn mừng rộn ràng` },
      ].filter(Boolean);
    }),
    removeTask: (id) => run(async () => {
      await goalsApi.deleteTask(id);
      setGoals(await goalsApi.listGoals());
    }),
  };
}
