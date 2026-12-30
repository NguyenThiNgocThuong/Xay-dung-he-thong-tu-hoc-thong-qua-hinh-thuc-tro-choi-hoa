import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import GardenScene, { MAIN_ZONE, THEMES, getUsableSlots } from '../three/GardenScene.jsx';
import { sizeForLevel, nextExpansion } from '../data/gardenExpansion.js';
import { ZONES, isZoneUnlocked } from '../data/gardenZones.js';
import { getZoneSlots } from '../three/Zones.jsx';
import { useAuth, useStats } from '../context/AuthContext.jsx';
import * as gardenApi from '../api/garden.api.js';
import { errorMessage } from '../api/http.js';
import { PLANT_STAGE_LABELS, themeBanner } from '../data/itemIcons.js';
import { buyItem } from '../api/shop.api.js';
import ItemIcon from '../components/ItemIcon.jsx';
import { WATER, harvestCoins, hoursUntilDry } from '../data/gardenRules.js';
import RulesButton from '../components/RulesButton.jsx';
import { GARDEN_RULES } from '../data/gameRules.js';
import LevelPopover from '../components/LevelPopover.jsx';
import { decorCells, footprintOf } from '../data/gardenDecor.js';
import MarketTray from '../components/MarketTray.jsx';
import * as marketApi from '../api/market.api.js';

// Lớp giao diện phủ trên canvas không dùng backdrop-blur: làm mờ nền phải tính lại mỗi khung hình vì canvas vẽ liên tục,
// rất nặng với card đồ họa tích hợp. Dùng nền đen bán trong suốt đậm hơn thay thế.
const VIEW_BTN =
  'rounded-lg border-2 border-white/25 bg-white/10 px-1 py-1.5 text-[11px] font-extrabold leading-tight transition active:translate-y-0.5';
const VIEW_ICON = `${VIEW_BTN} text-base leading-none`;
// Nút chỉ có chữ (không icon) cho gọn, giống thanh công cụ trang Thú cưng
const TOOL_BTN = 'pointer-events-auto rounded-xl border-2 px-3 py-2 text-center text-[11px] font-extrabold uppercase leading-tight whitespace-nowrap transition active:translate-y-0.5 sm:px-4';

// Túi đồ hạt giống (bảng bên phải cảnh, giống Tủ đồ của thú cưng): ngăn lọc theo loại cây, lưới ô icon lớn.
// Kéo một hạt thả vào ô cỏ trống để gieo; bấm vào hạt để bật gieo hàng loạt bằng hạt đó.
const TREE_SEEDS = new Set(['seed_maple', 'seed_sakura', 'seed_frost', 'seed_lilac', 'seed_rainbow']);
const BAG_TABS = [
  { id: 'all', label: 'Tất cả', icon: '✨', test: () => true },
  { id: 'flower', label: 'Hoa', icon: '🌷', test: (sd) => !TREE_SEEDS.has(sd.modelKey) },
  { id: 'tree', label: 'Cây', icon: '🌳', test: (sd) => TREE_SEEDS.has(sd.modelKey) },
  { id: 'special', label: 'Độc quyền', icon: '🎁', test: (sd) => sd.isActive === false },
];
function SeedBag({ seeds, total, onBrush, onClose }) {
  const [tab, setTab] = useState('all');
  const shown = seeds.filter(BAG_TABS.find((t) => t.id === tab).test);
  return (
    <div className="pointer-events-auto flex h-full flex-col gap-2 rounded-3xl border-2 border-white/25 bg-black/75 p-3 text-white shadow-lg">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wide text-white/60">Túi đồ</p>
            <p className="text-sm font-black leading-tight">{total} hạt giống</p>
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label="Đóng túi đồ" className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 font-black">
          ✕
        </button>
      </div>
      <div className="grid grid-cols-4 gap-1">
        {BAG_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            aria-pressed={tab === t.id}
            className={`flex flex-col items-center rounded-xl border-2 px-0.5 py-1 text-[10px] font-extrabold leading-tight whitespace-nowrap ${
              tab === t.id ? 'border-sky-500 bg-sky-500/30' : 'border-white/20 bg-white/5'
            }`}
          >
            <span className="text-sm leading-none">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
        {shown.length === 0 ? (
          <p className="p-2 text-xs font-bold text-white/70">
            {seeds.length === 0 ? 'Túi còn trống.' : 'Chưa có hạt nào ở ngăn này.'}{' '}
            <Link to="/shop" className="underline">
              Ghé cửa hàng
            </Link>
          </p>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {shown.map((sd) => (
              <div
                key={sd.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/seed', String(sd.id));
                  e.dataTransfer.effectAllowed = 'copy';
                }}
                onClick={() => onBrush(sd.id)}
                title={`Kéo ${sd.name} vào ô trống, hoặc bấm để gieo hàng loạt`}
                className="relative flex cursor-grab flex-col items-center gap-1 rounded-2xl border-2 border-white/15 bg-white/5 p-1.5 text-center transition hover:border-grass-500 active:cursor-grabbing"
              >
                <ItemIcon modelKey={sd.modelKey} category="seed" className="h-12 w-12" emojiClass="text-3xl" />
                <span className="line-clamp-2 text-[10px] font-extrabold leading-tight">{sd.name.replace(/^Hạt\s+/i, '')}</span>
                <span className="text-[9px] font-bold text-gold-500" title="Giá bán lẻ nông sản ở Chợ">Bán {harvestCoins(sd.price ?? 0)}🪙</span>
                <span className="absolute right-1 top-1 rounded-full bg-gold-500 px-1.5 text-[10px] font-black text-ink-900">×{sd.quantity}</span>
                {sd.isActive === false && <span className="absolute left-1 top-1 text-[11px]" title="Hạt độc quyền từ quà thú cưng">🎁</span>}
              </div>
            ))}
          </div>
        )}
      </div>
      <p className="text-[10px] font-semibold leading-tight text-white/60">Kéo hạt thả vào ô cỏ trống để gieo, hoặc bấm vào hạt rồi kéo qua nhiều ô để gieo hàng loạt.</p>
    </div>
  );
}

// Khay Trang trí (bảng bên phải cảnh như Túi đồ): phong cảnh (mua ở cửa hàng, bấm để dùng; chưa có thì xem thử)
// và công trình trong kho (bấm để chọn chỗ đặt). Công trình đã đặt: bấm vào nó trong vườn để dời hoặc cất.
// Nút mua bấm hai lần: lần đầu hỏi "Trả N xu?", lần hai mới mua (tránh bấm nhầm tốn xu)
function BuyButton({ id, price, coins, busy, confirmId, setConfirmId, onBuy, className = '' }) {
  const short = coins < price;
  const asking = confirmId === id;
  return (
    <button
      type="button"
      disabled={busy || short}
      onClick={(e) => {
        e.stopPropagation();
        if (asking) {
          setConfirmId(null);
          onBuy();
        } else setConfirmId(id);
      }}
      className={`rounded-full px-2 py-1 text-[10px] font-black transition disabled:opacity-50 ${
        asking ? 'bg-gold-500 text-ink-900' : short ? 'bg-white/10 text-white/60' : 'bg-grass-500 text-white hover:brightness-110'
      } ${className}`}
    >
      {short ? `Thiếu xu · ${price}` : asking ? `Trả ${price} xu?` : `Mua · ${price} xu`}
    </button>
  );
}

// Khay Trang trí: đổi/mua phong cảnh, mua công trình, đặt công trình trong kho (đồ trang trí chỉ bán ở đây, không ở Cửa hàng)
function DecorTray({ themes, theme, previewTheme, items, shop, placed, coins, busy, onTheme, onPreviewTheme, onBuyTheme, onBuy, onPlace, onClose }) {
  const [confirmId, setConfirmId] = useState(null);
  const buyProps = { coins, busy, confirmId, setConfirmId };
  return (
    <div className="pointer-events-auto flex h-full flex-col gap-2 rounded-3xl border-2 border-white/25 bg-black/75 p-3 text-white shadow-lg">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-extrabold uppercase tracking-wide text-white/60">Trang trí</p>
          <p className="text-sm font-black leading-tight">Phong cảnh và công trình</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Đóng khay trang trí" className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 font-black">
          ✕
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-0.5">
        <div>
          <p className="mb-1.5 text-[10px] font-extrabold uppercase text-white/60">Phong cảnh</p>
          <div className="grid grid-cols-2 gap-2">
            {themes.map((t) => {
              const look = THEMES[t.key];
              const using = theme === t.key && !previewTheme;
              const trying = previewTheme === t.key;
              return (
                <div
                  key={t.key}
                  className={`overflow-hidden rounded-2xl border-2 transition ${
                    using ? 'border-grass-500' : trying ? 'border-gold-500' : 'border-white/15 hover:border-white/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => (t.owned ? onTheme(t.key) : onPreviewTheme(trying ? null : t.key))}
                    title={t.owned ? `Dùng phong cảnh ${look?.label}` : `Xem thử phong cảnh ${look?.label}`}
                    className="block w-full text-left"
                  >
                    <div className="relative h-20" style={{ background: look?.sky }}>
                      {themeBanner(t.key) ? (
                        <img src={themeBanner(t.key)} alt="" draggable={false} className="h-full w-full object-cover" />
                      ) : (
                        <div className="absolute inset-x-0 bottom-0 mx-auto h-4 w-4/5 rounded-t-full" style={{ background: look?.top }} />
                      )}
                      {!t.owned && <span className="absolute right-1 top-1 rounded-full bg-black/50 px-1.5 text-[9px] font-black">{trying ? '👀 Đang xem' : '🔒 Xem thử'}</span>}
                    </div>
                  </button>
                  <div className="space-y-1 bg-white/5 px-2 py-1.5">
                    <p className="text-xs font-black">{look?.label ?? t.key}</p>
                    {t.owned ? (
                      <button
                        type="button"
                        onClick={() => onTheme(t.key)}
                        disabled={busy || using}
                        className={`w-full rounded-full py-1 text-[10px] font-black ${using ? 'bg-grass-500/20 text-grass-500' : 'bg-white/15 hover:bg-white/25'}`}
                      >
                        {using ? 'Đang dùng' : 'Dùng'}
                      </button>
                    ) : (
                      <BuyButton id={`theme:${t.key}`} price={t.price} onBuy={() => onBuyTheme(t)} className="w-full" {...buyProps} />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <div>
          <p className="mb-1.5 text-[10px] font-extrabold uppercase text-white/60">Công trình trong kho</p>
          {items.length === 0 ? (
            <p className="p-1 text-xs font-bold text-white/70">Kho chưa có công trình nào: mua ở mục bên dưới.</p>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {items.map((it) => {
                const [w, h] = footprintOf(it.modelKey);
                return (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => onPlace(it)}
                    title={`Đặt ${it.name} vào khu vườn`}
                    className="relative flex flex-col items-center gap-1 rounded-2xl border-2 border-white/15 bg-white/5 p-1.5 text-center transition hover:border-grass-500"
                  >
                    <ItemIcon modelKey={it.modelKey} category="garden_decor" className="h-12 w-12" emojiClass="text-3xl" />
                    <span className="line-clamp-2 text-[10px] font-extrabold leading-tight">{it.name}</span>
                    <span className="text-[9px] font-bold text-white/60">
                      {w}×{h} ô
                    </span>
                    <span className="absolute right-1 top-1 rounded-full bg-gold-500 px-1.5 text-[10px] font-black text-ink-900">×{it.quantity}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
        {shop.length > 0 && (
          <div>
            <p className="mb-1.5 text-[10px] font-extrabold uppercase text-white/60">Mua công trình</p>
            <div className="grid grid-cols-2 gap-2">
              {shop.map((it) => {
                const [w, h] = footprintOf(it.modelKey);
                return (
                  <div key={it.id} className="flex flex-col items-center gap-1 rounded-2xl border-2 border-white/15 bg-white/5 p-1.5 text-center">
                    <ItemIcon modelKey={it.modelKey} category="garden_decor" className="h-14 w-14" emojiClass="text-3xl" />
                    <span className="text-[11px] font-extrabold leading-tight">{it.name}</span>
                    <span className="text-[9px] font-bold text-white/60">
                      {w}×{h} ô{it.owned > 0 ? ` · đang có ${it.owned}` : ''}
                    </span>
                    <BuyButton id={`item:${it.id}`} price={it.price} onBuy={() => onBuy(it)} className="w-full" {...buyProps} />
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
      <p className="text-[10px] font-semibold leading-tight text-white/60">
        Mua bằng xu ngay tại đây. Đã đặt {placed} công trình: bấm vào công trình trong vườn để dời hoặc cất vào kho.
      </p>
    </div>
  );
}

// Thẻ công trình đang chọn trong vườn: dời chỗ hoặc cất về kho
function DecorCard({ decor, busy, onMove, onRemove, onClose }) {
  return (
    <div className="pointer-events-auto mx-auto mb-2 flex max-w-lg items-center gap-3 rounded-2xl border-2 border-white/25 bg-black/75 p-2.5">
      <ItemIcon modelKey={decor.modelKey} category="garden_decor" className="h-10 w-10" emojiClass="text-3xl" />
      <div className="min-w-0 flex-1 text-xs font-bold">
        <p className="text-sm font-extrabold">{decor.name}</p>
        <p className="text-white/70">
          Công trình trang trí · chiếm {decor.w}×{decor.h} ô
        </p>
      </div>
      <button type="button" disabled={busy} onClick={() => onMove(decor)} className="rounded-lg bg-grape-500/70 px-3 py-1.5 text-xs font-extrabold disabled:opacity-50">
        Dời
      </button>
      <button type="button" disabled={busy} onClick={() => onRemove(decor)} className="rounded-lg bg-white/20 px-3 py-1.5 text-xs font-extrabold disabled:opacity-50">
        Cất vào kho
      </button>
      <button type="button" onClick={onClose} aria-label="Đóng" className="rounded-full bg-white/15 px-2 py-1 text-xs font-black">
        ✕
      </button>
    </div>
  );
}

function Pill({ icon, children, className = '', title }) {
  return (
    <div title={title} className={`pointer-events-auto flex items-center gap-1.5 rounded-full border-2 border-white/25 bg-black/60 px-3 py-1 text-sm font-extrabold ${className}`}>
      <span>{icon}</span>
      {children}
    </div>
  );
}

function SideButton({ to, icon, label }) {
  return (
    <Link
      to={to}
      className="pointer-events-auto flex w-16 flex-col items-center gap-0.5 rounded-xl border-2 border-white/25 bg-black/60 py-2 text-[10px] font-extrabold uppercase transition active:translate-y-0.5"
    >
      <span className="text-2xl leading-none">{icon}</span>
      {label}
    </Link>
  );
}

const sameSlot = (a, b) => a.zone === b.zone && a.x === b.x && a.y === b.y;
const slotKey = (zone, x, y) => `${zone}:${x}-${y}`;

// Tình trạng cây theo độ ẩm: chết > héo > khát > còn ẩm > khỏe
function plantStatus(plant) {
  if (plant.dead) return { emoji: '🪦', cls: 'text-white/70', text: `🪦 Đã chết · ${plant.idleDays} ngày không được tưới, không cứu được nữa` };
  if (plant.withered) return { emoji: '🥀', cls: 'text-berry-500', text: `🥀 Đang héo · ${plant.idleDays} ngày chưa tưới, ${plant.daysToDeath} ngày nữa sẽ chết nếu không tưới` };
  if (plant.thirsty) return { emoji: '🥵', cls: 'text-flame-500', text: `🥵 Khát nước · ${plant.idleDays} ngày chưa tưới` };
  if (plant.moist) return { emoji: '💦', cls: 'text-sky-500', text: '💦 Đất còn ẩm, mai tưới tiếp' };
  return { emoji: '🌿', cls: 'text-grass-500', text: '🌿 Khỏe mạnh, tưới được rồi' };
}

// Thẻ thông tin cây đang chọn: giai đoạn và tiến độ lên giai đoạn kế, độ ẩm/héo; nút tưới (tốn nước),
// thu hoạch (cây ra hoa), nhổ cây
// Một dòng trong bảng chi tiết của thẻ cây
function InfoRow({ icon, label, children, cls = 'text-white/85' }) {
  return (
    <li className="flex gap-2">
      <span className="w-4 shrink-0 text-center">{icon}</span>
      <span className="min-w-0">
        <span className="text-white/50">{label}: </span>
        <span className={cls}>{children}</span>
      </span>
    </li>
  );
}

function PlantCard({ plant, water, busy, onWater, onHarvest, onRemove, onMove, onClose }) {
  const [info, setInfo] = useState(false); // bảng mô tả chi tiết (mở bằng nút chấm than)
  const status = plantStatus(plant);
  const canHarvest = plant.stage === 'bloom' && !plant.withered;
  const noWater = water < WATER.perPlant;
  const dryIn = plant.moist ? Math.max(1, hoursUntilDry(plant.lastWateredAt)) : 0; // giờ còn lại tới khi tưới được
  const goal = plant.nextStage ? plant.watered + plant.toNext : plant.watered;
  const percent = plant.dead ? 0 : plant.nextStage ? (plant.watered / goal) * 100 : 100;
  return (
    <div className="pointer-events-auto mx-auto mb-2 flex max-w-md items-center gap-3 rounded-2xl border-2 border-white/25 bg-black/70 p-3">
      <ItemIcon modelKey={plant.kind} category="seed" className="h-11 w-11" emojiClass="text-3xl" />
      <div className="min-w-0 flex-1 text-xs font-bold">
        <div className="flex items-center gap-1.5">
          <p className="min-w-0 truncate text-sm font-extrabold">{plant.name.replace(/^Hạt\s+/i, 'Cây ')}</p>
          <span className="shrink-0 rounded-full bg-white/15 px-1.5 py-0.5 text-[10px] uppercase">{plant.dead ? 'Đã chết' : PLANT_STAGE_LABELS[plant.stage]}</span>
          <span className="shrink-0 text-sm leading-none" title={status.text}>
            {status.emoji}
          </span>
          <button
            type="button"
            onClick={() => setInfo((v) => !v)}
            aria-expanded={info}
            aria-label="Xem mô tả chi tiết"
            title="Xem mô tả chi tiết"
            className={`relative ml-auto grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 border-white text-[13px] font-black text-ink-900 shadow-[0_0_10px_rgba(255,200,0,0.8)] transition hover:scale-110 ${
              info ? 'bg-white' : 'bg-gold-500'
            }`}
          >
            {/* vòng sáng nhấp nháy khi chưa mở để người dùng chú ý */}
            {!info && <span className="absolute inset-0 animate-ping rounded-full bg-gold-500/60" aria-hidden />}
            <span className="relative">!</span>
          </button>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/20">
          <div className="h-full bg-grass-500" style={{ width: `${percent}%` }} />
        </div>
        {info && (
          <ul className="mt-1.5 space-y-1 rounded-xl bg-white/10 p-2 text-[11px] font-bold">
            <InfoRow icon="🌱" label="Tiến độ">
              {plant.dead
                ? 'Không còn lớn được, hãy dọn đi để trồng cây mới'
                : plant.nextStage
                ? `Tưới thêm ${plant.toNext} lần → ${PLANT_STAGE_LABELS[plant.nextStage]}`
                : `Đã ra hoa${plant.harvests ? ` · đã thu hoạch ${plant.harvests} lần` : ', thu hoạch được rồi'}`}
            </InfoRow>
            <InfoRow icon={status.emoji} label="Tình trạng" cls={status.cls}>
              {status.text.replace(/^\S+\s/, '')}
              {plant.moist && ` (tưới tiếp được sau khoảng ${dryIn} giờ)`}
            </InfoRow>
          </ul>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        {canHarvest && (
          <button type="button" disabled={busy} onClick={() => onHarvest(plant)} className="rounded-lg bg-gold-500 px-2 py-1 text-[11px] font-extrabold text-ink-900">
            Thu hoạch 🧺
          </button>
        )}
        {!plant.dead && <button
          type="button"
          disabled={busy || plant.moist || noWater}
          title={
            plant.moist
              ? `Cây vừa được tưới, đất còn ẩm. Khoảng ${dryIn} giờ nữa mới tưới tiếp được (tưới lúc còn ẩm không giúp cây lớn thêm)`
              : noWater
                ? 'Bình hết nước, học thêm một phiên'
                : `Tốn ${WATER.perPlant} giọt nước`
          }
          onClick={() => onWater(plant)}
          className={`rounded-lg px-2 py-1 text-[11px] font-extrabold ${plant.moist ? 'cursor-not-allowed bg-sky-500/25 text-sky-200' : 'bg-sky-500 disabled:opacity-40'}`}
        >
          {plant.moist ? `💦 Còn ẩm · ${dryIn}g` : noWater ? 'Hết nước 💧' : `Tưới −${WATER.perPlant}💧`}
        </button>}
        {!plant.dead && <button type="button" disabled={busy} onClick={() => onMove(plant)} title="Dời cây sang luống trống khác" className="rounded-lg bg-grape-500 px-2 py-1 text-[11px] font-extrabold">
          Di chuyển
        </button>}
        <button
          type="button"
          disabled={busy}
          onClick={() => (plant.dead || window.confirm('Nhổ cây này? Hạt giống không được hoàn lại.')) && onRemove(plant)}
          className="rounded-lg bg-berry-500 px-2 py-1 text-[11px] font-extrabold"
        >
          {plant.dead ? 'Dọn cây chết' : 'Nhổ cây'}
        </button>
        <button type="button" onClick={onClose} className="rounded-lg bg-white/20 px-2 py-1 text-[11px] font-extrabold">
          Đóng
        </button>
      </div>
    </div>
  );
}

export default function GardenPage() {
  const s = useStats();
  const { refreshUser, setUser } = useAuth();
  const [garden, setGarden] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [previewTheme, setPreviewTheme] = useState(null); // phong cảnh chưa mua đang xem thử (không lưu)
  const [command, setCommand] = useState(null); // lệnh đổi góc nhìn gửi vào cảnh 3D
  const [dragMode, setDragMode] = useState('pan'); // kéo chuột trái: dời hoặc xoay
  const [autoRotate, setAutoRotate] = useState(false);
  const send = (cmd) => setCommand({ ...cmd }); // object mới mỗi lần để lệnh lặp lại vẫn có tác dụng
  const [previewLevel, setPreviewLevel] = useState(null); // null = cấp thật; khác null = đang xem trước vùng mở khóa của cấp khác
  const [highlight, setHighlight] = useState(null);
  const [bagOpen, setBagOpen] = useState(false);
  const [selected, setSelected] = useState(null); // ô trống đang chọn, mở khay hạt để gieo
  const [inspectId, setInspectId] = useState(null); // id cây đang xem thông tin (lấy dữ liệu mới nhất từ garden)
  const [brush, setBrush] = useState(null); // hạt đang dùng để gieo hàng loạt (kéo qua nhiều ô), null = tắt
  const [stroke, setStroke] = useState([]); // các ô đã kéo qua trong lần gieo hàng loạt
  const [movingId, setMovingId] = useState(null); // id cây đang dời chỗ
  const [decorOpen, setDecorOpen] = useState(false); // khay Trang trí
  const [marketOpen, setMarketOpen] = useState(false); // khay Chợ nông sản
  const [market, setMarket] = useState(null); // nông sản trong kho kèm giá bán (nạp khi mở chợ)
  const [placing, setPlacing] = useState(null); // công trình đang chọn chỗ: { itemId, modelKey, name, moveId? } (moveId: đang dời công trình đã đặt)
  const [inspectDecorId, setInspectDecorId] = useState(null); // công trình đang xem thẻ
  const painting = useRef(false);
  const strokeRef = useRef([]); // bản sao của stroke để gửi khi thả tay (không gọi API trong hàm cập nhật state)
  const pointerStart = useRef(null);
  const pickRef = useRef(null);

  useEffect(() => {
    gardenApi.getGarden().then(setGarden).catch((err) => setError(errorMessage(err)));
  }, []);

  useEffect(() => {
    if (!brush && !movingId && !placing) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      setBrush(null);
      setStroke([]);
      setMovingId(null);
      setPlacing(null);
      setHighlight(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [brush, movingId, placing]);

  useEffect(() => {
    if (!notice) return undefined;
    const id = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(id);
  }, [notice]);

  const realLevel = garden?.level ?? s.level;
  const level = previewLevel ?? realLevel;
  const previewing = level !== realLevel;
  const size = sizeForLevel(level);
  const next = nextExpansion(level);
  const plants = garden?.plants ?? [];
  const seeds = garden?.seeds ?? [];
  const decors = garden?.decors ?? [];
  const decorItems = garden?.decorItems ?? [];
  const theme = previewTheme ?? garden?.theme ?? 'spring';
  // Ô -> công trình đang chiếm ô đó (công trình 2 x 2 chiếm 4 ô)
  const decorByCell = useMemo(() => {
    const map = new Map();
    decors.forEach((d) => decorCells(d.modelKey, d.x, d.y).forEach(([x, y]) => map.set(slotKey(d.zone, x, y), d)));
    return map;
  }, [decors]);
  const decorAt = (slot) => decorByCell.get(slotKey(slot.zone, slot.x, slot.y)) ?? null;

  // Mọi ô trồng được ở cấp đang xem: khu chính (bỏ ô sát công trình) và các khu mở rộng đã mở
  const usable = useMemo(() => {
    const keys = new Set(getUsableSlots(size).map(([x, y]) => slotKey(MAIN_ZONE, x, y)));
    ZONES.filter((z) => isZoneUnlocked(z, level)).forEach((z) => getZoneSlots(z).forEach(([x, y]) => keys.add(slotKey(z.id, x, y))));
    return keys;
  }, [size, level]);

  const plantAt = (slot) => plants.find((p) => sameSlot(p, slot));

  // Ô dưới con trỏ và có trồng được không: phải là ô đã mở khóa ở cấp thật và còn trống
  const slotAt = (e) => {
    const slot = pickRef.current?.(e.clientX, e.clientY);
    if (!slot) return null;
    const ok = !previewing && usable.has(slotKey(slot.zone, slot.x, slot.y)) && !plantAt(slot) && !decorAt(slot);
    return { ...slot, ok };
  };
  // Vùng ô công trình đang đặt sẽ chiếm (ô dưới con trỏ là góc trên trái): mọi ô phải mở khóa, không có cây
  // và không có công trình khác (công trình đang dời được đè lên chỗ cũ của chính nó)
  const decorSlotAt = (e) => {
    const slot = pickRef.current?.(e.clientX, e.clientY);
    if (!slot || !placing) return null;
    const [w, h] = footprintOf(placing.modelKey);
    const ok =
      !previewing &&
      decorCells(placing.modelKey, slot.x, slot.y).every(([x, y]) => {
        const cell = { zone: slot.zone, x, y };
        const other = decorAt(cell);
        return usable.has(slotKey(slot.zone, x, y)) && !plantAt(cell) && (!other || other.id === placing.moveId);
      });
    return { ...slot, w, h, ok };
  };
  const placeAt = async (slot) => {
    if (!placing) return;
    if (!slot?.ok) {
      setNotice(slot && previewing ? 'Đang xem trước cấp khác, không đặt được' : 'Không đủ chỗ: cần các ô cỏ trống đã mở khóa');
      return;
    }
    setBusy(true);
    try {
      const where = { zone: slot.zone, x: slot.x, y: slot.y };
      if (placing.moveId) {
        setGarden(await gardenApi.moveDecor(placing.moveId, where));
        setNotice(`Đã dời ${placing.name.toLowerCase()} sang chỗ mới`);
      } else {
        const res = await gardenApi.placeDecor({ itemId: placing.itemId, ...where });
        setGarden(res.garden);
        setNotice(`🏡 Đã đặt ${res.name.toLowerCase()} vào khu vườn`);
      }
      setPlacing(null);
      setHighlight(null);
    } catch (err) {
      setNotice(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const removeDecor = async (decor) => {
    setBusy(true);
    try {
      const res = await gardenApi.removeDecor(decor.id);
      setGarden(res.garden);
      setInspectDecorId(null);
      setNotice(`Đã cất ${res.name.toLowerCase()} vào kho`);
    } catch (err) {
      setNotice(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const applyTheme = async (key) => {
    setPreviewTheme(null);
    if (key === garden?.theme) return;
    setBusy(true);
    try {
      setGarden(await gardenApi.setTheme(key));
      setNotice(`Đã đổi phong cảnh ${THEMES[key]?.label ?? key}`);
    } catch (err) {
      setNotice(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  // Mua phong cảnh / công trình ngay trong khay Trang trí (không bán ở Cửa hàng)
  const buyInTray = async (itemId, after) => {
    setBusy(true);
    try {
      const res = await buyItem(itemId, 1);
      setUser(res.user);
      await after();
    } catch (err) {
      setNotice(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const buyTheme = (t) =>
    buyInTray(t.itemId, async () => {
      setPreviewTheme(null);
      setGarden(await gardenApi.setTheme(t.key));
      setNotice(`🎉 Đã mua phong cảnh ${THEMES[t.key]?.label ?? t.key} (−${t.price} xu)`);
    });
  const buyDecor = (it) =>
    buyInTray(it.id, async () => {
      setGarden(await gardenApi.getGarden());
      setNotice(`🎉 Đã mua ${it.name.toLowerCase()} (−${it.price} xu): bấm vào nó trong kho để đặt`);
    });
  const startPlacing = (p) => {
    setPlacing(p);
    setDecorOpen(false);
    setBagOpen(false);
    setBrush(null);
    setStroke([]);
    setMovingId(null);
    setSelected(null);
    setInspectId(null);
    setInspectDecorId(null);
    setHighlight(null);
  };
  // Gieo hàng loạt: số ô tối đa = số hạt đang có
  const brushSeed = brush ? seeds.find((sd) => sd.id === brush) ?? null : null;
  const brushCap = brushSeed ? brushSeed.quantity : 0;
  const addToStroke = (e) => {
    const slot = slotAt(e);
    if (!slot?.ok) return;
    const cur = strokeRef.current;
    if (cur.length >= brushCap || cur.some((c) => sameSlot(c, slot))) return;
    strokeRef.current = [...cur, { zone: slot.zone, x: slot.x, y: slot.y }];
    setStroke(strokeRef.current);
  };
  const plantStroke = async (slots) => {
    if (!slots.length || !brushSeed) return;
    setBusy(true);
    try {
      const res = await gardenApi.plantMany({ itemId: brushSeed.id, slots });
      setGarden(res.garden);
      const left = brushSeed.quantity - res.planted;
      setNotice(
        `🌱 Đã gieo ${res.planted} ${brushSeed.name.toLowerCase()}` +
          (res.skipped ? ` · bỏ qua ${res.skipped} ô` : '') +
          (left > 0 ? ` · còn ${left} hạt, kéo tiếp để gieo` : ' · đã hết hạt'),
      );
      if (left <= 0) setBrush(null);
    } catch (err) {
      setNotice(errorMessage(err));
    } finally {
      strokeRef.current = [];
      setStroke([]);
      setBusy(false);
    }
  };
  const moving = movingId ? plants.find((p) => p.id === movingId) ?? null : null;
  const moveTo = async (slot) => {
    if (!moving) return;
    if (!slot?.ok) {
      setNotice(slot && previewing ? 'Đang xem trước cấp khác, không dời được' : 'Hãy chọn một ô trống đã mở khóa');
      return;
    }
    setBusy(true);
    try {
      setGarden(await gardenApi.movePlant(moving.id, { zone: slot.zone, x: slot.x, y: slot.y }));
      setNotice(`Đã dời ${moving.name.replace(/^Hạt\s+/i, 'cây ').toLowerCase()} sang chỗ mới`);
      setMovingId(null);
      setHighlight(null);
    } catch (err) {
      setNotice(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  // Bấm (không kéo) vào ô trống thì mở khay hạt giống, bấm vào cây thì xem thông tin cây.
  // Đang gieo hàng loạt: nhấn rồi kéo qua các ô, thả tay để gieo. Đang dời cây: bấm (hoặc kéo tới rồi thả) ở ô đích.
  const onPointerDown = (e) => {
    const onCanvas = e.target.tagName === 'CANVAS';
    pointerStart.current = onCanvas ? [e.clientX, e.clientY] : null;
    if (!onCanvas || busy) return;
    if (brush) {
      painting.current = true;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      strokeRef.current = [];
      setStroke([]);
      addToStroke(e);
    } else if (movingId) {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      setHighlight(slotAt(e));
    } else if (placing) {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      setHighlight(decorSlotAt(e));
    }
  };
  const onPointerMove = (e) => {
    if (brush && painting.current) addToStroke(e);
    else if (movingId) setHighlight(slotAt(e));
    else if (placing) setHighlight(decorSlotAt(e));
  };
  const onPointerUp = (e) => {
    if (brush) {
      if (painting.current) {
        painting.current = false;
        plantStroke(strokeRef.current);
      }
      pointerStart.current = null;
      return;
    }
    if (movingId) {
      pointerStart.current = null;
      if (e.target.tagName === 'CANVAS' || e.currentTarget.hasPointerCapture?.(e.pointerId)) moveTo(slotAt(e));
      return;
    }
    if (placing) {
      pointerStart.current = null;
      if (e.target.tagName === 'CANVAS' || e.currentTarget.hasPointerCapture?.(e.pointerId)) placeAt(decorSlotAt(e));
      return;
    }
    const start = pointerStart.current;
    pointerStart.current = null;
    if (!start || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 5) return;
    const slot = slotAt(e);
    const plant = slot && plantAt(slot);
    const decor = slot && !plant ? decorAt(slot) : null;
    setInspectId(plant?.id ?? null);
    setInspectDecorId(decor?.id ?? null);
    if (decor) {
      setSelected(null);
      setBagOpen(false);
      setDecorOpen(false);
    } else if (plant) {
      setSelected(null);
      setBagOpen(false);
    } else if (slot?.ok) {
      setSelected(slot);
      setBagOpen(false);
    } else {
      setSelected(null);
      if (slot && previewing) setNotice('Đang xem trước cấp khác. Bấm "Cấp của tôi" để trồng cây.');
    }
  };
  const onDragOver = (e) => {
    if (!e.dataTransfer.types.includes('text/seed')) return;
    e.preventDefault(); // bắt buộc để vùng này nhận thả
    const slot = slotAt(e);
    e.dataTransfer.dropEffect = slot?.ok ? 'copy' : 'none';
    setHighlight(slot);
  };
  const onDrop = async (e) => {
    e.preventDefault();
    const itemId = Number(e.dataTransfer.getData('text/seed'));
    const slot = slotAt(e);
    setHighlight(null);
    if (!itemId || !slot?.ok || busy) return;
    setBusy(true);
    try {
      const res = await gardenApi.plantSeed({ itemId, zone: slot.zone, x: slot.x, y: slot.y });
      setGarden(res.garden);
      setSelected(null);
      setNotice(`Đã gieo ${res.plant.name.toLowerCase()}, ô cỏ đã xới thành luống. Tưới nước để hạt nảy mầm nhé!`);
    } catch (err) {
      setNotice(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const removePlant = async (plant) => {
    setBusy(true);
    try {
      setGarden(await gardenApi.removePlant(plant.id));
      setInspectId(null);
      setNotice('Đã dọn cây, luống đất trở lại thành ô cỏ');
    } catch (err) {
      setNotice(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  // Tưới một cây, hoặc mọi cây cần nước khi plant = null (tốn nước trong bình)
  const water = async (plant = null) => {
    setBusy(true);
    try {
      const { result, garden: g } = await gardenApi.waterPlants(plant?.id ?? null);
      setGarden(g);
      if (result.watered === 0) setNotice('Mọi cây còn ẩm, chưa cần tưới 💦');
      else {
        const parts = [`Đã tưới ${result.watered} cây (−${result.watered * WATER.perPlant}💧)`];
        if (result.revived) parts.push(`${result.revived} cây hồi lại`);
        if (result.grown) parts.push(`${result.grown} cây lớn thêm`);
        if (result.lacking) parts.push(`còn ${result.lacking} cây chưa đủ nước`);
        setNotice(parts.join(' · '));
      }
    } catch (err) {
      setNotice(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const harvest = async (plant) => {
    setBusy(true);
    try {
      const res = await gardenApi.harvestPlant(plant.id);
      setGarden(res.garden);
      await refreshUser();
      const crop = res.crop ? `+${res.crop.quantity} ${res.crop.name}` : 'Đã thu hoạch';
      const pot = res.decor ? ` · +1 ${res.decor.name} 🪴` : '';
      setNotice(`🌸 ${crop}${pot}. Mang ra Chợ để bán nhé!`);
      if (marketOpen) reloadMarket();
    } catch (err) {
      setNotice(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const harvestEverything = async () => {
    setBusy(true);
    try {
      const res = await gardenApi.harvestAll();
      setGarden(res.garden);
      setInspectId(null);
      await refreshUser();
      const crops = (res.crops ?? []).map((c) => `${c.quantity} ${c.name.toLowerCase()}`).join(', ');
      const pots = res.decors ? ` · +${res.decors} chậu hoa 🪴` : '';
      setNotice(`🧺 Thu hoạch ${res.count} cây: ${crops || 'xong'}${pots}. Mở Chợ để bán nhé!`);
      if (marketOpen) reloadMarket();
    } catch (err) {
      setNotice(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  // Chợ nông sản: nạp khi mở và sau mỗi lần thu hoạch lúc chợ đang mở (kho nông sản đổi), bán xong cập nhật xu ngay
  const reloadMarket = () => marketApi.getMarket().then(setMarket).catch((err) => setNotice(errorMessage(err)));
  const openMarket = () => {
    setMarketOpen((o) => !o);
    setBagOpen(false);
    setDecorOpen(false);
    setPreviewTheme(null);
    setSelected(null);
    setInspectId(null);
    setInspectDecorId(null);
    setPlacing(null);
    reloadMarket();
  };
  const marketAction = async (action) => {
    setBusy(true);
    try {
      const res = await action();
      if (res.market) setMarket(res.market);
      if (res.user) setUser(res.user);
      return res;
    } catch (err) {
      setNotice(errorMessage(err));
      return null;
    } finally {
      setBusy(false);
    }
  };
  const sellProduce = async (item, quantity) => {
    const res = await marketAction(() => marketApi.sellProduce(item.id, quantity));
    if (!res) return;
    setNotice(`🏷️ Đã bán ${quantity} ${item.name.toLowerCase()}, +${res.coins}🪙`);
  };
  const inspect = plants.find((p) => p.id === inspectId) ?? null;
  const inspectDecor = decors.find((d) => d.id === inspectDecorId) ?? null;
  const tryingTheme = previewTheme ? garden?.themes?.find((t) => t.key === previewTheme) ?? null : null;
  // Đang chọn chỗ đặt công trình: hiện bóng mờ mô hình ở vùng hợp lệ dưới con trỏ (công trình đang dời thì ẩn ở chỗ cũ)
  const shownDecors = useMemo(() => {
    const list = placing?.moveId && highlight?.ok ? decors.filter((d) => d.id !== placing.moveId) : decors;
    if (!placing || !highlight?.ok) return list;
    return [...list, { id: 'ghost', modelKey: placing.modelKey, zone: highlight.zone, x: highlight.x, y: highlight.y }];
  }, [decors, placing, highlight]);
  // Đang chọn ô / kéo hạt: hiện lưới mờ các ô trống trồng được
  const gridSlots = useMemo(() => {
    if (!selected && !highlight && !brush && !movingId && !placing) return null;
    const taken = new Set(plants.map((p) => slotKey(p.zone ?? MAIN_ZONE, p.x, p.y)));
    return [...usable]
      .filter((k) => !taken.has(k) && (!decorByCell.has(k) || decorByCell.get(k).id === placing?.moveId))
      .map((k) => {
        const [zone, xy] = k.split(':');
        const [x, y] = xy.split('-').map(Number);
        return { zone, x, y };
      });
  }, [selected, highlight, brush, movingId, placing, plants, usable, decorByCell]);
  const waterAmount = garden?.water?.amount ?? 0;
  const waterCap = garden?.water?.capacity ?? 30;
  const needWater = plants.filter((p) => !p.moist && !p.dead).length;
  const thirsty = plants.filter((p) => p.thirsty).length;
  const ready = plants.filter((p) => p.stage === 'bloom' && !p.withered).length;
  const levelPercent = ((s.xp - s.levelStartXp) / (s.nextLevelXp - s.levelStartXp)) * 100;
  // Cấp kế tiếp mở thêm gì trong vườn: vùng ô lớn hơn (EXPANSION) hoặc khu mở rộng (ZONES)
  const nextUnlocks = [
    ...(nextExpansion(realLevel) ? [{ level: nextExpansion(realLevel).level, text: `mở rộng vườn thành ${nextExpansion(realLevel).cols}×${nextExpansion(realLevel).rows} ô` }] : []),
    ...ZONES.filter((z) => z.level > realLevel).map((z) => ({ level: z.level, text: `mở khu ${z.label}` })),
  ].sort((a, b) => a.level - b.level);
  const gardenLevelLines = [
    'Kiếm XP: 1 XP mỗi phút học, +10 khi xong nhiệm vụ, +50 khi xong mục tiêu (cần có học phiên Pomodoro).',
    nextUnlocks.length ? `🔓 Cấp ${nextUnlocks[0].level}: ${nextUnlocks[0].text}` : '🔓 Khu vườn đã mở hết',
    'Lên cấp được thưởng thêm xu.',
  ];
  const total = usable.size;
  const planted = plants.filter((p) => usable.has(slotKey(p.zone, p.x, p.y))).length;
  const withered = plants.filter((p) => p.withered && !p.dead).length;
  const dead = plants.filter((p) => p.dead).length;
  const seedCount = seeds.reduce((sum, sd) => sum + sd.quantity, 0);

  if (error) return <p className="card mt-6 p-4 font-bold text-berry-500">{error}</p>;

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-black">Khu vườn của bạn</h1>

      {/* Tràn ngang màn hình, từ màn hình vừa trở lên chừa mỗi bên 5cm; điện thoại thì tràn hết vì không đủ chỗ */}
      <section
        onDragOver={onDragOver}
        onDragLeave={() => setHighlight(null)}
        onDrop={onDrop}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        className="relative left-1/2 h-[75vh] min-h-[460px] w-screen -translate-x-1/2 overflow-hidden border-y-2 border-ink-700 md:w-[calc(100vw-4rem)] md:rounded-2xl md:border-2">
        <GardenScene plants={plants} theme={theme} level={level} command={command} dragMode={dragMode} autoRotate={autoRotate} pickRef={pickRef} highlight={highlight ?? (selected && { ...selected, ok: true })} gridSlots={gridSlots} marks={brush ? stroke : null} decors={shownDecors} controlsEnabled={!brush && !movingId && !placing} />

        {/* Lớp giao diện phủ lên cảnh, bố cục theo ảnh tham khảo */}
        <div className="pointer-events-none absolute inset-0 text-white">
          <div className="flex flex-wrap items-center gap-2 p-3">
            {/* Bấm để xem XP đã đạt / XP cần để lên cấp và khu vườn mở thêm gì ở cấp kế tiếp */}
            <LevelPopover
              title={`Cấp ${realLevel} → ${realLevel + 1}`}
              current={s.xp - s.levelStartXp}
              target={s.nextLevelXp - s.levelStartXp}
              unit="XP"
              maxed={!s.hasNextLevel}
              lines={gardenLevelLines}
            >
              <div className="flex items-center gap-2 rounded-full border-2 border-white/25 bg-black/60 py-1 pl-1 pr-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gold-500 text-sm font-black text-ink-900">
                  {realLevel}
                </span>
                <div className="w-28">
                  <p className="flex justify-between text-[10px] font-extrabold uppercase leading-none">
                    <span>Cấp {realLevel}</span>
                    <span className="normal-case text-white/70">
                      {s.hasNextLevel ? `${s.xp - s.levelStartXp}/${s.nextLevelXp - s.levelStartXp}` : 'Tối đa'} ⓘ
                    </span>
                  </p>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/25">
                    <div className="h-full bg-grass-500" style={{ width: `${levelPercent}%` }} />
                  </div>
                </div>
              </div>
            </LevelPopover>
            <Pill icon="🪙" className="text-gold-500">{s.coins}</Pill>
            <Pill icon="⚡" className="text-sky-500">{s.xp}</Pill>
            <Pill icon="💧" className="text-sky-500" title="Bình nước tưới: học để có thêm nước, mỗi cây tưới tốn 1 giọt">
              {garden ? `${waterAmount}/${waterCap}` : '...'}
            </Pill>
            {/* Tình trạng vườn gọn trong một viên: đã trồng/tổng ô · đang héo (chú thích khi rê chuột).
                Đang xem trước cấp khác thì tính theo vùng mở của cấp đó */}
            <div className="pointer-events-auto flex items-center gap-2 rounded-full border-2 border-white/25 bg-black/60 px-3 py-1 text-sm font-extrabold">
              <span title={previewing ? `Đã trồng / tổng số ô (vùng mở ở cấp ${level})` : 'Đã trồng / tổng số ô'} className="text-grass-500">
                🌱 {garden ? `${planted}/${total}` : '...'}
              </span>
              <span className="text-white/30">·</span>
              <span title="Cây khát nước (2 ngày chưa tưới)" className="text-flame-500">
                🥵 {garden ? thirsty : '...'}
              </span>
              <span className="text-white/30">·</span>
              <span title="Cây đang héo, tưới để hồi lại kẻo cây chết" className="text-berry-500">
                🥀 {garden ? withered : '...'}
              </span>
              {dead > 0 && (
                <>
                  <span className="text-white/30">·</span>
                  <span title="Cây đã chết, bấm vào cây để dọn đi" className="text-white/70">
                    🪦 {dead}
                  </span>
                </>
              )}
              {ready > 0 && (
                <>
                  <span className="text-white/30">·</span>
                  <span title="Cây đã ra hoa, bấm vào cây để thu hoạch" className="text-gold-500">
                    🌸 {ready}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Luật chơi khu vườn: nút ? nổi bật ở góc dưới bên trái khung (vòng sáng nhấp nháy nhẹ để dễ thấy) */}
          <div className="pointer-events-auto absolute bottom-3 left-3 z-[3]">
            <span className="pointer-events-none absolute inset-0 animate-ping rounded-full bg-grass-500/40 [animation-duration:2.4s]" aria-hidden="true" />
            <RulesButton
              title="Luật chơi khu vườn"
              sections={GARDEN_RULES}
              className="relative flex h-12 w-12 items-center justify-center rounded-full border-[3px] border-white bg-gradient-to-br from-grass-500 to-sky-500 text-2xl font-black text-white shadow-[0_4px_14px_rgba(88,204,2,0.5)] transition hover:scale-110 active:translate-y-0.5"
            />
          </div>

          <div className="absolute left-3 top-16 space-y-2">
            <SideButton to="/study" icon="📋" label="Mục tiêu" />
            <SideButton to="/pet" icon="🐣" label="Thú cưng" />
          </div>

          {/* Xem trước vùng mở khóa của cấp khác; chỉ trồng được khi đang ở cấp thật */}
          <div className="pointer-events-auto absolute right-3 top-14 flex items-center gap-1.5 rounded-full border-2 border-white/25 bg-black/60 px-2 py-1 text-xs font-extrabold">
            <span className="px-1 uppercase text-white/70">Xem trước cấp</span>
            <button type="button" aria-label="Giảm cấp" onClick={() => setPreviewLevel(Math.max(1, level - 1))} className="h-6 w-6 rounded-full bg-white/15">
              −
            </button>
            <span className={`w-5 text-center ${previewing ? 'text-gold-500' : ''}`}>{level}</span>
            <button type="button" aria-label="Tăng cấp" onClick={() => setPreviewLevel(Math.min(20, level + 1))} className="h-6 w-6 rounded-full bg-white/15">
              +
            </button>
            {previewing && (
              <button type="button" onClick={() => setPreviewLevel(null)} className="rounded-full bg-sky-500/40 px-2 py-0.5">
                Cấp của tôi
              </button>
            )}
          </div>

          {/* Túi đồ: bảng bên phải cảnh (điện thoại: nửa dưới), che chỗ bảng góc nhìn nên ẩn bảng đó khi mở */}
          {decorOpen && garden && (
            <div className="absolute inset-x-3 bottom-24 top-[35%] z-[2] sm:inset-x-auto sm:right-3 sm:top-28 sm:w-80">
              <DecorTray
                themes={garden.themes ?? []}
                theme={garden.theme}
                previewTheme={previewTheme}
                items={decorItems}
                shop={garden.decorShop ?? []}
                placed={decors.length}
                coins={s.coins}
                busy={busy}
                onBuyTheme={buyTheme}
                onBuy={buyDecor}
                onTheme={applyTheme}
                onPreviewTheme={setPreviewTheme}
                onPlace={(it) => startPlacing({ itemId: it.id, modelKey: it.modelKey, name: it.name })}
                onClose={() => {
                  setDecorOpen(false);
                  setPreviewTheme(null);
                }}
              />
            </div>
          )}

          {marketOpen && (
            <div className="absolute inset-x-3 bottom-24 top-[30%] z-[2] sm:inset-x-auto sm:right-3 sm:top-28 sm:w-80">
              <MarketTray market={market} busy={busy} onSell={sellProduce} onClose={() => setMarketOpen(false)} />
            </div>
          )}

          {bagOpen && (
            <div className="absolute inset-x-3 bottom-24 top-[35%] z-[2] sm:inset-x-auto sm:right-3 sm:top-28 sm:w-80">
              <SeedBag
                seeds={seeds}
                total={seedCount}
                onClose={() => setBagOpen(false)}
                onBrush={(id) => {
                  setBrush(id);
                  setStroke([]);
                  setSelected(null);
                  setMovingId(null);
                  setBagOpen(false);
                }}
              />
            </div>
          )}

          {/* Điều khiển góc nhìn: xoay, nghiêng, zoom, tự quay, chế độ kéo (không có nút góc nhìn đặt sẵn) */}
          <div className={`pointer-events-auto absolute right-3 top-28 flex w-[8.5rem] flex-col gap-2 rounded-2xl border-2 border-white/25 bg-black/60 p-2 ${bagOpen || decorOpen || marketOpen ? 'hidden' : ''}`}>
            <p className="px-1 text-[10px] font-extrabold uppercase text-white/70">Góc nhìn</p>
            <div className="grid grid-cols-3 gap-1.5">
              <button type="button" aria-label="Xoay trái" title="Xoay trái" onClick={() => send({ type: 'rotate', delta: Math.PI / 4 })} className={VIEW_ICON}>
                ↺
              </button>
              <button type="button" aria-label="Xoay phải" title="Xoay phải" onClick={() => send({ type: 'rotate', delta: -Math.PI / 4 })} className={VIEW_ICON}>
                ↻
              </button>
              <button type="button" aria-label="Nhìn từ cao hơn" title="Nhìn từ cao hơn" onClick={() => send({ type: 'tilt', delta: -0.25 })} className={VIEW_ICON}>
                ⤒
              </button>
              <button type="button" aria-label="Nhìn ngang hơn" title="Nhìn ngang hơn" onClick={() => send({ type: 'tilt', delta: 0.25 })} className={VIEW_ICON}>
                ⤓
              </button>
              <button type="button" aria-label="Phóng to" title="Phóng to" onClick={() => send({ type: 'zoom', factor: 0.7 })} className={VIEW_ICON}>
                ＋
              </button>
              <button type="button" aria-label="Thu nhỏ" title="Thu nhỏ" onClick={() => send({ type: 'zoom', factor: 1.4 })} className={VIEW_ICON}>
                －
              </button>
            </div>
            {/* Hai nút bật/tắt ghi chữ cho dễ hiểu (biểu tượng 🔄 dễ nhầm thành "tải lại") */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                aria-pressed={autoRotate}
                title="Camera tự quay chậm quanh khu vườn"
                onClick={() => setAutoRotate((a) => !a)}
                className={`${VIEW_BTN} ${autoRotate ? 'border-sky-500 bg-sky-500/30' : ''}`}
              >
                Tự quay
              </button>
              <button
                type="button"
                title={dragMode === 'pan' ? 'Đang: kéo chuột để dời cảnh. Bấm để đổi sang kéo để xoay' : 'Đang: kéo chuột để xoay cảnh. Bấm để đổi sang kéo để dời'}
                onClick={() => setDragMode((m) => (m === 'pan' ? 'rotate' : 'pan'))}
                className={VIEW_BTN}
              >
                Kéo: {dragMode === 'pan' ? 'Dời' : 'Xoay'}
              </button>
            </div>
            <p className="px-1 text-[10px] font-bold leading-tight text-white/60">
              {dragMode === 'pan' ? 'Kéo: dời cảnh. Chuột phải: xoay.' : 'Kéo: xoay cảnh. Chuột phải: dời.'}
            </p>
          </div>

          {notice && (
            <div className="absolute inset-x-0 top-16 flex justify-center px-3">
              <p role="status" className="rounded-full border-2 border-white/25 bg-black/70 px-4 py-1.5 text-center text-sm font-extrabold">
                {notice}
              </p>
            </div>
          )}

          <div className="absolute inset-x-0 bottom-16 flex justify-center px-3">
            <p className="rounded-full border-2 border-white/25 bg-black/65 px-4 py-1.5 text-center text-xs font-bold">
              {previewing
                ? `👀 Đang xem trước cấp ${level}. Cây của bạn vẫn giữ nguyên, chỉ trồng được ở cấp thật (${realLevel}).`
                : next
                  ? `🔒 Phần đất ngoài hàng rào còn vật cản (đá, gốc cây, bụi gai...). Đạt cấp ${next.level} để mở rộng lên ${next.cols}×${next.rows} ô.`
                  : '🌿 Đã dọn sạch vật cản, toàn bộ khu vườn đã mở.'}
            </p>
          </div>

          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-3">
            {brushSeed && (
              <div className="pointer-events-auto mx-auto mb-2 flex max-w-lg items-center gap-3 rounded-2xl border-2 border-grass-500 bg-black/75 p-2.5">
                <ItemIcon modelKey={brushSeed.modelKey} category="seed" className="h-10 w-10" emojiClass="text-3xl" />
                <div className="min-w-0 flex-1 text-xs font-bold">
                  <p className="text-sm font-extrabold">
                    🖌️ Gieo hàng loạt: {brushSeed.name.replace(/^Hạt\s+/i, '')}
                    <span className="ml-1.5 text-gold-500">×{brushSeed.quantity}</span>
                  </p>
                  <p className="text-white/75">
                    Nhấn giữ và kéo qua các ô cỏ trống, thả tay để gieo
                    {stroke.length > 0 && (
                      <span className="ml-1 text-grass-500">
                        · đã chọn {stroke.length}/{brushCap === Infinity ? '∞' : brushCap}
                      </span>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setBrush(null);
                    setStroke([]);
                  }}
                  className="rounded-lg bg-white/20 px-3 py-1.5 text-xs font-extrabold"
                >
                  Xong
                </button>
              </div>
            )}
            {tryingTheme && (
              <div className="pointer-events-auto mx-auto mb-2 flex max-w-lg items-center gap-3 rounded-2xl border-2 border-gold-500 bg-black/75 p-2.5 text-xs font-bold">
                <p className="min-w-0 flex-1">
                  <span className="text-sm font-extrabold">👀 Xem thử phong cảnh {THEMES[tryingTheme.key]?.label}</span>
                  <span className="block text-white/75">Chưa sở hữu · {tryingTheme.price} xu ở cửa hàng</span>
                </p>
                <Link to="/shop" className="rounded-lg bg-gold-500 px-3 py-1.5 text-xs font-extrabold text-ink-900">
                  Mua
                </Link>
                <button type="button" onClick={() => setPreviewTheme(null)} className="rounded-lg bg-white/20 px-3 py-1.5 text-xs font-extrabold">
                  Thoát
                </button>
              </div>
            )}
            {placing && (
              <div className="pointer-events-auto mx-auto mb-2 flex max-w-lg items-center gap-3 rounded-2xl border-2 border-grape-500 bg-black/75 p-2.5">
                <ItemIcon modelKey={placing.modelKey} category="garden_decor" className="h-10 w-10" emojiClass="text-3xl" />
                <div className="min-w-0 flex-1 text-xs font-bold">
                  <p className="text-sm font-extrabold">
                    {placing.moveId ? '↔️ Dời' : '🏡 Đặt'} {placing.name.toLowerCase()}
                  </p>
                  <p className="text-white/75">
                    Rê chuột tới chỗ muốn đặt (vùng {footprintOf(placing.modelKey).join('×')} ô, xanh là đặt được) rồi bấm. Esc để hủy.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPlacing(null);
                    setHighlight(null);
                  }}
                  className="rounded-lg bg-white/20 px-3 py-1.5 text-xs font-extrabold"
                >
                  Hủy
                </button>
              </div>
            )}
            {inspectDecor && !placing && (
              <DecorCard
                decor={inspectDecor}
                busy={busy}
                onMove={(d) => startPlacing({ itemId: d.itemId, modelKey: d.modelKey, name: d.name, moveId: d.id })}
                onRemove={removeDecor}
                onClose={() => setInspectDecorId(null)}
              />
            )}
            {moving && (
              <div className="pointer-events-auto mx-auto mb-2 flex max-w-lg items-center gap-3 rounded-2xl border-2 border-grape-500 bg-black/75 p-2.5">
                <ItemIcon modelKey={moving.kind} category="seed" className="h-10 w-10" emojiClass="text-3xl" />
                <div className="min-w-0 flex-1 text-xs font-bold">
                  <p className="text-sm font-extrabold">↔️ Dời {moving.name.replace(/^Hạt\s+/i, 'cây ')}</p>
                  <p className="text-white/75">Bấm vào ô trống mới (hoặc kéo tới rồi thả). Cây giữ nguyên giai đoạn và độ ẩm.</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMovingId(null);
                    setHighlight(null);
                  }}
                  className="rounded-lg bg-white/20 px-3 py-1.5 text-xs font-extrabold"
                >
                  Hủy
                </button>
              </div>
            )}
            {inspect && (
              <PlantCard
                plant={inspect}
                water={waterAmount}
                busy={busy}
                onMove={(p) => {
                  setMovingId(p.id);
                  setInspectId(null);
                  setBrush(null);
                  setNotice('');
                }}
                onWater={water}
                onHarvest={harvest}
                onRemove={removePlant}
                onClose={() => setInspectId(null)}
              />
            )}
            {selected && !brush && (
              <div className="pointer-events-auto mb-2">
                <p className="mb-1.5 text-center text-[10px] font-extrabold uppercase text-white/80">
                  {seeds.length > 0 ? 'Kéo một hạt thả vào ô cỏ trống · hoặc bấm vào hạt để gieo hàng loạt nhiều ô' : 'Mỗi ô cần một hạt giống để trồng'}
                  <button type="button" onClick={() => setSelected(null)} className="ml-2 rounded-full bg-white/20 px-2" aria-label="Đóng khay hạt">
                    ✕
                  </button>
                </p>
                <div className="mx-auto flex max-w-full justify-center gap-2 overflow-x-auto pb-1">
                  {seeds.map((sd) => (
                    <div
                      key={sd.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/seed', String(sd.id));
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      onClick={() => {
                        // bấm (không kéo): bật gieo hàng loạt bằng hạt này, ô đang chọn được đánh dấu sẵn
                        setBrush(sd.id);
                        setStroke([]);
                        setSelected(null);
                        setMovingId(null);
                      }}
                      title={`Kéo ${sd.name} vào ô trống, hoặc bấm để gieo hàng loạt`}
                      className="relative flex w-16 shrink-0 cursor-grab flex-col items-center gap-0.5 rounded-xl border-2 border-white/25 bg-black/60 py-1.5 text-[10px] font-extrabold active:cursor-grabbing"
                    >
                      <ItemIcon modelKey={sd.modelKey} category="seed" className="h-8 w-8" />
                      <span className="w-full truncate px-1 text-center">{sd.name.replace(/^Hạt\s+/i, '')}</span>
                      <span className="absolute -right-1 -top-1 rounded-full bg-gold-500 px-1.5 text-[10px] text-ink-900">{sd.quantity}</span>
                    </div>
                  ))}
                  {seeds.length === 0 && (
                    <p className="py-3 text-xs font-bold">
                      🌱 Hết hạt giống.{' '}
                      <Link to="/shop" className="underline">
                        Mua ở cửa hàng
                      </Link>
                    </p>
                  )}
                </div>
              </div>
            )}
            <div className="flex justify-center gap-2">
              <button
                type="button"
                aria-pressed={bagOpen}
                title="Xem hạt giống đang có"
                onClick={() => {
                  setBagOpen((o) => !o);
                  setDecorOpen(false);
                  setMarketOpen(false);
                  setPreviewTheme(null);
                  setSelected(null);
                  setInspectId(null);
                  setInspectDecorId(null);
                }}
                className={`${TOOL_BTN} ${bagOpen ? 'border-sky-500 bg-sky-500/30' : 'border-white/25 bg-black/65'}`}
              >
                Túi đồ
              </button>
              {/* Phong cảnh và công trình trang trí (mua bằng xu ở cửa hàng) */}
              <button
                type="button"
                aria-pressed={decorOpen}
                title="Đổi phong cảnh, đặt nhà và công trình trang trí"
                onClick={() => {
                  setDecorOpen((o) => !o);
                  setBagOpen(false);
                  setMarketOpen(false);
                  setPreviewTheme(null);
                  setSelected(null);
                  setInspectId(null);
                  setPlacing(null);
                }}
                className={`${TOOL_BTN} ${decorOpen ? 'border-sky-500 bg-sky-500/30' : 'border-white/25 bg-black/65'}`}
              >
                Trang trí
              </button>
              {/* Thu hoạch mọi cây đang ra hoa (không héo) một lần */}
              <button
                type="button"
                disabled={busy || ready === 0 || previewing}
                title={ready ? `Thu hoạch ${ready} cây đang ra hoa` : 'Chưa có cây nào ra hoa'}
                onClick={harvestEverything}
                className={`${TOOL_BTN} relative border-white/25 bg-black/65 disabled:opacity-50`}
              >
                Thu hoạch
                {ready > 0 && <span className="absolute -right-1.5 -top-1.5 rounded-full bg-gold-500 px-1.5 text-[10px] text-ink-900">{ready}</span>}
              </button>
              {/* Chợ nông sản: bán nông sản thu hoạch lấy xu */}
              <button
                type="button"
                aria-pressed={marketOpen}
                title="Bán nông sản thu hoạch lấy xu"
                onClick={openMarket}
                className={`${TOOL_BTN} ${marketOpen ? 'border-sky-500 bg-sky-500/30' : 'border-white/25 bg-black/65'}`}
              >
                Chợ
              </button>
              {/* Tưới tất cả cây đang cần nước (tốn 1 giọt mỗi cây); bình cạn thì dẫn sang trang Mục tiêu để học lấy nước */}
              {waterAmount < WATER.perPlant && needWater > 0 ? (
                <Link to="/study" title="Bình hết nước: học một phiên để có nước tưới" className={`${TOOL_BTN} relative border-white/25 bg-black/65`}>
                  Lấy nước
                </Link>
              ) : (
                <button
                  type="button"
                  disabled={busy || needWater === 0}
                  title={needWater ? `Tưới ${needWater} cây đang cần nước (−${needWater * WATER.perPlant}💧)` : 'Mọi cây còn ẩm'}
                  onClick={() => water()}
                  className={`${TOOL_BTN} relative border-white/25 bg-black/65 disabled:opacity-50`}
                >
                  Tưới tất cả
                  {needWater > 0 && (
                    <span className="absolute -right-1.5 -top-1.5 rounded-full bg-sky-500 px-1.5 text-[10px] text-white">{needWater}</span>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
