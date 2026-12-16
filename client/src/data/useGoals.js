import { useCallback, useEffect, useState } from 'react';
import * as goalsApi from '../api/goals.api.js';
import { errorMessage } from '../api/http.js';
import { useAuth } from '../context/AuthContext.jsx';

export const isGoalDone = (goal) => goal.status === 'completed';

// Mục tiêu và nhiệm vụ của người dùng lấy từ API /goals, /tasks.
// Thao tác nào nhận thưởng (xong nhiệm vụ/mục tiêu) thì `reward` giữ phần thưởng vừa nhận và chỉ số người dùng được nạp lại.
export function useGoals() {
  const { refreshUser } = useAuth();
  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reward, setReward] = useState(null);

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

  // Chạy một thao tác API; lỗi thì báo ra `error` thay vì ném tiếp
  const run = async (action) => {
    try {
      const result = await action();
      setError('');
      const earned = result?.reward;
      if (earned && (earned.xp > 0 || earned.coins > 0)) {
        setReward(earned);
        refreshUser();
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
    clearReward: () => setReward(null),
    // Phần thưởng đến từ nơi khác (phiên Pomodoro hoàn thành) cũng hiện chung một thông báo
    notifyReward: (earned) => earned && (earned.xp > 0 || earned.coins > 0) && setReward(earned),
    reload,
    addGoal: (data) => run(async () => {
      const goal = await goalsApi.createGoal(data);
      setGoals((list) => [goal, ...list]);
    }),
    editGoal: (id, data) => run(async () => {
      const res = await goalsApi.updateGoal(id, data);
      replaceGoal(res.goal);
      return res;
    }),
    removeGoal: (id) => run(async () => {
      await goalsApi.deleteGoal(id);
      setGoals((list) => list.filter((g) => g.id !== id));
    }),
    addTask: (goalId, data) => run(async () => {
      await goalsApi.createTask(goalId, data);
      setGoals(await goalsApi.listGoals()); // thêm nhiệm vụ có thể mở lại mục tiêu đã xong
    }),
    editTask: (id, data) => run(async () => {
      const res = await goalsApi.updateTask(id, data);
      replaceGoal(res.goal);
      return res;
    }),
    removeTask: (id) => run(async () => {
      await goalsApi.deleteTask(id);
      setGoals(await goalsApi.listGoals());
    }),
  };
}
