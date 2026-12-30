import { useEffect, useState } from 'react';
import * as adminApi from '../../api/admin.api.js';
import { errorMessage } from '../../api/http.js';
import { fmt, TH, vnd } from './ui.js';

// Tab Doanh thu: doanh thu nạp xu theo kỳ (7/30/90 ngày, 12 tháng): ô chỉ số so với kỳ trước, biểu đồ thực thu theo
// ngày/tháng, cơ cấu theo gói xu và cách thanh toán, người nạp nhiều nhất. Thanh toán là giả lập/sandbox, không có tiền thật.

const RANGE_LABEL = { '7d': '7 ngày', '30d': '30 ngày', '90d': '90 ngày', '12m': '12 tháng' };
const METHOD_LABEL = { demo: 'Giả lập', momo: 'MoMo (sandbox)', zalopay: 'ZaloPay (sandbox)' };

// 1.250.000 -> "1,3tr", 20.000 -> "20k": nhãn trục gọn
const short = (n) => (n >= 1e6 ? `${(n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}tr` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n));
const keyLabel = (k, monthly) => (monthly ? `T${Number(k.slice(5, 7))}/${k.slice(2, 4)}` : `${k.slice(8, 10)}/${k.slice(5, 7)}`);

function Change({ value }) {
  if (value == null) return <span className="text-ink-400">chưa có số liệu kỳ trước để so sánh</span>;
  const up = value >= 0;
  return (
    <span className={up ? 'text-grass-500' : 'text-berry-500'}>
      {up ? 'Tăng' : 'Giảm'} {Math.abs(value).toLocaleString('vi-VN')}% so với kỳ trước
    </span>
  );
}

function Tile({ label, value, hint }) {
  return (
    <div className="rounded-2xl border-2 border-ink-700 bg-ink-900/40 p-3">
      <p className="text-[11px] font-extrabold uppercase tracking-wide text-ink-400">{label}</p>
      <p className="text-2xl font-black">{value}</p>
      {hint && <p className="text-xs font-semibold text-ink-400">{hint}</p>}
    </div>
  );
}

// Cột thực thu mỗi ngày/tháng: một màu, khe 2px, bo góc trên, lưới mờ, tooltip khi rê/focus
function RevenueBars({ series, monthly }) {
  const [hover, setHover] = useState(null);
  const max = Math.max(1, ...series.map((s) => s.net));
  const nice = (() => {
    const p = 10 ** Math.floor(Math.log10(max));
    return [1, 2, 2.5, 5, 10].map((k) => k * p).find((v) => v >= max);
  })();
  const H = 200;
  // nhãn trục x thưa dần theo số cột để không chồng nhau
  const step = Math.ceil(series.length / 7); // tối đa ~7 nhãn: vừa cả màn hình điện thoại
  const h = hover != null ? series[hover] : null;
  return (
    <div>
      <div className="flex gap-2">
        <div className="flex w-12 shrink-0 flex-col justify-between text-right text-[10px] font-bold text-ink-400" style={{ height: H }}>
          <span>{short(nice)}</span>
          <span>{short(nice / 2)}</span>
          <span>0</span>
        </div>
        <div className="relative flex-1" style={{ height: H }}>
          {[0, 0.5, 1].map((k) => (
            <div key={k} className="absolute inset-x-0 border-t border-ink-700/70" style={{ top: `${k * 100}%` }} aria-hidden />
          ))}
          <div className="absolute inset-0 flex items-end gap-[2px]">
            {series.map((s, i) => (
              <button
                key={s.key}
                type="button"
                className="relative flex h-full flex-1 items-end focus:outline-none"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                aria-label={`${keyLabel(s.key, monthly)}: ${vnd(s.net)}, ${s.orders} giao dịch`}
              >
                <span
                  className={`w-full rounded-t-[4px] transition ${hover === i ? 'bg-gold-500' : 'bg-gold-500/80'}`}
                  style={{ height: `${(s.net / nice) * 100}%`, minHeight: s.net > 0 ? 2 : 0 }}
                />
              </button>
            ))}
          </div>
          {h && (
            <div
              className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg border-2 border-ink-700 bg-ink-900 px-2.5 py-1.5 text-xs font-bold shadow-lg"
              style={{ left: `${Math.min(90, Math.max(10, ((hover + 0.5) / series.length) * 100))}%` }}
            >
              <p className="text-ink-400">{keyLabel(h.key, monthly)}</p>
              <p>Thực thu {vnd(h.net)}</p>
              <p className="text-ink-400">
                {h.orders} giao dịch{h.refunded ? ` · đã hoàn ${vnd(h.refunded)}` : ''}
              </p>
            </div>
          )}
        </div>
      </div>
      <div className="ml-14 mt-1 flex gap-[2px] text-center text-[10px] font-bold text-ink-400">
        {series.map((s, i) => (
          <span key={s.key} className="flex-1 overflow-visible whitespace-nowrap">
            {(series.length - 1 - i) % step === 0 ? keyLabel(s.key, monthly) : ''}
          </span>
        ))}
      </div>
    </div>
  );
}

// Cơ cấu: thanh ngang một màu theo tỉ trọng thực thu, số tiền và tỉ lệ in bằng chữ thường
function Breakdown({ title, rows, total, empty }) {
  return (
    <div className="card space-y-3 p-4">
      <p className="text-xs font-extrabold uppercase tracking-wide text-ink-400">{title}</p>
      {rows.length === 0 ? (
        <p className="text-sm font-bold text-ink-400">{empty}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => {
            const share = total ? Math.round((r.revenue / total) * 100) : 0;
            return (
              <li key={r.key}>
                <div className="flex items-baseline justify-between gap-2 text-sm font-bold">
                  <span className="min-w-0 truncate">{r.label}</span>
                  <span className="shrink-0">
                    {vnd(r.revenue)} <span className="text-ink-400">· {share}%</span>
                  </span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-ink-700/60">
                  <div className="h-2 rounded-full bg-gold-500" style={{ width: `${Math.max(share, 2)}%` }} />
                </div>
                <p className="mt-0.5 text-xs font-semibold text-ink-400">{r.hint}</p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function RevenueTab() {
  const [range, setRange] = useState('30d');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [asTable, setAsTable] = useState(false);

  useEffect(() => {
    setError('');
    adminApi
      .getRevenue(range)
      .then(setData)
      .catch((err) => setError(errorMessage(err)));
  }, [range]);

  if (error) return <p className="card p-4 font-bold text-berry-500">{error}</p>;
  if (!data) return <p className="card p-4 font-bold text-ink-200">Đang tải doanh thu...</p>;
  const t = data.totals;
  const c = t.created;
  const period = `${RANGE_LABEL[data.range]} (${data.from.split('-').reverse().join('/')} – ${data.to.split('-').reverse().join('/')})`;

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <p className="font-extrabold">Doanh thu nạp xu · {period}</p>
          <p className="text-xs font-semibold text-ink-400">Thanh toán giả lập và sandbox, không có tiền thật. Số liệu chỉ để minh họa.</p>
        </div>
        <div className="flex gap-1.5" role="group" aria-label="Chọn kỳ">
          {data.ranges.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              aria-pressed={range === r}
              className={`rounded-full border-2 px-3 py-1 text-xs font-extrabold ${range === r ? 'border-sky-500 bg-sky-500/15 text-sky-500' : 'border-ink-700 text-ink-200'}`}
            >
              {RANGE_LABEL[r]}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border-2 border-gold-500/60 bg-ink-900/40 p-3 sm:col-span-2 lg:col-span-1">
          <p className="text-[11px] font-extrabold uppercase tracking-wide text-ink-400">Thực thu</p>
          <p className="text-2xl font-black">{vnd(t.net)}</p>
          <p className="text-xs font-semibold">
            <Change value={data.change.net} />
          </p>
          {t.refunded > 0 && <p className="text-xs font-semibold text-ink-400">Gộp {vnd(t.gross)}, đã hoàn {vnd(t.refunded)}</p>}
        </div>
        <Tile label="Giao dịch thành công" value={fmt(t.orders - t.refunds)} hint={`${fmt(t.coins)} xu đã bán${t.refunds ? ` · ${t.refunds} giao dịch đã hoàn` : ''}`} />
        <Tile label="Trung bình mỗi giao dịch" value={vnd(t.avgOrder)} />
        <Tile
          label="Người nạp"
          value={fmt(t.payers)}
          hint={t.learners ? `${(Math.round((t.payers / t.learners) * 1000) / 10).toLocaleString('vi-VN')}% trên ${fmt(t.learners)} người học` : null}
        />
        <Tile
          label="Tỉ lệ thanh toán thành công"
          value={t.successRate == null ? '–' : `${t.successRate.toLocaleString('vi-VN')}%`}
          hint={`${fmt(c.total)} đơn tạo: ${c.cancelled} hủy, ${c.expired} bỏ dở${c.pending ? `, ${c.pending} đang chờ` : ''}`}
        />
      </div>

      <div className="card space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-extrabold uppercase tracking-wide text-ink-400">Thực thu theo {data.monthly ? 'tháng' : 'ngày'}</p>
          <button type="button" onClick={() => setAsTable(!asTable)} className="text-xs font-extrabold text-sky-500 underline">
            {asTable ? 'Xem biểu đồ' : 'Xem dạng bảng'}
          </button>
        </div>
        {asTable ? (
          <div className="max-h-80 overflow-auto">
            <table className="w-full min-w-[420px] text-left text-sm">
              <thead className="sticky top-0 bg-ink-800">
                <tr>
                  <th className={TH}>{data.monthly ? 'Tháng' : 'Ngày'}</th>
                  <th className={`${TH} text-right`}>Thực thu</th>
                  <th className={`${TH} text-right`}>Giao dịch</th>
                  <th className={`${TH} text-right`}>Đã hoàn</th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-ink-700">
                {[...data.series].reverse().map((s) => (
                  <tr key={s.key}>
                    <td className="py-1.5 font-bold">{keyLabel(s.key, data.monthly)}</td>
                    <td className="text-right font-bold">{vnd(s.net)}</td>
                    <td className="text-right font-bold">{fmt(s.orders)}</td>
                    <td className="text-right font-bold">{s.refunded ? vnd(s.refunded) : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <RevenueBars series={data.series} monthly={data.monthly} />
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Breakdown
          title="Theo gói xu"
          total={t.net}
          empty="Chưa có giao dịch trong kỳ."
          rows={data.packages.map((p) => ({ key: p.id, label: p.name, revenue: p.revenue, hint: `${p.orders} giao dịch · giá ${vnd(p.priceVnd)}` }))}
        />
        <Breakdown
          title="Theo cách thanh toán"
          total={t.net}
          empty="Chưa có giao dịch trong kỳ."
          rows={data.methods.map((m) => ({ key: m.method, label: METHOD_LABEL[m.method] ?? m.method, revenue: m.revenue, hint: `${m.orders} giao dịch` }))}
        />
        <div className="card space-y-3 p-4">
          <p className="text-xs font-extrabold uppercase tracking-wide text-ink-400">Người nạp nhiều nhất</p>
          {data.payers.length === 0 ? (
            <p className="text-sm font-bold text-ink-400">Chưa có giao dịch trong kỳ.</p>
          ) : (
            <ol className="space-y-2">
              {data.payers.map((p, i) => (
                <li key={p.id} className="flex items-center gap-3 rounded-xl bg-ink-700/40 px-3 py-2">
                  <span className="w-5 text-center text-sm font-black text-ink-400">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-extrabold">{p.displayName}</p>
                    <p className="truncate text-xs font-semibold text-ink-400">
                      {p.email} · {p.orders} giao dịch
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-black">{vnd(p.revenue)}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}
