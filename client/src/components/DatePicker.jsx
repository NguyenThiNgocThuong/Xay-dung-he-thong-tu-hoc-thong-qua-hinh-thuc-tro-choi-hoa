import { useEffect, useId, useRef, useState } from 'react';

// Ô chọn ngày theo giao diện của hệ thống (thay cho <input type="date"> hiện "mm/dd/yyyy" theo trình duyệt).
// value / onChange dùng chuỗi 'YYYY-MM-DD' như input date cũ ('' = chưa chọn), nên API không đổi.
// Bấm vào ô mở lịch tháng (tuần bắt đầu từ Thứ Hai), có nút chọn nhanh và nút xóa; ngày đã qua bị khóa.

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const DAY_NAMES = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
const QUICK = [
  { label: '1 tuần', days: 7 },
  { label: '2 tuần', days: 14 },
  { label: '1 tháng', months: 1 },
  { label: '3 tháng', months: 3 },
];

const pad = (n) => String(n).padStart(2, '0');
// Ngày giờ địa phương -> 'YYYY-MM-DD' (không dùng toISOString vì đổi sang giờ UTC có thể lùi một ngày)
export const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromKey = (s) => {
  const [y, m, d] = (s || '').slice(0, 10).split('-').map(Number);
  return y ? new Date(y, m - 1, d) : null;
};
const today = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
};
const daysBetween = (a, b) => Math.round((b - a) / 86400000);

// 'YYYY-MM-DD' -> 'dd/mm/yyyy' để hiển thị; chuỗi rỗng thì trả về ''
export function formatDate(s) {
  const d = fromKey(s);
  return d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}` : '';
}

// Còn bao nhiêu ngày tới hạn, viết bằng lời
export function dueText(s) {
  const d = fromKey(s);
  if (!d) return '';
  const n = daysBetween(today(), d);
  if (n === 0) return 'hôm nay';
  if (n === 1) return 'ngày mai';
  if (n > 0) return `còn ${n} ngày`;
  return `quá hạn ${-n} ngày`;
}

export default function DatePicker({ value, onChange, placeholder = 'Chọn ngày', ariaLabel }) {
  const selected = fromKey(value);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => {
    const base = selected ?? today();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });
  const box = useRef(null);
  const id = useId();

  // Đóng khi bấm ra ngoài hoặc nhấn Esc
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (box.current && !box.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const toggle = () => {
    if (!open) {
      const base = selected ?? today();
      setView(new Date(base.getFullYear(), base.getMonth(), 1));
    }
    setOpen(!open);
  };
  const pick = (d) => {
    onChange(toKey(d));
    setOpen(false);
  };
  const quick = ({ days = 0, months = 0 }) => {
    const d = today();
    d.setMonth(d.getMonth() + months);
    d.setDate(d.getDate() + days);
    pick(d);
  };

  // 6 hàng x 7 cột, bắt đầu từ Thứ Hai của tuần chứa ngày 1
  const t0 = today();
  const first = new Date(view.getFullYear(), view.getMonth(), 1);
  const start = new Date(first);
  start.setDate(1 - ((first.getDay() + 6) % 7));
  const cells = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
  const canPrev = view > new Date(t0.getFullYear(), t0.getMonth(), 1);
  const shift = (k) => setView(new Date(view.getFullYear(), view.getMonth() + k, 1));

  return (
    <div ref={box} className="relative">
      <div
        className={`flex w-full items-center gap-3 rounded-xl border-2 bg-ink-900 px-3 py-2 transition ${
          open ? 'border-sky-500' : 'border-ink-700 hover:border-ink-600'
        }`}
      >
        <button
          type="button"
          onClick={toggle}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={id}
          aria-label={ariaLabel}
          className="flex min-w-0 flex-1 items-center gap-3 text-left outline-none"
        >
          <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-sky-500/15 text-base">
            📅
          </span>
          {selected ? (
            <span className="min-w-0">
              <span className="block truncate text-sm font-extrabold">
                {DAY_NAMES[selected.getDay()]}, {formatDate(value)}
              </span>
              <span className={`block text-xs font-bold ${daysBetween(t0, selected) < 0 ? 'text-berry-500' : 'text-grass-500'}`}>
                {dueText(value)}
              </span>
            </span>
          ) : (
            <span className="text-sm font-bold text-ink-400">{placeholder}</span>
          )}
        </button>
        {selected && (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label="Xóa ngày"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-xs font-black text-ink-400 transition hover:bg-ink-700 hover:text-ink-200"
          >
            ✕
          </button>
        )}
      </div>

      {open && (
        <div
          id={id}
          role="dialog"
          aria-label="Chọn ngày"
          className="absolute left-0 top-full z-30 mt-2 w-full max-w-[20rem] rounded-2xl border-2 border-ink-700 bg-ink-800 p-3 shadow-2xl"
        >
          <div className="mb-3 grid grid-cols-4 gap-1.5">
            {QUICK.map((q) => (
              <button
                key={q.label}
                type="button"
                onClick={() => quick(q)}
                className="whitespace-nowrap rounded-lg border-2 border-ink-700 px-1 py-1 text-[11px] font-extrabold text-sky-500 transition hover:border-sky-500 active:translate-y-0.5"
              >
                +{q.label}
              </button>
            ))}
          </div>

          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => shift(-1)}
              disabled={!canPrev}
              aria-label="Tháng trước"
              className="grid h-8 w-8 place-items-center rounded-lg text-xl font-black text-ink-200 transition hover:bg-ink-700 disabled:opacity-30 disabled:hover:bg-transparent"
            >
              ‹
            </button>
            <p className="text-sm font-black">
              Tháng {view.getMonth() + 1}, {view.getFullYear()}
            </p>
            <button
              type="button"
              onClick={() => shift(1)}
              aria-label="Tháng sau"
              className="grid h-8 w-8 place-items-center rounded-lg text-xl font-black text-ink-200 transition hover:bg-ink-700"
            >
              ›
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAYS.map((w) => (
              <span key={w} className={`py-1 text-[11px] font-extrabold ${w === 'CN' ? 'text-berry-500' : 'text-ink-400'}`}>
                {w}
              </span>
            ))}
            {cells.map((d) => {
              const inMonth = d.getMonth() === view.getMonth();
              const past = d < t0;
              const isToday = d.getTime() === t0.getTime();
              const isSel = selected && d.getTime() === selected.getTime();
              return (
                <button
                  key={d.getTime()}
                  type="button"
                  disabled={past}
                  onClick={() => pick(d)}
                  aria-label={`${DAY_NAMES[d.getDay()]} ${formatDate(toKey(d))}`}
                  aria-pressed={!!isSel}
                  className={`aspect-square rounded-lg text-sm font-extrabold transition ${
                    isSel
                      ? 'bg-grass-500 text-white shadow-[0_3px_0_var(--color-grass-600)]'
                      : isToday
                        ? 'border-2 border-sky-500 text-sky-500 hover:bg-sky-500/15'
                        : past
                          ? 'cursor-not-allowed text-ink-600'
                          : inMonth
                            ? 'text-fg hover:bg-ink-700'
                            : 'text-ink-400 hover:bg-ink-700'
                  }`}
                >
                  {d.getDate()}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
