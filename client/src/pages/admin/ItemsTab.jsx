import { useCallback, useEffect, useState } from 'react';
import * as adminApi from '../../api/admin.api.js';
import { errorMessage } from '../../api/http.js';
import ItemIcon from '../../components/ItemIcon.jsx';
import { fmt, INPUT, LABEL, MINI, pageCount, TH, useRunner } from './ui.js';

// Tab Vật phẩm: danh mục có sẵn trong game. Admin sửa tên, mô tả, giá, độ no và mở/ngừng bán; không thêm hay xóa
// vì hình 3D, icon và luật của mỗi món nằm trong code.

// Món không bao giờ bán: nhãn thay cho nút mở/ngừng bán
const LOCKS = {
  gift: { text: 'Quà mốc thú cưng', cls: 'bg-grape-500/20 text-grape-500', hint: 'Quà độc quyền khi thú cưng đạt cấp mốc, không bán.' },
  harvest: { text: 'Quà thu hoạch', cls: 'bg-grass-500/20 text-grass-500', hint: 'Người học nhận khi thu hoạch cây, không bán.' },
  produce: { text: 'Nông sản', cls: 'bg-gold-500/20 text-gold-500', hint: 'Có được khi thu hoạch, người học bán ở Chợ với giá này.' },
};
const isSeed = (item) => item.category.code === 'seed';
const isFood = (item) => item.category.code === 'food';
// Quà không bán nên giá vô nghĩa, trừ hạt giống (giá hạt tính giá nông sản) và nông sản (giá bán ở Chợ)
const usesPrice = (item) => !item.saleLock || isSeed(item) || item.saleLock === 'produce';

function EditModal({ item, busy, onSave, onClose }) {
  const [form, setForm] = useState({ name: item.name, description: item.description ?? '', price: String(item.price), effectValue: String(item.effectValue) });
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const submit = (e) => {
    e.preventDefault();
    onSave({
      name: form.name,
      description: form.description || null,
      ...(usesPrice(item) && { price: Number(form.price) }),
      ...(isFood(item) && { effectValue: Number(form.effectValue) }),
    });
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" role="dialog" aria-modal="true" aria-label={`Sửa ${item.name}`} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <form onSubmit={submit} className="card w-full max-w-lg space-y-4 p-5">
        <div className="flex items-center gap-4">
          <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-ink-900/60">
            <ItemIcon modelKey={item.modelKey} category={item.category.code} className="h-16 w-16" emojiClass="text-4xl" />
          </span>
          <div className="min-w-0">
            <p className="text-xl font-black">{item.name}</p>
            <p className="text-sm font-bold text-ink-200">{item.category.name}</p>
            {item.saleLock && <p className="text-xs font-semibold text-ink-400">{LOCKS[item.saleLock].hint}</p>}
          </div>
        </div>
        <label className={`${LABEL} block`}>
          Tên
          <input className={INPUT} required autoFocus maxLength={100} value={form.name} onChange={set('name')} />
        </label>
        <label className={`${LABEL} block`}>
          Mô tả
          <input className={INPUT} maxLength={255} value={form.description} onChange={set('description')} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          {usesPrice(item) && (
            <label className={LABEL}>
              Giá (xu)
              <input className={INPUT} type="number" required min={item.isActive ? 1 : 0} max="100000" value={form.price} onChange={set('price')} />
              {isSeed(item) && <span className="block normal-case text-ink-400">Giá hạt cũng quyết định số xu khi thu hoạch</span>}
            </label>
          )}
          {isFood(item) && (
            <label className={LABEL}>
              Độ no được cộng
              <input className={INPUT} type="number" required min="0" max="1000" value={form.effectValue} onChange={set('effectValue')} />
              <span className="block normal-case text-ink-400">Nếu mô tả có ghi số độ no thì sửa cho khớp</span>
            </label>
          )}
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn btn-ghost !py-2">
            Hủy
          </button>
          <button type="submit" disabled={busy} className="btn btn-green !py-2">
            Lưu
          </button>
        </div>
      </form>
    </div>
  );
}

// Danh mục vật phẩm có sẵn đã tải hết về một lần (vài trăm món là cùng) nên lọc, sắp xếp, phân trang ngay ở client
const PAGE_SIZE = 10;
const byName = (a, b) => a.name.localeCompare(b.name, 'vi');
// Món không dùng giá (quà mốc, chậu thu hoạch...) luôn xếp cuối khi sắp theo giá
const byPrice = (dir) => (a, b) => (usesPrice(b) - usesPrice(a)) || dir * (a.price - b.price) || byName(a, b);
const SORTS = [
  { key: 'category', label: 'Theo loại', cmp: (a, b) => a.category.name.localeCompare(b.category.name, 'vi') || byName(a, b) },
  { key: 'name', label: 'Tên A → Z', cmp: byName },
  { key: 'name-desc', label: 'Tên Z → A', cmp: (a, b) => byName(b, a) },
  { key: 'price', label: 'Giá thấp → cao', cmp: byPrice(1) },
  { key: 'price-desc', label: 'Giá cao → thấp', cmp: byPrice(-1) },
  { key: 'active', label: 'Đang bán trước', cmp: (a, b) => (b.isActive && !b.saleLock) - (a.isActive && !a.saleLock) || byName(a, b) },
  { key: 'newest', label: 'Mới thêm trước', cmp: (a, b) => b.id - a.id },
];
const STATUSES = [
  { key: 'all', label: 'Mọi trạng thái', test: () => true },
  { key: 'on', label: 'Đang bán', test: (i) => !i.saleLock && i.isActive },
  { key: 'off', label: 'Ngừng bán', test: (i) => !i.saleLock && !i.isActive },
  { key: 'locked', label: 'Không bán ở cửa hàng', test: (i) => Boolean(i.saleLock) },
];

export default function ItemsTab({ notify }) {
  const [items, setItems] = useState(null);
  const [editing, setEditing] = useState(null);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('category');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const { busy, run } = useRunner(notify);

  const load = useCallback(async () => {
    try {
      setItems(await adminApi.listItems());
    } catch (err) {
      notify({ text: errorMessage(err), error: true });
    }
  }, [notify]);
  useEffect(() => {
    load();
  }, [load]);

  if (!items) return <p className="card p-4 font-bold text-ink-200">Đang tải...</p>;

  const categories = [...new Map(items.map((i) => [i.category.code, i.category])).values()];
  const q = query.trim().toLowerCase();
  const statusTest = STATUSES.find((s) => s.key === status).test;
  const matched = items
    .filter((i) => (filter === 'all' || i.category.code === filter) && statusTest(i) && (!q || i.name.toLowerCase().includes(q)))
    .sort(SORTS.find((s) => s.key === sort).cmp);
  const pages = pageCount(matched.length, PAGE_SIZE);
  const current = Math.min(page, pages); // sau khi lọc bớt hoặc tải lại, trang đang xem có thể không còn
  const shown = matched.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  // Đổi bộ lọc thì về trang 1
  const pick = (setter) => (e) => {
    setter(e.target.value);
    setPage(1);
  };
  const toggle = (i) => run(() => adminApi.updateItem(i.id, { isActive: !i.isActive }), i.isActive ? `Đã ngừng bán ${i.name}` : `Đã mở bán ${i.name}`, load);

  return (
    <div className="card overflow-x-auto p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold text-ink-200">{matched.length} vật phẩm có sẵn trong game</p>
        <div className="flex flex-wrap gap-2">
          <input className={`${INPUT} !w-48`} type="search" placeholder="Tìm theo tên" aria-label="Tìm theo tên" value={query} onChange={pick(setQuery)} />
          <select className={`${INPUT} !w-auto`} value={filter} onChange={pick(setFilter)} aria-label="Lọc theo loại">
            <option value="all">Tất cả loại</option>
            {categories.map((c) => (
              <option key={c.id} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
          <select className={`${INPUT} !w-auto`} value={status} onChange={pick(setStatus)} aria-label="Lọc theo trạng thái">
            {STATUSES.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
          <select className={`${INPUT} !w-auto`} value={sort} onChange={pick(setSort)} aria-label="Sắp xếp">
            {SORTS.map((s) => (
              <option key={s.key} value={s.key}>
                Sắp xếp: {s.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead>
          <tr>
            <th className={TH}>Vật phẩm</th>
            <th className={TH}>Loại</th>
            <th className={`${TH} text-right`}>Giá (xu)</th>
            <th className={`${TH} text-right`}>Độ no</th>
            <th className={`${TH} pl-6`}>Trạng thái</th>
            <th />
          </tr>
        </thead>
        <tbody className="divide-y-2 divide-ink-700">
          {shown.map((i) => (
            <tr key={i.id}>
              <td className="py-2">
                <div className={`flex items-center gap-3 ${i.isActive || i.saleLock ? '' : 'opacity-50'}`}>
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center">
                    <ItemIcon modelKey={i.modelKey} category={i.category.code} className="h-11 w-11" emojiClass="text-2xl" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-extrabold">{i.name}</p>
                    <p className="max-w-md truncate text-xs font-semibold text-ink-400" title={i.description ?? undefined}>
                      {i.description}
                    </p>
                  </div>
                </div>
              </td>
              <td className="whitespace-nowrap font-bold text-ink-200">{i.category.name}</td>
              <td className="text-right font-extrabold text-gold-500">{usesPrice(i) ? fmt(i.price) : '–'}</td>
              <td className="text-right font-bold">{isFood(i) ? `+${i.effectValue}` : '–'}</td>
              <td className="whitespace-nowrap pl-6">
                {i.saleLock ? (
                  <span title={LOCKS[i.saleLock].hint} className={`rounded-full px-2 py-1 text-[11px] font-extrabold ${LOCKS[i.saleLock].cls}`}>
                    {LOCKS[i.saleLock].text}
                  </span>
                ) : (
                  <button type="button" role="switch" aria-checked={i.isActive} aria-label={`Bán ${i.name}`} disabled={busy} onClick={() => toggle(i)} className="flex items-center gap-2 text-xs font-extrabold disabled:opacity-40">
                    <span className={`flex h-5 w-9 items-center rounded-full p-0.5 transition ${i.isActive ? 'justify-end bg-grass-500' : 'bg-ink-700'}`}>
                      <span className="h-4 w-4 rounded-full bg-white" />
                    </span>
                    {i.isActive ? 'Đang bán' : 'Ngừng bán'}
                  </button>
                )}
              </td>
              <td className="text-right">
                <button type="button" onClick={() => setEditing(i)} className={MINI}>
                  Sửa
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {shown.length === 0 && <p className="py-6 text-center text-sm font-bold text-ink-400">Không có vật phẩm nào khớp</p>}
      <div className="mt-3 flex items-center justify-between text-xs font-bold text-ink-400">
        <span>{matched.length ? `${(current - 1) * PAGE_SIZE + 1}–${(current - 1) * PAGE_SIZE + shown.length} / ${fmt(matched.length)} vật phẩm` : ''}</span>
        <span className="flex items-center gap-2">
          <button type="button" className={MINI} disabled={current <= 1} onClick={() => setPage(current - 1)}>
            ← Trước
          </button>
          Trang {current}/{pages}
          <button type="button" className={MINI} disabled={current >= pages} onClick={() => setPage(current + 1)}>
            Sau →
          </button>
        </span>
      </div>
      {editing && (
        <EditModal
          key={editing.id}
          item={editing}
          busy={busy}
          onClose={() => setEditing(null)}
          onSave={(data) =>
            run(() => adminApi.updateItem(editing.id, data), `Đã lưu ${data.name}`, async () => {
              setEditing(null);
              await load();
            })
          }
        />
      )}
    </div>
  );
}
