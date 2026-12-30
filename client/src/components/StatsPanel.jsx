/**
 * TẬP TIN: components/StatsPanel.jsx – biểu đồ "Phút học mỗi ngày" của tuần này ở Trang chủ, Đợt 4; nút "Xem chi tiết" mở
 *   trang thống kê đầy đủ (pages/StatsPage.jsx), trang đó dùng lại WeekChart/WeekTable ở đây.
 * HOẠT ĐỘNG: số liệu tính ở server từ phiên học và phần thưởng (GET /api/stats/week). Rê hoặc bấm vào một cột để xem
 *   phút, số phiên, XP, xu của ngày đó. Cột đôi: tuần này (xanh dương) cạnh tuần trước (xám) cùng thứ; ngày đạt mục tiêu có dấu ✓.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { errorMessage } from '../api/http.js';
import { getWeek } from '../api/stats.api.js';
import { formatDate } from './DatePicker.jsx';

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
export const DAY_NAMES = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
export const toDate = (s) => new Date(`${s}T00:00:00`);
export const shortDate = (s) => s.slice(8, 10) + '/' + s.slice(5, 7);

// 135 phút -> "2 giờ 15 phút"
export function duration(min) {
  if (min < 60) return `${min} phút`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} giờ ${m} phút` : `${h} giờ`;
}

// Biểu đồ cột đôi: mỗi thứ trong tuần một cặp cột, tuần này (xanh dương) cạnh tuần trước (xám) cùng thứ, cùng một trục
// phút; vạch mục tiêu ngày nét đứt, dấu ✓ dưới ngày đạt mục tiêu. Rê/bấm một ngày để xem chi tiết và chênh lệch.
// fill: vùng cột co giãn theo chiều cao khung chứa (từ màn hình lg) thay vì cao cố định.
export function WeekChart({ week, selected, onSelect, fill = false }) {
  const [hover, setHover] = useState(null);
  const goal = week.dailyGoalMinutes;
  const prevDays = week.previous?.days ?? [];
  const top = Math.max(goal, ...week.days.map((d) => d.minutes), ...prevDays.map((d) => d.minutes), 10) * 1.15;
  const goalPct = goal > 0 ? (goal / top) * 100 : null;
  const pct = (m) => (m / top) * 100;
  // Tuần đang xem có hôm nay thì gọi "Tuần này/Tuần trước", xem tuần khác thì ghi rõ khoảng ngày
  const isCurrent = week.start <= week.today && week.today <= week.end;
  const thisLabel = isCurrent ? 'Tuần này' : `Tuần ${shortDate(week.start)}–${shortDate(week.end)}`;
  const prevLabel = isCurrent || !week.previous ? 'Tuần trước' : `Tuần ${shortDate(week.previous.start)}–${shortDate(week.previous.end)}`;

  return (
    <div className={`relative ${fill ? 'lg:flex lg:min-h-0 lg:flex-1 lg:flex-col' : ''}`}>
      <div className={`relative flex h-56 ${fill ? 'lg:h-auto lg:min-h-24 lg:flex-1' : ''} items-end gap-2 border-b-2 border-ink-700 px-1 sm:gap-4`}>
        {goalPct !== null && (
          <div className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-gold-500/70" style={{ bottom: `${goalPct}%` }}>
            <span className="absolute -top-5 right-0 rounded bg-ink-900 px-1 text-[11px] font-bold text-gold-500">
              Mục tiêu {goal} phút
            </span>
          </div>
        )}
        {week.days.map((d, i) => {
          const before = prevDays[i];
          const isSel = d.date === selected;
          const isFuture = d.date > week.today;
          const diff = before ? d.minutes - before.minutes : null;
          return (
            <button
              key={d.date}
              type="button"
              onClick={() => !isFuture && onSelect(d.date)}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              aria-label={`${DAY_NAMES[toDate(d.date).getDay()]} ${formatDate(d.date)}: ${thisLabel} ${isFuture ? 'chưa tới' : `${d.minutes} phút`}, ${prevLabel} ${before?.minutes ?? 0} phút`}
              className={`group relative flex h-full flex-1 items-end justify-center gap-[2px] rounded-t-lg ${isSel ? 'bg-ink-700/60' : 'hover:bg-ink-700/30'} ${isFuture ? 'cursor-default' : ''}`}
            >
              {/* cột trái: tuần trước (nền so sánh), cột phải: tuần này */}
              <span className="flex h-full w-2/5 max-w-6 items-end">
                {before?.minutes > 0 && <span className="w-full rounded-t-[4px] bg-ink-400/70" style={{ height: `${pct(before.minutes)}%`, minHeight: 4 }} />}
              </span>
              <span className="relative flex h-full w-2/5 max-w-6 items-end">
                {d.minutes > 0 && <span className={`w-full rounded-t-[4px] bg-sky-500 ${isSel ? '' : 'opacity-90'}`} style={{ height: `${pct(d.minutes)}%`, minHeight: 4 }} />}
                {isSel && d.minutes > 0 && (
                  <span className="absolute left-1/2 -translate-x-1/2 text-xs font-black" style={{ bottom: `calc(${pct(d.minutes)}% + 4px)` }}>
                    {d.minutes}
                  </span>
                )}
              </span>
              {hover === i && (
                <span className="pointer-events-none absolute bottom-full z-10 mb-1 w-max rounded-xl border-2 border-ink-600 bg-ink-950 px-3 py-2 text-left text-xs font-bold shadow-lg">
                  <span className="block font-black">
                    {DAY_NAMES[toDate(d.date).getDay()]} {shortDate(d.date)}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" />
                    {thisLabel}: {isFuture ? 'chưa tới' : `${duration(d.minutes)} · ${d.sessions} phiên`}
                  </span>
                  {!isFuture && <span className="block pl-4 text-ink-400">+{d.xp} XP · +{d.coins} xu</span>}
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-ink-400/70" />
                    {prevLabel} ({shortDate(before?.date ?? d.date)}): {duration(before?.minutes ?? 0)}
                  </span>
                  {!isFuture && diff !== null && diff !== 0 && (
                    <span className={`block ${diff > 0 ? 'text-grass-500' : 'text-berry-500'}`}>
                      {diff > 0 ? 'Nhiều hơn' : 'Ít hơn'} {duration(Math.abs(diff))} so với tuần trước đó
                    </span>
                  )}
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
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-sky-500" /> {thisLabel}</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-ink-400/70" /> {prevLabel}</span>
        <span className="flex items-center gap-1.5"><span className="w-4 border-t-2 border-dashed border-gold-500/70" /> Mục tiêu ngày</span>
        <span className="text-grass-500">✓ Đạt mục tiêu</span>
        <span>Rê hoặc bấm vào một ngày để xem chi tiết</span>
      </p>
    </div>
  );
}

// Bảng số liệu thay cho biểu đồ (đọc chính xác, dùng được với trình đọc màn hình)
export function WeekTable({ week }) {
  return (
    <table className="w-full text-sm">
      <thead className="text-left text-xs text-ink-400">
        <tr>
          <th className="py-1">Ngày</th>
          <th className="py-1 text-right">Phút</th>
          <th className="py-1 text-right">Tuần trước</th>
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
            <td className="py-1.5 text-right text-ink-400">{week.previous?.days?.[i]?.minutes ?? 0}</td>
            <td className="py-1.5 text-right">{d.sessions}</td>
            <td className="py-1.5 text-right">{d.xp}</td>
            <td className="py-1.5 text-right">{d.coins}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function StatsPanel() {
  const [week, setWeek] = useState(null);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    getWeek()
      .then((w) => {
        if (!alive) return;
        setWeek(w);
        setSelected(w.today);
      })
      .catch((e) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, []);

  if (error) return <p className="card p-5 font-bold text-berry-500">{error}</p>;
  if (!week) return <p className="text-center text-ink-400">Đang tải thống kê…</p>;

  const t = week.totals;
  return (
    <div className="card flex flex-col gap-4 p-4 lg:h-full lg:gap-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-black">Phút học mỗi ngày</h2>
          <p className="text-xs font-bold text-ink-400">
            {t.studyDays} ngày có học · trung bình {t.averageMinutes} phút/ngày
            {t.bestDay && ` · nhiều nhất ${DAY_NAMES[toDate(t.bestDay.date).getDay()]} (${t.bestDay.minutes} phút)`}
          </p>
        </div>
        <Link to="/stats" className="shrink-0 text-xs font-extrabold text-sky-500">Xem chi tiết →</Link>
      </div>
      <WeekChart week={week} selected={selected} onSelect={setSelected} fill />
    </div>
  );
}
