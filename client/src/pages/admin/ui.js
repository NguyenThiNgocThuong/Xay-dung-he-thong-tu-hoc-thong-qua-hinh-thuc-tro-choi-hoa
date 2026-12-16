import { useState } from 'react';
import { errorMessage } from '../../api/http.js';

// Kiểu và tiện ích dùng chung cho các tab của trang Quản trị
export const INPUT = 'w-full rounded-xl border-2 border-ink-700 bg-ink-900 px-3 py-2 text-sm font-bold outline-none focus:border-sky-500';
export const MINI = 'rounded-lg border-2 border-ink-700 px-2 py-1 text-xs font-extrabold text-ink-200 transition active:translate-y-0.5 disabled:opacity-40';
export const LABEL = 'space-y-1 text-xs font-extrabold uppercase text-ink-400';
export const TH = 'py-2 text-[11px] font-extrabold uppercase text-ink-400';

export const vnd = (n) => `${Number(n || 0).toLocaleString('vi-VN')}đ`;
export const fmt = (n) => Number(n || 0).toLocaleString('vi-VN');
export const timeText = (s) => (s ? String(s).slice(0, 16).replace('T', ' ') : '–');

// Chạy một thao tác, báo kết quả qua notify({ text, error }); trả true nếu thành công
export function useRunner(notify) {
  const [busy, setBusy] = useState(false);
  const run = async (action, success, after) => {
    setBusy(true);
    try {
      const result = await action();
      if (success) notify({ text: typeof success === 'function' ? success(result) : success });
      if (after) await after(result);
      return true;
    } catch (err) {
      notify({ text: errorMessage(err), error: true });
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

// Phân trang đơn giản: Trước / Sau
export function pageCount(total, pageSize) {
  return Math.max(1, Math.ceil(total / pageSize));
}
