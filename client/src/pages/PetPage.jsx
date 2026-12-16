import { useState } from 'react';
import PetScene from '../three/PetScene.jsx';
import { SAMPLE_PET } from '../data/sampleData.js';
import { PET_MILESTONES, getPetLevel } from '../data/petMilestones.js';

const MOODS = [
  { value: 'happy', label: 'Vui vẻ', icon: '😊' },
  { value: 'hungry', label: 'Đói', icon: '😋' },
  { value: 'sad', label: 'Buồn', icon: '😢' },
];

// Thanh công cụ chăm sóc. Chức năng thật làm ở Đợt 3.
const ACTIONS = [
  { icon: '🍎', label: 'Cho ăn' },
  { icon: '🎾', label: 'Chơi' },
  { icon: '🎀', label: 'Phụ kiện' },
  { icon: '🛒', label: 'Cửa hàng' },
];

// Lớp giao diện pastel đặt trên cảnh, bố cục theo ảnh tham khảo
const GLASS = 'rounded-full border-2 border-white/80 bg-white/75 text-[#6b3a52] shadow-sm backdrop-blur';

function Bar({ value, color }) {
  return (
    <div className="h-2.5 w-28 overflow-hidden rounded-full bg-[#f3d6e0]">
      <div className="h-full rounded-full" style={{ width: `${Math.min(100, value)}%`, background: color }} />
    </div>
  );
}

// Tên thú cưng tạm lưu trong trình duyệt; Đợt 3 lưu vào pets.name qua API
const NAME_KEY = 'sg-pet-name';
const MAX_NAME = 20;

function readName() {
  try {
    return localStorage.getItem(NAME_KEY) || SAMPLE_PET.name;
  } catch {
    return SAMPLE_PET.name;
  }
}

// Bấm vào tên để đổi: Enter hoặc rời ô để lưu, Esc để hủy
function PetName({ name, onSave }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);

  const finish = (save) => {
    const next = draft.trim();
    if (save && next) onSave(next);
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
function MilestoneCard({ petLevel, percent, claimed, onClaim, onClose }) {
  const nextMilestone = PET_MILESTONES.find((m) => m.level > petLevel);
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
      <p className="-mt-2 text-[11px] font-bold text-[#a8607f]">Học thêm để thú cưng lên cấp: cứ 1 giờ học là 1 cấp.</p>

      <ul className="space-y-2.5">
        {PET_MILESTONES.map((m) => {
          const reached = petLevel >= m.level;
          const got = claimed.includes(m.level);
          return (
            <li
              key={m.level}
              className={`flex items-center gap-3 rounded-2xl border-2 p-3 ${
                got ? 'border-[#f6c6d6] opacity-60' : reached ? 'border-gold-500 bg-[#fff3d6]' : 'border-[#f6c6d6]'
              }`}
            >
              <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#ffd9e6] text-2xl ${reached ? '' : 'grayscale'}`}>{m.icon}</span>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-extrabold uppercase text-[#a8607f]">Đạt cấp {m.level}</p>
                <p className="truncate font-extrabold">{m.label}</p>
              </div>
              {got ? (
                <span className="text-sm font-extrabold text-grass-500">✓ Đã nhận</span>
              ) : reached ? (
                <button type="button" onClick={() => onClaim(m.level)} className="btn btn-green shrink-0">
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

// Dữ liệu mẫu. Từ Đợt 3 lấy từ API /pet.
export default function PetPage() {
  const pet = { mood: 'happy' }; // Đợt 3: suy ra từ độ no và số ngày không học
  const mood = MOODS.find((m) => m.value === pet.mood);
  const { level: petLevel, percent: levelPercent } = getPetLevel(SAMPLE_PET.totalHours);
  const [claimed, setClaimed] = useState([]); // các mốc đã nhận
  const [goalOpen, setGoalOpen] = useState(false);
  const [name, setName] = useState(readName);
  const saveName = (next) => {
    setName(next);
    try {
      localStorage.setItem(NAME_KEY, next);
    } catch {
      // bỏ qua nếu trình duyệt chặn lưu trữ
    }
  };
  const claimable = PET_MILESTONES.filter((m) => petLevel >= m.level && !claimed.includes(m.level)).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black">Thú cưng của bạn</h1>
        <p className="mt-2 font-semibold text-ink-200">
          Thú cưng lớn lên theo tổng số giờ học và vui buồn theo việc bạn học đều đặn.
        </p>
      </div>

      {/* Tràn ngang màn hình, từ màn hình vừa trở lên chừa mỗi bên 5cm */}
      <section className="relative left-1/2 h-[72vh] min-h-[460px] w-screen -translate-x-1/2 overflow-hidden border-y-2 border-[#f6c6d6] md:w-[calc(100vw-4rem)] md:rounded-3xl md:border-4">
        <PetScene pet={pet} />

        <div className="pointer-events-none absolute inset-0">
          <div className="flex flex-wrap items-start gap-2 p-3">
            <div className={`${GLASS} flex items-center gap-3 py-1.5 pl-2 pr-4`}>
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#ffd9e6] text-2xl">🐣</span>
              <div>
                <PetName name={name} onSave={saveName} />
              </div>
            </div>
            <div className={`${GLASS} flex items-center gap-2 py-1 pl-1 pr-3`}>
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gold-500 text-sm font-black text-ink-900">{petLevel}</span>
              <div>
                <p className="text-[10px] font-extrabold uppercase leading-none">Cấp {petLevel}</p>
                <div className="mt-1 h-2 w-20 overflow-hidden rounded-full bg-[#f3d6e0]">
                  <div className="h-full rounded-full bg-gold-500" style={{ width: `${levelPercent}%` }} />
                </div>
              </div>
            </div>
            <div className={`${GLASS} flex items-center gap-1.5 px-3 py-2 text-sm font-extrabold`}>
              <span className="text-lg">{mood.icon}</span>
              {mood.label}
            </div>
          </div>

          {/* Biểu tượng mục tiêu thú cưng; chấm đỏ báo có quà chưa nhận */}
          <div className="pointer-events-auto absolute left-3 top-20">
            <button
              type="button"
              onClick={() => setGoalOpen((o) => !o)}
              aria-pressed={goalOpen}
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
                claimed={claimed}
                onClaim={(lv) => setClaimed((c) => [...c, lv])}
                onClose={() => setGoalOpen(false)}
              />
            </div>
          )}

          <div className="absolute right-3 top-3 space-y-2">
            <div className={`${GLASS} space-y-1 !rounded-2xl px-3 py-2`}>
              <p className="flex items-center justify-between gap-3 text-[11px] font-extrabold uppercase">
                <span>🍽️ Độ no</span>
                <span>{SAMPLE_PET.satiety}%</span>
              </p>
              <Bar value={SAMPLE_PET.satiety} color="linear-gradient(90deg,#ff9ec0,#ff6f9f)" />
              <p className="flex items-center justify-between gap-3 pt-1 text-[11px] font-extrabold uppercase">
                <span>⏳ Lên cấp {petLevel + 1}</span>
                <span>{Math.round(levelPercent)}%</span>
              </p>
              <Bar value={levelPercent} color="linear-gradient(90deg,#8fe0c0,#4fc9a0)" />
            </div>
          </div>

          <div className="pointer-events-auto absolute inset-x-0 bottom-0 flex justify-center gap-3 p-3">
            {ACTIONS.map((a) => (
              <button
                key={a.label}
                type="button"
                disabled
                title="Sẽ có ở Đợt 3"
                className="flex w-[4.5rem] flex-col items-center gap-0.5 rounded-2xl border-2 border-white/80 bg-white/80 py-2 text-[10px] font-extrabold uppercase text-[#6b3a52] shadow backdrop-blur"
              >
                <span className="text-2xl leading-none">{a.icon}</span>
                {a.label}
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
