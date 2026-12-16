/**
 * TẬP TIN: pages/StatsPage.jsx – trang Thống kê (/stats), Đợt 4.
 * VAI TRÒ: thống kê học tập theo tuần (T2–CN) và theo ngày; số liệu tính ở server từ phiên học và phần thưởng
 *   (/api/stats), không có bảng thống kê riêng.
 * HOẠT ĐỘNG: chọn tuần bằng ‹ ›, bấm một cột ngày để xem chi tiết ngày đó (các phiên, thưởng theo nguồn).
 *   Biểu đồ cột một chuỗi số liệu (phút học) nên dùng một màu; cột đạt mục tiêu ngày đổi màu kèm dấu ✓.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { errorMessage } from '../api/http.js';
import { getDay, getOverview, getWeek } from '../api/stats.api.js';
import { formatDate } from '../components/DatePicker.jsx';

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const DAY_NAMES = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
export const REWARD_LABEL = {
  session: 'Phiên học',
  task: 'Nhiệm vụ',
  goal: 'Mục tiêu',
  streak: 'Chuỗi ngày',
  level_up: 'Lên cấp',
  pet_milestone: 'Quà mốc thú cưng',
  harvest: 'Thu hoạch',
  ad: 'Xem quảng cáo',
  event: 'Quà sự kiện',
};

const toDate = (s) => new Date(`${s}T00:00:00`);
const addDays = (s, n) => {
  const d = toDate(s);
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString('sv-SE');
};
const shortDate = (s) => s.slice(8, 10) + '/' + s.slice(5, 7);
const clock = (dt) => String(dt).slice(11, 16);

// 135 phút -> "2 giờ 15 phút"
export function duration(min) {
  if (min < 60) return `${min} phút`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} giờ ${m} phút` : `${h} giờ`;
}

function Change({ value }) {
  if (value === null || value === undefined) return <span className="text-xs font-bold text-ink-400">chưa có tuần trước để so</span>;
  const up = value >= 0;
  return (
    <span className={`text-xs font-extrabold ${up ? 'text-grass-500' : 'text-berry-500'}`}>
      {up ? '▲' : '▼'} {Math.abs(value)}% so với tuần trước
    </span>
  );
}

function Tile({ icon, label, value, sub }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-bold text-ink-400">
        {icon} {label}
      </p>
      <p className="mt-1 text-2xl font-black leading-tight">{value}</p>
      {sub && <div className="mt-1">{sub}</div>}
    </div>
  );
}

// Biểu đồ cột phút học từng ngày trong tuần, có vạch mục tiêu ngày
function WeekChart({ week, selected, onSelect }) {
  const [hover, setHover] = useState(null);
  const goal = week.dailyGoalMinutes;
  const top = Math.max(goal, ...week.days.map((d) => d.minutes), 10) * 1.15;
  const goalPct = goal > 0 ? (goal / top) * 100 : null;

  return (
    <div className="relative">
      <div className="relative flex h-56 items-end gap-2 border-b-2 border-ink-700 px-1 sm:gap-4">
        {goalPct !== null && (
          <div className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-gold-500/70" style={{ bottom: `${goalPct}%` }}>
            <span className="absolute -top-5 right-0 rounded bg-ink-900 px-1 text-[11px] font-bold text-gold-500">
              Mục tiêu {goal} phút
            </span>
          </div>
        )}
        {week.days.map((d, i) => {
          const isSel = d.date === selected;
          const isFuture = d.date > week.today;
          const h = (d.minutes / top) * 100;
          return (
            <button
              key={d.date}
              type="button"
              disabled={isFuture}
              onClick={() => onSelect(d.date)}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              aria-label={`${DAY_NAMES[toDate(d.date).getDay()]} ${formatDate(d.date)}: ${d.minutes} phút, ${d.sessions} phiên`}
              className={`group relative flex h-full flex-1 items-end justify-center rounded-t-lg ${isSel ? 'bg-ink-700/60' : 'hover:bg-ink-700/30'} disabled:cursor-default`}
            >
              {d.minutes > 0 && (
                <span
                  className={`w-3/5 max-w-12 rounded-t ${d.goalReached ? 'bg-grass-500' : 'bg-sky-500'} ${isSel ? '' : 'opacity-85'}`}
                  style={{ height: `${h}%`, minHeight: 4 }}
                />
              )}
              {isSel && d.minutes > 0 && (
                <span className="absolute text-xs font-black" style={{ bottom: `calc(${h}% + 4px)` }}>
                  {d.minutes}
                </span>
              )}
              {hover === i && !isFuture && (
                <span className="pointer-events-none absolute bottom-full z-10 mb-1 w-max rounded-xl border-2 border-ink-600 bg-ink-950 px-3 py-2 text-left text-xs font-bold shadow-lg">
                  <span className="block font-black">
                    {DAY_NAMES[toDate(d.date).getDay()]} {shortDate(d.date)}
                  </span>
                  <span className="block">{duration(d.minutes)} · {d.sessions} phiên</span>
                  <span className="block text-ink-400">+{d.xp} XP · +{d.coins} xu</span>
                  {d.goalReached && <span className="block text-grass-500">✓ Đạt mục tiêu ngày</span>}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="flex gap-2 px-1 pt-2 sm:gap-4">
        {week.days.map((d, i) => (
          <span key={d.date} className={`flex-1 text-center text-[11px] font-bold leading-tight ${d.date === week.today ? 'text-sky-500' : 'text-ink-400'}`}>
            {WEEKDAYS[i]}
            <span className="block">{shortDate(d.date)}</span>
            <span className="block h-4 text-grass-500">{d.goalReached ? '✓' : ''}</span>
          </span>
        ))}
      </div>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-bold text-ink-400">
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-sky-500" /> Phút học</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-grass-500" /> ✓ Đạt mục tiêu ngày</span>
        <span>Bấm vào một ngày để xem chi tiết</span>
      </p>
    </div>
  );
}

// Bảng số liệu thay cho biểu đồ (đọc chính xác, dùng được với trình đọc màn hình)
function WeekTable({ week }) {
  return (
    <table className="w-full text-sm">
      <thead className="text-left text-xs text-ink-400">
        <tr>
          <th className="py-1">Ngày</th>
          <th className="py-1 text-right">Phút</th>
          <th className="py-1 text-right">Phiên</th>
          <th className="py-1 text-right">XP</th>
          <th className="py-1 text-right">Xu</th>
        </tr>
      </thead>
      <tbody className="font-bold">
        {week.days.map((d, i) => (
          <tr key={d.date} className="border-t border-ink-700">
            <td className="py-1.5">{WEEKDAYS[i]} {shortDate(d.date)} {d.goalReached && <span className="text-grass-500">✓</span>}</td>
            <td className="py-1.5 text-right">{d.minutes}</td>
            <td className="py-1.5 text-right">{d.sessions}</td>
            <td className="py-1.5 text-right">{d.xp}</td>
            <td className="py-1.5 text-right">{d.coins}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// Phút học theo mục tiêu: thanh ngang một màu, độ dài theo số phút
function GoalBreakdown({ items }) {
  if (items.length === 0) {
    return <p className="text-sm text-ink-400">Tuần này chưa có phiên học nào.</p>;
  }
  const max = Math.max(...items.map((g) => g.minutes));
  return (
    <ul className="space-y-3">
      {items.map((g) => (
        <li key={g.goalId ?? g.title}>
          <div className="flex items-baseline justify-between gap-3 text-sm font-bold">
            <span className={`truncate ${g.goalId ? '' : 'italic text-ink-200'}`}>{g.title}</span>
            <span className="shrink-0 text-ink-200">
              {duration(g.minutes)} · {g.sessions} phiên
            </span>
          </div>
          <div className="mt-1 h-2.5 rounded-full bg-ink-700">
            <div className="h-full rounded-full bg-sky-500" style={{ width: `${Math.max(3, (g.minutes / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function DayDetail({ date }) {
  const [day, setDay] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    setDay(null);
    getDay(date)
      .then((d) => alive && setDay(d))
      .catch((e) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, [date]);

  const title = `${DAY_NAMES[toDate(date).getDay()]}, ${formatDate(date)}`;
  if (error) return <p className="text-sm font-bold text-berry-500">{error}</p>;
  if (!day) return <p className="text-sm text-ink-400">Đang tải {title}…</p>;

  const percent = day.dailyGoalMinutes ? Math.min(100, Math.round((day.minutes / day.dailyGoalMinutes) * 100)) : 0;
  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-black">{title}</h3>
        <p className="text-sm font-bold text-ink-200">
          {duration(day.minutes)} / mục tiêu {day.dailyGoalMinutes} phút
          {day.goalReached && <span className="text-grass-500"> · ✓ Đạt</span>}
        </p>
        <div className="mt-2 h-2.5 rounded-full bg-ink-700">
          <div className={`h-full rounded-full ${day.goalReached ? 'bg-grass-500' : 'bg-sky-500'}`} style={{ width: `${percent}%` }} />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-ink-900 p-2"><p className="text-lg font-black">{day.sessions.length}</p><p className="text-[11px] font-bold text-ink-400">phiên</p></div>
        <div className="rounded-xl bg-ink-900 p-2"><p className="text-lg font-black text-sky-500">+{day.xp}</p><p className="text-[11px] font-bold text-ink-400">XP</p></div>
        <div className="rounded-xl bg-ink-900 p-2"><p className="text-lg font-black text-gold-500">+{day.coins}</p><p className="text-[11px] font-bold text-ink-400">xu</p></div>
      </div>

      <div>
        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-400">Các phiên học</p>
        {day.sessions.length === 0 ? (
          <p className="text-sm text-ink-400">Không có phiên học nào trong ngày này.</p>
        ) : (
          <ul className="space-y-2">
            {day.sessions.map((s) => (
              <li key={s.id} className="flex items-center gap-3 rounded-xl bg-ink-900 px-3 py-2 text-sm">
                <span className="font-mono text-xs font-bold text-ink-400">
                  {clock(s.startedAt)}–{clock(s.endedAt)}
                </span>
                <span className="min-w-0 flex-1 truncate font-bold">
                  {s.task ?? <span className="italic text-ink-200">Học tự do</span>}
                  {s.goal && <span className="block truncate text-xs font-semibold text-ink-400">{s.goal}</span>}
                </span>
                <span className="shrink-0 font-black">{s.minutes}′</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {day.rewards.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-400">Phần thưởng nhận được</p>
          <ul className="space-y-1 text-sm font-bold">
            {day.rewards.map((r) => (
              <li key={r.type} className="flex justify-between">
                <span>{REWARD_LABEL[r.type] ?? r.type} ×{r.count}</span>
                <span className="text-ink-200">
                  {r.xp > 0 && <span className="text-sky-500">+{r.xp} XP </span>}
                  {r.coins > 0 && <span className="text-gold-500">+{r.coins} xu</span>}
                  {!r.xp && !r.coins && 'quà vật phẩm'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {day.tasksCompleted > 0 && <p className="text-sm font-bold text-grass-500">✓ Hoàn thành {day.tasksCompleted} nhiệm vụ</p>}
    </div>
  );
}

export default function StatsPage() {
  const [anchor, setAnchor] = useState(null); // một ngày bất kỳ trong tuần đang xem; null = tuần này
  const [week, setWeek] = useState(null);
  const [overview, setOverview] = useState(null);
  const [selected, setSelected] = useState(null);
  const [asTable, setAsTable] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    getOverview().then(setOverview).catch(() => {});
  }, []);

  useEffect(() => {
    let alive = true;
    getWeek(anchor ?? undefined)
      .then((w) => {
        if (!alive) return;
        setWeek(w);
        // Tuần này thì chọn hôm nay; tuần khác thì chọn ngày học nhiều nhất (hoặc Thứ Hai)
        setSelected(w.today >= w.start && w.today <= w.end ? w.today : (w.totals.bestDay?.date ?? w.start));
      })
      .catch((e) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, [anchor]);

  if (error) return <p className="card mt-4 p-5 font-bold text-berry-500">{error}</p>;
  if (!week) return <p className="mt-6 text-center text-ink-400">Đang tải thống kê…</p>;

  const isThisWeek = week.today >= week.start && week.today <= week.end;
  const t = week.totals;
  const nav = 'flex h-9 w-9 items-center justify-center rounded-full border-2 border-ink-700 font-black disabled:opacity-30';

  return (
    <div className="space-y-4 pt-2">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-black">Thống kê</h1>
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Tuần trước" className={nav} onClick={() => setAnchor(addDays(week.start, -7))}>‹</button>
          <span className="min-w-36 text-center text-sm font-extrabold">
            {isThisWeek ? 'Tuần này' : 'Tuần'} · {shortDate(week.start)}–{shortDate(week.end)}
          </span>
          <button type="button" aria-label="Tuần sau" className={nav} disabled={isThisWeek} onClick={() => setAnchor(addDays(week.start, 7))}>›</button>
          {!isThisWeek && (
            <button type="button" className="btn btn-ghost px-3 py-1.5 text-xs" onClick={() => setAnchor(null)}>
              Về tuần này
            </button>
          )}
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile icon="⏱️" label="Thời gian học" value={duration(t.minutes)} sub={<Change value={week.change.minutes} />} />
        <Tile icon="🍅" label="Số phiên" value={t.sessions} sub={<Change value={week.change.sessions} />} />
        <Tile
          icon="🎯"
          label="Ngày đạt mục tiêu"
          value={`${t.goalDays}/7`}
          sub={<span className="text-xs font-bold text-ink-400">mục tiêu {week.dailyGoalMinutes} phút/ngày · <Link to="/profile" className="text-sky-500">đổi</Link></span>}
        />
        <Tile icon="⚡" label="XP · xu kiếm được" value={`${t.xp} · ${t.coins}`} sub={<Change value={week.change.xp} />} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <section className="card space-y-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-black">Phút học mỗi ngày</h2>
              <p className="text-xs font-bold text-ink-400">
                {t.studyDays} ngày có học · trung bình {t.averageMinutes} phút/ngày
                {t.bestDay && ` · nhiều nhất ${DAY_NAMES[toDate(t.bestDay.date).getDay()]} (${t.bestDay.minutes} phút)`}
              </p>
            </div>
            <button type="button" className="shrink-0 text-xs font-bold text-sky-500" onClick={() => setAsTable((v) => !v)}>
              {asTable ? 'Xem biểu đồ' : 'Xem dạng bảng'}
            </button>
          </div>
          {asTable ? <WeekTable week={week} /> : <WeekChart week={week} selected={selected} onSelect={setSelected} />}
        </section>

        <section className="card p-5">{selected && <DayDetail date={selected} />}</section>
      </div>

      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <section className="card space-y-3 p-5">
          <h2 className="font-black">Thời gian theo mục tiêu</h2>
          <GoalBreakdown items={week.byGoal} />
          {t.tasksCompleted > 0 && <p className="text-sm font-bold text-grass-500">✓ Tuần này hoàn thành {t.tasksCompleted} nhiệm vụ</p>}
        </section>

        {overview && (
          <section className="card space-y-3 p-5">
            <h2 className="font-black">Từ trước tới nay</h2>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              {[
                ['Tổng thời gian', duration(overview.minutes)],
                ['Tổng số phiên', overview.sessions],
                ['Số ngày có học', overview.studyDays],
                ['Chuỗi dài nhất', `${overview.longestStreak} ngày`],
                ['Mục tiêu đã xong', overview.goalsCompleted],
                ['Nhiệm vụ đã xong', overview.tasksCompleted],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl bg-ink-900 p-3">
                  <dt className="text-xs font-bold text-ink-400">{k}</dt>
                  <dd className="text-lg font-black">{v}</dd>
                </div>
              ))}
            </dl>
            {overview.firstDay && <p className="text-xs font-bold text-ink-400">Phiên học đầu tiên: {formatDate(overview.firstDay)}</p>}
          </section>
        )}
      </div>
    </div>
  );
}
