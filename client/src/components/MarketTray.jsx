import { useState } from 'react';
import ItemIcon from './ItemIcon.jsx';

// Khay Chợ nông sản (bảng bên phải cảnh khu vườn, như Túi đồ): danh sách nông sản trong kho, mỗi món có giá cố định
// (admin chỉnh ở Quản trị > Vật phẩm); chọn số lượng rồi bấm Bán để nhận xu.
// market: dữ liệu GET /api/market; onSell(item, quantity) gọi API ở trang
function SellRow({ item, busy, onSell }) {
  const [qty, setQty] = useState(1);
  const n = Math.min(qty, item.quantity);
  return (
    <li className="flex items-center gap-2 rounded-2xl border-2 border-white/15 bg-white/5 p-2">
      <ItemIcon modelKey={item.modelKey} category="produce" className="h-10 w-10" emojiClass="text-3xl" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-black">{item.name}</p>
        <p className="text-[10px] font-bold text-white/60">
          Có {item.quantity} · {item.sellPrice}🪙/món
        </p>
        <div className="mt-1 flex items-center gap-1">
          <button type="button" aria-label="Bớt" onClick={() => setQty(Math.max(1, n - 1))} className="h-6 w-6 rounded-full bg-white/15 text-xs font-black">
            −
          </button>
          <span className="w-6 text-center text-xs font-black">{n}</span>
          <button type="button" aria-label="Thêm" onClick={() => setQty(Math.min(item.quantity, n + 1))} className="h-6 w-6 rounded-full bg-white/15 text-xs font-black">
            +
          </button>
          <button type="button" onClick={() => setQty(item.quantity)} className="rounded-full px-1.5 text-[10px] font-extrabold text-sky-500">
            Tất cả
          </button>
        </div>
      </div>
      <button type="button" disabled={busy} onClick={() => onSell(item, n)} className="shrink-0 rounded-lg bg-grass-500 px-2.5 py-1.5 text-[11px] font-extrabold text-ink-900 disabled:opacity-50">
        Bán
        <br />+{n * item.sellPrice}🪙
      </button>
    </li>
  );
}

export default function MarketTray({ market, busy, onSell, onClose }) {
  const total = market?.produce.reduce((s, p) => s + p.quantity, 0) ?? 0;
  return (
    <div className="pointer-events-auto flex h-full flex-col gap-2 rounded-3xl border-2 border-white/25 bg-black/75 p-3 text-white shadow-lg">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-extrabold uppercase tracking-wide text-white/60">Chợ nông sản</p>
          <p className="text-sm font-black leading-tight">{total} nông sản trong kho</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Đóng chợ" className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 font-black">
          ✕
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
        {!market ? (
          <p className="p-3 text-center text-xs font-bold text-white/60">Đang mở chợ...</p>
        ) : market.produce.length === 0 ? (
          <p className="p-3 text-center text-xs font-bold leading-relaxed text-white/60">
            Chưa có nông sản. Chăm cây tới khi ra hoa rồi bấm Thu hoạch, nông sản sẽ vào kho để bán.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {market.produce.map((p) => (
              <SellRow key={p.id} item={p} busy={busy} onSell={onSell} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
