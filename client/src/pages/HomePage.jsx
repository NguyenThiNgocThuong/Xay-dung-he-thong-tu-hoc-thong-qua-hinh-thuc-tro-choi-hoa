import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import ThemeToggle from '../components/ThemeToggle.jsx';
import { useAuth, useStats } from '../context/AuthContext.jsx';
import { getDays } from '../api/stats.api.js';
import StatsPanel from '../components/StatsPanel.jsx';
import { APP_NAME } from '../data/brand.js';

// Trang chủ gói gọn trong một màn hình rộng: trái là tiến độ hôm nay, chỉ số và biểu đồ tuần; phải là lịch tháng.

const CARD = 'rounded-3xl border-2 border-paper-line bg-plum shadow-[0_4px_0_var(--color-paper-line)]';

function Header() {
  const { user } = useAuth();
  return (
    <header className="flex items-center justify-between">
      <div className="flex items-center gap-3">
        <img src="/logo-mark.webp" alt={APP_NAME} className="h-14 w-auto" />
        <div>
          <p className="text-xs font-bold text-fg/60">Chào {user.displayName} 👋</p>
          <h1 className="text-xl font-black leading-tight">Hôm nay học gì nào?</h1>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <ThemeToggle />
      </div>
    </header>
  );
}

function Ring({ percent }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-20 w-20 shrink-0">
      <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="9" className="stroke-white/15" />
        <circle
          cx="40"
          cy="40"
          r={r}
          fill="none"
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - percent / 100)}
          className="stroke-sun"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-base font-black">{percent}%</span>
    </div>
  );
}

function Hero() {
  const s = useStats();
  const { settings } = useAuth();
  const dailyPercent = Math.min(100, Math.round((s.dailyMinutes / s.dailyGoalMinutes) * 100));
  const levelPercent = Math.round(((s.xp - s.levelStartXp) / (s.nextLevelXp - s.levelStartXp)) * 100);

  return (
    <div className="relative flex shrink-0 flex-col overflow-hidden rounded-3xl text-white bg-linear-to-br from-cobalt to-hero p-4 shadow-[0_5px_0_var(--color-cobalt)] lg:flex-row lg:items-center lg:gap-6 lg:px-6">
      <span className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-white/10" />
      <div className="relative flex min-w-0 flex-1 items-center gap-4">
        <Ring percent={dailyPercent} />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-white/60">Mục tiêu hôm nay</p>
          <p className="text-lg font-black leading-tight lg:text-2xl">
            {s.dailyMinutes}/{s.dailyGoalMinutes} phút
          </p>
          <p className="mt-1 flex items-center justify-between text-[11px] font-bold lg:text-xs">
            <span>Cấp {s.level}</span>
            <span className="text-white/60">
              {s.xp}/{s.nextLevelXp} XP
            </span>
          </p>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/15">
            <div className="h-full rounded-full bg-sun" style={{ width: `${levelPercent}%` }} />
          </div>
        </div>
      </div>
      <Link
        to="/study"
        className="relative mt-3 block rounded-2xl bg-sun py-2.5 text-center text-sm font-black text-onsun shadow-[0_4px_0_#c9a600] active:translate-y-1 active:shadow-none lg:mt-0 lg:shrink-0 lg:px-6 lg:py-3.5 lg:text-base"
      >
        ▶ Bắt đầu phiên {settings.focusMinutes} phút
      </Link>
    </div>
  );
}

function Stats() {
  const s = useStats();
  const stats = [
    { icon: '🔥', value: s.streak, label: 'ngày liên tiếp' },
    { icon: '🪙', value: s.coins, label: 'xu' },
    { icon: '⚡', value: s.xp, label: 'XP' },
  ];
  return (
    <div className="grid shrink-0 grid-cols-3 gap-3 lg:gap-4">
      {stats.map((x) => (
        <div key={x.label} className={`${CARD} px-2 py-2 text-center lg:flex lg:items-center lg:justify-center lg:gap-2`}>
          <p className="text-lg leading-tight">{x.icon}</p>
          <p className="text-base font-black leading-tight lg:text-xl">{x.value}</p>
          <p className="text-[10px] font-semibold text-fg/60 lg:text-xs">{x.label}</p>
        </div>
      ))}
    </div>
  );
}

const MONTHS = ['Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6', 'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12'];
const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

const isoDate = (d) => d.toLocaleDateString('sv-SE');

// Lịch tháng: ngày đã học lấy từ phiên học thật của tháng đang xem (GET /api/stats/days)
function Calendar() {
  const s = useStats();
  const today = new Date();
  const [view, setView] = useState({ y: today.getFullYear(), m: today.getMonth() });
  const [studied, setStudied] = useState(() => new Set());

  useEffect(() => {
    let alive = true;
    const from = isoDate(new Date(view.y, view.m, 1));
    const to = isoDate(new Date(view.y, view.m + 1, 0));
    getDays(from, to)
      .then(({ days }) => alive && setStudied(new Set(days.filter((d) => d.minutes > 0).map((d) => dayKey(new Date(`${d.date}T00:00:00`))))))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [view.y, view.m, s.dailyMinutes]); // học xong phiên hôm nay thì tô lại

  const offset = (new Date(view.y, view.m, 1).getDay() + 6) % 7; // tuần bắt đầu từ thứ Hai
  const total = new Date(view.y, view.m + 1, 0).getDate();
  const cells = [...Array(offset).fill(null), ...Array.from({ length: total }, (_, i) => i + 1)];
  const shift = (n) => setView(({ y, m }) => {
    const d = new Date(y, m + n, 1);
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const nav = 'flex h-8 w-8 items-center justify-center rounded-full border-2 border-paper-line text-sm font-black';

  return (
    <div className={`${CARD} flex flex-col gap-3 p-4 lg:min-h-0 lg:p-5`}>
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Tháng trước" onClick={() => shift(-1)} className={nav}>‹</button>
        <p className="text-sm font-black lg:text-lg">
          {MONTHS[view.m]} {view.y}
        </p>
        <button type="button" aria-label="Tháng sau" onClick={() => shift(1)} className={nav}>›</button>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-7 gap-y-1 text-center" style={{ gridTemplateRows: `auto repeat(${Math.ceil(cells.length / 7)}, 1fr)` }}>
        {WEEKDAYS.map((d) => (
          <span key={d} className="text-[10px] font-bold text-fg/60 lg:text-xs">{d}</span>
        ))}
        {cells.map((day, i) => {
          if (!day) return <span key={`e${i}`} />;
          const date = new Date(view.y, view.m, day);
          const done = studied.has(dayKey(date));
          const isToday = dayKey(date) === dayKey(today);
          return (
            <span key={day} className="flex items-center justify-center">
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-bold lg:h-10 lg:w-10 lg:text-sm ${
                  done ? 'border-cobalt bg-cobalt text-white' : isToday ? 'border-sun' : 'border-transparent'
                }`}
              >
                {day}
              </span>
            </span>
          );
        })}
      </div>
      <p className="flex items-center justify-center gap-2 text-[11px] font-bold text-fg/60 lg:text-xs">
        <span className="h-3 w-3 rounded-full bg-cobalt" /> Đã học · 🔥 {s.streak} ngày liên tiếp
      </p>
    </div>
  );
}

export default function HomePage() {
  // Màn hình rộng: cả trang vừa đúng một màn hình (trừ thanh tab dưới), biểu đồ và lịch co giãn theo chiều cao còn lại.
  // Cửa sổ quá thấp thì giữ chiều cao tối thiểu và cuộn; điện thoại xếp một cột.
  return (
    <div className="flex flex-col gap-4 px-4 pb-28 pt-4 md:px-8 lg:h-dvh lg:min-h-[38rem] lg:pb-[5.75rem]">
      <Header />
      <div className="flex flex-col gap-4 lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-[3fr_2fr] lg:grid-rows-[minmax(0,1fr)]">
        <div className="contents lg:flex lg:min-h-0 lg:flex-col lg:gap-4">
          <Hero />
          <Stats />
          <section id="thong-ke" className="order-last scroll-mt-2 lg:order-none lg:min-h-0 lg:flex-1">
            <StatsPanel />
          </section>
        </div>
        <Calendar />
      </div>
    </div>
  );
}
