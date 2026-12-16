import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import * as coinsApi from '../api/coins.api.js';
import { errorMessage } from '../api/http.js';
import { useAuth, useStats } from '../context/AuthContext.jsx';

// Trang "Thêm xu" (/coins): xem video quảng cáo của đối tác để nhận xu (giới hạn lượt mỗi ngày) và nạp xu bằng tiền
// (thanh toán GIẢ LẬP cho đồ án, không có tiền thật). Xu chủ yếu vẫn đến từ việc học.

const vnd = (n) => `${Number(n).toLocaleString('vi-VN')}đ`;
const STATUS = {
  pending: { text: 'Chờ thanh toán', cls: 'text-gold-500' },
  paid: { text: 'Thành công', cls: 'text-grass-500' },
  cancelled: { text: 'Đã hủy', cls: 'text-ink-400' },
  refunded: { text: 'Đã hoàn tiền', cls: 'text-berry-500' },
};
const timeText = (s) => (s ? String(s).slice(0, 16).replace('T', ' ') : '');

// Trình phát quảng cáo: không có nút tua; chỉ đếm thời gian video thật sự chạy (tab ẩn thì tạm dừng).
// Xem đủ thời lượng và hết video thì tự báo server (server kiểm lại theo giờ của nó) và nhận xu.
function AdPlayer({ ad, onClose, onDone }) {
  const video = useRef(null);
  const watched = useRef(0);
  const lastTime = useRef(0);
  const [viewId, setViewId] = useState(null);
  const [seconds, setSeconds] = useState(0);
  const [state, setState] = useState('loading'); // loading | playing | paused | claiming | done | error
  const [message, setMessage] = useState('');

  useEffect(() => {
    let alive = true;
    coinsApi
      .startAd(ad.id)
      .then((r) => alive && setViewId(r.viewId))
      .catch((err) => {
        if (!alive) return;
        setState('error');
        setMessage(errorMessage(err));
      });
    return () => {
      alive = false;
    };
  }, [ad.id]);

  // Bắt đầu phát khi server đã ghi lượt xem
  useEffect(() => {
    if (!viewId || !video.current) return;
    video.current.play().catch(() => setState('paused'));
  }, [viewId]);

  // Chuyển tab thì dừng video, quay lại thì phát tiếp
  useEffect(() => {
    const onVis = () => {
      if (!video.current || !viewId) return;
      if (document.hidden) video.current.pause();
      else if (state === 'paused') video.current.play().catch(() => {});
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [state, viewId]);

  const claim = useCallback(async () => {
    setState('claiming');
    try {
      const res = await coinsApi.completeAd(viewId);
      setState('done');
      onDone(res);
    } catch (err) {
      setState('error');
      setMessage(errorMessage(err));
    }
  }, [viewId, onDone]);

  const left = Math.max(0, Math.ceil(ad.durationSeconds - seconds));
  const enough = left === 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4" role="dialog" aria-modal="true" aria-label={`Quảng cáo: ${ad.title}`}>
      <div className="w-full max-w-3xl space-y-3">
        <div className="flex items-center justify-between gap-3 text-sm font-bold text-ink-200">
          <span>
            Quảng cáo · {ad.partner}
          </span>
          <button type="button" onClick={onClose} className="rounded-full bg-white/15 px-3 py-1 text-xs font-black text-white hover:bg-white/25">
            {state === 'done' ? 'Đóng' : 'Đóng (không nhận xu)'}
          </button>
        </div>
        <div className="relative overflow-hidden rounded-2xl border-2 border-ink-700 bg-black">
          <video
            ref={video}
            src={ad.videoUrl}
            playsInline
            preload="auto"
            className="aspect-video w-full"
            onPlay={() => setState('playing')}
            onPause={() => setState((s) => (s === 'playing' ? 'paused' : s))}
            onTimeUpdate={(e) => {
              const t = e.currentTarget.currentTime;
              const step = t - lastTime.current;
              if (step > 0 && step < 1.5) watched.current += step; // bước bình thường; nhảy lớn (tua) không tính
              lastTime.current = t;
              setSeconds(watched.current);
            }}
            onSeeking={(e) => {
              // không cho tua tới trước
              if (e.currentTarget.currentTime > lastTime.current + 0.5) e.currentTarget.currentTime = lastTime.current;
            }}
            onEnded={() => {
              if (watched.current >= ad.durationSeconds - 1) claim();
              else {
                // video ngắn hơn thời lượng khai báo: phát lại cho đủ
                lastTime.current = 0;
                video.current.currentTime = 0;
                video.current.play().catch(() => {});
              }
            }}
            onError={() => {
              setState('error');
              setMessage('Không tải được video quảng cáo');
            }}
          />
          {state === 'paused' && (
            <button
              type="button"
              onClick={() => video.current.play()}
              className="absolute inset-0 flex items-center justify-center bg-black/40 text-lg font-black text-white"
            >
              ▶ Bấm để xem tiếp
            </button>
          )}
          <span className="absolute right-3 top-3 rounded-full bg-black/60 px-3 py-1 text-sm font-black text-white">
            {state === 'done' ? '✓ Đã xem xong' : enough ? 'Đang hoàn tất...' : `Còn ${left} giây · +${ad.coins} xu`}
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-ink-700">
          <div className="h-full bg-gold-500 transition-all" style={{ width: `${Math.min(100, (seconds / ad.durationSeconds) * 100)}%` }} />
        </div>
        {state === 'loading' && <p className="text-center text-sm font-bold text-ink-200">Đang mở quảng cáo...</p>}
        {state === 'claiming' && <p className="text-center text-sm font-bold text-gold-500">Đang nhận xu...</p>}
        {state === 'error' && <p className="text-center text-sm font-bold text-berry-500">{message}</p>}
      </div>
    </div>
  );
}

// Mã QR minh họa sinh từ mã giao dịch (không quét được, chỉ để màn hình thanh toán giả lập trông giống thật)
function FakeQr({ code, size = 168 }) {
  const cells = useMemo(() => {
    const N = 25;
    let h = 2166136261;
    for (const ch of code) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    const rnd = () => ((h = Math.imul(h ^ (h >>> 13), 1274126177)) >>> 0) / 4294967296;
    const finder = (x, y) => [[0, 0], [N - 7, 0], [0, N - 7]].some(([fx, fy]) => x >= fx && x < fx + 7 && y >= fy && y < fy + 7);
    const finderOn = (x, y) => {
      for (const [fx, fy] of [[0, 0], [N - 7, 0], [0, N - 7]]) {
        const dx = x - fx;
        const dy = y - fy;
        if (dx >= 0 && dx < 7 && dy >= 0 && dy < 7) return dx === 0 || dy === 0 || dx === 6 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4);
      }
      return false;
    };
    const out = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (finder(x, y) ? finderOn(x, y) : rnd() > 0.52) out.push([x, y]);
    return { N, out };
  }, [code]);
  return (
    <svg width={size} height={size} viewBox={`-1 -1 ${cells.N + 2} ${cells.N + 2}`} className="rounded-lg bg-white" role="img" aria-label="Mã QR minh họa">
      {cells.out.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="#141c21" />
      ))}
    </svg>
  );
}

// Màn hình thanh toán giả lập của một giao dịch đang chờ
function PaymentModal({ topup, busy, onConfirm, onCancel, onClose }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const left = topup.expiresAt ? Math.max(0, Math.floor((new Date(topup.expiresAt).getTime() - now) / 1000)) : 0;
  const expired = left === 0;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" role="dialog" aria-modal="true" aria-label="Thanh toán giả lập">
      <div className="card w-full max-w-md space-y-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wide text-gold-500">Thanh toán giả lập</p>
            <p className="text-xl font-black">{topup.packageName}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="flex h-8 w-8 items-center justify-center rounded-full bg-ink-700 font-black">
            ✕
          </button>
        </div>
        <p className="rounded-xl border-2 border-gold-500/50 bg-gold-500/10 p-2.5 text-xs font-bold text-gold-500">
          Đồ án không kết nối cổng thanh toán thật: bấm "Xác nhận đã thanh toán" để mô phỏng giao dịch thành công. Không có tiền nào bị trừ.
        </p>
        <div className="flex items-center gap-4">
          <FakeQr code={topup.code} />
          <dl className="space-y-1.5 text-sm">
            <div>
              <dt className="text-[11px] font-extrabold uppercase text-ink-400">Số tiền</dt>
              <dd className="text-xl font-black">{vnd(topup.amountVnd)}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-extrabold uppercase text-ink-400">Nhận được</dt>
              <dd className="font-black text-gold-500">{topup.coins} xu</dd>
            </div>
            <div>
              <dt className="text-[11px] font-extrabold uppercase text-ink-400">Mã giao dịch</dt>
              <dd className="font-mono font-bold">{topup.code}</dd>
            </div>
          </dl>
        </div>
        <p className={`text-center text-sm font-bold ${expired ? 'text-berry-500' : 'text-ink-200'}`}>
          {expired ? 'Giao dịch đã quá hạn, hãy tạo giao dịch mới' : `Hết hạn sau ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          <button type="button" disabled={busy} onClick={onCancel} className="btn btn-ghost">
            Hủy giao dịch
          </button>
          <button type="button" disabled={busy || expired} onClick={onConfirm} className="btn btn-green disabled:opacity-50">
            Xác nhận đã thanh toán
          </button>
        </div>
      </div>
    </div>
  );
}

export default function CoinsPage() {
  const s = useStats();
  const { setUser } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [playing, setPlaying] = useState(null); // quảng cáo đang xem
  const [paying, setPaying] = useState(null); // giao dịch đang thanh toán

  const load = useCallback(async () => {
    try {
      setData(await coinsApi.getCoinsOverview());
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    if (!notice) return undefined;
    const id = setTimeout(() => setNotice(''), 4000);
    return () => clearTimeout(id);
  }, [notice]);

  const run = async (action) => {
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setNotice(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const onAdDone = useCallback(
    (res) => {
      setUser(res.user);
      setNotice(`🎉 +${res.coins} xu từ quảng cáo · hôm nay còn ${res.adsLeft} lượt`);
      load();
    },
    [setUser, load],
  );

  const buy = (p) =>
    run(async () => {
      setPaying(await coinsApi.createTopup(p.id));
      load();
    });
  const confirm = () =>
    run(async () => {
      const res = await coinsApi.confirmTopup(paying.id);
      setUser(res.user);
      setPaying(null);
      setNotice(`🎉 Nạp thành công: +${res.topup.coins} xu`);
      await load();
    });
  const cancel = () =>
    run(async () => {
      await coinsApi.cancelTopup(paying.id);
      setPaying(null);
      setNotice('Đã hủy giao dịch');
      await load();
    });

  const adsLeft = data?.adsLeft ?? 0;

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-3xl border-2 border-ink-700 bg-gradient-to-br from-gold-500/25 via-ink-800 to-sky-500/15 p-5 sm:p-6">
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link to="/shop" className="text-xs font-extrabold text-ink-400 hover:text-ink-200">
              ← Cửa hàng
            </Link>
            <h1 className="text-3xl font-black">Thêm xu</h1>
            <p className="mt-1 max-w-xl font-semibold text-ink-200">
              Xem quảng cáo ngắn hoặc nạp xu. Cách kiếm xu chính vẫn là học: mỗi 5 phút học được 1 xu, cộng thưởng chuỗi ngày và nhiệm vụ.
            </p>
          </div>
          <div className="rounded-2xl border-2 border-gold-500/50 bg-ink-900/60 px-4 py-2.5">
            <p className="text-[11px] font-extrabold uppercase tracking-wide text-ink-400">Xu của bạn</p>
            <p className="text-2xl font-black leading-none text-gold-500">{s.coins}</p>
          </div>
        </div>
      </div>

      {error && <p className="card p-4 font-bold text-berry-500">{error}</p>}
      {notice && (
        <p role="status" className="fixed inset-x-0 top-20 z-40 mx-auto w-fit max-w-[90vw] rounded-2xl border-2 border-gold-500 bg-ink-900/95 px-4 py-2.5 text-sm font-black shadow-lg">
          {notice}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card space-y-3 p-4 sm:p-5" aria-labelledby="ads-title">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 id="ads-title" className="text-xl font-black">
                📺 Xem quảng cáo nhận xu
              </h2>
              <p className="text-sm font-semibold text-ink-200">Xem hết video (không tua được) để nhận xu.</p>
            </div>
            <p className={`rounded-full px-3 py-1 text-xs font-black ${adsLeft > 0 ? 'bg-grass-500/20 text-grass-500' : 'bg-ink-700 text-ink-400'}`}>
              Hôm nay còn {adsLeft}/{data?.adsPerDay ?? 0} lượt
            </p>
          </div>
          {data && data.ads.length === 0 && <p className="text-sm font-bold text-ink-400">Hiện chưa có quảng cáo nào, quay lại sau nhé.</p>}
          <ul className="space-y-2">
            {(data?.ads ?? []).map((ad) => (
              <li key={ad.id} className="flex items-center gap-3 rounded-2xl border-2 border-ink-700 bg-ink-900/40 p-3">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-2xl" aria-hidden>
                  ▶
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-extrabold">{ad.title}</p>
                  <p className="truncate text-xs font-semibold text-ink-400">
                    {ad.partner} · {ad.durationSeconds} giây
                  </p>
                </div>
                <button type="button" disabled={adsLeft === 0 || busy} onClick={() => setPlaying(ad)} className="btn btn-blue shrink-0 !px-3 !py-2 text-xs disabled:opacity-50">
                  Xem · +{ad.coins} xu
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="card space-y-3 p-4 sm:p-5" aria-labelledby="topup-title">
          <div>
            <h2 id="topup-title" className="text-xl font-black">
              💳 Nạp xu
            </h2>
            <p className="text-sm font-semibold text-ink-200">Thanh toán giả lập cho đồ án, không trừ tiền thật.</p>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {(data?.packages ?? []).map((p) => (
              <div key={p.id} className="flex flex-col items-center gap-1 rounded-2xl border-2 border-ink-700 bg-ink-900/40 p-3 text-center">
                <p className="text-sm font-extrabold">{p.name}</p>
                <p className="text-2xl font-black text-gold-500">{p.coins + p.bonusCoins}</p>
                <p className="text-[11px] font-bold text-ink-400">{p.bonusCoins > 0 ? `${p.coins} + tặng ${p.bonusCoins} xu` : 'xu'}</p>
                <button type="button" disabled={busy} onClick={() => buy(p)} className="btn btn-green mt-1 w-full !py-2 text-xs">
                  {vnd(p.priceVnd)}
                </button>
              </div>
            ))}
          </div>
          {data?.topups?.length > 0 && (
            <div className="overflow-x-auto">
              <p className="mb-1 mt-2 text-xs font-extrabold uppercase tracking-wide text-ink-400">Giao dịch gần đây</p>
              <table className="w-full min-w-[420px] text-left text-xs">
                <tbody className="divide-y-2 divide-ink-700">
                  {data.topups.map((t) => {
                    const st = STATUS[t.status];
                    const resumable = t.status === 'pending' && t.expiresAt && new Date(t.expiresAt) > new Date();
                    return (
                      <tr key={t.id}>
                        <td className="py-1.5 font-mono font-bold">{t.code}</td>
                        <td className="font-bold">{t.packageName}</td>
                        <td className="text-right font-bold">{vnd(t.amountVnd)}</td>
                        <td className="text-right font-black text-gold-500">+{t.coins}</td>
                        <td className={`pl-2 font-extrabold ${st?.cls}`}>
                          {resumable ? (
                            <button type="button" onClick={() => setPaying(t)} className="underline">
                              Tiếp tục thanh toán
                            </button>
                          ) : t.status === 'pending' ? (
                            'Quá hạn'
                          ) : (
                            st?.text
                          )}
                        </td>
                        <td className="pl-2 text-ink-400">{timeText(t.createdAt)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {playing && <AdPlayer key={playing.id} ad={playing} onClose={() => setPlaying(null)} onDone={onAdDone} />}
      {paying && <PaymentModal topup={paying} busy={busy} onConfirm={confirm} onCancel={cancel} onClose={() => setPaying(null)} />}
    </div>
  );
}
