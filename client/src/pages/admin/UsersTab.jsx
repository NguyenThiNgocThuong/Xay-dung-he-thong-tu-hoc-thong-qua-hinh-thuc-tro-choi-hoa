import { useCallback, useEffect, useState } from 'react';
import * as adminApi from '../../api/admin.api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { fmt, INPUT, MINI, pageCount, TH, timeText, useRunner, vnd } from './ui.js';

// Tab Tài khoản: tìm/lọc, xem chi tiết, khóa/mở khóa, kích hoạt, cấp/bỏ quyền quản trị

const STATUS = {
  active: { text: 'Hoạt động', cls: 'text-grass-500' },
  pending: { text: 'Chưa xác minh', cls: 'text-gold-500' },
  locked: { text: 'Bị khóa', cls: 'text-berry-500' },
};
const SPECIES = { bunny: 'Thỏ', dog: 'Cún', hamster: 'Hamster', cat: 'Mèo' };
const SESSION = { completed: 'Hoàn thành', cancelled: 'Hủy', running: 'Đang học' };

function UserDetail({ id, me, busy, run, onChanged, onClose }) {
  const [d, setD] = useState(null);
  const load = useCallback(() => adminApi.getUser(id).then(setD), [id]);
  useEffect(() => {
    load();
  }, [load]);
  if (!d) return <div className="card p-4 text-sm font-bold text-ink-200">Đang tải...</div>;
  const u = d.user;
  const self = u.id === me;
  const change = (data, text, ask) => (!ask || window.confirm(ask)) && run(() => adminApi.updateUser(u.id, data), text, async () => {
    await load();
    onChanged();
  });

  return (
    <div className="card space-y-4 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-lg font-black">{u.displayName}</p>
          <p className="truncate text-sm font-semibold text-ink-200">{u.email}</p>
          <p className="mt-1 text-xs font-extrabold">
            <span className={STATUS[u.status]?.cls}>{STATUS[u.status]?.text}</span>
            <span className="text-ink-400"> · {u.role === 'admin' ? 'Quản trị viên' : 'Người học'} · tạo {timeText(u.createdAt)}</span>
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Đóng chi tiết" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink-700 font-black">
          ✕
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center text-xs font-bold">
        {[
          ['Cấp', u.level],
          ['Xu', fmt(u.coins)],
          ['Chuỗi', `${u.streak} ngày`],
          ['Giờ học', fmt(Math.round(u.minutes / 60))],
          ['Phiên', fmt(d.counts.sessions)],
          ['Mục tiêu', fmt(d.counts.goals)],
          ['Cây', fmt(d.counts.plants)],
          ['Xem QC', fmt(d.counts.adViews)],
          ['Đã nạp', vnd(u.topupVnd)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl bg-ink-900/50 p-2">
            <p className="text-[10px] uppercase text-ink-400">{k}</p>
            <p className="font-black">{v}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {u.status === 'locked' ? (
          <button type="button" disabled={busy} onClick={() => change({ status: 'active' }, `Đã mở khóa ${u.email}`)} className={`${MINI} !border-grass-500 !text-grass-500`}>
            Mở khóa
          </button>
        ) : (
          <button
            type="button"
            disabled={busy || self}
            title={self ? 'Không tự khóa chính mình' : undefined}
            onClick={() => change({ status: 'locked' }, `Đã khóa ${u.email}`, `Khóa tài khoản ${u.email}? Người này sẽ bị đăng xuất ngay.`)}
            className={`${MINI} !text-berry-500`}
          >
            Khóa tài khoản
          </button>
        )}
        {u.status === 'pending' && (
          <button type="button" disabled={busy} onClick={() => change({ status: 'active' }, `Đã kích hoạt ${u.email}`)} className={MINI}>
            Kích hoạt (bỏ qua xác minh email)
          </button>
        )}
        {u.role === 'admin' ? (
          <button
            type="button"
            disabled={busy || self}
            title={self ? 'Không tự bỏ quyền của chính mình' : undefined}
            onClick={() => change({ role: 'learner' }, `${u.email} không còn là quản trị viên`, `Bỏ quyền quản trị của ${u.email}?`)}
            className={MINI}
          >
            Bỏ quyền quản trị
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => change({ role: 'admin' }, `${u.email} đã là quản trị viên`, `Cấp quyền quản trị cho ${u.email}? Người này sẽ quản lý được mọi tài khoản và giao dịch.`)}
            className={MINI}
          >
            Cấp quyền quản trị
          </button>
        )}
      </div>

      {d.pets.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-extrabold uppercase text-ink-400">Thú cưng</p>
          <p className="text-sm font-bold">
            {d.pets.map((p) => `${p.name} (${SPECIES[p.species] ?? p.species}${p.carried ? ', đang mang theo' : ''})`).join(' · ')}
          </p>
        </div>
      )}
      <div>
        <p className="mb-1 text-xs font-extrabold uppercase text-ink-400">Phiên học gần đây</p>
        {d.sessions.length === 0 ? (
          <p className="text-sm font-semibold text-ink-400">Chưa có phiên nào</p>
        ) : (
          <ul className="space-y-1 text-xs font-bold">
            {d.sessions.map((s) => (
              <li key={s.id} className="flex justify-between gap-2">
                <span className="truncate">
                  {timeText(s.startedAt)} · {s.task ?? 'Học tự do'}
                </span>
                <span className="shrink-0 text-ink-400">
                  {s.minutes} phút · {SESSION[s.status] ?? s.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {d.topups.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-extrabold uppercase text-ink-400">Giao dịch nạp xu</p>
          <ul className="space-y-1 text-xs font-bold">
            {d.topups.map((t) => (
              <li key={t.id} className="flex justify-between gap-2">
                <span className="font-mono">{t.code}</span>
                <span className="text-ink-400">
                  {vnd(t.amountVnd)} · {t.status}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function UsersTab({ notify }) {
  const { user } = useAuth();
  const { busy, run } = useRunner(notify);
  const [filters, setFilters] = useState({ q: '', status: '', role: '' });
  const [query, setQuery] = useState({ q: '', status: '', role: '', page: 1 });
  const [data, setData] = useState(null);
  const [selected, setSelected] = useState(null);

  const load = useCallback(async () => {
    const params = Object.fromEntries(Object.entries(query).filter(([, v]) => v !== ''));
    setData(await adminApi.listUsers(params));
  }, [query]);
  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const pages = data ? pageCount(data.total, data.pageSize) : 1;
  // Đổi bộ lọc trạng thái/vai trò thì tìm lại ngay từ trang 1
  const pickFilter = (key) => (e) => {
    const next = { ...filters, [key]: e.target.value };
    setFilters(next);
    setQuery({ ...next, page: 1 });
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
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
            placeholder="Tìm theo email hoặc tên"
            value={filters.q}
            onChange={(e) => setFilters({ ...filters, q: e.target.value })}
            aria-label="Tìm tài khoản"
          />
          <select className={`${INPUT} !w-auto`} value={filters.status} onChange={pickFilter('status')} aria-label="Lọc trạng thái">
            <option value="">Mọi trạng thái</option>
            <option value="active">Hoạt động</option>
            <option value="pending">Chưa xác minh</option>
            <option value="locked">Bị khóa</option>
          </select>
          <select className={`${INPUT} !w-auto`} value={filters.role} onChange={pickFilter('role')} aria-label="Lọc vai trò">
            <option value="">Mọi vai trò</option>
            <option value="learner">Người học</option>
            <option value="admin">Quản trị viên</option>
          </select>
          <button type="submit" className="btn btn-blue !px-4 !py-2 text-xs">
            Tìm
          </button>
        </form>

        <table className="w-full min-w-[620px] text-left text-sm">
          <thead>
            <tr>
              <th className={TH}>Tài khoản</th>
              <th className={TH}>Trạng thái</th>
              <th className={`${TH} text-right`}>Cấp</th>
              <th className={`${TH} text-right`}>Xu</th>
              <th className={`${TH} text-right`}>Giờ học</th>
              <th className={`${TH} pl-3`}>Học gần nhất</th>
            </tr>
          </thead>
          <tbody className="divide-y-2 divide-ink-700">
            {(data?.users ?? []).map((u) => (
              <tr
                key={u.id}
                onClick={() => setSelected(u.id)}
                className={`cursor-pointer transition hover:bg-ink-700/40 ${selected === u.id ? 'bg-ink-700/60' : ''}`}
              >
                <td className="py-2">
                  <button type="button" className="text-left" onClick={() => setSelected(u.id)}>
                    <p className="font-extrabold">
                      {u.displayName} {u.role === 'admin' && <span className="rounded bg-grape-500/20 px-1 text-[10px] text-grape-500">ADMIN</span>}
                    </p>
                    <p className="text-xs font-semibold text-ink-400">{u.email}</p>
                  </button>
                </td>
                <td className={`font-extrabold ${STATUS[u.status]?.cls}`}>{STATUS[u.status]?.text}</td>
                <td className="text-right font-bold">{u.level}</td>
                <td className="text-right font-bold text-gold-500">{fmt(u.coins)}</td>
                <td className="text-right font-bold">{fmt(Math.round(u.minutes / 60))}</td>
                <td className="pl-3 text-xs font-bold text-ink-400">{u.lastStudyDate ?? '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {data && data.users.length === 0 && <p className="text-sm font-bold text-ink-400">Không có tài khoản nào khớp.</p>}
        <div className="flex items-center justify-between text-xs font-bold text-ink-400">
          <span>{data ? `${fmt(data.total)} tài khoản` : ''}</span>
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
      <div>
        {selected ? (
          <UserDetail key={selected} id={selected} me={user?.id} busy={busy} run={run} onChanged={load} onClose={() => setSelected(null)} />
        ) : (
          <p className="card p-4 text-sm font-bold text-ink-400">Chọn một tài khoản để xem chi tiết và thao tác.</p>
        )}
      </div>
    </div>
  );
}
