import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import * as adminApi from '../api/admin.api.js';
import { errorMessage } from '../api/http.js';
import { useAuth } from '../context/AuthContext.jsx';
import ItemIcon from '../components/ItemIcon.jsx';
import { findAdminTab } from '../data/adminTabs.js';

// Trang Quản trị (chỉ vai trò admin; server cũng kiểm tra quyền ở /api/admin): các tab Tổng quan, Tài khoản, Quảng cáo,
// Nạp xu, Quà sự kiện (pages/admin/*) và Vật phẩm (ItemsTab ở file này). Tab đang mở lưu trên URL (?tab=).
const OverviewTab = lazy(() => import('./admin/OverviewTab.jsx'));
const UsersTab = lazy(() => import('./admin/UsersTab.jsx'));
const AdsTab = lazy(() => import('./admin/AdsTab.jsx'));
const TopupsTab = lazy(() => import('./admin/TopupsTab.jsx'));
const GiftsTab = lazy(() => import('./admin/GiftsTab.jsx'));

const INPUT = 'w-full rounded-xl border-2 border-ink-700 bg-ink-900 px-3 py-2 text-sm font-bold outline-none focus:border-sky-500';
const MINI = 'rounded-lg border-2 border-ink-700 px-2 py-1 text-xs font-extrabold text-ink-200 transition active:translate-y-0.5';
const LABEL = 'space-y-1 text-xs font-extrabold uppercase text-ink-400';

const EMPTY_ITEM = { categoryId: '', name: '', description: '', price: '', effectValue: '0', modelKey: '', isActive: true };
const EMPTY_CATEGORY = { code: '', name: '', description: '' };

// Ý nghĩa của "giá trị tác dụng" theo loại vật phẩm
const EFFECT_HINT = { food: 'Số điểm độ no được cộng', accessory: 'Không dùng (để 0)', seed: 'Không dùng (để 0)' };

function ItemForm({ categories, initial, busy, onSubmit, onCancel }) {
  const [form, setForm] = useState(initial);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const code = categories.find((c) => c.id === Number(form.categoryId))?.code;
  const editing = Boolean(initial.id);

  return (
    <form
      className="card space-y-3 p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const ok = await onSubmit({
          categoryId: Number(form.categoryId),
          name: form.name,
          description: form.description || null,
          price: Number(form.price),
          effectValue: Number(form.effectValue || 0),
          modelKey: form.modelKey,
          isActive: form.isActive,
        });
        if (ok && !editing) setForm(EMPTY_ITEM);
      }}
    >
      <p className="font-extrabold">{editing ? `Sửa vật phẩm #${initial.id}` : 'Thêm vật phẩm'}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={LABEL}>
          Loại vật phẩm
          <select className={INPUT} required value={form.categoryId} onChange={set('categoryId')}>
            <option value="">-- Chọn loại --</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className={LABEL}>
          Tên
          <input className={INPUT} required maxLength={100} value={form.name} onChange={set('name')} />
        </label>
        <label className={`${LABEL} sm:col-span-2`}>
          Mô tả
          <input className={INPUT} maxLength={255} value={form.description ?? ''} onChange={set('description')} />
        </label>
        <label className={LABEL}>
          Giá (xu)
          <input className={INPUT} type="number" required min="0" max="100000" value={form.price} onChange={set('price')} />
        </label>
        <label className={LABEL}>
          Giá trị tác dụng
          <input className={INPUT} type="number" min="0" max="1000" value={form.effectValue} onChange={set('effectValue')} />
          <span className="block normal-case text-ink-400">{EFFECT_HINT[code] ?? ''}</span>
        </label>
        <label className={LABEL}>
          Mã mô hình (model_key)
          <input
            className={INPUT}
            required
            maxLength={50}
            pattern="[a-z0-9_]+"
            title="Chữ thường, số và dấu gạch dưới"
            placeholder="vd: seed_rose"
            value={form.modelKey}
            onChange={set('modelKey')}
          />
          <span className="block normal-case text-ink-400">Mã chưa có mô hình 3D thì dùng mô hình mặc định của loại</span>
        </label>
        <label className="flex items-center gap-2 self-center text-sm font-bold">
          <input type="checkbox" checked={form.isActive} onChange={set('isActive')} />
          Đang bán trong cửa hàng
        </label>
      </div>
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="btn btn-green !py-2">
          {editing ? 'Lưu' : 'Thêm'}
        </button>
        {editing && (
          <button type="button" onClick={onCancel} className="btn btn-ghost !py-2">
            Hủy
          </button>
        )}
      </div>
    </form>
  );
}

function CategoryForm({ initial, busy, onSubmit, onCancel }) {
  const [form, setForm] = useState(initial);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const editing = Boolean(initial.id);
  return (
    <form
      className="space-y-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const ok = await onSubmit({ code: form.code, name: form.name, description: form.description || null });
        if (ok && !editing) setForm(EMPTY_CATEGORY);
      }}
    >
      <p className="text-sm font-extrabold">{editing ? `Sửa loại "${initial.name}"` : 'Thêm loại vật phẩm'}</p>
      <div className="grid grid-cols-2 gap-2">
        <input
          className={INPUT}
          required
          placeholder="Mã (vd: toy)"
          pattern="[a-z0-9_]+"
          minLength={2}
          maxLength={30}
          disabled={editing && initial.itemCount > 0}
          title={editing && initial.itemCount > 0 ? 'Loại đã có vật phẩm nên không đổi được mã' : 'Chữ thường, số và dấu gạch dưới'}
          value={form.code}
          onChange={set('code')}
        />
        <input className={INPUT} required placeholder="Tên" maxLength={100} value={form.name} onChange={set('name')} />
      </div>
      <input className={INPUT} placeholder="Mô tả" maxLength={255} value={form.description ?? ''} onChange={set('description')} />
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="btn btn-blue !py-2 !text-xs">
          {editing ? 'Lưu' : 'Thêm loại'}
        </button>
        {editing && (
          <button type="button" onClick={onCancel} className="btn btn-ghost !py-2 !text-xs">
            Hủy
          </button>
        )}
      </div>
    </form>
  );
}

// Tab Vật phẩm: vật phẩm cửa hàng và loại vật phẩm
function ItemsTab({ notify }) {
  const setMessage = notify;
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [editingItem, setEditingItem] = useState(null);
  const [editingCategory, setEditingCategory] = useState(null);
  const [filter, setFilter] = useState('all');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [it, cats] = await Promise.all([adminApi.listItems(), adminApi.listCategories()]);
      setItems(it);
      setCategories(cats);
    } catch (err) {
      setMessage({ text: errorMessage(err), error: true });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Chạy một thao tác rồi nạp lại danh sách; trả về true nếu thành công để form tự xóa
  const run = async (action, success) => {
    setBusy(true);
    try {
      const result = await action();
      setMessage({ text: typeof success === 'function' ? success(result) : success });
      await load();
      return true;
    } catch (err) {
      setMessage({ text: errorMessage(err), error: true });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const shown = items.filter((i) => filter === 'all' || i.category.code === filter);

  return (
    <div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <ItemForm
            key={editingItem?.id ?? 'new'}
            categories={categories}
            busy={busy}
            initial={
              editingItem
                ? { ...editingItem, categoryId: String(editingItem.category.id), price: String(editingItem.price), effectValue: String(editingItem.effectValue) }
                : EMPTY_ITEM
            }
            onCancel={() => setEditingItem(null)}
            onSubmit={(data) =>
              editingItem
                ? run(async () => {
                    await adminApi.updateItem(editingItem.id, data);
                    setEditingItem(null);
                  }, 'Đã lưu vật phẩm')
                : run(() => adminApi.createItem(data), 'Đã thêm vật phẩm')
            }
          />

          <div className="card overflow-x-auto p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-extrabold uppercase tracking-wide text-ink-400">Vật phẩm ({shown.length})</p>
              <select className={`${INPUT} !w-auto`} value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Lọc theo loại">
                <option value="all">Tất cả loại</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="text-[11px] uppercase text-ink-400">
                <tr>
                  <th className="py-2">Vật phẩm</th>
                  <th>Loại</th>
                  <th className="text-right">Giá</th>
                  <th className="text-right">Tác dụng</th>
                  <th className="pl-3">Trạng thái</th>
                  <th />
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-ink-700">
                {shown.map((i) => (
                  <tr key={i.id} className={i.isActive ? '' : 'opacity-60'}>
                    <td className="py-2">
                      <div className="flex items-center gap-2">
                        <ItemIcon modelKey={i.modelKey} category={i.category.code} className="h-7 w-7" emojiClass="text-xl" />
                        <div className="min-w-0">
                          <p className="font-extrabold">{i.name}</p>
                          <p className="font-mono text-[11px] text-ink-400">{i.modelKey}</p>
                        </div>
                      </div>
                    </td>
                    <td className="font-bold text-ink-200">{i.category.name}</td>
                    <td className="text-right font-extrabold text-gold-500">{i.price}</td>
                    <td className="text-right font-bold">{i.effectValue}</td>
                    <td className="pl-3">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => run(() => adminApi.updateItem(i.id, { isActive: !i.isActive }), i.isActive ? `Đã ngừng bán ${i.name}` : `Đã mở bán ${i.name}`)}
                        className={`${MINI} ${i.isActive ? '!border-grass-500 !text-grass-500' : ''}`}
                      >
                        {i.isActive ? 'Đang bán' : 'Ngừng bán'}
                      </button>
                    </td>
                    <td className="whitespace-nowrap text-right">
                      <button type="button" onClick={() => setEditingItem(i)} className={MINI}>
                        Sửa
                      </button>{' '}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          window.confirm(`Xóa "${i.name}"? Nếu đã có người mua hoặc sở hữu, vật phẩm chỉ bị ngừng bán.`) &&
                          run(() => adminApi.deleteItem(i.id), (r) => (r.deactivated ? `"${i.name}" đã có người dùng nên chỉ ngừng bán` : `Đã xóa "${i.name}"`))
                        }
                        className={`${MINI} !text-berry-500`}
                      >
                        Xóa
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card space-y-4 p-4">
          <p className="text-xs font-extrabold uppercase tracking-wide text-ink-400">Loại vật phẩm</p>
          <ul className="space-y-2">
            {categories.map((c) => (
              <li key={c.id} className="flex items-center gap-2 rounded-xl bg-ink-700/60 px-3 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-extrabold">
                    {c.name} <span className="font-mono text-[11px] text-ink-400">{c.code}</span>
                  </p>
                  <p className="truncate text-xs font-semibold text-ink-200">
                    {c.itemCount} vật phẩm{c.description ? ` · ${c.description}` : ''}
                  </p>
                </div>
                <button type="button" onClick={() => setEditingCategory(c)} className={MINI}>
                  Sửa
                </button>
                <button
                  type="button"
                  disabled={busy || c.itemCount > 0}
                  title={c.itemCount > 0 ? 'Loại còn vật phẩm nên không xóa được' : undefined}
                  onClick={() => window.confirm(`Xóa loại "${c.name}"?`) && run(() => adminApi.deleteCategory(c.id), `Đã xóa loại "${c.name}"`)}
                  className={`${MINI} !text-berry-500 disabled:opacity-40`}
                >
                  Xóa
                </button>
              </li>
            ))}
          </ul>
          <CategoryForm
            key={editingCategory?.id ?? 'new'}
            busy={busy}
            initial={editingCategory ?? EMPTY_CATEGORY}
            onCancel={() => setEditingCategory(null)}
            onSubmit={(data) =>
              editingCategory
                ? run(async () => {
                    // Mã bị khóa khi loại đã có vật phẩm thì không gửi lên
                    const { code, ...rest } = data;
                    await adminApi.updateCategory(editingCategory.id, editingCategory.itemCount > 0 ? rest : { code, ...rest });
                    setEditingCategory(null);
                  }, 'Đã lưu loại vật phẩm')
                : run(() => adminApi.createCategory(data), 'Đã thêm loại vật phẩm')
            }
          />
          <p className="text-[11px] font-semibold text-ink-400">
            Các loại food, accessory, seed được hệ thống dùng để cho ăn, đeo phụ kiện và gieo hạt; loại mới chỉ hiển thị trong cửa hàng.
          </p>
        </div>
      </div>
    </div>
  );
}

// Nội dung từng mục; tên và thứ tự mục ở data/adminTabs.js, nút chuyển mục là thanh tab dưới của Layout
const TAB_CONTENT = { overview: OverviewTab, users: UsersTab, ads: AdsTab, topups: TopupsTab, gifts: GiftsTab, items: ItemsTab };

export default function AdminPage() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const [message, setMessage] = useState(null); // { text, error }
  const active = findAdminTab(params.get('tab'));

  // chuyển mục thì bỏ thông báo của mục trước
  useEffect(() => setMessage(null), [active.key]);

  // thông báo tự ẩn sau vài giây
  useEffect(() => {
    if (!message) return undefined;
    const id = setTimeout(() => setMessage(null), 5000);
    return () => clearTimeout(id);
  }, [message]);

  if (user?.role !== 'admin') return <Navigate to="/" replace />;
  const Tab = TAB_CONTENT[active.key];

  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-black">{active.label}</h1>
      {message && (
        <p role="status" className={`card p-3 text-sm font-bold ${message.error ? 'border-berry-500 text-berry-500' : 'border-grass-500 text-grass-500'}`}>
          {message.text}
        </p>
      )}
      <Suspense fallback={<p className="card p-4 font-bold text-ink-200">Đang tải...</p>}>
        <Tab key={active.key} notify={setMessage} />
      </Suspense>
    </div>
  );
}
