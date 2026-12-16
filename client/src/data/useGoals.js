import { useState } from 'react';
import { SAMPLE_GOALS } from './sampleData.js';

// Mục tiêu tạm lưu trong trình duyệt để xem trước luồng học. Đợt 2 thay bằng API /goals, /tasks.
const KEY = 'sg-goals';

function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (Array.isArray(saved)) return saved;
  } catch {
    // dữ liệu hỏng hoặc bị chặn lưu trữ thì dùng dữ liệu mẫu
  }
  return SAMPLE_GOALS;
}

// Mục tiêu xong khi được đánh dấu rõ, hoặc khi có nhiệm vụ và tất cả đã xong
export const isGoalDone = (goal) => goal.done ?? (goal.tasks.length > 0 && goal.tasks.every((t) => t.done));

export function useGoals() {
  const [goals, setGoals] = useState(read);

  const update = (next) => {
    setGoals(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // bỏ qua nếu trình duyệt chặn lưu trữ
    }
  };

  return { goals, update };
}
