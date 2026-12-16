import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import * as shopApi from '../api/shop.api.js';
import { errorMessage } from '../api/http.js';
import { useAuth, useStats } from '../context/AuthContext.jsx';
import ItemIcon from '../components/ItemIcon.jsx';
import { harvestCoins } from '../data/gardenRules.js';
import { SPECIES_FOOD, speciesLook } from '../data/petMilestones.js';

// Giao diện từng loại vật phẩm: màu nền khung trưng bày, viền khi rê chuột, nơi dùng sau khi mua
const LOOK = {
  food: { tint: 'from-berry-500/30 via-flame-500/10', ring: 'hover:border-flame-500', chip: 'bg-flame-500/20 text-flame-500', icon: '🍎', use: { text: 'Cho thú cưng ăn', to: '/pet' } },
  accessory: { tint: 'from-grape-500/30 via-grape-500/10', ring: 'hover:border-grape-500', chip: 'bg-grape-500/20 text-grape-500', icon: '🎀', use: { text: 'Đeo cho thú cưng', to: '/pet' } },
  seed: { tint: 'from-grass-500/30 via-grass-500/10', ring: 'hover:border-grass-500', chip: 'bg-grass-500/20 text-grass-500', icon: '🌱', use: { text: 'Gieo trong vườn', to: '/garden' } },
};
// Loại chỉ mua một lần (khớp shop.uniqueCategories trong gamification.config.js; đồ trang trí, phong cảnh
// không bán ở đây mà trong khay Trang trí của trang Khu vườn / Thú cưng: shop.trayOnlyCategories)
const UNIQUE = new Set(['accessory']);
const lookOf = (code) => LOOK[code] ?? { tint: 'from-sky-500/25 via-sky-500/10', ring: 'hover:border-sky-500', chip: 'bg-sky-500/20 text-sky-500', icon: '📦', use: null };

// Công dụng ngắn gọn hiện trên thẻ
function effectOf(item) {
  if (item.category.code === 'food' && SPECIES_FOOD[item.modelKey]) {
    const look = speciesLook(SPECIES_FOOD[item.modelKey]);
    return `Riêng ${look.label} · +${item.effectValue} độ no`;
  }
  if (item.category.code === 'food') return item.effectValue ? `+${item.effectValue} độ no` : 'Cho thú cưng ăn';
  if (item.category.code === 'seed') return `Ra hoa thu hoạch +${harvestCoins(item.price)} xu`;
  if (item.category.code === 'accessory') return 'Phụ kiện cho thú cưng';
  return item.category.name;
}

// Thẻ vật phẩm: khung trưng bày icon lớn có nền màu theo loại, tên + mô tả + công dụng, giá và nút mua ở chân thẻ
function ItemCard({ item, coins, maxQuantity, busy, onBuy }) {
  const [quantity, setQuantity] = useState(1);
  const look = lookOf(item.category.code);
  const accessory = UNIQUE.has(item.category.code); // món mua một lần, không chọn số lượng
  const ownedAccessory = accessory && item.owned > 0;
  const total = item.price * quantity;
  const short = total > coins;

  return (
    <div className={`group flex flex-col overflow-hidden rounded-3xl border-2 border-ink-700 bg-ink-800 transition hover:-translate-y-1 hover:shadow-xl ${look.ring}`}>
      <div className={`relative grid h-44 place-items-center bg-gradient-to-b ${look.tint} to-transparent`}>
        {/* đốm sáng sau icon cho nổi khối */}
        <span className="absolute h-32 w-32 rounded-full bg-white/15 blur-2xl" aria-hidden />
        <ItemIcon
          modelKey={item.modelKey}
          category={item.category.code}
          className="relative h-36 w-36 drop-shadow-xl transition duration-300 group-hover:-translate-y-1 group-hover:scale-110"
          emojiClass="relative text-6xl"
        />
        <span className={`absolute right-3 top-3 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${look.chip}`}>{item.category.name}</span>
        {item.owned > 0 && (
          <span className="absolute left-3 top-3 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-extrabold text-white">
            {ownedAccessory ? '✓ Đã có' : `Đang có ×${item.owned}`}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1.5 p-4 pt-3">
        <p className="text-base font-black leading-tight">{item.name}</p>
        <p className="line-clamp-2 text-xs font-semibold text-ink-200">{item.description}</p>
        <p className={`w-fit rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${look.chip}`}>{effectOf(item)}</p>

        <div className="mt-auto flex items-center gap-2 pt-2">
          <span className={`flex items-center gap-1 text-lg font-black ${short && !ownedAccessory ? 'text-berry-500' : 'text-gold-500'}`}>
            {item.price}
            <span className="text-xs font-extrabold">xu</span>
          </span>
          {!accessory && (
            <div className="ml-auto flex items-center rounded-full bg-ink-900 p-0.5 text-sm font-extrabold">
              <button type="button" aria-label="Bớt" onClick={() => setQuantity((q) => Math.max(1, q - 1))} className="grid h-7 w-7 place-items-center rounded-full hover:bg-ink-700">
                −
              </button>
              <span className="w-6 text-center">{quantity}</span>
              <button type="button" aria-label="Thêm" onClick={() => setQuantity((q) => Math.min(maxQuantity, q + 1))} className="grid h-7 w-7 place-items-center rounded-full hover:bg-ink-700">
                +
              </button>
            </div>
          )}
          <button
            type="button"
            disabled={busy || ownedAccessory || short}
            onClick={async () => {
              if (await onBuy(item, quantity)) setQuantity(1);
            }}
            title={short ? `Cần ${total} xu, bạn đang có ${coins} xu` : undefined}
            className={`btn ${ownedAccessory ? 'btn-ghost' : 'btn-green'} !px-4 !py-2 !text-xs ${accessory ? 'ml-auto' : ''} disabled:opacity-50`}
          >
            {ownedAccessory ? 'Đã có' : short ? 'Thiếu xu' : quantity > 1 ? `Mua · ${total}` : 'Mua'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ShopPage() {
  const { setUser } = useAuth();
  const s = useStats();
  const [data, setData] = useState(null); // { categories, items, limits }
  const [category, setCategory] = useState('all');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null); // { text, hint, ok }
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await shopApi.listShopItems());
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!notice) return undefined;
    const id = setTimeout(() => setNotice(null), notice.ok ? 5000 : 7000);
    return () => clearTimeout(id);
  }, [notice]);

  const buy = async (item, quantity) => {
    setBusy(true);
    try {
      const res = await shopApi.buyItem(item.id, quantity);
      setUser(res.user); // cập nhật số xu trên thanh chỉ số
      setNotice({
        ok: true,
        modelKey: item.modelKey,
        category: item.category.code,
        title: 'Mua thành công!',
        text: `Đã mua ${quantity > 1 ? `${quantity} ` : ''}${item.name} · −${res.total} xu (còn ${res.user?.coins ?? ''} xu)`,
        hint: lookOf(item.category.code).use,
      });
      await load();
      return true;
    } catch (err) {
      setNotice({ ok: false, modelKey: item.modelKey, category: item.category.code, title: 'Mua không thành công', text: errorMessage(err) });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const all = data?.items ?? [];
  const tabs = [{ code: 'all', name: 'Tất cả', icon: '🛍️', count: all.length }, ...(data?.categories ?? []).map((c) => ({ ...c, icon: lookOf(c.code).icon, count: all.filter((i) => i.category.code === c.code).length })).filter((t) => t.count > 0)]; // ẩn loại không bán món nào (chậu hoa trang trí sân thú cưng)
  const items = all.filter((i) => category === 'all' || i.category.code === category);

  return (
    <div className="space-y-6">
      {/* Banner: tiêu đề và số xu đang có */}
      <div className="relative overflow-hidden rounded-3xl border-2 border-ink-700 bg-gradient-to-br from-gold-500/25 via-ink-800 to-grass-500/15 p-5 sm:p-6">
        <span className="absolute -right-10 -top-10 h-48 w-48 rounded-full bg-gold-500/20 blur-3xl" aria-hidden />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-black">Cửa hàng</h1>
            <p className="mt-1 max-w-md font-semibold text-ink-200">Dùng xu kiếm được từ việc học để mua thức ăn, phụ kiện cho thú cưng, hạt giống. Đồ trang trí và phong cảnh mua ngay ở nút Trang trí của trang Thú cưng và Khu vườn.</p>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border-2 border-gold-500/50 bg-ink-900/60 px-4 py-2.5">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-wide text-ink-400">Xu của bạn</p>
              <p className="text-2xl font-black leading-none text-gold-500">{s.coins}</p>
            </div>
            {/* xem quảng cáo / nạp xu (trang Thêm xu) */}
            <Link to="/coins" className="btn btn-green !px-3 !py-2 text-xs">
              + Thêm xu
            </Link>
          </div>
        </div>
      </div>

      {error && <p className="card p-4 font-bold text-berry-500">{error}</p>}
      {/* Thông báo mua hàng: hộp nổi cố định (thấy được dù đang cuộn tới đâu), tự ẩn sau vài giây */}
      {notice && (
        <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4">
          <div
            role={notice.ok ? 'status' : 'alert'}
            aria-live="assertive"
            className={`pointer-events-auto flex w-full max-w-lg items-center gap-3 rounded-2xl border-2 bg-ink-900 p-3 shadow-2xl ${
              notice.ok ? 'border-grass-500 shadow-[0_0_30px_rgba(88,204,2,0.35)]' : 'border-berry-500 shadow-[0_0_30px_rgba(255,75,75,0.35)]'
            }`}
          >
            <span className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${notice.ok ? 'bg-grass-500/20' : 'bg-berry-500/20'}`}>
              <ItemIcon modelKey={notice.modelKey} category={notice.category} className="h-10 w-10" emojiClass="text-2xl" />
              <span className={`absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-black text-white ${notice.ok ? 'bg-grass-500' : 'bg-berry-500'}`}>
                {notice.ok ? '✓' : '!'}
              </span>
            </span>
            <div className="min-w-0 flex-1">
              <p className={`text-sm font-black ${notice.ok ? 'text-grass-500' : 'text-berry-500'}`}>{notice.ok ? '🎉 ' : '⚠️ '}{notice.title}</p>
              <p className="text-xs font-bold text-ink-200">{notice.text}</p>
            </div>
            {notice.hint && (
              <Link to={notice.hint.to} className="btn btn-blue shrink-0 !px-3 !py-1.5 !text-xs">
                {notice.hint.text} →
              </Link>
            )}
            <button type="button" onClick={() => setNotice(null)} aria-label="Đóng" className="shrink-0 px-1 text-ink-400">
              ✕
            </button>
          </div>
        </div>
      )}

      <div>
        <div className="space-y-4">
          {/* Tab loại vật phẩm kèm số lượng */}
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Loại vật phẩm">
            {tabs.map((t) => (
              <button
                key={t.code}
                type="button"
                role="tab"
                aria-selected={category === t.code}
                onClick={() => setCategory(t.code)}
                className={`flex items-center gap-2 rounded-2xl border-2 px-4 py-2 text-sm font-extrabold transition ${
                  category === t.code ? 'border-sky-500 bg-sky-500/15 text-sky-500' : 'border-ink-700 bg-ink-800 text-ink-200 hover:border-ink-600'
                }`}
              >
                {t.name}
                <span className={`rounded-full px-1.5 text-[11px] ${category === t.code ? 'bg-sky-500 text-white' : 'bg-ink-700'}`}>{t.count}</span>
              </button>
            ))}
          </div>

          {!data && !error && <p className="font-bold text-ink-200">Đang tải cửa hàng...</p>}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {items.map((item) => (
              <ItemCard key={item.id} item={item} coins={s.coins} maxQuantity={data.limits.maxQuantityPerPurchase} busy={busy} onBuy={buy} />
            ))}
          </div>
          {data && items.length === 0 && <p className="font-bold text-ink-200">Chưa có vật phẩm nào trong loại này.</p>}
        </div>

      </div>
    </div>
  );
}
