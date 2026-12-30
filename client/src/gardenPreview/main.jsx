import { createRoot } from 'react-dom/client';
import { decorCells } from '../data/gardenDecor.js';
import '../index.css';
import GardenScene, { getUsableSlots } from '../three/GardenScene.jsx';
import PetScene from '../three/PetScene.jsx';
import { useEffect, useState } from 'react';
import DatePicker from '../components/DatePicker.jsx';
import { sizeForLevel } from '../data/gardenExpansion.js';
import { ZONES, isZoneUnlocked } from '../data/gardenZones.js';

// ?level=N&only=seed_rose&theme=spring|autumn|winter&view=iso|all|front|side|top
// hoặc góc tùy ý: &theta=0.8&phi=1&radius=30&tx=0&tz=0
const q = new URLSearchParams(location.search);
const level = Number(q.get('level') ?? 20);
const theme = q.get('theme') ?? 'spring';
// &decors=1: đặt sẵn đủ 6 công trình trang trí (giống tài khoản seed:test) để soi mô hình
const decors = q.get('decors')
  ? [
      ['garden_cottage', 9, 0], ['garden_windmill', 12, 0], ['garden_mushroom_house', 9, 7],
      ['garden_lamp', 11, 3], ['garden_bench', 13, 4], ['garden_scarecrow', 14, 8],
    ].map(([modelKey, x, y], i) => ({ id: i + 1, modelKey, zone: 'main', x, y }))
  : [];
const ALL_KINDS = ['seed_sunflower', 'seed_tulip', 'seed_cactus', 'seed_rose', 'seed_maple', 'seed_lotus', 'seed_sakura', 'seed_frost', 'seed_lilac'];
const KINDS = q.get('only') ? [q.get('only')] : ALL_KINDS; // ?only=seed_rose: chỉ trồng một loại
const STAGES = ['seed', 'sprout', 'young', 'mature', 'bloom', 'bloom'];

// Cây mẫu: rải đều các loại và giai đoạn trên ô đã mở (cách một ô trồng một cây)
const plants = [];
let id = 1;
// ?stages=1&only=seed_rose,seed_tulip: so sánh giai đoạn, mỗi hàng một loại (tối đa 4), cột là sprout/young/mature/bloom
if (q.has('stages')) {
  const kinds = q.get('only')?.split(',') ?? ALL_KINDS.slice(0, 4);
  if (q.get('stage')) {
    // &stage=sprout: mọi loại đã chọn ở cùng một giai đoạn, xếp sát nhau trên một hàng để so sánh
    kinds.forEach((kind, k) => plants.push({ id: id++, zone: 'main', kind, stage: q.get('stage'), withered: false, moist: true, x: 5 + k, y: 4 }));
  } else {
    kinds.slice(0, 4).forEach((kind, k) =>
      ['sprout', 'young', 'mature', 'bloom'].forEach((stage, j) => plants.push({ id: id++, zone: 'main', kind, stage, withered: false, moist: true, x: 4 + j * 2, y: 3 + k * 2 })),
    );
  }
}
const decorTaken = new Set(decors.flatMap((d) => decorCells(d.modelKey, d.x, d.y).map(([x, y]) => `${x}-${y}`)));
getUsableSlots(sizeForLevel(level)).forEach(([x, y], i) => {
  if ((x + y) % 2 || q.has('stages') || decorTaken.has(`${x}-${y}`)) return;
  plants.push({ id: id++, zone: 'main', kind: KINDS[i % KINDS.length], stage: STAGES[(i * 7) % STAGES.length], withered: i % 23 === 0, dead: i % 23 === 11, moist: i % 3 === 0, thirsty: i % 3 === 1 && i % 23 !== 0, x, y });
});
(q.has('stages') ? [] : ZONES.filter((z) => isZoneUnlocked(z, level))).forEach((z, k) => {
  for (let y = 0; y < z.rows; y += 2) for (let x = 0; x < z.cols; x += 2) {
    plants.push({ id: id++, zone: z.id, kind: KINDS[(x + y + k) % KINDS.length], stage: 'bloom', withered: false, x, y });
  }
});

const command = q.has('theta')
  ? { type: 'view', theta: +q.get('theta'), phi: +q.get('phi'), radius: +q.get('radius'), target: [+(q.get('tx') ?? 0), 0.5, +(q.get('tz') ?? 0)], instant: true }
  : { type: 'preset', name: q.get('view') ?? 'iso', instant: true };

// ?scene=pet: sân thú cưng (&species=bunny&cam=x,y,z&look=x,y,z để đặt góc nhìn)
const nums = (k) => q.get(k)?.split(',').map(Number);
const petView = q.has('cam') ? { position: nums('cam'), target: nums('look') ?? [0, 1, 0.5] } : null;
const PetSceneOrReacting = (props) => (q.get('react') ? <ReactingPetScene {...props} /> : <PetScene {...props} />);
const pet = { species: q.get('species') ?? 'bunny', stage: q.get('petStage') ?? 'adult', mood: q.get('mood') ?? 'happy', hungry: q.has('hungry'), accessories: q.get('acc') ? q.get('acc').split(',') : [], excited: false, play: null, onTouch: (part) => console.info('touch', part) }; // ?acc=acc_beanie,acc_scarf: đeo nhiều món; bấm vào bé thì in bộ phận được chạm ra console
// &react=goal: bé diễn phản ứng (petReactions.REACTIONS: head, ears, face, belly, back, feet, session, task, goal, level...)
// lặp lại mỗi `every` mili giây (mặc định 2500) để chụp ảnh giữa màn diễn
function ReactingPetScene(props) {
  const [n, setN] = useState(1);
  useEffect(() => {
    const id = setInterval(() => setN((v) => v + 1), Number(q.get('every') ?? 2500));
    return () => clearInterval(id);
  }, []);
  return <PetScene {...props} pet={{ ...props.pet, react: { kind: q.get('react'), n } }} />;
}

// ?scene=datepicker: soi ô chọn ngày (&open=1 mở sẵn lịch, &value=2026-12-05)
function DatePickerDemo() {
  const [v, setV] = useState(q.get('value') ?? '');
  return (
    <div className="min-h-screen bg-ink-900 p-8 text-fg">
      <div className="card max-w-xl space-y-5 p-5">
        <span className="mb-1 block text-xs font-extrabold uppercase tracking-wide text-ink-400">Hạn hoàn thành (không bắt buộc)</span>
        <DatePicker value={v} onChange={setV} placeholder="Chọn ngày hạn" />
      </div>
    </div>
  );
}
if (q.get('open')) setTimeout(() => document.querySelector('[aria-haspopup="dialog"]')?.click(), 300);

// ?stats=1: đo hiệu năng (số lần vẽ, tam giác, thời gian khung hình) ghi vào <pre id="stats"> để Chrome headless đọc
function measure({ gl, scene }) {
  const out = document.createElement('pre');
  out.id = 'stats';
  document.body.appendChild(out);
  gl.info.autoReset = false;
  let frames = 0;
  const WARM = +(q.get('warm') ?? 20);
  const RUN = +(q.get('run') ?? 40);
  let t0 = 0;
  const tick = (t) => {
    frames += 1;
    if (frames === WARM) t0 = t;
    if (frames === WARM + RUN) {
      const ms = (t - t0) / RUN;
      const r = gl.info.render;
      // tam giác và số lần vẽ theo nhóm vật liệu (tên vật liệu, bỏ hậu tố), chỉ mesh đang hiện
      const by = {};
      scene.traverse((o) => {
        if (!(o.isMesh || o.isPoints) || !o.visible) return;
        let p = o;
        while (p) {
          if (!p.visible) return;
          p = p.parent;
        }
        const g = o.geometry;
        const per = (g.index ? g.index.count : g.attributes.position.count) / 3;
        const n = o.isInstancedMesh ? o.count : 1;
        const m0 = Array.isArray(o.material) ? o.material[0] : o.material;
        const key = (m0.name || `${m0.type}:${o.geometry.type}:${o.parent?.type}`).replace(/-(true|false)$/, '');
        by[key] = by[key] ?? { tris: 0, calls: 0 };
        by[key].tris += per * n;
        by[key].calls += 1;
      });
      out.dataset.by = JSON.stringify(Object.entries(by).sort((a, b) => b[1].tris - a[1].tris).slice(0, 14).map(([k, v]) => `${k}: ${Math.round(v.tris / 1000)}k tris / ${v.calls} calls`));
      // WebGPU: info.render.drawCalls cộng dồn theo frameCalls (không có r.frame); WebGL: calls/frame
      const frameN = r.frame ?? RUN;
      const calls = r.drawCalls ?? r.calls;
      out.textContent = JSON.stringify({ backend: gl.backend?.isWebGPUBackend ? 'webgpu' : gl.isWebGPURenderer ? 'webgl2-fallback' : 'webgl', msPerFrame: +ms.toFixed(1), calls: Math.round(calls / frameN), triangles: Math.round(r.triangles / frameN), geometries: gl.info.memory.geometries });
      return;
    }
    if (frames === WARM) gl.info.reset();
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

createRoot(document.getElementById('root')).render(
  <div style={{ width: '100vw', height: '100vh' }}>
    {q.get('scene') === 'datepicker' ? (
      <DatePickerDemo />
    ) : q.get('scene') === 'pet' ? (
      <PetSceneOrReacting
        pet={pet}
        view={petView}
        still={q.has('still')}
        // &decor=seed_rose,,seed_tulip: chậu hoa theo thứ tự chỗ đặt (để trống = chỗ trống); &decorEdit=1 hiện vòng các chỗ
        // &house=igloo&well=stone&fountain=koi: mẫu công trình sân (yardLandmarks.jsx)
        decor={{
          placed: (q.get('decor') ?? '').split(',').map((k, spot) => k && { spot, item: { seedKey: k } }).filter(Boolean),
          landmarks: { house: q.get('house') ?? 'kennel', well: q.get('well') ?? 'classic', fountain: q.get('fountain') ?? 'classic' },
        }}
        decorEdit={q.has('decorEdit')}
        decorSpot={q.has('decorEdit') ? 2 : null}
        yard={q.get('yard')} // &yard=autumn|winter|lilac: phong cảnh sân
      />
    ) : (
      <GardenScene plants={plants} decors={decors} theme={theme} level={level} command={command} onCreated={q.get('stats') ? measure : undefined} />
    )}
  </div>,
);
