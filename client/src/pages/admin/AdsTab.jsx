import { useCallback, useEffect, useRef, useState } from 'react';
import * as adminApi from '../../api/admin.api.js';
import DatePicker, { formatDate } from '../../components/DatePicker.jsx';
import { fmt, INPUT, LABEL, MINI, TH, useRunner } from './ui.js';

// Tab Quảng cáo: chiến dịch của đối tác (video, xu mỗi lượt, ngày chạy, giới hạn lượt) và hiệu quả từng chiến dịch

// Tình trạng chiến dịch do server tính (campaignState trong rules.js, cùng điều kiện người học được xem)
const STATE = {
  running: { text: 'Đang chạy', cls: 'border-grass-500 text-grass-500' },
  scheduled: { text: 'Sắp chạy', cls: 'border-sky-500 text-sky-500' },
  full: { text: 'Đã đủ lượt', cls: 'border-gold-500 text-gold-500' },
  ended: { text: 'Đã kết thúc', cls: 'border-ink-600 text-ink-400' },
  paused: { text: 'Tạm dừng', cls: 'border-ink-600 text-ink-400' },
};

const EMPTY = { partner: '', title: '', videoUrl: '', durationSeconds: '', coinsPerView: '5', maxViews: '', startsOn: '', endsOn: '', isActive: true };

function AdForm({ initial, busy, onSubmit, onCancel }) {
  const [form, setForm] = useState(initial);
  const [probe, setProbe] = useState('');
  const video = useRef(null);
  const editing = Boolean(initial.id);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  // Đọc thời lượng từ video (một số video ghi bằng trình duyệt không có thời lượng trong tệp: nhập tay)
  const readDuration = () => {
    const d = video.current?.duration;
    if (Number.isFinite(d) && d > 0) {
      setForm({ ...form, durationSeconds: String(Math.round(d)) });
      setProbe('');
    } else setProbe('Video không ghi thời lượng, hãy nhập tay');
  };

  return (
    <form
      className="card space-y-3 p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const ok = await onSubmit({
          partner: form.partner,
          title: form.title,
          videoUrl: form.videoUrl,
          durationSeconds: Number(form.durationSeconds),
          coinsPerView: Number(form.coinsPerView),
          maxViews: form.maxViews === '' ? null : Number(form.maxViews),
          startsOn: form.startsOn || null,
          endsOn: form.endsOn || null,
          isActive: form.isActive,
        });
        if (ok && !editing) setForm(EMPTY);
      }}
    >
      <p className="font-extrabold">{editing ? `Sửa chiến dịch #${initial.id}` : 'Thêm chiến dịch quảng cáo'}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={LABEL}>
          Đối tác
          <input className={INPUT} required maxLength={100} value={form.partner} onChange={set('partner')} />
        </label>
        <label className={LABEL}>
          Tiêu đề
          <input className={INPUT} required maxLength={150} value={form.title} onChange={set('title')} />
        </label>
        <label className={`${LABEL} sm:col-span-2`}>
          Đường dẫn video (mp4/webm; /ads/... là tệp trong client/public/ads)
          <input className={INPUT} required maxLength={500} placeholder="/ads/ten-video.webm hoặc https://..." value={form.videoUrl} onChange={set('videoUrl')} />
        </label>
        {form.videoUrl && (
          <div className="sm:col-span-2">
            <video ref={video} src={form.videoUrl} controls muted preload="metadata" className="max-h-48 rounded-xl border-2 border-ink-700 bg-black" onLoadedMetadata={() => setProbe('')} />
          </div>
        )}
        <label className={LABEL}>
          Thời lượng phải xem (giây)
          <span className="flex gap-2">
            <input className={INPUT} required type="number" min={5} max={600} value={form.durationSeconds} onChange={set('durationSeconds')} />
            <button type="button" onClick={readDuration} disabled={!form.videoUrl} className={`${MINI} shrink-0`}>
              Đọc từ video
            </button>
          </span>
          {probe && <span className="block normal-case text-gold-500">{probe}</span>}
        </label>
        <label className={LABEL}>
          Xu mỗi lượt xem
          <input className={INPUT} required type="number" min={1} max={1000} value={form.coinsPerView} onChange={set('coinsPerView')} />
        </label>
        <label className={LABEL}>
          Lượt xem tối đa (để trống = không giới hạn)
          <input className={INPUT} type="number" min={1} value={form.maxViews} onChange={set('maxViews')} />
        </label>
        <label className={`${LABEL} flex items-center gap-2 self-end normal-case`}>
          <input type="checkbox" checked={form.isActive} onChange={set('isActive')} />
          <span className="text-sm text-ink-200">Đang chạy</span>
        </label>
        {['startsOn', 'endsOn'].map((k) => (
          <div key={k} className={LABEL}>
            {k === 'startsOn' ? 'Ngày bắt đầu (trống = ngay)' : 'Ngày kết thúc (trống = không hạn)'}
            <span className="flex items-center gap-2 normal-case">
              <DatePicker value={form[k]} onChange={(v) => setForm({ ...form, [k]: v })} ariaLabel={k === 'startsOn' ? 'Ngày bắt đầu' : 'Ngày kết thúc'} />
              {form[k] && (
                <button type="button" onClick={() => setForm({ ...form, [k]: '' })} className={MINI} aria-label="Bỏ ngày">
                  ✕
                </button>
              )}
            </span>
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="btn btn-green !py-2 text-xs">
          {editing ? 'Lưu' : 'Thêm chiến dịch'}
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

export default function AdsTab({ notify }) {
  const { busy, run } = useRunner(notify);
  const [data, setData] = useState(null);
  const [editing, setEditing] = useState(null);
  const load = useCallback(async () => setData(await adminApi.listAds()), []);
  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  return (
    <div className="space-y-4">
      <AdForm
        key={editing?.id ?? 'new'}
        busy={busy}
        initial={
          editing
            ? {
                ...editing,
                durationSeconds: String(editing.durationSeconds),
                coinsPerView: String(editing.coinsPerView),
                maxViews: editing.maxViews == null ? '' : String(editing.maxViews),
                startsOn: editing.startsOn ?? '',
                endsOn: editing.endsOn ?? '',
              }
            : EMPTY
        }
        onCancel={() => setEditing(null)}
        onSubmit={(body) =>
          editing
            ? run(() => adminApi.updateAd(editing.id, body), 'Đã lưu chiến dịch', async () => {
                setEditing(null);
                await load();
              })
            : run(() => adminApi.createAd(body), 'Đã thêm chiến dịch', load)
        }
      />

      <div className="card overflow-x-auto p-4">
        <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-ink-400">
          Chiến dịch ({data?.ads.length ?? 0}) · mỗi người học được thưởng tối đa {data?.adsPerDay ?? '–'} lượt/ngày
        </p>
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead>
            <tr>
              <th className={TH}>Chiến dịch</th>
              <th className={`${TH} text-right`}>Xu/lượt</th>
              <th className={`${TH} text-right`}>Lượt xem</th>
              <th className={`${TH} text-right`}>Hôm nay</th>
              <th className={`${TH} text-right`} title="Lượt xem hết trên lượt bấm xem">
                Xem hết
              </th>
              <th className={`${TH} text-right`}>Xu đã phát</th>
              <th className={`${TH} pl-3`}>Thời gian chạy</th>
              <th className={`${TH} pl-3`}>Trạng thái</th>
              <th />
            </tr>
          </thead>
          <tbody className="divide-y-2 divide-ink-700">
            {(data?.ads ?? []).map((a) => (
              <tr key={a.id} className={a.state === 'running' || a.state === 'scheduled' ? '' : 'opacity-60'}>
                <td className="py-2">
                  <p className="font-extrabold">{a.title}</p>
                  <p className="text-xs font-semibold text-ink-400">
                    {a.partner} · {a.durationSeconds} giây
                  </p>
                </td>
                <td className="text-right font-bold text-gold-500">{a.coinsPerView}</td>
                <td className="text-right font-bold">
                  {fmt(a.views)}
                  {a.maxViews ? <span className="text-ink-400">/{fmt(a.maxViews)}</span> : null}
                </td>
                <td className="text-right font-bold">{fmt(a.viewsToday)}</td>
                <td className="text-right font-bold">{a.starts ? `${Math.round((a.views / a.starts) * 100)}%` : '–'}</td>
                <td className="text-right font-bold">{fmt(a.coinsPaid)}</td>
                <td className="pl-3 text-xs font-bold text-ink-200">
                  {a.startsOn ? formatDate(a.startsOn) : 'Ngay'} → {a.endsOn ? formatDate(a.endsOn) : 'không hạn'}
                </td>
                <td className="pl-3">
                  <span className={`inline-block whitespace-nowrap rounded-lg border-2 px-2 py-0.5 text-xs font-extrabold ${STATE[a.state]?.cls ?? ''}`}>
                    {STATE[a.state]?.text ?? a.state}
                  </span>
                </td>
                <td className="whitespace-nowrap text-right">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => run(() => adminApi.updateAd(a.id, { isActive: !a.isActive }), a.isActive ? `Đã tạm dừng "${a.title}"` : `Đã chạy lại "${a.title}"`, load)}
                    className={MINI}
                  >
                    {a.isActive ? 'Tạm dừng' : 'Chạy lại'}
                  </button>{' '}
                  <button type="button" onClick={() => setEditing(a)} className={MINI}>
                    Sửa
                  </button>{' '}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      window.confirm(`Xóa chiến dịch "${a.title}"? Nếu đã có lượt xem, chiến dịch chỉ bị tạm dừng để giữ thống kê.`) &&
                      run(() => adminApi.deleteAd(a.id), (r) => (r.deactivated ? `"${a.title}" đã có lượt xem nên chỉ tạm dừng` : `Đã xóa "${a.title}"`), load)
                    }
                    className={`${MINI} !text-berry-500`}
                  >
                    Xóa
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
