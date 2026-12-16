import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import GardenScene, { THEMES, VIEW_PRESETS, getUsableSlots } from '../three/GardenScene.jsx';
import { sizeForLevel, nextExpansion } from '../data/gardenExpansion.js';
import { ZONES, isZoneUnlocked } from '../data/gardenZones.js';
import { getZoneSlots } from '../three/Zones.jsx';
import { useStats } from '../context/AuthContext.jsx';

// Dữ liệu mẫu, sinh theo quy luật để lấp phần lớn các ô của hòn đảo.
// Từ Đợt 3 lấy từ API /garden.
const STAGE_CYCLE = ['bloom', 'mature', 'bloom', 'young', 'bloom', 'mature', 'sprout', 'bloom'];

function makeSamplePlants(theme, slots) {
  const { kinds } = THEMES[theme];
  return slots.map(([x, y], i) => ({ x, y, i }))
    .filter(({ i }) => i % 5 !== 3) // chừa vài ô trống
    .map(({ x, y, i }) => ({
      id: `${theme}-${i}`,
      kind: kinds[(x + y * 2) % kinds.length],
      x,
      y,
      stage: STAGE_CYCLE[(x * 3 + y * 5) % STAGE_CYCLE.length],
      withered: i === 13,
    }));
}

const VIEW_BTN =
  'rounded-lg border-2 border-white/25 bg-white/10 px-1 py-1.5 text-[11px] font-extrabold leading-tight transition active:translate-y-0.5';
const VIEW_ICON = `${VIEW_BTN} text-base leading-none`;

// Cây mẫu cho các khu mở rộng đã mở khóa
function makeZonePlants(level) {
  return ZONES.filter((z) => isZoneUnlocked(z, level)).flatMap((zone) =>
    getZoneSlots(zone)
      .map(([x, y], i) => ({ x, y, i }))
      .filter(({ i }) => i % 4 !== 1)
      .map(({ x, y, i }) => ({
        id: `${zone.id}-${i}`,
        zone: zone.id,
        kind: zone.kinds[(x + y) % zone.kinds.length],
        x,
        y,
        stage: STAGE_CYCLE[(x * 3 + y * 5) % STAGE_CYCLE.length],
      })),
  );
}

function Pill({ icon, children, className = '' }) {
  return (
    <div className={`flex items-center gap-1.5 rounded-full border-2 border-white/25 bg-black/45 px-3 py-1 text-sm font-extrabold backdrop-blur ${className}`}>
      <span>{icon}</span>
      {children}
    </div>
  );
}

function SideButton({ to, icon, label }) {
  return (
    <Link
      to={to}
      className="pointer-events-auto flex w-16 flex-col items-center gap-0.5 rounded-xl border-2 border-white/25 bg-black/45 py-2 text-[10px] font-extrabold uppercase backdrop-blur transition active:translate-y-0.5"
    >
      <span className="text-2xl leading-none">{icon}</span>
      {label}
    </Link>
  );
}

// Các loại hạt giống. Số lượng mẫu ở SAMPLE_BAG; từ Đợt 3 lấy từ bảng inventories.
const SEEDS = [
  { kind: 'seed_sunflower', icon: '🌻', label: 'Hướng dương' },
  { kind: 'seed_tulip', icon: '🌷', label: 'Tulip' },
  { kind: 'seed_cactus', icon: '🌵', label: 'Xương rồng' },
  { kind: 'seed_pine', icon: '🌲', label: 'Thông' },
  { kind: 'seed_maple', icon: '🍁', label: 'Phong' },
  { kind: 'seed_orange', icon: '🍊', label: 'Cam' },
  { kind: 'seed_sakura', icon: '🌸', label: 'Anh đào' },
  { kind: 'seed_frost', icon: '❄️', label: 'Sương giá' },
  { kind: 'seed_lilac', icon: '💜', label: 'Tử đinh hương' },
];

const SAMPLE_BAG = { seed_sunflower: 3, seed_tulip: 2, seed_cactus: 1, seed_pine: 4, seed_maple: 0, seed_orange: 2, seed_sakura: 1, seed_frost: 0, seed_lilac: 2 };

// Thanh công cụ dưới. Các mục chưa có chức năng sẽ được làm ở Đợt 3.
const TOOLBAR = [
  { icon: '💧', label: 'Tưới' },
  { icon: '🛒', label: 'Cửa hàng' },
  { icon: '🏆', label: 'Xếp hạng' },
];

function StatTile({ icon, value, label, color }) {
  return (
    <div className="card p-4">
      <p className="text-2xl">{icon}</p>
      <p className={`mt-1 text-2xl font-extrabold ${color}`}>{value}</p>
      <p className="text-xs font-bold uppercase text-ink-400">{label}</p>
    </div>
  );
}

export default function GardenPage() {
  const s = useStats();
  const [theme, setTheme] = useState('spring');
  const [command, setCommand] = useState(null); // lệnh đổi góc nhìn gửi vào cảnh 3D
  const [dragMode, setDragMode] = useState('pan'); // kéo chuột trái: dời hoặc xoay
  const [autoRotate, setAutoRotate] = useState(false);
  const send = (cmd) => setCommand({ ...cmd }); // object mới mỗi lần để lệnh lặp lại vẫn có tác dụng
  const [level, setLevel] = useState(s.level); // ban đầu là cấp thật của người dùng; thanh chọn cấp chỉ để xem trước các vùng mở khóa
  const size = sizeForLevel(level);
  const next = nextExpansion(level);
  const slots = useMemo(() => getUsableSlots(size), [size]);
  const [planted, setPlanted] = useState([]); // cây người dùng vừa kéo thả vào vườn
  const [highlight, setHighlight] = useState(null);
  const [bag, setBag] = useState(SAMPLE_BAG); // kind -> số hạt còn lại
  const [bagOpen, setBagOpen] = useState(false);
  const [selected, setSelected] = useState(null); // ô trống đang chọn, mở khay hạt để gieo
  const pointerStart = useRef(null);
  const pickRef = useRef(null);
  const plants = useMemo(
    () => [...makeSamplePlants(theme, slots), ...planted, ...makeZonePlants(level)],
    [theme, slots, level, planted],
  );
  const mainPlants = plants.filter((p) => !p.zone);
  const withered = mainPlants.filter((p) => p.withered).length;
  const total = slots.length;

  // Ô dưới con trỏ và có trồng được không: phải là ô đã mở khóa và còn trống
  const slotAt = (e) => {
    const slot = pickRef.current?.(e.clientX, e.clientY);
    if (!slot) return null;
    const ok = slots.some(([x, y]) => x === slot.x && y === slot.y) && !plants.some((p) => !p.zone && p.x === slot.x && p.y === slot.y);
    return { ...slot, ok };
  };
  // Bấm (không kéo) vào ô trống trong cảnh thì mở khay hạt giống
  const onPointerDown = (e) => {
    pointerStart.current = e.target.tagName === 'CANVAS' ? [e.clientX, e.clientY] : null;
  };
  const onPointerUp = (e) => {
    const start = pointerStart.current;
    pointerStart.current = null;
    if (!start || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 5) return;
    const slot = slotAt(e);
    if (slot?.ok) {
      setSelected(slot);
      setBagOpen(false);
    } else setSelected(null);
  };
  const onDragOver = (e) => {
    if (!e.dataTransfer.types.includes('text/seed')) return;
    e.preventDefault(); // bắt buộc để vùng này nhận thả
    const slot = slotAt(e);
    e.dataTransfer.dropEffect = slot?.ok ? 'copy' : 'none';
    setHighlight(slot);
  };
  const onDrop = (e) => {
    e.preventDefault();
    const kind = e.dataTransfer.getData('text/seed');
    const slot = slotAt(e);
    setHighlight(null);
    if (!kind || !slot?.ok || !bag[kind]) return;
    setBag((b) => ({ ...b, [kind]: b[kind] - 1 }));
    setSelected(null);
    setPlanted((list) => [...list, { id: `new-${Date.now()}`, kind, x: slot.x, y: slot.y, stage: 'seed' }]);
  };
  const levelPercent = ((s.xp - s.levelStartXp) / (s.nextLevelXp - s.levelStartXp)) * 100;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black">Khu vườn của bạn</h1>
        <p className="mt-2 font-semibold text-ink-200">
          Mỗi phiên học là một lần tưới cây. Bỏ bê vài ngày, cây sẽ héo.
        </p>
      </div>

      {/* Tràn ngang màn hình, từ màn hình vừa trở lên chừa mỗi bên 5cm; điện thoại thì tràn hết vì không đủ chỗ */}
      <section
        onDragOver={onDragOver}
        onDragLeave={() => setHighlight(null)}
        onDrop={onDrop}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        className="relative left-1/2 h-[75vh] min-h-[460px] w-screen -translate-x-1/2 overflow-hidden border-y-2 border-ink-700 md:w-[calc(100vw-4rem)] md:rounded-2xl md:border-2">
        <GardenScene plants={plants} theme={theme} level={level} command={command} dragMode={dragMode} autoRotate={autoRotate} pickRef={pickRef} highlight={highlight ?? (selected && { ...selected, ok: true })} />

        {/* Lớp giao diện phủ lên cảnh, bố cục theo ảnh tham khảo */}
        <div className="pointer-events-none absolute inset-0 text-white">
          <div className="flex flex-wrap items-center gap-2 p-3">
            <div className="flex items-center gap-2 rounded-full border-2 border-white/25 bg-black/45 py-1 pl-1 pr-4 backdrop-blur">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gold-500 text-sm font-black text-ink-900">
                {level}
              </span>
              <div className="w-24">
                <p className="text-[10px] font-extrabold uppercase leading-none">Cấp {level}</p>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/25">
                  <div className="h-full bg-grass-500" style={{ width: `${levelPercent}%` }} />
                </div>
              </div>
            </div>
            <Pill icon="🪙" className="text-gold-500">{s.coins}</Pill>
            <Pill icon="⚡" className="text-sky-500">{s.xp}</Pill>
          </div>

          <div className="absolute left-3 top-16 space-y-2">
            <SideButton to="/study" icon="📋" label="Mục tiêu" />
            <SideButton to="/pet" icon="🐣" label="Thú cưng" />
          </div>

          <div className="pointer-events-auto absolute right-3 top-3 flex gap-1.5">
            {Object.entries(THEMES).map(([key, t]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTheme(key)}
                className={`rounded-full border-2 px-3 py-1 text-xs font-extrabold uppercase backdrop-blur ${
                  theme === key ? 'border-sky-500 bg-sky-500/30' : 'border-white/25 bg-black/45'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="pointer-events-auto absolute right-3 top-14 flex items-center gap-1.5 rounded-full border-2 border-white/25 bg-black/45 px-2 py-1 text-xs font-extrabold backdrop-blur">
            <span className="px-1 uppercase text-white/70">Xem trước cấp</span>
            <button type="button" aria-label="Giảm cấp" onClick={() => setLevel((l) => Math.max(1, l - 1))} className="h-6 w-6 rounded-full bg-white/15">
              −
            </button>
            <span className="w-5 text-center">{level}</span>
            <button type="button" aria-label="Tăng cấp" onClick={() => setLevel((l) => Math.min(20, l + 1))} className="h-6 w-6 rounded-full bg-white/15">
              +
            </button>
          </div>

          {/* Điều khiển góc nhìn: đổi góc, xoay, nghiêng, zoom, tự quay, chế độ kéo */}
          <div className="pointer-events-auto absolute right-3 top-28 flex w-[8.5rem] flex-col gap-2 rounded-2xl border-2 border-white/25 bg-black/45 p-2 backdrop-blur">
            <p className="px-1 text-[10px] font-extrabold uppercase text-white/70">Góc nhìn</p>
            <div className="grid grid-cols-2 gap-1.5">
              {Object.entries(VIEW_PRESETS).map(([name, v]) => (
                <button key={name} type="button" onClick={() => send({ type: 'preset', name })} className={VIEW_BTN}>
                  {v.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-4 gap-1.5">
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
              <button
                type="button"
                aria-pressed={autoRotate}
                title="Tự quay quanh khu vườn"
                onClick={() => setAutoRotate((a) => !a)}
                className={`${VIEW_ICON} ${autoRotate ? 'border-sky-500 bg-sky-500/30' : ''}`}
              >
                🔄
              </button>
              <button
                type="button"
                title={dragMode === 'pan' ? 'Đang: kéo để dời. Bấm để chuyển sang kéo để xoay' : 'Đang: kéo để xoay. Bấm để chuyển sang kéo để dời'}
                onClick={() => setDragMode((m) => (m === 'pan' ? 'rotate' : 'pan'))}
                className={VIEW_ICON}
              >
                {dragMode === 'pan' ? '✋' : '🧭'}
              </button>
            </div>
            <p className="px-1 text-[10px] font-bold leading-tight text-white/60">
              {dragMode === 'pan' ? 'Kéo: dời cảnh. Chuột phải: xoay.' : 'Kéo: xoay cảnh. Chuột phải: dời.'}
            </p>
          </div>

          <div className="absolute inset-x-0 bottom-16 flex justify-center px-3">
            <p className="rounded-full border-2 border-white/25 bg-black/50 px-4 py-1.5 text-center text-xs font-bold backdrop-blur">
              {next
                ? `🔒 Phần đất ngoài hàng rào còn vật cản (đá, gốc cây, bụi gai...). Đạt cấp ${next.level} để mở rộng lên ${next.cols}×${next.rows} ô.`
                : '🌿 Đã dọn sạch vật cản, toàn bộ khu vườn đã mở.'}
            </p>
          </div>

          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-3">
            {selected && (
              <div className="pointer-events-auto mb-2">
                <p className="mb-1.5 text-center text-[10px] font-extrabold uppercase text-white/80">
                  Kéo một hạt thả vào ô đang chọn (hoặc ô trống khác)
                  <button type="button" onClick={() => setSelected(null)} className="ml-2 rounded-full bg-white/20 px-2" aria-label="Đóng khay hạt">
                    ✕
                  </button>
                </p>
                <div className="mx-auto flex max-w-full gap-2 overflow-x-auto pb-1">
                  {SEEDS.filter((sd) => bag[sd.kind] > 0).map((sd) => (
                    <div
                      key={sd.kind}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/seed', sd.kind);
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      title={`Kéo ${sd.label} vào ô trống`}
                      className="relative flex w-16 shrink-0 cursor-grab flex-col items-center gap-0.5 rounded-xl border-2 border-white/25 bg-black/60 py-1.5 text-[10px] font-extrabold active:cursor-grabbing"
                    >
                      <span className="text-2xl leading-none">{sd.icon}</span>
                      <span className="w-full truncate px-1 text-center">{sd.label}</span>
                      <span className="absolute -right-1 -top-1 rounded-full bg-gold-500 px-1.5 text-[10px] text-ink-900">{bag[sd.kind]}</span>
                    </div>
                  ))}
                  {SEEDS.every((sd) => !bag[sd.kind]) && <p className="py-3 text-xs font-bold">Hết hạt giống. Học thêm để kiếm xu mua hạt.</p>}
                </div>
              </div>
            )}
            {bagOpen && (
              <div className="pointer-events-auto mx-auto mb-2 max-w-sm rounded-2xl border-2 border-white/25 bg-black/65 p-3 backdrop-blur">
                <p className="mb-2 text-xs font-extrabold uppercase text-white/80">
                  Túi đồ · {Object.values(bag).reduce((a, b) => a + b, 0)} hạt giống
                </p>
                <ul className="grid grid-cols-3 gap-2">
                  {SEEDS.map((sd) => (
                    <li key={sd.kind} className={`flex items-center gap-1.5 rounded-lg bg-white/10 px-2 py-1 text-xs font-bold ${bag[sd.kind] ? '' : 'opacity-40'}`}>
                      <span className="text-lg">{sd.icon}</span>
                      <span className="min-w-0 flex-1 truncate">{sd.label}</span>
                      <span className="font-extrabold text-gold-500">×{bag[sd.kind]}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[11px] font-semibold text-white/60">Bấm vào một ô trống trong vườn để chọn hạt và gieo.</p>
              </div>
            )}
            <div className="flex justify-center gap-2">
            {TOOLBAR.map((b) => (
              <button
                key={b.label}
                type="button"
                disabled={b.label !== 'Túi đồ'}
                title={b.label === 'Túi đồ' ? 'Xem hạt giống đang có' : 'Sẽ có ở Đợt 3'}
                onClick={b.label === 'Túi đồ' ? () => { setBagOpen((o) => !o); setSelected(null); } : undefined}
                className={`pointer-events-auto flex w-16 flex-col items-center gap-0.5 rounded-xl border-2 py-2 text-[10px] font-extrabold uppercase ${
                  b.label === 'Túi đồ' && bagOpen ? 'border-sky-500 bg-sky-500/30' : 'border-white/25 bg-black/50 opacity-80'
                }`}
              >
                <span className="text-2xl leading-none">{b.icon}</span>
                {b.label}
              </button>
            ))}
            </div>
          </div>
        </div>
      </section>

      <div>
        <p className="mb-3 text-xs font-extrabold uppercase tracking-wide text-ink-400">Khu vực mở rộng</p>
        <div className="grid grid-cols-2 gap-3">
          {ZONES.map((z) => {
            const open = isZoneUnlocked(z, level);
            return (
              <div key={z.id} className={`card flex items-center gap-3 p-3 ${open ? '' : 'opacity-70'}`}>
                <span className="text-2xl">{open ? '✅' : '🔒'}</span>
                <div>
                  <p className="text-sm font-extrabold">{z.label}</p>
                  <p className="text-xs font-bold text-ink-400">
                    {z.cols}×{z.rows} ô · {open ? 'đã mở' : `cấp ${z.level}`}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <p className="mb-3 text-xs font-extrabold uppercase tracking-wide text-ink-400">Tình trạng vườn (dữ liệu mẫu)</p>
        <div className="grid grid-cols-3 gap-3">
          <StatTile icon="🌱" value={`${mainPlants.length}/${total}`} label="Đã trồng" color="text-grass-500" />
          <StatTile icon="🕳️" value={total - mainPlants.length} label="Ô trống" color="text-sky-500" />
          <StatTile icon="🥀" value={withered} label="Đang héo" color="text-berry-500" />
        </div>
      </div>
    </div>
  );
}
