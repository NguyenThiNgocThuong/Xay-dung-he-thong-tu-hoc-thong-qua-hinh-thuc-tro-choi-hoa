import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import PetScene, { YARD_THEMES } from '../three/PetScene.jsx';
import { LANDMARKS } from '../three/yardLandmarks.jsx';
import { STAGE_MIN_LEVEL, PET_MILESTONES, RARITY, SATIETY, SPECIES_FOOD, GROWN_LEVEL, foodFits, isYoung, isYoungFood, stageCanEat, HOURS_PER_LEVEL, STAGE_LABELS, WARDROBE_GROUPS, perkText, playsFor, speciesLook, wardrobeGroupOf } from '../data/petMilestones.js';
import ItemIcon from '../components/ItemIcon.jsx';
import { iconImage } from '../data/itemIcons.js';
import * as petApi from '../api/pet.api.js';
import { buyItem, getInventory } from '../api/shop.api.js';
import { errorMessage } from '../api/http.js';
import { useAuth } from '../context/AuthContext.jsx';
import RulesButton from '../components/RulesButton.jsx';
import { PET_RULES } from '../data/gameRules.js';
import LevelPopover from '../components/LevelPopover.jsx';
import { EAT_SECONDS } from '../three/Pet.jsx';
import { REACTIONS } from '../three/petReactions.js';
import { byCheerRank, listenCheers, takeCheers } from '../data/petCheer.js';

const MOODS = [
  { value: 'happy', label: 'Vui vẻ', icon: '😊' },
  { value: 'normal', label: 'Bình thường', icon: '🙂' },
  { value: 'hungry', label: 'Đói', icon: '😋' },
  { value: 'sad', label: 'Buồn', icon: '😢' },
];

// Thanh công cụ chăm sóc: Cho ăn mở khay thức ăn, Tủ đồ mở tủ phụ kiện bên phải; Chơi chỉ là hiệu ứng, không đổi dữ liệu;
// Bộ sưu tập: các bé mở khóa theo cấp, chọn bé mang theo; Trang trí: đặt chậu hoa (nhận khi thu hoạch ở Khu vườn) lên sân
const ACTIONS = [
  { id: 'food', label: 'Cho ăn' },
  { id: 'play', label: 'Chơi' },
  { id: 'accessory', label: 'Tủ đồ' },
  { id: 'species', label: 'Bộ sưu tập' },
  { id: 'decor', label: 'Trang trí' },
];
// Nút chỉ có chữ (không icon) cho gọn, đỡ che cảnh
const ACTION_BTN =
  'rounded-2xl border-2 border-white/80 px-3 py-2 text-center text-[11px] font-extrabold uppercase leading-tight whitespace-nowrap text-[#6b3a52] shadow backdrop-blur transition active:translate-y-0.5 sm:px-4';

// Lớp giao diện pastel đặt trên cảnh, bố cục theo ảnh tham khảo
const GLASS = 'rounded-full border-2 border-white/80 bg-white/75 text-[#6b3a52] shadow-sm backdrop-blur';

function Bar({ value, color, className = 'w-28' }) {
  return (
    <div className={`h-2.5 overflow-hidden rounded-full bg-[#f3d6e0] ${className}`}>
      <div className="h-full rounded-full" style={{ width: `${Math.min(100, value)}%`, background: color }} />
    </div>
  );
}

// Khớp pet.maxNameLength trong gamification.config.js
const MAX_NAME = 20;

// Bấm vào tên để đổi: Enter hoặc rời ô để lưu, Esc để hủy
function PetName({ name, onSave }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);

  const finish = (save) => {
    const next = draft.trim();
    if (save && next && next !== name) onSave(next);
    setEditing(false);
  };

  if (editing) {
    return (
      <input
        autoFocus
        value={draft}
        maxLength={MAX_NAME}
        aria-label="Tên thú cưng"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => finish(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') finish(true);
          if (e.key === 'Escape') finish(false);
        }}
        className="pointer-events-auto w-28 rounded-lg border-2 border-[#f6c6d6] bg-white px-1.5 text-sm font-black leading-tight text-[#6b3a52] outline-none"
      />
    );
  }
  return (
    <button
      type="button"
      onClick={() => {
        setDraft(name);
        setEditing(true);
      }}
      title="Đổi tên thú cưng"
      className="pointer-events-auto flex items-center gap-1 text-left text-sm font-black leading-tight"
    >
      {name}
      <span className="text-[11px] opacity-60">✏️</span>
    </button>
  );
}

// Mục tiêu của thú cưng: đạt cấp mốc thì nhận quà một lần
function MilestoneCard({ petLevel, percent, milestones, busy, onClaim, onClose }) {
  const nextMilestone = milestones.find((m) => m.level > petLevel);
  const look = (level) => PET_MILESTONES.find((m) => m.level === level) ?? { icon: null, label: `Quà cấp ${level}`, rarity: 'common' };
  return (
    <div className="pointer-events-auto max-h-full space-y-4 overflow-y-auto rounded-3xl border-2 border-white/80 bg-white/90 p-4 text-[#6b3a52] shadow-lg backdrop-blur">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wide text-[#a8607f]">Mục tiêu thú cưng</p>
          <p className="text-xl font-black">Cấp {petLevel}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Đóng" className="flex h-8 w-8 items-center justify-center rounded-full bg-[#ffd9e6] font-black">
          ✕
        </button>
      </div>
      <p className="-mt-2 text-xs font-bold text-[#a8607f]">
        {nextMilestone ? `Còn ${nextMilestone.level - petLevel} cấp tới quà kế tiếp` : 'Đã nhận hết mốc thưởng'}
      </p>
      <div className="h-3 overflow-hidden rounded-full bg-[#f3d6e0]">
        <div className="h-full rounded-full bg-gold-500" style={{ width: `${percent}%` }} />
      </div>
      <p className="-mt-2 text-[11px] font-bold text-[#a8607f]">Học thêm để thú cưng lên cấp: cứ {HOURS_PER_LEVEL} giờ học là 1 cấp.</p>

      <ul className="space-y-2.5">
        {milestones.map((ms) => {
          const m = { ...ms, ...look(ms.level) };
          const { reached } = ms;
          const got = ms.claimed;
          const rar = RARITY[m.rarity] ?? RARITY.common;
          return (
            <li
              key={m.level}
              className={`flex items-center gap-3 rounded-2xl border-2 p-3 ${rar.card} ${got ? 'opacity-60' : reached ? 'ring-2 ring-gold-500 ring-offset-1' : ''}`}
            >
              <span className={`relative flex h-14 w-14 shrink-0 items-center justify-center rounded-xl ${rar.tile} ${reached || got ? '' : 'opacity-70 grayscale-[0.6]'}`}>
                {m.icon ? <ItemIcon modelKey={m.icon} className="h-12 w-12" emojiClass="text-2xl" /> : <span className="text-2xl">🎁</span>}
                {(m.reward?.amount ?? 1) > 1 && m.reward.type !== 'coins' && m.reward.type !== 'water' && (
                  <span className="absolute -bottom-1 -right-1 rounded-full bg-white px-1 text-[10px] font-black shadow">×{m.reward.amount}</span>
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-1 text-[11px] font-extrabold uppercase text-[#a8607f]">
                  Đạt cấp {m.level}
                  {rar.label && <span className={`rounded-full px-1.5 py-px text-[9px] normal-case ${rar.chip}`}>{rar.label}</span>}
                  {m.reward?.type !== 'water' && <span className="rounded-full border border-[#f5a3c0] px-1.5 py-px text-[9px] normal-case text-[#d0457a]">Độc quyền</span>}
                </p>
                <p className="truncate font-extrabold">{m.label}</p>
              </div>
              {got ? (
                <span className="text-sm font-extrabold text-grass-500">✓ Đã nhận</span>
              ) : reached ? (
                <button type="button" disabled={busy} onClick={() => onClaim(m.level)} className="btn btn-green shrink-0">
                  Nhận
                </button>
              ) : (
                <span className="text-xs font-bold text-[#a8607f]">🔒 Cấp {m.level}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// Bộ sưu tập: mỗi loài mở khóa khi người dùng đạt cấp; nhận nuôi thì có một bé riêng (tên, cấp trưởng thành,
// độ no, phụ kiện riêng) bắt đầu từ quả trứng. Mang theo một bé để bé đồng hành ở trang Pomodoro, lớn lên khi học
// và dùng kỹ năng riêng. Bé nào chưa mang theo (kể cả còn khóa) cũng xem trước được trong cảnh 3D.
function CollectionPanel({ collection, busy, onCarry, onPreview, onClose }) {
  return (
    <div className="pointer-events-auto w-full max-w-md space-y-2 rounded-3xl border-2 border-white/80 bg-white/90 p-3 text-[#6b3a52] shadow-lg backdrop-blur">
      <div className="flex items-center justify-between">
        <p className="text-xs font-extrabold uppercase text-[#a8607f]">Bộ sưu tập thú cưng</p>
        <button type="button" onClick={onClose} aria-label="Đóng" className="flex h-7 w-7 items-center justify-center rounded-full bg-[#ffd9e6] text-sm font-black">
          ✕
        </button>
      </div>
      {collection.map((c) => {
        const look = speciesLook(c.id);
        return (
          <div
            key={c.id}
            className={`flex items-center gap-3 rounded-2xl border-2 p-2 ${
              c.carried ? 'border-grass-500 bg-[#e6f8d8]' : c.unlocked ? 'border-[#f6c6d6] bg-white' : 'border-[#f6c6d6] bg-white/60'
            }`}
          >
            <span className="relative text-3xl">
              <span className={c.unlocked ? '' : 'opacity-50 grayscale'}>{look.icon}</span>
              {!c.unlocked && <span className="absolute -bottom-1 -right-1 text-sm">🔒</span>}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-black">
                {look.label}
                {c.pet && (
                  <span className="ml-1 text-[11px] font-extrabold text-[#a8607f]">
                    · "{c.pet.name}" · Cấp {c.pet.level} · {STAGE_LABELS[c.pet.stage]} · 🍽️ {c.pet.satiety}
                  </span>
                )}
              </p>
              {!c.pet && c.unlocked && <p className="text-[10px] font-extrabold text-sky-600">Chưa nhận nuôi: bé bắt đầu là em bé sơ sinh ngủ trong giỏ</p>}
              <p className="text-[11px] font-extrabold leading-tight text-grass-600">
                ✨ {look.perkName}: {perkText(c.perk)}
              </p>
              <p className="text-[10px] font-bold leading-tight text-[#a8607f]">{look.desc}</p>
            </div>
            <div className="flex shrink-0 flex-col items-stretch gap-1">
                {c.carried ? (
                  <span className="text-center text-[11px] font-extrabold text-grass-600">Đang mang theo</span>
                ) : c.unlocked ? (
                  <button type="button" disabled={busy} onClick={() => onCarry(c.id)} className="btn btn-green !px-3 !py-1.5 !text-[11px]">
                    {c.pet ? 'Mang theo' : 'Nhận nuôi'}
                  </button>
                ) : (
                  <span className="text-center text-[11px] font-extrabold">🔒 Cấp {c.unlockLevel}</span>
                )}
                <button
                  type="button"
                  onClick={() => onPreview(c.id)}
                  title="Xem bé ở mọi giai đoạn: Sơ sinh, Bé con, Thiếu niên, Trưởng thành"
                  className="rounded-full border-2 border-[#f6c6d6] bg-white px-2 py-0.5 text-[10px] font-extrabold uppercase"
                >
                  👁 Xem trước
                </button>
              </div>
          </div>
        );
      })}
      <p className="text-[10px] font-bold text-[#a8607f]">
        Mỗi bé có tên và cấp trưởng thành riêng. Chỉ bé mang theo ngồi học cùng bạn ở trang Pomodoro và lớn lên khi bạn học; bé ở nhà đói chậm hơn và không tụt dưới {SATIETY.homeFloor} độ no, cho ăn được trong khay Cho ăn. Lên cấp để mở khóa thêm bé mới.
      </p>
    </div>
  );
}

// Khay trò chơi: mỗi bé có trò riêng (Ném bóng của cún, Vờn len của mèo...) cộng trò chung Chạy vòng.
// Một hàng nút nhỏ sát thanh công cụ để không che bé trong cảnh
function PlayTray({ plays, onPlay, onClose }) {
  return (
    <TrayRow onClose={onClose}>
      {plays.map((p) => (
        <button key={p.id} type="button" onClick={() => onPlay(p)} className={`${TRAY_CHIP} !px-3.5 !py-1.5 !text-xs`}>
          {p.label}
        </button>
      ))}
    </TrayRow>
  );
}

// Khung chung của các khay: một hàng cuộn ngang (ẩn thanh cuộn), nút đóng ở cuối
const TRAY_CHIP =
  'flex shrink-0 items-center gap-1 rounded-full border-2 border-[#f6c6d6] bg-white px-2.5 py-1 text-[11px] font-extrabold whitespace-nowrap active:translate-y-0.5';
function TrayRow({ label, onClose, children }) {
  return (
    <div className="pointer-events-auto mx-auto flex w-fit max-w-full items-center gap-1.5 rounded-full border-2 border-white/80 bg-white/80 py-1 pl-1.5 pr-1 text-[#6b3a52] shadow-sm backdrop-blur">
      {label && <span className="shrink-0 pl-1 text-[10px] font-extrabold uppercase text-[#a8607f]">{label}</span>}
      <div className="no-scrollbar flex min-w-0 gap-1.5 overflow-x-auto">{children}</div>
      <button type="button" onClick={onClose} aria-label="Đóng" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#ffd9e6] text-xs font-black">
        ✕
      </button>
    </div>
  );
}

// Tủ đồ: phụ kiện trong kho xếp thành lưới ô lớn theo chỗ đeo (đầu & mặt, quàng cổ, áo & balo), đặt bên phải cảnh.
// Bé đeo cùng lúc nhiều món, mỗi chỗ một món: bấm món chưa đeo để đeo thêm (món cùng chỗ tự tháo), bấm món đang đeo để tháo.
// Món không hợp dáng bé (unfitAccessories của loài, server cũng chặn) hiện mờ ở cuối kèm lý do, không bấm được.
const WARDROBE_TABS = [{ id: 'all', label: 'Tất cả', icon: '✨' }, ...WARDROBE_GROUPS];
function Wardrobe({ pet, items, busy, onToggle, onTakeOffAll, onClose }) {
  const [tab, setTab] = useState('all');
  const carried = pet.collection.find((c) => c.carried);
  const unfit = new Set(carried?.unfitAccessories ?? []);
  const look = speciesLook(pet.species);
  const shown = (items ?? [])
    .filter((it) => tab === 'all' || wardrobeGroupOf(it.modelKey) === tab)
    .sort((a, b) => unfit.has(a.modelKey) - unfit.has(b.modelKey));
  const wearing = pet.accessories;
  const isOn = (it) => wearing.some((w) => w.id === it.id);
  return (
    <div className="pointer-events-auto no-scrollbar flex h-full flex-col gap-2 overflow-y-auto rounded-3xl border-2 border-white/80 bg-white/90 p-3 text-[#6b3a52] shadow-lg">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-extrabold uppercase tracking-wide text-[#a8607f]">Tủ đồ</p>
          <p className="truncate text-base font-black leading-tight">
            {look.icon} {pet.name}
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Đóng tủ đồ" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#ffd9e6] font-black">
          ✕
        </button>
      </div>

      {/* Các món đang đeo: bấm ✕ để tháo từng món */}
      <div className="rounded-2xl border-2 border-[#f6c6d6] bg-[#fff5f9] p-2">
        <div className="mb-1 flex items-center justify-between gap-2">
          <p className="text-[10px] font-extrabold uppercase text-[#a8607f]">Đang đeo {wearing.length > 0 && `(${wearing.length})`}</p>
          {wearing.length > 1 && (
            <button type="button" disabled={busy} onClick={onTakeOffAll} className="text-[10px] font-extrabold text-[#a8607f] underline">
              Tháo hết
            </button>
          )}
        </div>
        {wearing.length === 0 ? (
          <p className="text-xs font-bold text-[#a8607f]">Bé chưa đeo gì. Mỗi chỗ (đầu, mặt, cổ, người) đeo được một món!</p>
        ) : (
          // một hàng ô icon gọn (tên hiện khi di chuột), nhiều món thì cuộn ngang để lưới đồ bên dưới luôn đủ chỗ
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pt-1">
            {wearing.map((w) => (
              <span key={w.id} title={w.name} className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-grass-500 bg-[#e6f8d8]">
                <ItemIcon modelKey={w.modelKey} category="accessory" className="h-9 w-9" emojiClass="text-xl leading-none" />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onToggle(w)}
                  aria-label={`Tháo ${w.name}`}
                  className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-white text-[9px] font-black shadow"
                >
                  ✕
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-4 gap-1">
        {WARDROBE_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            aria-pressed={tab === t.id}
            className={`flex flex-col items-center rounded-xl border-2 px-0.5 py-1 text-[10px] font-extrabold leading-tight whitespace-nowrap ${
              tab === t.id ? 'border-[#ff8fb3] bg-[#ffd9e6]' : 'border-[#f6c6d6] bg-white'
            }`}
          >
            <span className="text-sm leading-none">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>

      <div className="min-h-[9.5rem] flex-1 overflow-y-auto pr-0.5">
        {items === null ? (
          <p className="p-2 text-xs font-bold">Đang mở tủ...</p>
        ) : shown.length === 0 ? (
          <p className="p-2 text-xs font-bold text-[#a8607f]">
            {items.length === 0 ? 'Tủ còn trống.' : 'Chưa có món nào ở ngăn này.'}{' '}
            <Link to="/shop" className="underline">
              Ghé cửa hàng
            </Link>
          </p>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {shown.map((it) => {
              const on = isOn(it);
              const bad = unfit.has(it.modelKey);
              return (
                <button
                  key={it.id}
                  type="button"
                  disabled={busy || bad}
                  onClick={() => onToggle(it)}
                  title={bad ? `Không hợp với ${look.label}: ${carried?.unfitReason ?? ''}` : on ? 'Bấm để tháo' : `Đeo ${it.name}`}
                  className={`relative flex flex-col items-center gap-1 rounded-2xl border-2 p-1.5 text-center transition active:translate-y-0.5 ${
                    on
                      ? 'border-grass-500 bg-[#e6f8d8]'
                      : bad
                        ? 'cursor-not-allowed border-dashed border-[#f6c6d6] bg-white/60'
                        : 'border-[#f6c6d6] bg-white hover:border-[#ff8fb3]'
                  }`}
                >
                  <span className={bad ? 'opacity-40 grayscale' : ''}>
                    <ItemIcon modelKey={it.modelKey} category="accessory" className="h-12 w-12" emojiClass="text-3xl" />
                  </span>
                  <span className={`line-clamp-2 text-[10px] font-extrabold leading-tight ${bad ? 'opacity-50' : ''}`}>{it.name}</span>
                  {on && <span className="absolute right-1 top-1 rounded-full bg-grass-500 px-1 text-[9px] font-black text-white">✓</span>}
                  {bad && <span className="absolute inset-x-1 top-1 rounded-full bg-[#6b3a52]/80 py-px text-[8px] font-black text-white">Không hợp</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>
      {unfit.size > 0 && carried?.unfitReason && <p className="hidden text-[10px] font-bold leading-tight text-[#a8607f] sm:block">💡 {carried.unfitReason}.</p>}
      <Link to="/shop" className="text-center text-[11px] font-extrabold text-[#a8607f] underline">
        Thêm đồ ở cửa hàng
      </Link>
    </div>
  );
}

// Khay Trang trí: bảng bên phải cảnh (giống Tủ đồ). Phong cảnh sân (đã có thì bấm để dùng, chưa có thì xem thử, mua ở
// cửa hàng); hàng chỗ đặt trên sân (bấm chỗ ở đây hoặc vòng trong cảnh để chọn), chỗ đã có đồ thì cất được; lưới đồ trang
// trí trong kho (chậu hoa nhận khi thu hoạch cây, đồ mua bằng xu), bấm để đặt vào chỗ đang chọn.
// Chậu hoa dùng icon của hạt cùng loại (decor_seed_rose -> seed_rose), đồ mua dùng icon công trình vườn (decor_garden_lamp -> garden_lamp).
const decorIconKey = (modelKey) => modelKey.replace(/^decor_/, '');
const decorIconCategory = (key) => (key.startsWith('garden_') ? 'garden_decor' : 'seed');
// Thẻ một phong cảnh sân: tranh nhỏ (trời, thảm cỏ, cây đặc trưng), tên, mô tả; đang dùng / Dùng / giá + Mua (bấm hai lần
// để xác nhận trừ xu). Phong cảnh chưa mua bấm vào tranh để xem thử, không đổi được.
// look: { label, desc, art, sky (nền tranh), ground (dải đất) } — mặc định lấy theo phong cảnh sân; công trình sân truyền riêng
function YardCard({ theme: t, look: lookProp, icon, using, trying, confirming, coins, busy, onUse, onTry, onBuy, onCancel }) {
  const look = lookProp ?? { ...YARD_THEMES[t.key], ground: YARD_THEMES[t.key]?.lawn ?? YARD_THEMES[t.key]?.grass };
  const short = !t.owned && coins < t.price;
  return (
    <div
      className={`flex flex-col overflow-hidden rounded-2xl border-2 bg-white transition ${
        using ? 'border-grass-500 shadow-[0_0_0_3px_rgba(88,204,2,0.2)]' : trying ? 'border-gold-500' : 'border-[#f6c6d6] hover:border-[#ff8fb3]'
      }`}
    >
      <button
        type="button"
        onClick={t.owned ? onUse : onTry}
        disabled={busy}
        title={t.owned ? `Dùng ${look?.label}` : `Xem thử ${look?.label}`}
        className={`relative w-full overflow-hidden ${iconImage(icon) ? 'h-20' : 'h-16'}`}
        style={{ background: look?.sky }}
      >
        <span className="absolute inset-x-0 bottom-0 h-4" style={{ background: look?.ground }} />
        {iconImage(icon) ? (
          <img src={iconImage(icon)} alt="" className="absolute inset-x-0 -bottom-0.5 mx-auto h-20 w-20 scale-110 object-contain drop-shadow" />
        ) : look?.art?.length === 2 ? (
          <span className="absolute inset-x-0 bottom-1 flex items-end justify-center gap-2 leading-none">
            <span className="text-3xl drop-shadow">{look.art[0]}</span>
            <span className="text-base">{look.art[1]}</span>
          </span>
        ) : (
          <span className="absolute inset-x-0 bottom-1.5 flex items-end justify-around px-2 leading-none">
            <span className="text-xl">{look?.art?.[0]}</span>
            <span className="text-base">{look?.art?.[2]}</span>
            <span className="text-2xl">{look?.art?.[1]}</span>
          </span>
        )}
        {using && <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-grass-500 text-[11px] font-black text-white">✓</span>}
        {!t.owned && (
          <span className="absolute right-1 top-1 rounded-full bg-black/45 px-1.5 py-0.5 text-[9px] font-extrabold text-white">
            {trying ? '👀 Đang xem' : '🔒 Xem thử'}
          </span>
        )}
      </button>
      <div className="flex flex-1 flex-col gap-1 px-2 py-1.5">
        <div>
          <p className="text-[12px] font-black leading-tight">{look?.label ?? t.key}</p>
          <p className="line-clamp-2 text-[9px] font-semibold leading-tight text-[#a8607f]">{look?.desc}</p>
        </div>
        {using ? (
          <span className="mt-auto rounded-full bg-grass-500/15 py-0.5 text-center text-[10px] font-extrabold text-grass-500">Đang dùng</span>
        ) : t.owned ? (
          <button type="button" disabled={busy} onClick={onUse} className="mt-auto rounded-full bg-[#ffd9e6] py-0.5 text-[10px] font-extrabold active:translate-y-0.5">
            Dùng
          </button>
        ) : confirming ? (
          <div className="mt-auto flex gap-1">
            <button type="button" disabled={busy} onClick={onBuy} className="flex-1 rounded-full bg-gold-500 py-0.5 text-[10px] font-black text-ink-900">
              Trả {t.price} xu
            </button>
            <button type="button" onClick={onCancel} aria-label="Hủy" className="rounded-full bg-[#ffd9e6] px-1.5 text-[10px] font-black">
              ✕
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={busy || short}
            onClick={onBuy}
            title={short ? `Cần ${t.price} xu, bạn có ${coins} xu` : `Mua ${t.name} để đổi phong cảnh`}
            className="mt-auto flex items-center justify-center gap-1 rounded-full bg-[#ff8fb3] py-0.5 text-[10px] font-extrabold text-white active:translate-y-0.5 disabled:opacity-50"
          >
            {short ? `Thiếu xu · ${t.price}` : `Mua · ${t.price} xu`}
          </button>
        )}
      </div>
    </div>
  );
}

// Nền tranh thẻ công trình sân theo chỗ
const LANDMARK_BG = {
  house: 'linear-gradient(#ffe1ec, #fff6f9)',
  well: 'linear-gradient(#dff0ff, #f6fbff)',
  fountain: 'linear-gradient(#d9f6f0, #f4fffc)',
};
function DecorTray({ decor, items, spot, busy, coins, previewYard, onTheme, onPreviewYard, onBuyYard, previewLandmark, onLandmark, onPreviewLandmark, onBuyLandmark, onBuyDecor, onSpot, onPlace, onRemove, onClose }) {
  const [confirmKey, setConfirmKey] = useState(null); // phong cảnh / mẫu công trình đang chờ xác nhận mua
  const [lmSlot, setLmSlot] = useState('house'); // ngăn công trình đang xem: house | well | fountain
  const bySpot = Object.fromEntries(decor.placed.map((d) => [d.spot, d]));
  const current = spot == null ? null : bySpot[spot];
  const seedKeyOf = decorIconKey;
  const trying = previewYard ? decor.themes?.find((t) => t.key === previewYard) : null;
  return (
    <div className="pointer-events-auto no-scrollbar flex h-full flex-col gap-2 overflow-y-auto rounded-3xl border-2 border-white/80 bg-white/90 p-3 text-[#6b3a52] shadow-lg">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-extrabold uppercase tracking-wide text-[#a8607f]">Trang trí sân</p>
          <p className="truncate text-base font-black leading-tight">Đồ trang trí {decor.placed.length}/{decor.spots}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Đóng khay trang trí" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#ffd9e6] font-black">
          ✕
        </button>
      </div>

      {/* Phong cảnh sân: phải mua (một lần, bằng xu) mới đổi được; chưa mua thì bấm thẻ để xem thử (không lưu) */}
      {decor.themes?.length > 0 && (
        <div className="rounded-2xl border-2 border-[#f6c6d6] bg-[#fff5f9] p-2">
          <p className="mb-1.5 flex items-center justify-between text-[10px] font-extrabold uppercase text-[#a8607f]">
            <span>Phong cảnh sân</span>
            <span className="normal-case">
              Đã có {decor.themes.filter((t) => t.owned).length}/{decor.themes.length}
            </span>
          </p>
          <div className="grid grid-cols-2 gap-2">
            {decor.themes.map((t) => (
              <YardCard
                key={t.key}
                theme={t}
                icon={`yard_${t.key}`}
                using={decor.theme === t.key && !previewYard}
                trying={previewYard === t.key}
                confirming={confirmKey === t.key}
                coins={coins}
                busy={busy}
                onUse={() => onTheme(t.key)}
                onTry={() => onPreviewYard(previewYard === t.key ? null : t.key)}
                onBuy={() => (confirmKey === t.key ? (setConfirmKey(null), onBuyYard(t)) : setConfirmKey(t.key))}
                onCancel={() => setConfirmKey(null)}
              />
            ))}
          </div>
          {trying && (
            <p className="mt-1.5 text-center text-[10px] font-bold text-[#a8607f]">
              👀 Đang xem thử {YARD_THEMES[trying.key]?.label}: mua để giữ phong cảnh này
            </p>
          )}
        </div>
      )}

      {/* Công trình sân: đổi mẫu nhà / giếng / đài nước (mẫu gốc miễn phí, mẫu khác mua một lần bằng xu) */}
      {decor.landmarkOptions && (
        <div className="rounded-2xl border-2 border-[#f6c6d6] bg-[#fff5f9] p-2">
          <p className="mb-1.5 text-[10px] font-extrabold uppercase text-[#a8607f]">Công trình sân</p>
          <div className="mb-2 grid grid-cols-3 gap-1">
            {Object.entries(LANDMARKS).map(([slot, info]) => (
              <button
                key={slot}
                type="button"
                onClick={() => setLmSlot(slot)}
                aria-pressed={lmSlot === slot}
                className={`rounded-full border-2 py-0.5 text-[11px] font-extrabold ${lmSlot === slot ? 'border-[#ff8fb3] bg-[#ffd9e6]' : 'border-[#f6c6d6] bg-white'}`}
              >
                {info.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(decor.landmarkOptions[lmSlot] ?? []).map((v) => {
              const info = LANDMARKS[lmSlot].variants[v.key];
              const tryingThis = previewLandmark?.slot === lmSlot && previewLandmark.variant === v.key;
              const ck = `${lmSlot}:${v.key}`;
              return (
                <YardCard
                  key={ck}
                  theme={{ ...v, name: v.name ?? info?.label }}
                  icon={`lm_${lmSlot}_${v.key}`}
                  look={{ ...info, sky: LANDMARK_BG[lmSlot], ground: '#bfe3a8' }}
                  using={decor.landmarks?.[lmSlot] === v.key && !tryingThis && !(previewLandmark?.slot === lmSlot)}
                  trying={tryingThis}
                  confirming={confirmKey === ck}
                  coins={coins}
                  busy={busy}
                  onUse={() => onLandmark(lmSlot, v.key)}
                  onTry={() => onPreviewLandmark(tryingThis ? null : { slot: lmSlot, variant: v.key })}
                  onBuy={() => (confirmKey === ck ? (setConfirmKey(null), onBuyLandmark(lmSlot, v)) : setConfirmKey(ck))}
                  onCancel={() => setConfirmKey(null)}
                />
              );
            })}
          </div>
          {previewLandmark && (
            <p className="mt-1.5 text-center text-[10px] font-bold text-[#a8607f]">
              👀 Đang xem thử {LANDMARKS[previewLandmark.slot]?.variants[previewLandmark.variant]?.label}: mua để giữ mẫu này
            </p>
          )}
        </div>
      )}

      {/* Các chỗ đặt trên sân; chỗ đang chọn viền vàng (khớp vòng vàng trong cảnh) */}
      <div className="rounded-2xl border-2 border-[#f6c6d6] bg-[#fff5f9] p-2">
        <p className="mb-1 text-[10px] font-extrabold uppercase text-[#a8607f]">Chỗ đặt trên sân</p>
        <div className="grid grid-cols-6 gap-1">
          {Array.from({ length: decor.spots }, (_, i) => {
            const d = bySpot[i];
            return (
              <button
                key={i}
                type="button"
                onClick={() => onSpot(i)}
                aria-pressed={spot === i}
                title={d ? `Chỗ ${i + 1}: ${d.item.name}` : `Chỗ ${i + 1}: còn trống`}
                className={`relative flex aspect-square items-center justify-center rounded-xl border-2 ${
                  spot === i ? 'border-gold-500 bg-[#fff4dc]' : d ? 'border-[#f6c6d6] bg-white' : 'border-dashed border-[#f6c6d6] bg-white/60'
                }`}
              >
                {d ? (
                  <ItemIcon modelKey={d.item.seedKey} category={decorIconCategory(d.item.seedKey)} className="h-7 w-7" emojiClass="text-lg leading-none" />
                ) : (
                  <span className="text-sm font-black text-[#d9a3b9]">+</span>
                )}
                <span className="absolute -left-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-white text-[9px] font-black shadow">{i + 1}</span>
              </button>
            );
          })}
        </div>
        {current ? (
          <div className="mt-2 flex items-center justify-between gap-2">
            <p className="truncate text-xs font-bold">
              Chỗ {spot + 1}: {current.item.name}
            </p>
            <button type="button" disabled={busy} onClick={() => onRemove(spot)} className="shrink-0 rounded-full bg-[#ffd9e6] px-2.5 py-0.5 text-[11px] font-extrabold">
              Cất vào kho
            </button>
          </div>
        ) : (
          <p className="mt-2 text-[11px] font-bold text-[#a8607f]">
            {spot == null ? 'Chọn một chỗ (ô ở đây hoặc vòng tròn trên sân).' : `Chỗ ${spot + 1} còn trống: bấm một món bên dưới để đặt.`}
          </p>
        )}
      </div>

      <div className="min-h-[9.5rem] flex-1 overflow-y-auto pr-0.5">
        {items === null ? (
          <p className="p-2 text-xs font-bold">Đang mở kho...</p>
        ) : items.length === 0 ? (
          <p className="p-2 text-xs font-bold text-[#a8607f]">
            Kho chưa có đồ trang trí. Mua bằng xu ở mục bên dưới (đèn lồng, ghế, nhà nấm, cối xay gió...), hoặc thu hoạch cây ở{' '}
            <Link to="/garden" className="underline">
              Khu vườn
            </Link>{' '}
            để nhận chậu hoa.
          </p>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {items.map((it) => (
              <button
                key={it.id}
                type="button"
                disabled={busy || spot == null}
                onClick={() => onPlace(it)}
                title={spot == null ? 'Chọn chỗ đặt trước' : `Đặt ${it.name} vào chỗ ${spot + 1}`}
                className="relative flex flex-col items-center gap-1 rounded-2xl border-2 border-[#f6c6d6] bg-white p-1.5 text-center transition hover:border-[#ff8fb3] active:translate-y-0.5 disabled:opacity-50"
              >
                <ItemIcon modelKey={seedKeyOf(it.modelKey)} category={decorIconCategory(seedKeyOf(it.modelKey))} className="h-12 w-12" emojiClass="text-3xl" />
                <span className="line-clamp-2 text-[10px] font-extrabold leading-tight">{it.name}</span>
                <span className="absolute right-1 top-1 rounded-full bg-[#ff8fb3] px-1 text-[9px] font-black text-white">x{it.quantity}</span>
              </button>
            ))}
          </div>
        )}
        {/* Đồ trang trí sân chỉ bán ở đây (không ở Cửa hàng); mua xong vào kho bên trên */}
        {decor.shop?.length > 0 && (
          <div className="mt-3">
            <p className="mb-1.5 text-[10px] font-extrabold uppercase text-[#a8607f]">Mua đồ trang trí</p>
            <div className="grid grid-cols-2 gap-2">
              {decor.shop.map((it) => {
                const ck = `item:${it.id}`;
                const short = coins < it.price;
                return (
                  <div key={it.id} className="flex flex-col items-center gap-1 rounded-2xl border-2 border-[#f6c6d6] bg-white p-1.5 text-center">
                    <ItemIcon modelKey={seedKeyOf(it.modelKey)} category="decor" className="h-14 w-14" emojiClass="text-3xl" />
                    <span className="text-[11px] font-extrabold leading-tight">{it.name}</span>
                    {it.owned > 0 && <span className="text-[9px] font-bold text-[#a8607f]">Đang có {it.owned}</span>}
                    <button
                      type="button"
                      disabled={busy || short}
                      onClick={() => (confirmKey === ck ? (setConfirmKey(null), onBuyDecor(it)) : setConfirmKey(ck))}
                      className={`w-full rounded-full py-1 text-[10px] font-black disabled:opacity-60 ${
                        confirmKey === ck ? 'bg-gold-500 text-ink-900' : short ? 'bg-[#f3e3ea] text-[#a8607f]' : 'bg-[#ff8fb3] text-white'
                      }`}
                    >
                      {short ? `Thiếu xu · ${it.price}` : confirmKey === ck ? `Trả ${it.price} xu?` : `Mua · ${it.price} xu`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
      <p className="text-center text-[11px] font-extrabold text-[#a8607f]">
        Chậu hoa có được khi{' '}
        <Link to="/garden" className="underline">
          thu hoạch cây ở Khu vườn
        </Link>
      </p>
    </div>
  );
}

// Khay thức ăn trong kho (bấm để cho ăn)
// Khay Cho ăn: bảng bên phải cảnh (giống Tủ đồ). Hàng chọn bé (bé đang mang theo và các bé ở nhà); thanh độ no của
// bé được chọn; ⭐ món khoái khẩu của bé đó; đồ ăn chung; món riêng của bé khác thu gọn ở cuối (mờ, không cho ăn được).
function FoodTile({ it, fits, favorite, busy, onFeed, blocked }) {
  return (
    <button
      type="button"
      disabled={busy || !fits}
      onClick={() => onFeed(it)}
      title={fits ? `Cho ăn ${it.name} (+${it.effectValue} độ no)` : blocked.title}
      className={`relative flex flex-col items-center gap-1 rounded-2xl border-2 p-1.5 text-center transition active:translate-y-0.5 ${
        favorite
          ? 'border-gold-500 bg-[#fff6d6] hover:bg-[#ffefb8]'
          : fits
            ? 'border-[#f6c6d6] bg-white hover:border-[#ff8fb3]'
            : 'cursor-not-allowed border-dashed border-[#f6c6d6] bg-white/60 opacity-50 grayscale'
      }`}
    >
      <ItemIcon modelKey={it.modelKey} category="food" className="h-11 w-11" emojiClass="text-3xl" />
      <span className="line-clamp-2 text-[10px] font-extrabold leading-tight">{it.name}</span>
      <span className="text-[10px] font-black text-[#e0567f]">{fits ? `+${it.effectValue} no` : blocked.short}</span>
      <span className="absolute right-1 top-1 rounded-full bg-[#6b3a52] px-1.5 text-[9px] font-black text-white">×{it.quantity}</span>
      {favorite && <span className="absolute left-1 top-1 text-xs">⭐</span>}
    </button>
  );
}
function FoodTray({ items, targets, busy, onFeed, onClose }) {
  const [showOthers, setShowOthers] = useState(false);
  const [targetId, setTargetId] = useState(targets[0].id);
  const pet = targets.find((t) => t.id === targetId) ?? targets[0];
  const list = items ?? [];
  // Bé còn non chỉ uống sữa: mọi món khác gom vào nhóm "chờ bé lớn"
  const young = isYoung(pet.stage);
  const edible = list.filter((it) => stageCanEat(pet.stage, it.modelKey));
  const later = list.filter((it) => !stageCanEat(pet.stage, it.modelKey) && foodFits(pet.species, it.modelKey));
  const favorites = edible.filter((it) => SPECIES_FOOD[it.modelKey] === pet.species);
  const common = edible.filter((it) => !SPECIES_FOOD[it.modelKey]);
  const others = list.filter((it) => !foodFits(pet.species, it.modelKey));
  const look = speciesLook(pet.species);
  const full = pet.satiety >= pet.maxSatiety;
  const grid = (arr) => (
    <div className="grid grid-cols-3 gap-2">
      {arr.map((it) => {
        const owner = foodFits(pet.species, it.modelKey) ? null : speciesLook(SPECIES_FOOD[it.modelKey]);
        const fits = !owner && stageCanEat(pet.stage, it.modelKey);
        const blocked = owner ? { title: `Món riêng của ${owner.label}, bé này không ăn được`, short: `riêng ${owner.icon}` } : { title: `Bé còn non, từ cấp ${GROWN_LEVEL} mới ăn được`, short: `cấp ${GROWN_LEVEL}+` };
        return (
          <FoodTile key={it.id} it={it} fits={fits} favorite={fits && !!SPECIES_FOOD[it.modelKey]} busy={busy} onFeed={(item) => onFeed(item, pet)} blocked={blocked} />
        );
      })}
    </div>
  );
  const head = (t) => <p className="mb-1.5 mt-1 text-[10px] font-extrabold uppercase tracking-wide text-[#a8607f]">{t}</p>;
  return (
    <div className="pointer-events-auto no-scrollbar flex h-full flex-col gap-2 overflow-y-auto rounded-3xl border-2 border-white/80 bg-white/90 p-3 text-[#6b3a52] shadow-lg">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-extrabold uppercase tracking-wide text-[#a8607f]">Cho ăn</p>
          <p className="truncate text-base font-black leading-tight">
            {look.icon} {pet.name}
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Đóng khay cho ăn" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#ffd9e6] font-black">
          ✕
        </button>
      </div>
      {targets.length > 1 && (
        <div className="flex flex-wrap gap-1" role="group" aria-label="Cho bé nào ăn">
          {targets.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTargetId(t.id)}
              aria-pressed={t.id === pet.id}
              className={`rounded-full border-2 px-2 py-0.5 text-[11px] font-extrabold ${
                t.id === pet.id ? 'border-[#ff8fb3] bg-[#ffe1ec]' : 'border-[#f6c6d6] bg-white'
              }`}
            >
              {speciesLook(t.species).icon} {t.name} · {t.satiety}
              {t.carried ? '' : ' 🏠'}
            </button>
          ))}
        </div>
      )}
      <div className="rounded-2xl border-2 border-[#f6c6d6] bg-[#fff5f9] p-2">
        <p className="mb-1 flex justify-between text-[11px] font-extrabold uppercase">
          <span>🍽️ Độ no</span>
          <span>
            {pet.satiety}/{pet.maxSatiety}
          </span>
        </p>
        <Bar value={(pet.satiety / pet.maxSatiety) * 100} color="linear-gradient(90deg,#ff9ec0,#ff6f9f)" className="w-full" />
        {full && (
          <p className="mt-1.5 rounded-xl bg-[#ffe8b8] px-2 py-1 text-[11px] font-extrabold text-[#9a5a00]">🙅 {pet.name} no căng rồi! Độ no giảm dần theo thời gian, lát nữa hãy cho ăn nhé.</p>
        )}
      </div>
      <div className="min-h-[9.5rem] flex-1 overflow-y-auto pr-0.5">
        {items === null ? (
          <p className="p-2 text-xs font-bold">Đang mở tủ lạnh...</p>
        ) : list.length === 0 ? (
          <p className="p-2 text-xs font-bold text-[#a8607f]">
            Hết thức ăn rồi.{' '}
            <Link to="/shop" className="underline">
              Ghé cửa hàng
            </Link>
          </p>
        ) : (
          <>
            {young && (
              <p className="mb-2 rounded-xl bg-[#e6f5ff] px-2 py-1.5 text-[11px] font-extrabold text-[#2f6f96]">
                🍼 {pet.name} còn non nên chỉ uống được sữa, từ cấp {GROWN_LEVEL} mới ăn được món khác.
                {common.length === 0 && ' Bạn chưa có sữa, ghé cửa hàng mua nhé.'}
              </p>
            )}
            {favorites.length > 0 && (
              <>
                {head(`⭐ Món khoái khẩu của ${look.label}`)}
                {grid(favorites)}
              </>
            )}
            {common.length > 0 && (
              <>
                {head(young ? 'Sữa cho bé' : 'Đồ ăn chung')}
                {grid(common)}
              </>
            )}
            {later.length > 0 && (
              <>
                {head('Để dành khi bé lớn')}
                {grid(later)}
              </>
            )}
            {others.length > 0 && (
              <>
                <button type="button" onClick={() => setShowOthers((v) => !v)} className="mb-1.5 mt-2 text-[10px] font-extrabold uppercase tracking-wide text-[#a8607f] underline">
                  {showOthers ? '▾' : '▸'} Món riêng của bé khác ({others.length})
                </button>
                {showOthers && grid(others)}
              </>
            )}
          </>
        )}
      </div>
      <Link to="/shop" className="text-center text-[11px] font-extrabold text-[#a8607f] underline">
        Mua thêm ở cửa hàng
      </Link>
    </div>
  );
}

export default function PetPage() {
  const { user, setUser } = useAuth();
  const [pet, setPet] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);
  const [tray, setTray] = useState(null); // 'food' | 'accessory' | 'play' | 'decor' | null
  const [decorSpot, setDecorSpot] = useState(null); // chỗ đặt chậu hoa đang chọn khi mở khay Trang trí
  const [previewYard, setPreviewYard] = useState(null); // phong cảnh sân chưa mua đang xem thử (không lưu)
  const [previewLandmark, setPreviewLandmark] = useState(null); // { slot, variant } mẫu công trình chưa mua đang xem thử
  useEffect(() => {
    if (tray !== 'decor') {
      // đóng khay Trang trí thì thôi xem thử
      setPreviewYard(null);
      setPreviewLandmark(null);
    }
  }, [tray]);
  const [trayItems, setTrayItems] = useState(null);
  const [excited, setExcited] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [play, setPlay] = useState(null); // { id, n }: trò chơi vừa chọn, n tăng để chọn lại cùng trò vẫn chạy
  const [eating, setEating] = useState(null); // { key, name, gained, n }: bé đang ăn món gì (hoạt ảnh ăn trong cảnh)
  const eatTimer = useRef(null);
  const [preview, setPreview] = useState(null); // id bé đang xem trước (chỉ đổi hình trong cảnh, không lưu)
  const [previewStage, setPreviewStage] = useState(null); // giai đoạn đang xem trước (null = giai đoạn mặc định của bé đó)
  // Bé tự đi dạo quanh sân; tắt thì bé đứng yên trước sân để ngắm (nhớ lựa chọn trên trình duyệt này)
  const [walk, setWalk] = useState(() => {
    try {
      return localStorage.getItem('pet-walk') !== 'off';
    } catch {
      return true;
    }
  });
  const toggleWalk = () =>
    setWalk((w) => {
      try {
        localStorage.setItem('pet-walk', w ? 'off' : 'on');
      } catch {
        // không lưu được thì thôi
      }
      return !w;
    });
  const playTimer = useRef(null);
  const [focus, setFocus] = useState(false); // Nhìn gần bé: camera bám theo bé, zoom sát được
  // Bé ăn mừng thành tích (của trang khác cất lại chờ, hoặc vừa xảy ra): lần lượt từng thành tích, mỗi cái một màn diễn
  const [cheerShow, setCheerShow] = useState(null); // { kind, text, n }
  const cheerQueue = useRef([]);
  const cheerTimer = useRef(null);
  const nextCheer = () => {
    const c = cheerQueue.current.shift();
    if (!c) {
      cheerTimer.current = null;
      setCheerShow(null);
      return;
    }
    setCheerShow((cur) => ({ ...c, n: (cur?.n ?? 0) + 1 }));
    cheerTimer.current = setTimeout(nextCheer, (REACTIONS[c.kind]?.dur ?? 2.5) * 1000 + 1800);
  };
  const enqueueCheers = (items) => {
    // nhiều thành tích cùng loại thì chỉ diễn một lần (vd lên liền hai cấp), thành tích lớn diễn trước, tối đa 4 màn
    const seen = new Set();
    const list = [...cheerQueue.current, ...items]
      .sort(byCheerRank)
      .filter((c) => !seen.has(c.text) && seen.add(c.text));
    cheerQueue.current = list.slice(0, 4);
    if (!cheerTimer.current) nextCheer();
  };
  useEffect(() => () => clearTimeout(cheerTimer.current), []);
  useEffect(() => {
    if (!pet?.id) return undefined;
    const waiting = takeCheers();
    if (waiting.length) enqueueCheers(waiting);
    return listenCheers(enqueueCheers);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pet?.id]);

  useEffect(() => {
    petApi.getPet().then(setPet).catch((err) => setError(errorMessage(err)));
    return () => clearTimeout(playTimer.current);
  }, []);

  // Thông báo ngắn ở giữa cảnh, tự ẩn sau vài giây
  useEffect(() => {
    if (!notice) return undefined;
    const id = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(id);
  }, [notice]);

  const loadTray = useCallback(async (kind) => {
    setTrayItems(null);
    try {
      setTrayItems(await getInventory(kind));
    } catch (err) {
      setTrayItems([]);
      setNotice(errorMessage(err));
    }
  }, []);

  // Chạy một thao tác API; lỗi thì hiện thông báo thay vì ném tiếp
  const run = async (action) => {
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setNotice(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const onAction = (id) => {
    if (id === 'species') {
      setPickerOpen((o) => !o);
      setTray(null);
      setGoalOpen(false);
      return;
    }
    if (tray === id) return setTray(null);
    setTray(id);
    if (id === 'play') {
      setGoalOpen(false);
      setPickerOpen(false);
      return;
    }
    setGoalOpen(false);
    setPickerOpen(false);
    if (id === 'decor') {
      const used = new Set(pet.decor.placed.map((d) => d.spot));
      const empty = Array.from({ length: pet.decor.spots }, (_, i) => i).find((i) => !used.has(i));
      setDecorSpot(empty ?? 0);
    }
    loadTray(id);
  };

  // Đặt chậu hoa vào chỗ đang chọn (chậu cũ ở chỗ đó về kho), rồi tự chọn chỗ trống kế tiếp
  const placeDecor = (item) =>
    run(async () => {
      const res = await petApi.setDecor(decorSpot, item.id);
      setPet(res.pet);
      setNotice(res.replaced ? `Đã thay ${res.replaced} bằng ${item.name}` : `Đã đặt ${item.name} ở chỗ ${decorSpot + 1}`);
      const used = new Set(res.pet.decor.placed.map((d) => d.spot));
      const next = Array.from({ length: res.pet.decor.spots }, (_, i) => (decorSpot + 1 + i) % res.pet.decor.spots).find((i) => !used.has(i));
      if (next != null) setDecorSpot(next);
      await loadTray('decor');
    });
  const removeDecor = (spot) =>
    run(async () => {
      const name = pet.decor.placed.find((d) => d.spot === spot)?.item.name;
      setPet((await petApi.setDecor(spot, null)).pet);
      setNotice(`Đã cất ${name ?? 'chậu hoa'} vào kho`);
      await loadTray('decor');
    });

  // Mua đồ trang trí sân (đèn lồng, ghế...) ngay trong khay: vào kho, rồi bấm để đặt
  const buyYardDecor = (it) =>
    run(async () => {
      const res = await buyItem(it.id, 1);
      setUser(res.user);
      setPet(await petApi.getPet());
      await loadTray('decor');
      setNotice(`🎉 Đã mua ${it.name} (−${it.price} xu): chọn chỗ rồi bấm vào nó trong kho để đặt`);
    });

  // Đổi phong cảnh sân đã sở hữu
  const applyYard = (key) => {
    setPreviewYard(null);
    if (key === pet.decor?.theme) return;
    run(async () => {
      setPet((await petApi.setYardTheme(key)).pet);
      setNotice(`Đã đổi phong cảnh sân: ${YARD_THEMES[key]?.label ?? key}`);
    });
  };

  // Mua phong cảnh sân bằng xu rồi dùng ngay
  const buyYard = (t) =>
    run(async () => {
      const res = await buyItem(t.itemId, 1);
      setUser(res.user);
      setPet((await petApi.setYardTheme(t.key)).pet);
      setPreviewYard(null);
      setNotice(`🎉 Đã mua ${t.name} (−${t.price} xu), sân đã đổi phong cảnh`);
    });

  // Đổi mẫu nhà / giếng / đài nước đã có; mua mẫu mới bằng xu rồi dùng ngay
  const applyLandmark = (slot, variant) => {
    setPreviewLandmark(null);
    if (pet.decor?.landmarks?.[slot] === variant) return;
    run(async () => {
      setPet((await petApi.setLandmark(slot, variant)).pet);
      setNotice(`Đã đổi sang ${LANDMARKS[slot]?.variants[variant]?.label ?? variant}`);
    });
  };
  const buyLandmark = (slot, v) =>
    run(async () => {
      const res = await buyItem(v.itemId, 1);
      setUser(res.user);
      setPet((await petApi.setLandmark(slot, v.key)).pet);
      setPreviewLandmark(null);
      setNotice(`🎉 Đã mua ${v.name} (−${v.price} xu) và đặt lên sân`);
    });

  const takeOffAll = () =>
    run(async () => {
      setPet((await petApi.equipAccessory(null)).pet);
      setNotice('Đã tháo hết phụ kiện');
    });

  // Tủ đồ: món đang đeo thì tháo, chưa đeo thì đeo thêm (món cùng chỗ đeo tự được thay ra)
  const toggleWear = (item) =>
    run(async () => {
      const on = pet.accessories.some((a) => a.id === item.id);
      const res = await petApi.equipAccessory(item.id, !on);
      setPet(res.pet);
      setNotice(on ? `Đã tháo ${item.name}` : res.replaced?.length ? `Đã thay ${res.replaced.join(', ')} bằng ${item.name}` : `Đã đeo ${item.name}`);
    });

  // Bé đã no: không gọi API, báo rõ bằng thẻ từ chối (icon món + lý do) và bé lắc đầu nhẹ (nhảy lên một cái)
  const [refused, setRefused] = useState(null); // { key, name, n }
  const refuseTimer = useRef(null);
  const refuse = (item, text) => {
    setRefused((cur) => ({ key: item.modelKey, name: item.name, text, n: (cur?.n ?? 0) + 1 }));
    clearTimeout(refuseTimer.current);
    refuseTimer.current = setTimeout(() => setRefused(null), 3500);
  };
  // target: bé được chọn trong khay (bé đang mang theo hoặc bé ở nhà)
  const feed = (item, target) => {
    if (target.satiety >= target.maxSatiety) {
      return refuse(item, `${target.name} no căng rồi (${target.satiety}/${target.maxSatiety}), không ăn thêm ${item.name} được nữa`);
    }
    return run(async () => {
      const res = await petApi.feedPet(item.id, target.id);
      setPet(res.pet);
      // bé ở nhà không có trong cảnh: chỉ báo bằng thông báo, không chạy hoạt ảnh ăn
      if (!target.carried) {
        setNotice(`Đã cho ${target.name} ${isYoungFood(item.modelKey) ? 'uống' : 'ăn'} ${item.name} (+${res.gained} độ no)`);
        await loadTray('food');
        return;
      }
      // hoạt ảnh ăn trong cảnh + thẻ "đang ăn" trên màn hình; ăn xong mới báo số độ no tăng
      setEating((cur) => ({ key: item.modelKey, name: item.name, drink: isYoungFood(item.modelKey), gained: res.gained, n: (cur?.n ?? 0) + 1, done: false }));
      clearTimeout(eatTimer.current);
      eatTimer.current = setTimeout(() => {
        setEating((cur) => cur && { ...cur, done: true });
        eatTimer.current = setTimeout(() => setEating(null), 1600);
      }, EAT_SECONDS * 1000);
      await loadTray('food');
    });
  };

  const claim = (level) =>
    run(async () => {
      const res = await petApi.claimMilestone(level);
      setPet(res.pet);
      setUser(res.user);
      setNotice(`Đã nhận quà: ${res.label}`);
    });

  const rename = (name) =>
    run(async () => {
      setPet(await petApi.updatePet({ name }));
    });

  const carry = (species) =>
    run(async () => {
      const next = await petApi.updatePet({ species });
      setPet(next);
      setPickerOpen(false);
      setPreview(null);
      const adopted = !pet.collection.find((c) => c.id === species)?.pet;
      setNotice(
        adopted
          ? `Đã nhận nuôi ${next.name}! Bé đang ngủ trong giỏ, học cùng bé để bé lớn nhé`
          : `Đã mang theo ${next.name}: ${perkText(next.perk)}`,
      );
    });

  if (error) return <p className="card mt-6 p-4 font-bold text-berry-500">{error}</p>;
  if (!pet) return <p className="mt-6 font-bold text-ink-200">Đang tải thú cưng...</p>;

  const mood = MOODS.find((m) => m.value === pet.mood) ?? MOODS[1];
  const petLevel = pet.level;
  const levelPercent = pet.levelPercent;
  const claimable = pet.milestones.filter((m) => m.reached && !m.claimed).length;
  // Tiến độ lên cấp: số phút học trong cấp hiện tại / số phút mỗi cấp
  const LEVEL_MINUTES = HOURS_PER_LEVEL * 60;
  const levelMinutes = Math.max(0, pet.totalMinutes - (petLevel - 1) * LEVEL_MINUTES);
  const nextGift = pet.milestones.find((m) => m.level > petLevel);
  const nextGiftLook = nextGift && PET_MILESTONES.find((m) => m.level === nextGift.level);
  const nextStage = Object.entries(STAGE_MIN_LEVEL).find(([, lv]) => lv > petLevel);
  const petLevelLines = [
    pet.carried === false ? 'Bé đang ở nhà: mang theo bé để bé lớn khi bạn học.' : `Học ${HOURS_PER_LEVEL} giờ (bé đang mang theo) là lên 1 cấp.`,
    nextGift ? `🎁 Quà kế tiếp ở cấp ${nextGift.level}: ${nextGiftLook?.label ?? 'quà mốc'}` : '🎁 Đã mở hết quà mốc',
    nextStage ? `🌱 Lớn thành ${STAGE_LABELS[nextStage[0]]} ở cấp ${nextStage[1]}` : '🌟 Bé đã trưởng thành',
  ];
  const satietyPercent = (pet.satiety / pet.maxSatiety) * 100;
  const species = speciesLook(pet.species);
  // Xem trước: hiện bé đó dáng đã nở (trứng thì cho xem dáng thiếu niên), vui vẻ, đeo phụ kiện hiện tại
  const previewInfo = preview && pet.collection.find((c) => c.id === preview);
  const shownSpecies = previewInfo ? preview : pet.species;
  // Xem trước bé đã nuôi thì mặc định hiện đúng giai đoạn của bé đó, bé chưa nuôi hiện dáng thiếu niên; chọn giai đoạn
  // khác ở thanh xem trước để xem bé lúc Sơ sinh/Bé con/Thiếu niên/Trưởng thành
  const previewOwnStage = previewInfo && (previewInfo.carried ? pet.stage : previewInfo.pet?.stage);
  const shownStage = previewInfo ? (previewStage ?? previewOwnStage ?? 'teen') : pet.stage;

  // Chọn một trò: Chạy vòng / Lắc trứng dùng hiệu ứng excited vài giây, các trò khác gửi lệnh play xuống mô hình
  const doPlay = (p) => {
    if (p.id === 'shake') {
      setExcited(true);
      clearTimeout(playTimer.current);
      playTimer.current = setTimeout(() => setExcited(false), 2500);
    } else {
      setPlay((cur) => ({ id: p.id, n: (cur?.n ?? 0) + 1 }));
    }
    setNotice(p.say.replace('{name}', pet.name));
  };
  // Xem trước bé khác: mặc các món đang đeo trừ món không hợp dáng bé đó
  const wornKeys = pet.accessories.map((a) => a.modelKey);
  const previewAcc = wornKeys.filter((k) => !previewInfo?.unfitAccessories?.includes(k));
  const scenePet = previewInfo
    ? { species: preview, stage: shownStage, mood: 'happy', accessories: previewAcc, excited, play }
    : {
        species: pet.species,
        stage: pet.stage,
        mood: cheerShow ? 'happy' : pet.mood,
        hungry: pet.satiety < SATIETY.hungryBelow, // buồn mà đói thì vẫn hiện món bé thèm
        accessories: wornKeys,
        excited,
        play,
        eating: eating && !eating.done ? eating : null,
        react: cheerShow && { kind: cheerShow.kind, n: cheerShow.n },
      };
  // Các bé cho ăn được trong khay: bé đang mang theo trước, rồi các bé ở nhà
  const feedTargets = [
    { id: pet.id, species: pet.species, stage: pet.stage, name: pet.name, satiety: pet.satiety, maxSatiety: pet.maxSatiety, carried: true },
    ...pet.collection
      .filter((c) => c.pet && !c.carried)
      .map((c) => ({ id: c.pet.id, species: c.id, stage: c.pet.stage, name: c.pet.name, satiety: c.pet.satiety, maxSatiety: pet.maxSatiety, carried: false })),
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-black">Thú cưng của bạn</h1>

      {/* Tràn ngang màn hình, từ màn hình vừa trở lên chừa mỗi bên 5cm */}
      <section className="relative left-1/2 h-[72vh] min-h-[460px] w-screen -translate-x-1/2 overflow-hidden border-y-2 border-[#f6c6d6] md:w-[calc(100vw-4rem)] md:rounded-3xl md:border-4">
        {/* Mở tủ đồ / thẻ quà / bộ sưu tập hoặc tắt đi dạo: bé về giữa sân đứng yên cho dễ ngắm */}
        <PetScene
          pet={scenePet}
          stay={!walk || Boolean(eating) || tray === 'accessory' || tray === 'food' || goalOpen || pickerOpen || Boolean(preview)}
          decor={pet.decor}
          yard={tray === 'decor' ? previewYard : null}
          landmarkPreview={tray === 'decor' ? previewLandmark : null}
          decorEdit={tray === 'decor'}
          focus={(focus || Boolean(previewInfo)) && tray !== 'decor'}
          decorSpot={tray === 'decor' ? decorSpot : null}
          onDecorSpot={setDecorSpot}
        />

        <div className="pointer-events-none absolute inset-0">
          <div className="flex flex-wrap items-start gap-2 p-3">
            {/* Gộp tên, cấp, tâm trạng: huy hiệu cấp ở góc ảnh bé, biểu tượng tâm trạng sau tên (tiến độ lên cấp ở thẻ bên phải) */}
            <div className={`${GLASS} flex items-center gap-2.5 py-1 pl-1 pr-3`}>
              <button
                type="button"
                onClick={() => {
                  setPickerOpen((o) => !o);
                  setGoalOpen(false);
                  setTray(null);
                }}
                aria-label="Bộ sưu tập thú cưng"
                title={`${species.label} · ${perkText(pet.perk)} · bấm để xem bộ sưu tập`}
                className="pointer-events-auto relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#ffd9e6] text-2xl"
              >
                {pet.stage === 'egg' ? '🧺' : species.icon}
                <span
                  title={`Cấp ${petLevel}`}
                  className="absolute -bottom-1 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-gold-500 px-0.5 text-[10px] font-black leading-none text-ink-900"
                >
                  {petLevel}
                </span>
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <PetName name={pet.name} onSave={rename} />
                  <span className="text-base leading-none" title={`Tâm trạng: ${mood.label}`} aria-label={`Tâm trạng: ${mood.label}`}>
                    {mood.icon}
                  </span>
                </div>
                <p className="text-[10px] font-bold leading-tight text-[#a8607f]">
                  Cấp {petLevel} · {STAGE_LABELS[pet.stage]} · {Math.floor(pet.totalMinutes / 60)}g{String(pet.totalMinutes % 60).padStart(2, '0')} học
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={toggleWalk}
              aria-pressed={walk}
              title={walk ? 'Bé đang tự đi dạo, bấm để bé đứng yên' : 'Bé đang đứng yên, bấm để bé đi dạo quanh sân'}
              className={`${GLASS} pointer-events-auto flex items-center gap-1.5 px-3 py-2 text-xs font-extrabold`}
            >
              {walk ? 'Đang đi dạo' : 'Đứng yên'}
            </button>
            <button
              type="button"
              onClick={() => setFocus((f) => !f)}
              aria-pressed={focus}
              title={focus ? 'Về toàn cảnh sân' : 'Camera lại gần và đi theo bé (kéo để xoay, cuộn để zoom)'}
              className={`${GLASS} pointer-events-auto flex items-center gap-1.5 px-3 py-2 text-xs font-extrabold ${focus ? '!bg-[#ffd9e6]' : ''}`}
            >
              {focus ? 'Toàn cảnh' : 'Nhìn gần bé'}
            </button>

          </div>

          {/* Luật chơi thú cưng: nút ? nổi bật ở góc dưới bên trái khung (vòng sáng nhấp nháy nhẹ để dễ thấy) */}
          <div className="pointer-events-auto absolute bottom-3 left-3 z-[1]">
            <span className="pointer-events-none absolute inset-0 animate-ping rounded-full bg-[#ff8fb3]/40 [animation-duration:2.4s]" aria-hidden="true" />
            <RulesButton
              title="Luật chơi thú cưng"
              sections={PET_RULES}
              className="relative flex h-12 w-12 items-center justify-center rounded-full border-[3px] border-white bg-gradient-to-br from-[#ff8fb3] to-[#a98bf0] text-2xl font-black text-white shadow-[0_4px_14px_rgba(255,111,163,0.55)] transition hover:scale-110 active:translate-y-0.5"
            />
          </div>

          {/* Biểu tượng mục tiêu thú cưng; chấm đỏ báo có quà chưa nhận */}
          <div className="pointer-events-auto absolute left-3 top-20">
            <button
              type="button"
              onClick={() => {
                setGoalOpen((o) => !o);
                setTray(null);
                setPickerOpen(false);
              }}
              aria-pressed={goalOpen}
              aria-label="Mục tiêu thú cưng"
              className={`relative flex w-16 flex-col items-center gap-0.5 rounded-2xl border-2 border-white/80 py-2 text-[10px] font-extrabold uppercase text-[#6b3a52] shadow backdrop-blur ${goalOpen ? 'bg-[#ffd9e6]' : 'bg-white/80'}`}
            >
              <span className="text-2xl leading-none">🎁</span>
              {claimable > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-berry-500 px-1 text-[10px] font-black text-white">
                  {claimable}
                </span>
              )}
            </button>
          </div>

          {goalOpen && (
            <div className="absolute inset-x-3 bottom-24 top-20 mx-auto flex max-w-sm items-start justify-center sm:left-24 sm:right-auto sm:mx-0 sm:w-96 sm:max-w-none">
              <MilestoneCard
                petLevel={petLevel}
                percent={levelPercent}
                milestones={pet.milestones}
                busy={busy}
                onClaim={claim}
                onClose={() => setGoalOpen(false)}
              />
            </div>
          )}

          <div className="absolute right-3 top-3 space-y-2">
            <div className={`${GLASS} space-y-1 !rounded-2xl px-3 py-2`}>
              <p className="flex items-center justify-between gap-3 text-[11px] font-extrabold uppercase">
                <span>🍽️ Độ no</span>
                <span>{pet.satiety}%</span>
              </p>
              <Bar value={satietyPercent} color="linear-gradient(90deg,#ff9ec0,#ff6f9f)" />
              {/* Bấm để xem đã học bao nhiêu phút trên bao nhiêu phút để lên cấp */}
              <LevelPopover tone="light" align="right" title={`Cấp ${petLevel} → ${petLevel + 1}`} current={levelMinutes} target={LEVEL_MINUTES} unit="phút học" lines={petLevelLines}>
                <p className="flex items-center justify-between gap-3 pt-1 text-[11px] font-extrabold uppercase">
                  <span>⏳ Lên cấp {petLevel + 1}</span>
                  <span className="normal-case">
                    {levelMinutes}/{LEVEL_MINUTES}′ ⓘ
                  </span>
                </p>
                <Bar value={levelPercent} color="linear-gradient(90deg,#8fe0c0,#4fc9a0)" />
              </LevelPopover>
            </div>
          </div>

          {/* Bé no, từ chối ăn: thẻ cam nổi giữa phía trên cảnh */}
          {refused && !eating && (
            <div className="absolute inset-x-0 top-16 z-[2] flex justify-center px-3">
              <div role="alert" className="flex items-center gap-2 rounded-2xl border-2 border-[#ffb347] bg-[#fff4dc] py-1.5 pl-1.5 pr-4 text-[#6b3a52] shadow-lg">
                <span className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-white">
                  <ItemIcon modelKey={refused.key} category="food" className="h-9 w-9 opacity-60 grayscale" emojiClass="text-2xl" />
                  <span className="absolute -bottom-1 -right-1 text-base">🙅</span>
                </span>
                <div>
                  <p className="text-sm font-black">Bé no rồi, không ăn nữa!</p>
                  <p className="text-[11px] font-bold text-[#a8607f]">{refused.text}</p>
                </div>
              </div>
            </div>
          )}

          {/* Bé đang ăn: thẻ nổi giữa phía trên cảnh, có icon món, thanh tiến trình; ăn xong báo độ no tăng */}
          {eating && (
            <div className="absolute inset-x-0 top-16 z-[2] flex justify-center px-3">
              <div className={`${GLASS} relative flex items-center gap-2 overflow-hidden !rounded-2xl py-1.5 pl-1.5 pr-4`}>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ffd9e6]">
                  <ItemIcon modelKey={eating.key} category="food" className="h-9 w-9" emojiClass="text-2xl" />
                </span>
                <div>
                  <p className="text-sm font-black">{eating.done ? `😋 Ngon quá! +${eating.gained} độ no` : `😋 ${pet.name} đang ${eating.drink ? 'uống' : 'ăn'}`}</p>
                  <p className="text-[11px] font-bold text-[#a8607f]">{eating.done ? `${pet.name} đã ${eating.drink ? 'uống' : 'ăn'} hết ${eating.name}` : eating.name}</p>
                </div>
                {!eating.done && (
                  <span key={eating.n} className="absolute bottom-0 left-0 h-1 w-full origin-left bg-[#ff8fb3]" style={{ animation: `reward-timer ${EAT_SECONDS}s linear reverse forwards` }} aria-hidden="true" />
                )}
              </div>
            </div>
          )}

          {/* Bé ăn mừng thành tích: thẻ nổi giữa phía trên cảnh (nhường chỗ cho thẻ đang ăn) */}
          {cheerShow && !eating && !refused && (
            <div className="absolute inset-x-0 top-16 z-[2] flex justify-center px-3">
              <div role="status" className={`${GLASS} relative flex max-w-md items-center gap-2 overflow-hidden !rounded-2xl py-1.5 pl-1.5 pr-3`}>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ffd9e6] text-2xl">🎉</span>
                <div className="min-w-0">
                  <p className="text-[10px] font-extrabold uppercase tracking-wide text-[#a8607f]">{pet.name} ăn mừng cùng bạn</p>
                  <p className="text-sm font-black">{cheerShow.text.replaceAll('{name}', pet.name)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    clearTimeout(cheerTimer.current);
                    nextCheer();
                  }}
                  aria-label="Bỏ qua"
                  className="pointer-events-auto ml-1 shrink-0 rounded-full px-1.5 text-sm font-black text-[#a8607f]"
                >
                  ✕
                </button>
                <span key={cheerShow.n} className="absolute bottom-0 left-0 h-1 w-full origin-left bg-[#ff8fb3]" style={{ animation: `reward-timer ${(REACTIONS[cheerShow.kind]?.dur ?? 2.5) + 1.8}s linear forwards` }} aria-hidden="true" />
              </div>
            </div>
          )}

          {/* Tủ đồ bên phải, dưới thẻ độ no; điện thoại thì nửa dưới cảnh */}
          {tray === 'food' && (
            <div className="absolute inset-x-3 bottom-24 top-[28%] sm:inset-x-auto sm:bottom-3 sm:right-3 sm:top-[7.5rem] sm:w-80">
              <FoodTray items={trayItems} targets={feedTargets} busy={busy} onFeed={feed} onClose={() => setTray(null)} />
            </div>
          )}

          {tray === 'accessory' && (
            <div className="absolute inset-x-3 bottom-24 top-[28%] sm:inset-x-auto sm:bottom-3 sm:right-3 sm:top-[7.5rem] sm:w-80">
              <Wardrobe pet={pet} items={trayItems} busy={busy} onToggle={toggleWear} onTakeOffAll={takeOffAll} onClose={() => setTray(null)} />
            </div>
          )}

          {tray === 'decor' && pet.decor && (
            <div className="absolute inset-x-3 bottom-24 top-[28%] sm:inset-x-auto sm:bottom-3 sm:right-3 sm:top-[7.5rem] sm:w-80">
              <DecorTray
                decor={pet.decor}
                items={trayItems}
                spot={decorSpot}
                busy={busy}
                previewYard={previewYard}
                coins={user?.coins ?? 0}
                onBuyYard={buyYard}
                previewLandmark={previewLandmark}
                onLandmark={applyLandmark}
                onPreviewLandmark={setPreviewLandmark}
                onBuyLandmark={buyLandmark}
                onBuyDecor={buyYardDecor}
                onTheme={applyYard}
                onPreviewYard={setPreviewYard}
                onSpot={setDecorSpot}
                onPlace={placeDecor}
                onRemove={removeDecor}
                onClose={() => setTray(null)}
              />
            </div>
          )}

          {notice && (
            <div className="absolute inset-x-0 top-20 flex justify-center px-3">
              <p role="status" className={`${GLASS} px-4 py-2 text-sm font-extrabold`}>
                {notice}
              </p>
            </div>
          )}

          <div className="absolute inset-x-0 bottom-0 space-y-1.5 p-3">
            {previewInfo && !pickerOpen && (
              // Một khung gọn ở đáy (thanh công cụ ẩn khi xem trước) để bé ở giữa cảnh không bị che
              <div className="pointer-events-auto mx-auto flex w-fit max-w-full flex-col items-center gap-1 rounded-2xl border-2 border-white/80 bg-white/80 p-1 text-[#6b3a52] shadow-sm">
                {/* Chọn giai đoạn để xem bé lúc nhỏ tới lúc lớn; chấm xanh = giai đoạn hiện tại của bé (nếu đã nuôi) */}
                <div className="flex max-w-full items-center gap-1 overflow-x-auto text-[11px] font-extrabold no-scrollbar">
                  {Object.entries(STAGE_LABELS).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPreviewStage(id)}
                      aria-pressed={shownStage === id}
                      title={`${label}: từ cấp ${STAGE_MIN_LEVEL[id]} của bé`}
                      className={`relative shrink-0 rounded-full px-2.5 py-0.5 ${shownStage === id ? 'bg-[#ff8fb3] text-white' : 'bg-[#fff0f6]'}`}
                    >
                      {id === 'egg' ? '🧺 ' : ''}
                      {label}
                      <span className="ml-1 text-[9px] opacity-70">cấp {STAGE_MIN_LEVEL[id]}+</span>
                      {previewOwnStage === id && <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-grass-500" title="Giai đoạn hiện tại" />}
                    </button>
                  ))}
                </div>
                <div
                  className="flex max-w-full items-center gap-1.5 pl-2 text-[11px] font-extrabold"
                  title={`${speciesLook(preview).perkName}: ${perkText(previewInfo.perk)}`}
                >
                  <span className="truncate">
                    👁 {speciesLook(preview).label}
                    {previewInfo.carried ? ` · cấp ${pet.level}` : previewInfo.pet ? ` · cấp ${previewInfo.pet.level}` : ''}
                    {!previewInfo.unlocked && ` · 🔒 cấp ${previewInfo.unlockLevel}`}
                  </span>
                  {previewInfo.unlocked && !previewInfo.carried && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        carry(preview);
                        setPreview(null);
                      }}
                      className="btn btn-green shrink-0 !px-2.5 !py-0.5 !text-[11px]"
                    >
                      Mang theo
                    </button>
                  )}
                  <button type="button" onClick={() => setPickerOpen(true)} className="shrink-0 rounded-full bg-[#ffd9e6] px-2.5 py-0.5">
                    Bộ sưu tập
                  </button>
                  <button type="button" onClick={() => setPreview(null)} className="shrink-0 rounded-full bg-white px-2.5 py-0.5">
                    Thoát
                  </button>
                </div>
              </div>
            )}
            {pickerOpen && (
              <div className="flex justify-center">
                <CollectionPanel
                  collection={pet.collection}
                  busy={busy}
                  onCarry={carry}
                  onPreview={(id) => {
                    setPreview(id);
                    setPreviewStage(null);
                    setPickerOpen(false);
                  }}
                  onClose={() => setPickerOpen(false)}
                />
              </div>
            )}
            {tray === 'play' && <PlayTray plays={playsFor(shownSpecies, shownStage)} onPlay={doPlay} onClose={() => setTray(null)} />}
            {/* Đang xem trước thì ẩn thanh công cụ (khung xem trước đã có Bộ sưu tập, Thoát) cho bé khỏi bị che */}
            <div className={`pointer-events-auto flex flex-wrap justify-center gap-1.5 sm:gap-2 ${previewInfo && !pickerOpen ? 'hidden' : ''}`}>
              {ACTIONS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  aria-pressed={a.id === 'species' ? pickerOpen : tray === a.id}
                  onClick={() => onAction(a.id)}
                  className={`${ACTION_BTN} ${(a.id === 'species' ? pickerOpen : tray === a.id) ? 'bg-[#ffd9e6]' : 'bg-white/80'}`}
                >
                  {a.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
