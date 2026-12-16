import { useCallback, useEffect, useState } from 'react';
import * as adminApi from '../../api/admin.api.js';
import ItemIcon from '../../components/ItemIcon.jsx';
import { fmt, INPUT, LABEL, TH, timeText, useRunner } from './ui.js';

// Tab Quà sự kiện: tặng xu và/hoặc một vật phẩm cho mọi người học đang hoạt động (dịp lễ, mùa thi...).
// Người nhận thấy quà trong lịch sử phần thưởng (Hồ sơ) và kho đồ.

const EMPTY = { title: '', coins: '20', itemId: '', quantity: '1' };

export default function GiftsTab({ notify }) {
  const { busy, run } = useRunner(notify);
  const [form, setForm] = useState(EMPTY);
  const [items, setItems] = useState([]);
  const [gifts, setGifts] = useState([]);
  const load = useCallback(async () => setGifts(await adminApi.listGifts()), []);
  useEffect(() => {
    load().catch(() => {});
    adminApi
      .listItems()
      .then(setItems)
      .catch(() => {});
  }, [load]);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const item = items.find((i) => i.id === Number(form.itemId));

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <form
        className="card space-y-3 p-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const coins = Number(form.coins || 0);
          const what = [coins ? `${coins} xu` : null, item ? `${form.quantity} × ${item.name}` : null].filter(Boolean).join(' và ');
          if (!what) return notify({ text: 'Quà phải có xu hoặc vật phẩm', error: true });
          if (!window.confirm(`Tặng ${what} cho MỌI người học đang hoạt động? Không thu hồi được.`)) return;
          const ok = await run(
            () => adminApi.createGift({ title: form.title, coins, itemId: item ? item.id : null, quantity: item ? Number(form.quantity) : undefined }),
            (g) => `Đã tặng quà "${form.title}" cho ${g.recipients} người học`,
            load,
          );
          if (ok) setForm(EMPTY);
        }}
      >
        <p className="font-extrabold">Tặng quà sự kiện</p>
        <label className={LABEL}>
          Tên sự kiện (hiện trong lịch sử phần thưởng)
          <input className={INPUT} required minLength={3} maxLength={150} placeholder="Chúc mừng mùa thi" value={form.title} onChange={set('title')} />
        </label>
        <label className={LABEL}>
          Số xu
          <input className={INPUT} type="number" min={0} max={10000} value={form.coins} onChange={set('coins')} />
        </label>
        <label className={LABEL}>
          Vật phẩm (không bắt buộc, kể cả vật phẩm độc quyền không bán)
          <select className={INPUT} value={form.itemId} onChange={set('itemId')}>
            <option value="">-- Không tặng vật phẩm --</option>
            {items.map((i) => (
              <option key={i.id} value={i.id}>
                {i.category.name} · {i.name}
                {i.isActive ? '' : ' (không bán)'}
              </option>
            ))}
          </select>
        </label>
        {item && (
          <div className="flex items-center gap-3">
            <ItemIcon modelKey={item.modelKey} category={item.category.code} className="h-12 w-12" emojiClass="text-3xl" />
            <label className={`${LABEL} flex-1`}>
              Số lượng mỗi người
              <input className={INPUT} type="number" min={1} max={99} value={form.quantity} onChange={set('quantity')} />
            </label>
          </div>
        )}
        <button type="submit" disabled={busy} className="btn btn-green w-full !py-2 text-xs">
          Tặng cho mọi người học
        </button>
      </form>

      <div className="card overflow-x-auto p-4">
        <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-ink-400">Quà đã tặng</p>
        {gifts.length === 0 ? (
          <p className="text-sm font-bold text-ink-400">Chưa tặng quà sự kiện nào.</p>
        ) : (
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead>
              <tr>
                <th className={TH}>Sự kiện</th>
                <th className={TH}>Quà</th>
                <th className={`${TH} text-right`}>Người nhận</th>
                <th className={`${TH} pl-3`}>Thời gian</th>
              </tr>
            </thead>
            <tbody className="divide-y-2 divide-ink-700">
              {gifts.map((g) => (
                <tr key={g.id}>
                  <td className="py-2">
                    <p className="font-extrabold">{g.title}</p>
                    <p className="text-xs text-ink-400">bởi {g.admin ?? '–'}</p>
                  </td>
                  <td className="font-bold">
                    <span className="flex items-center gap-2">
                      {g.coins > 0 && <span className="text-gold-500">{fmt(g.coins)} xu</span>}
                      {g.item && (
                        <>
                          <ItemIcon modelKey={g.item.modelKey} category={g.item.category} className="h-6 w-6" emojiClass="text-base" />
                          {g.quantity} × {g.item.name}
                        </>
                      )}
                    </span>
                  </td>
                  <td className="text-right font-bold">{fmt(g.recipients)}</td>
                  <td className="pl-3 text-xs font-bold text-ink-400">{timeText(g.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
