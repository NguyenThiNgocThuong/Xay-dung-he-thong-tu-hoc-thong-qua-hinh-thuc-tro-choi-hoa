import { useEffect, useRef, useState } from 'react';

// Bấm vào chỉ số cấp (children) để mở bảng nhỏ: đã đạt bao nhiêu trên bao nhiêu để lên cấp kế tiếp, thanh tiến độ,
// còn thiếu bao nhiêu và các dòng gợi ý (cách kiếm thêm, mốc mở khóa tiếp theo). Bấm ra ngoài hoặc Esc để đóng.
// tone: 'light' (trang Thú cưng pastel) | 'dark' (Khu vườn); align: 'left' | 'right' (mép bảng thẳng với nút)
export default function LevelPopover({ tone = 'dark', align = 'left', title, current, target, unit, maxed = false, lines = [], className = '', children }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const light = tone === 'light';
  const pct = maxed ? 100 : Math.max(0, Math.min(100, (current / target) * 100));
  return (
    <div ref={ref} className={`pointer-events-auto relative ${className}`}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} title="Bấm để xem tiến độ lên cấp" className="block w-full text-left">
        {children}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={title}
          className={`absolute top-full z-30 mt-2 w-64 rounded-2xl border-2 p-3 text-left shadow-xl ${align === 'right' ? 'right-0' : 'left-0'} ${
            light ? 'border-white/90 bg-white/95 text-[#6b3a52]' : 'border-white/25 bg-ink-900/95 text-white'
          }`}
        >
          <p className={`text-[10px] font-extrabold uppercase tracking-wide ${light ? 'text-[#a8607f]' : 'text-white/60'}`}>{title}</p>
          {maxed ? (
            <p className="mt-1 text-sm font-black">Đã đạt cấp cao nhất 🎉</p>
          ) : (
            <>
              <p className="mt-1 text-lg font-black leading-tight">
                {current.toLocaleString('vi-VN')}
                <span className={`text-sm ${light ? 'text-[#a8607f]' : 'text-white/60'}`}>
                  {' '}
                  / {target.toLocaleString('vi-VN')} {unit}
                </span>
              </p>
              <div className={`mt-1.5 h-2.5 overflow-hidden rounded-full ${light ? 'bg-[#f3d6e0]' : 'bg-white/20'}`}>
                <div className="h-full rounded-full bg-gold-500" style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-1 text-xs font-extrabold">
                Còn {Math.max(0, target - current).toLocaleString('vi-VN')} {unit} nữa để lên cấp
              </p>
            </>
          )}
          {lines.length > 0 && (
            <ul className={`mt-2 space-y-1 border-t pt-2 text-[11px] font-bold leading-snug ${light ? 'border-[#f6c6d6] text-[#a8607f]' : 'border-white/15 text-white/75'}`}>
              {lines.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
