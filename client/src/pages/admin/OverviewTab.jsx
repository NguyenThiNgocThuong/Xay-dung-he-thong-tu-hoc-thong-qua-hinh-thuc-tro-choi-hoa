import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { adminTabPath } from '../../data/adminTabs.js';
import * as adminApi from '../../api/admin.api.js';
import { errorMessage } from '../../api/http.js';
import { fmt, TH, vnd } from './ui.js';

// Tab Tổng quan: ô chỉ số toàn hệ thống và biểu đồ cột theo ngày (một chỉ số mỗi lần, chọn ở hàng nút phía trên)

const METRICS = [
  { key: 'activeUsers', label: 'Người học hoạt động', unit: 'người' },
  { key: 'minutes', label: 'Phút học', unit: 'phút' },
  { key: 'newUsers', label: 'Tài khoản mới', unit: 'tài khoản' },
  { key: 'adViews', label: 'Lượt xem quảng cáo', unit: 'lượt' },
  { key: 'revenue', label: 'Doanh thu nạp xu', unit: 'đ', money: true },
];

// to: ô bấm được, mở tab chi tiết (ô Doanh thu mở tab Doanh thu)
function Tile({ label, value, hint, tone = '', to }) {
  const body = (
    <>
      <p className="text-[11px] font-extrabold uppercase tracking-wide text-ink-400">{label}</p>
      <p className={`text-2xl font-black ${tone}`}>{value}</p>
      {hint && <p className="text-xs font-semibold text-ink-400">{hint}</p>}
      {to && <p className="mt-1 text-xs font-extrabold text-sky-500">Xem thống kê doanh thu</p>}
    </>
  );
  const cls = 'rounded-2xl border-2 border-ink-700 bg-ink-900/40 p-3';
  return to ? (
    <Link to={to} className={`${cls} block transition hover:border-gold-500`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

const dayLabel = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

// Biểu đồ cột một dãy: cột bo góc trên, khe 2px, lưới ngang mờ, tooltip khi rê/focus, có bảng thay thế
function DailyBars({ days, metric }) {
  const [hover, setHover] = useState(null);
  const values = days.map((d) => d[metric.key]);
  const max = Math.max(1, ...values);
  const nice = (() => {
    const p = 10 ** Math.floor(Math.log10(max));
    return [1, 2, 2.5, 5, 10].map((k) => k * p).find((v) => v >= max);
  })();
  const H = 180;
  const show = (v) => (metric.money ? vnd(v) : `${fmt(v)} ${metric.unit}`);
  return (
    <div className="relative">
      <div className="relative flex gap-2">
        {/* trục y: 0, nửa, đỉnh */}
        <div className="flex w-14 shrink-0 flex-col justify-between text-right text-[10px] font-bold text-ink-400" style={{ height: H }}>
          <span>{fmt(nice)}</span>
          <span>{fmt(nice / 2)}</span>
          <span>0</span>
        </div>
        <div className="relative flex-1" style={{ height: H }}>
          {[0, 0.5, 1].map((k) => (
            <div key={k} className="absolute inset-x-0 border-t border-ink-700/70" style={{ top: `${k * 100}%` }} aria-hidden />
          ))}
          <div className="absolute inset-0 flex items-end gap-[2px]">
            {days.map((d, i) => (
              <button
                key={d.date}
                type="button"
                className="group relative flex h-full flex-1 items-end focus:outline-none"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                aria-label={`${dayLabel(d.date)}: ${show(d[metric.key])}`}
              >
                <span
                  className={`w-full rounded-t-[4px] transition ${hover === i ? 'bg-sky-500' : 'bg-sky-500/80'}`}
                  style={{ height: `${(d[metric.key] / nice) * 100}%`, minHeight: d[metric.key] > 0 ? 2 : 0 }}
                />
              </button>
            ))}
          </div>
          {hover != null && (
            <div
              className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg border-2 border-ink-700 bg-ink-900 px-2 py-1 text-xs font-bold shadow-lg"
              style={{ left: `${((hover + 0.5) / days.length) * 100}%` }}
            >
              <span className="text-ink-400">{dayLabel(days[hover].date)} · </span>
              {show(days[hover][metric.key])}
            </div>
          )}
        </div>
      </div>
      <div className="ml-16 mt-1 flex gap-[2px] text-center text-[10px] font-bold text-ink-400">
        {days.map((d, i) => (
          <span key={d.date} className="flex-1">
            {i % 2 === days.length % 2 ? '' : dayLabel(d.date)}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function OverviewTab() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [metricKey, setMetricKey] = useState('activeUsers');
  const [asTable, setAsTable] = useState(false);

  useEffect(() => {
    adminApi
      .getSystemStats()
      .then(setData)
      .catch((err) => setError(errorMessage(err)));
  }, []);

  if (error) return <p className="card p-4 font-bold text-berry-500">{error}</p>;
  if (!data) return <p className="card p-4 font-bold text-ink-200">Đang tải thống kê...</p>;
  const t = data.totals;
  const metric = METRICS.find((m) => m.key === metricKey);
  const coinsIn = t.coinsStudy + t.coinsAds + t.coinsEvents + t.coinsTopup;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="Người học" value={fmt(t.users)} hint={`${t.locked} bị khóa · ${t.pending} chưa xác minh`} />
        <Tile label="Hoạt động 7 ngày" value={fmt(t.active7d)} hint={`${t.newUsers7d} tài khoản mới trong 7 ngày`} />
        <Tile label="Tổng giờ học" value={fmt(Math.round(t.minutes / 60))} hint={`${fmt(t.sessions)} phiên hoàn thành`} />
        <Tile label="Doanh thu nạp xu" value={vnd(t.revenue)} hint={`${t.topupsPending} giao dịch đang chờ · giả lập`} tone="text-gold-500" to={adminTabPath('revenue')} />
      </div>

      <div className="card p-4">
        <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-ink-400">Xu vào và ra (từ trước tới nay)</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Tile label="Từ học tập" value={fmt(t.coinsStudy)} hint={coinsIn ? `${Math.round((t.coinsStudy / coinsIn) * 100)}% tổng xu phát ra` : null} />
          <Tile label="Từ quảng cáo" value={fmt(t.coinsAds)} hint={`${fmt(t.adViews)} lượt xem có thưởng`} />
          <Tile label="Quà sự kiện" value={fmt(t.coinsEvents)} />
          <Tile label="Nạp bằng tiền" value={fmt(t.coinsTopup)} />
          <Tile label="Đã tiêu ở cửa hàng" value={fmt(t.coinsSpent)} />
        </div>
      </div>

      <div className="card space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-extrabold uppercase tracking-wide text-ink-400">{data.days.length} ngày gần nhất</p>
          <button type="button" onClick={() => setAsTable(!asTable)} className="text-xs font-extrabold text-sky-500 underline">
            {asTable ? 'Xem biểu đồ' : 'Xem dạng bảng'}
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Chọn chỉ số">
          {METRICS.map((m) => (
            <button
              key={m.key}
              type="button"
              onClick={() => setMetricKey(m.key)}
              aria-pressed={metricKey === m.key}
              className={`rounded-full border-2 px-3 py-1 text-xs font-extrabold ${metricKey === m.key ? 'border-sky-500 bg-sky-500/15 text-sky-500' : 'border-ink-700 text-ink-200'}`}
            >
              {m.label}
            </button>
          ))}
        </div>
        {asTable ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead>
                <tr>
                  <th className={TH}>Ngày</th>
                  {METRICS.map((m) => (
                    <th key={m.key} className={`${TH} text-right`}>
                      {m.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-ink-700">
                {data.days.map((d) => (
                  <tr key={d.date}>
                    <td className="py-1.5 font-bold">{dayLabel(d.date)}</td>
                    {METRICS.map((m) => (
                      <td key={m.key} className="text-right font-bold">
                        {m.money ? vnd(d[m.key]) : fmt(d[m.key])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <DailyBars days={data.days} metric={metric} />
        )}
      </div>
    </div>
  );
}
