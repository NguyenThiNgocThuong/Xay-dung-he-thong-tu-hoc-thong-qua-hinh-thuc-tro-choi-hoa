import { useEffect, useState } from 'react';

// Nút "?" tròn đặt cạnh tiêu đề trang; bấm vào mở bảng luật chơi (đóng bằng ✕, Esc hoặc bấm ra ngoài).
// sections: [{ icon, title, items: [chuỗi] }]
// className: đổi kiểu nút (vd nút pastel đặt trong khung cảnh thú cưng)
export default function RulesButton({ title, sections, className = '' }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Xem ${title.toLowerCase()}`}
        title={title}
        className={
          className ||
          'flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-sky-500 bg-sky-500/15 text-xl font-black text-sky-500 shadow transition hover:bg-sky-500 hover:text-white active:translate-y-0.5'
        }
      >
        ?
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            onClick={(e) => e.stopPropagation()}
            className="card max-h-[85vh] w-full max-w-xl overflow-y-auto p-5"
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-xl font-black">{title}</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Đóng" className="btn btn-ghost !px-3 !py-1">
                ✕
              </button>
            </div>
            <div className="space-y-4">
              {sections.map((s) => (
                <section key={s.title} className="rounded-2xl border-2 border-ink-700 p-3">
                  <h3 className="mb-1.5 flex items-center gap-2 font-extrabold">
                    <span className="text-lg">{s.icon}</span>
                    {s.title}
                  </h3>
                  <ul className="list-disc space-y-1 pl-5 text-sm font-semibold text-ink-200">
                    {s.items.map((it) => (
                      <li key={it}>{it}</li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
