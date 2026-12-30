import { useCallback, useEffect, useState } from 'react';
import * as adminApi from '../../api/admin.api.js';
import { fmt, INPUT, LABEL, MINI, pageCount, TH, timeText, useRunner, vnd } from './ui.js';

// Tab Nạp xu: gói nạp (giá, xu, xu tặng thêm) và giao dịch nạp (thanh toán giả lập): xác nhận tay, hoàn tiền

const STATUS = {
  pending: { text: 'Chờ thanh toán', cls: 'text-gold-500' },
  paid: { text: 'Thành công', cls: 'text-grass-500' },
  cancelled: { text: 'Đã hủy', cls: 'text-ink-400' },
  refunded: { text: 'Đã hoàn tiền', cls: 'text-berry-500' },
};
const METHOD_NAMES = { demo: 'Giả lập', momo: 'MoMo sandbox', zalopay: 'ZaloPay sandbox' };
const EMPTY = { name: '', priceVnd: '', coins: '', bonusCoins: '0', isActive: true };

function PackageForm({ initial, busy, onSubmit, onCancel }) {
  const [form, setForm] = useState(initial);
  const editing = Boolean(initial.id);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  return (
    <form
      className="space-y-2 rounded-2xl bg-ink-900/40 p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const ok = await onSubmit({
          name: form.name,
          priceVnd: Number(form.priceVnd),
          coins: Number(form.coins),
          bonusCoins: Number(form.bonusCoins || 0),
          isActive: form.isActive,
        });
        if (ok && !editing) setForm(EMPTY);
      }}
    >
      <p className="text-sm font-extrabold">{editing ? `Sửa gói #${initial.id}` : 'Thêm gói nạp'}</p>
      <label className={LABEL}>
        Tên gói
        <input className={INPUT} required maxLength={100} value={form.name} onChange={set('name')} />
      </label>
      <div className="grid grid-cols-3 gap-2">
        <label className={LABEL}>
          Giá (đồng)
          <input className={INPUT} required type="number" min={1000} step={1000} value={form.priceVnd} onChange={set('priceVnd')} />
        </label>
        <label className={LABEL}>
          Xu
          <input className={INPUT} required type="number" min={1} value={form.coins} onChange={set('coins')} />
        </label>
        <label className={LABEL}>
          Tặng thêm
          <input className={INPUT} type="number" min={0} value={form.bonusCoins} onChange={set('bonusCoins')} />
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm font-bold text-ink-200">
        <input type="checkbox" checked={form.isActive} onChange={set('isActive')} /> Đang bán
      </label>
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="btn btn-green !py-2 text-xs">
          {editing ? 'Lưu' : 'Thêm gói'}
        </button>
        {editing && (
          <button type="button" onClick={onCancel} className="btn btn-ghost !py-2 text-xs">
            Hủy
          </button>
        )}
      </div>
    </form>
  );
}

export default function TopupsTab({ notify }) {
  const { busy, run } = useRunner(notify);
  const [packages, setPackages] = useState([]);
  const [editing, setEditing] = useState(null);
  const [filters, setFilters] = useState({ q: '', status: '' });
  const [query, setQuery] = useState({ q: '', status: '', page: 1 });
  const [data, setData] = useState(null);

  const loadPackages = useCallback(async () => setPackages(await adminApi.listPackages()), []);
  const loadTopups = useCallback(async () => {
    const params = Object.fromEntries(Object.entries(query).filter(([, v]) => v !== ''));
    setData(await adminApi.listTopups(params));
  }, [query]);
  useEffect(() => {
    loadPackages().catch(() => {});
  }, [loadPackages]);
  useEffect(() => {
    loadTopups().catch(() => {});
  }, [loadTopups]);
  const reload = async () => {
    await Promise.all([loadPackages(), loadTopups()]);
  };
  const pages = data ? pageCount(data.total, data.pageSize) : 1;

  return (
    <div className="space-y-4">
      <p className="card border-gold-500/60 p-3 text-sm font-bold text-gold-500">
        Thanh toán giả lập: người học tự bấm "Xác nhận đã thanh toán" để mô phỏng giao dịch thành công, không có tiền thật. Doanh thu chỉ để minh họa.
      </p>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="card space-y-3 p-4">
          <p className="text-xs font-extrabold uppercase tracking-wide text-ink-400">Gói nạp</p>
          <ul className="space-y-2">
            {packages.map((p) => (
              <li key={p.id} className={`flex items-center gap-2 rounded-xl bg-ink-700/60 px-3 py-2 text-sm ${p.isActive ? '' : 'opacity-60'}`}>
                <div className="min-w-0 flex-1">
                  <p className="font-extrabold">
                    {p.name} · <span className="text-gold-500">{vnd(p.priceVnd)}</span>
                  </p>
                  <p className="text-xs font-semibold text-ink-200">
                    {p.coins} xu{p.bonusCoins ? ` + ${p.bonusCoins} tặng` : ''} · đã bán {p.sold}
                    {p.isActive ? '' : ' · ngừng bán'}
                  </p>
                </div>
                <button type="button" onClick={() => setEditing(p)} className={MINI}>
                  Sửa
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    window.confirm(`Xóa gói "${p.name}"? Gói đã có giao dịch chỉ bị ngừng bán.`) &&
                    run(() => adminApi.deletePackage(p.id), (r) => (r.deactivated ? `"${p.name}" đã có giao dịch nên chỉ ngừng bán` : `Đã xóa "${p.name}"`), loadPackages)
                  }
                  className={`${MINI} !text-berry-500`}
                >
                  Xóa
                </button>
              </li>
            ))}
          </ul>
          <PackageForm
            key={editing?.id ?? 'new'}
            busy={busy}
            initial={editing ? { ...editing, priceVnd: String(editing.priceVnd), coins: String(editing.coins), bonusCoins: String(editing.bonusCoins) } : EMPTY}
            onCancel={() => setEditing(null)}
            onSubmit={(body) =>
              editing
                ? run(() => adminApi.updatePackage(editing.id, body), 'Đã lưu gói nạp', async () => {
                    setEditing(null);
                    await loadPackages();
                  })
                : run(() => adminApi.createPackage(body), 'Đã thêm gói nạp', loadPackages)
            }
          />
        </div>

        <div className="card space-y-3 overflow-x-auto p-4">
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              setQuery({ ...filters, page: 1 });
            }}
          >
            <input
              className={`${INPUT} !w-auto flex-1`}
              placeholder="Tìm theo mã giao dịch hoặc email"
              value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value })}
              aria-label="Tìm giao dịch"
            />
            <select
              className={`${INPUT} !w-auto`}
              value={filters.status}
              aria-label="Lọc trạng thái"
              onChange={(e) => {
                const next = { ...filters, status: e.target.value };
                setFilters(next);
                setQuery({ ...next, page: 1 });
              }}
            >
              <option value="">Mọi trạng thái</option>
              {Object.entries(STATUS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.text}
                </option>
              ))}
            </select>
            <button type="submit" className="btn btn-blue !px-4 !py-2 text-xs">
              Tìm
            </button>
          </form>
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr>
                <th className={TH}>Mã</th>
                <th className={TH}>Người nạp</th>
                <th className={`${TH} text-right`}>Số tiền</th>
                <th className={`${TH} text-right`}>Xu</th>
                <th className={`${TH} pl-3`}>Trạng thái</th>
                <th className={`${TH} pl-3`}>Thời gian</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y-2 divide-ink-700">
              {(data?.topups ?? []).map((t) => (
                <tr key={t.id}>
                  <td className="py-2 font-mono text-xs font-bold" title={t.gatewayTransId ? `Mã giao dịch của cổng: ${t.gatewayTransId}` : undefined}>
                    {t.code}
                    <span className="block font-sans text-[11px] font-semibold text-ink-400">{METHOD_NAMES[t.method]}</span>
                  </td>
                  <td>
                    <p className="font-bold">{t.user.displayName}</p>
                    <p className="text-xs text-ink-400">{t.user.email}</p>
                  </td>
                  <td className="text-right font-bold">{vnd(t.amountVnd)}</td>
                  <td className="text-right font-bold text-gold-500">{fmt(t.coins)}</td>
                  <td className={`pl-3 font-extrabold ${STATUS[t.status]?.cls}`} title={t.note ?? undefined}>
                    {STATUS[t.status]?.text}
                    {t.note && <span className="block max-w-[10rem] truncate text-[11px] font-semibold text-ink-400">{t.note}</span>}
                  </td>
                  <td className="pl-3 text-xs font-bold text-ink-400">{timeText(t.paidAt ?? t.createdAt)}</td>
                  <td className="whitespace-nowrap text-right">
                    {t.status === 'pending' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => window.confirm(`Xác nhận giao dịch ${t.code} đã thanh toán và cộng ${t.coins} xu?`) && run(() => adminApi.confirmTopup(t.id), `Đã xác nhận ${t.code}`, reload)}
                        className={`${MINI} !border-grass-500 !text-grass-500`}
                      >
                        Xác nhận
                      </button>
                    )}
                    {t.status === 'paid' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          const note = window.prompt(`Hoàn tiền ${t.code} và trừ lại ${t.coins} xu. Lý do:`);
                          if (note && note.trim().length >= 3) run(() => adminApi.refundTopup(t.id, note.trim()), `Đã hoàn tiền ${t.code}`, reload);
                        }}
                        className={`${MINI} !text-berry-500`}
                      >
                        Hoàn tiền
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {data && data.topups.length === 0 && <p className="text-sm font-bold text-ink-400">Chưa có giao dịch nào.</p>}
          <div className="flex items-center justify-between text-xs font-bold text-ink-400">
            <span>{data ? `${fmt(data.total)} giao dịch` : ''}</span>
            <span className="flex items-center gap-2">
              <button type="button" className={MINI} disabled={query.page <= 1} onClick={() => setQuery({ ...query, page: query.page - 1 })}>
                ← Trước
              </button>
              Trang {query.page}/{pages}
              <button type="button" className={MINI} disabled={query.page >= pages} onClick={() => setQuery({ ...query, page: query.page + 1 })}>
                Sau →
              </button>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
