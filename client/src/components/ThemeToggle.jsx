import { useState } from 'react';

// Chế độ sáng/tối lưu ở localStorage; lần đầu theo cài đặt hệ thống (script trong index.html đặt sẵn để khỏi nháy màu).
function readTheme() {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

export default function ThemeToggle({ className = '' }) {
  const [theme, setTheme] = useState(readTheme);
  const next = theme === 'light' ? 'dark' : 'light';

  function toggle() {
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem('theme', next);
    } catch {
      // trình duyệt chặn lưu trữ: vẫn đổi được trong phiên hiện tại
    }
    setTheme(next);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={next === 'light' ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'}
      title={next === 'light' ? 'Chế độ sáng' : 'Chế độ tối'}
      className={`flex h-9 w-9 items-center justify-center rounded-full border-2 border-paper-line bg-plum text-lg ${className}`}
    >
      {theme === 'light' ? '🌙' : '☀️'}
    </button>
  );
}
