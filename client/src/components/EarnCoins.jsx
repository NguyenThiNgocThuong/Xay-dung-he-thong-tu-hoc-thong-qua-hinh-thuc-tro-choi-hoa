import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import * as coinsApi from '../api/coins.api.js';
import { errorMessage } from '../api/http.js';
import { UiIcon } from './ItemIcon.jsx';
import { useAuth } from '../context/AuthContext.jsx';

// Phần "Nhận xu" ở đầu trang Cửa hàng: xem video quảng cáo của đối tác để nhận xu (giới hạn lượt mỗi ngày) và nạp xu bằng tiền
// (thanh toán GIẢ LẬP cho đồ án, không có tiền thật). Xu chủ yếu vẫn đến từ việc học.

const vnd = (n) => `${Number(n).toLocaleString('vi-VN')}đ`;
// Vị trí, cỡ và độ nghiêng các đồng xu bay trên tranh của thẻ quảng cáo
const FLOATING_COINS = ['left-[24%] top-3 h-9 w-9 -rotate-12', 'left-[9%] top-6 h-7 w-7 rotate-12', 'right-[24%] top-4 h-8 w-8 rotate-12', 'right-[10%] top-3 h-10 w-10 -rotate-6', 'left-[30%] bottom-4 h-6 w-6 rotate-6', 'right-[30%] bottom-5 h-7 w-7 -rotate-12'];
const PACKAGE_ICONS = ['ui_coin', 'ui_coin_pile', 'ui_chest']; // gói càng lớn, icon càng nhiều xu
// Cổng thanh toán thử; thẻ thử ZaloPay lấy từ tài liệu của họ. ZaloPay đứng trước vì trả thử được trọn vòng, sandbox MoMo hay từ chối thẻ
const GATEWAYS = [
  { id: 'zalopay', name: 'ZaloPay', short: 'Zalo', badge: 'bg-sky-500/20 text-sky-500', hover: 'enabled:hover:border-sky-500', hint: 'Thẻ ATM thử: 9704540000000062 · NGUYEN VAN A · 10/18 · OTP 111111' },
  { id: 'momo', name: 'MoMo', short: 'MoMo', badge: 'bg-berry-500/20 text-berry-500', hover: 'enabled:hover:border-berry-500', hint: 'Trang thử của MoMo đôi lúc không nhận thẻ, khi đó hãy chọn cách khác' },
];
const gatewayOf = (t) => GATEWAYS.find((g) => g.id === t.method);
const bonusPercent = (p) => Math.round((p.bonusCoins / p.coins) * 100);
const STATUS = {
  pending: { text: 'Chờ thanh toán', cls: 'text-gold-500' },
  paid: { text: 'Thành công', cls: 'text-grass-500' },
  cancelled: { text: 'Đã hủy', cls: 'text-ink-400' },
  refunded: { text: 'Đã hoàn tiền', cls: 'text-berry-500' },
};
// Giao dịch chờ còn hạn: còn thanh toán tiếp được
const canResume = (t) => t.status === 'pending' && t.expiresAt && new Date(t.expiresAt) > new Date();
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
  const [asking, setAsking] = useState(false); // đang hỏi lại trước khi đóng giữa chừng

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
      else if (state === 'paused' && !asking) video.current.play().catch(() => {});
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [state, viewId, asking]);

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

  // Đang xem dở mà đóng thì dừng video và nhắc sẽ mất xu; đã xong hoặc bị lỗi thì đóng luôn
  const requestClose = () => {
    if (state !== 'playing' && state !== 'paused') {
      onClose();
      return;
    }
    video.current?.pause();
    setAsking(true);
  };
  const keepWatching = () => {
    setAsking(false);
    video.current?.play().catch(() => setState('paused'));
  };

  const left = Math.max(0, Math.ceil(ad.durationSeconds - seconds));
  const enough = left === 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4" role="dialog" aria-modal="true" aria-label={`Quảng cáo: ${ad.title}`}>
      <div className="w-full max-w-3xl space-y-3">
        <div className="flex items-center justify-between gap-3 text-sm font-bold text-ink-200">
          <span>
            Quảng cáo · {ad.partner}
          </span>
          <button type="button" onClick={requestClose} className="rounded-full bg-white/15 px-3 py-1 text-xs font-black text-white hover:bg-white/25">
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
          {state === 'paused' && !asking && (
            <button
              type="button"
              onClick={() => video.current.play()}
              className="absolute inset-0 flex items-center justify-center bg-black/40 text-lg font-black text-white"
            >
              ▶ Bấm để xem tiếp
            </button>
          )}
          {asking && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/75 p-3" role="alertdialog" aria-modal="true" aria-labelledby="ad-close-title">
              <div className="w-full max-w-sm space-y-3 rounded-2xl border-2 border-gold-500 bg-ink-900 p-4 text-center text-fg">
                <p id="ad-close-title" className="text-lg font-black">
                  Đóng quảng cáo?
                </p>
                <p className="text-sm font-bold text-ink-200">
                  Chỉ còn {left} giây nữa là nhận được <span className="text-gold-500">+{ad.coins} xu</span>. Đóng bây giờ thì bạn không nhận được xu và lần sau phải xem lại từ đầu.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={onClose} className="btn btn-ghost !px-2 !py-2 text-xs">
                    Vẫn đóng
                  </button>
                  <button type="button" autoFocus onClick={keepWatching} className="btn btn-green !px-2 !py-2 text-xs">
                    Xem tiếp
                  </button>
                </div>
              </div>
            </div>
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

// Chọn cách thanh toán cho gói vừa bấm
function MethodModal({ pack, busy, onPick, onClose }) {
  const option = 'flex w-full items-center gap-3 rounded-2xl border-2 border-ink-700 bg-ink-900/40 p-3 text-left transition enabled:hover:-translate-y-0.5 disabled:opacity-50';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" role="dialog" aria-modal="true" aria-label="Chọn cách thanh toán">
      <div className="card w-full max-w-md space-y-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xl font-black">Chọn cách thanh toán</p>
            <p className="text-sm font-bold text-ink-200">
              {pack.name} · <span className="text-gold-500">{(pack.coins + pack.bonusCoins).toLocaleString('vi-VN')} xu</span> · {vnd(pack.priceVnd)}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="flex h-8 w-8 items-center justify-center rounded-full bg-ink-700 font-black">
            ✕
          </button>
        </div>
        <div className="space-y-2.5">
          {GATEWAYS.map((g, i) => (
            <button key={g.id} type="button" autoFocus={i === 0} disabled={busy} onClick={() => onPick(g.id)} className={`${option} ${g.hover}`}>
              <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-[11px] font-black ${g.badge}`}>{g.short}</span>
              <span>
                <span className="block font-extrabold">{g.name} (sandbox)</span>
                <span className="block text-xs font-semibold text-ink-400">{g.hint}</span>
              </span>
            </button>
          ))}
          <button type="button" disabled={busy} onClick={() => onPick('demo')} className={`${option} enabled:hover:border-grass-500`}>
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-grass-500/20">
              <UiIcon name="ui_coin" className="h-8 w-8" />
            </span>
            <span>
              <span className="block font-extrabold">Giả lập nhanh</span>
              <span className="block text-xs font-semibold text-ink-400">Tự bấm xác nhận, không cần kết nối mạng</span>
            </span>
          </button>
        </div>
        <p className="text-center text-xs font-bold text-ink-400">{busy ? 'Đang mở trang thanh toán...' : 'Đều là môi trường thử: chỉ dùng thẻ thử, đừng nhập thông tin thẻ thật.'}</p>
      </div>
    </div>
  );
}

export default function EarnCoins() {
  const { setUser } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [playing, setPlaying] = useState(null); // quảng cáo đang xem
  const lastAdId = useRef(null);
  const [choosing, setChoosing] = useState(null); // gói đang chọn cách thanh toán
  const [params, setParams] = useSearchParams();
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

  const buy = (method) =>
    run(async () => {
      const topup = await coinsApi.createTopup(choosing.id, method);
      if (topup.payUrl) {
        window.location.assign(topup.payUrl); // sang trang của cổng, trả xong cổng đưa về /shop?topup=<id>
        return;
      }
      setChoosing(null);
      setPaying(topup);
      load();
    });

  // Hỏi kết quả giao dịch qua cổng (server hỏi cổng, không dựa vào tham số cổng gắn trên URL)
  const syncGateway = useCallback(
    async (id) => {
      try {
        const { topup, message, user } = await coinsApi.syncTopup(id);
        setUser(user);
        if (topup.status === 'paid') setNotice(`🎉 Nạp thành công: +${topup.coins} xu`);
        else if (topup.status === 'cancelled') setNotice(`Giao dịch ${gatewayOf(topup)?.name} không thành công, chưa cộng xu`);
        else setNotice(message || `${gatewayOf(topup)?.name} chưa nhận được thanh toán`);
        await load();
      } catch (err) {
        setNotice(errorMessage(err));
      }
    },
    [setUser, load],
  );
  // Vừa từ trang thanh toán quay về (cổng gắn thêm tham số riêng vào URL nên chỉ lấy phần số): kiểm tra một lần rồi xóa tham số để tải lại trang không hỏi lại
  const returnedId = parseInt(params.get('topup'), 10) || null;
  const syncedId = useRef(null);
  useEffect(() => {
    if (!returnedId || syncedId.current === returnedId) return;
    syncedId.current = returnedId;
    setParams({}, { replace: true });
    syncGateway(returnedId);
  }, [returnedId, setParams, syncGateway]);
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
  const ads = data?.ads ?? [];
  // Các quảng cáo có thể thưởng khác nhau: hiện khoảng "5–10"
  const minCoins = Math.min(...ads.map((ad) => ad.coins));
  const maxCoins = Math.max(...ads.map((ad) => ad.coins));
  const adCoins = minCoins === maxCoins ? `${minCoins}` : `${minCoins}–${maxCoins}`;
  // Chọn ngẫu nhiên, tránh phát lại ngay quảng cáo vừa mở (trừ khi chỉ có một)
  const playRandom = () => {
    const others = ads.filter((ad) => ad.id !== lastAdId.current);
    const pool = others.length > 0 ? others : ads;
    const ad = pool[Math.floor(Math.random() * pool.length)];
    lastAdId.current = ad.id;
    setPlaying(ad);
  };
  const packages = data?.packages ?? [];
  const bestPercent = Math.max(0, ...packages.map(bonusPercent));

  return (
    <div className="space-y-4">
      {error && <p className="card p-4 font-bold text-berry-500">{error}</p>}
      {notice && (
        <p role="status" className="fixed inset-x-0 top-20 z-40 mx-auto w-fit max-w-[90vw] rounded-2xl border-2 border-gold-500 bg-ink-900/95 px-4 py-2.5 text-sm font-black shadow-lg">
          {notice}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card flex flex-col gap-4 p-4 sm:p-5" aria-labelledby="ads-title">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 id="ads-title" className="text-xl font-black">
                Xem quảng cáo nhận xu
              </h2>
              <p className="text-sm font-semibold text-ink-200">{adsLeft > 0 ? `Hôm nay còn ${adsLeft} lượt, xem hết video để nhận xu` : data ? 'Đã hết lượt hôm nay, mai quay lại nhé' : 'Đang tải...'}</p>
            </div>
            {/* mỗi lượt trong ngày là một đồng xu: sáng = còn, mờ kèm dấu ✓ = đã nhận */}
            <div className="flex shrink-0 gap-1" role="img" aria-label={`Còn ${adsLeft} trên ${data?.adsPerDay ?? 0} lượt`}>
              {Array.from({ length: data?.adsPerDay ?? 0 }, (_, i) => {
                const used = i < data.adsPerDay - adsLeft;
                return (
                  <span key={i} className="relative">
                    <UiIcon name="ui_coin" className={`h-8 w-8 ${used ? 'opacity-30 grayscale' : ''}`} />
                    {used && <span className="absolute inset-0 flex items-center justify-center text-sm font-black text-grass-500">✓</span>}
                  </span>
                );
              })}
            </div>
          </div>
          {data && data.ads.length === 0 && <p className="text-sm font-bold text-ink-400">Hiện chưa có quảng cáo nào, quay lại sau nhé.</p>}
          {ads.length > 0 && (
            <button
              type="button"
              disabled={adsLeft === 0 || busy}
              onClick={playRandom}
              aria-label={`Xem một quảng cáo ngẫu nhiên, nhận ${adCoins} xu`}
              className="group flex flex-1 flex-col overflow-hidden rounded-2xl border-2 border-ink-700 bg-ink-900/40 text-left transition enabled:hover:-translate-y-0.5 enabled:hover:border-gold-500 disabled:opacity-50"
            >
              {/* tranh minh họa: nút phát giữa các đồng xu bay (không dùng hình cắt từ video) */}
              <span className="relative flex min-h-36 w-full flex-1 items-center justify-center overflow-hidden bg-gradient-to-br from-sky-500 via-grape-500 to-berry-500" aria-hidden>
                <span className="absolute h-64 w-64 rounded-full bg-white/10" />
                <span className="absolute h-40 w-40 rounded-full bg-white/15" />
                {FLOATING_COINS.map((cls) => (
                  <UiIcon key={cls} name="ui_coin" className={`absolute drop-shadow-lg transition duration-300 group-enabled:group-hover:-translate-y-1.5 ${cls}`} />
                ))}
                <UiIcon name="ui_coin_pile" className="absolute -bottom-2 left-[6%] h-20 w-20 drop-shadow-lg" />
                <UiIcon name="ui_chest" className="absolute -bottom-1 right-[6%] h-20 w-20 drop-shadow-lg" />
                <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-white shadow-xl transition group-enabled:group-hover:scale-110">
                  <svg viewBox="0 0 24 24" className="ml-1 h-8 w-8 fill-current text-grape-500">
                    <path d="M7 4.8v14.4a1 1 0 0 0 1.5.86l12-7.2a1 1 0 0 0 0-1.72l-12-7.2A1 1 0 0 0 7 4.8z" />
                  </svg>
                </span>
              </span>
              <span className="flex w-full items-center justify-between gap-3 p-3">
                <span className="text-base font-extrabold leading-tight">{adsLeft > 0 ? 'Xem quảng cáo' : 'Đã xem đủ lượt hôm nay'}</span>
                <span className="flex shrink-0 items-center gap-1 text-xl font-black text-gold-500">
                  +{adCoins}
                  <UiIcon name="ui_coin" className="h-6 w-6" />
                </span>
              </span>
            </button>
          )}
        </section>

        <section className="card flex flex-col gap-4 p-4 sm:p-5" aria-labelledby="topup-title">
          <div>
            <h2 id="topup-title" className="text-xl font-black">
              Nạp xu
            </h2>
          </div>
          <div className="grid flex-1 grid-cols-3 gap-2 sm:gap-3">
            {packages.map((p, i) => {
              const percent = bonusPercent(p);
              const best = percent > 0 && percent === bestPercent;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={busy}
                  onClick={() => setChoosing(p)}
                  aria-label={`Nạp ${p.name}: ${p.coins + p.bonusCoins} xu giá ${vnd(p.priceVnd)}`}
                  className={`group relative flex flex-col items-center justify-between gap-2 rounded-2xl border-2 bg-gradient-to-b to-transparent p-2 text-center sm:p-3 transition enabled:hover:-translate-y-0.5 ${
                    best ? 'border-gold-500 from-gold-500/30' : 'border-ink-700 from-gold-500/10 enabled:hover:border-gold-500'
                  }`}
                >
                  {percent > 0 && (
                    <span className={`absolute right-1 top-1 rounded-full px-1.5 sm:right-2 sm:top-2 py-0.5 text-[10px] font-black ${best ? 'bg-gold-500 text-[#3d2b00]' : 'bg-grass-500/20 text-grass-500'}`}>+{percent}%</span>
                  )}
                  <UiIcon name={PACKAGE_ICONS[Math.min(i, PACKAGE_ICONS.length - 1)]} className="h-16 w-16 transition group-enabled:group-hover:scale-110" />
                  <span>
                    <span className="block text-xs font-extrabold text-ink-200">{p.name}</span>
                    <span className="block whitespace-nowrap text-lg font-black leading-tight text-gold-500 sm:text-2xl">{(p.coins + p.bonusCoins).toLocaleString('vi-VN')} xu</span>
                    <span className="block min-h-4 text-[11px] font-bold text-ink-400">{p.bonusCoins > 0 && `tặng ${p.bonusCoins} xu`}</span>
                  </span>
                  <span className="w-full rounded-xl bg-grass-500 py-1.5 text-xs font-black sm:text-sm text-white">{vnd(p.priceVnd)}</span>
                </button>
              );
            })}
          </div>
          {data?.topups?.length > 0 && (
            <details className="overflow-x-auto" open={data.topups.some(canResume)}>
              <summary className="mb-1 mt-2 cursor-pointer text-xs font-extrabold uppercase tracking-wide text-ink-400">Giao dịch gần đây ({data.topups.length})</summary>
              <table className="w-full min-w-[420px] text-left text-xs">
                <tbody className="divide-y-2 divide-ink-700">
                  {data.topups.map((t) => {
                    const st = STATUS[t.status];
                    const resumable = canResume(t);
                    return (
                      <tr key={t.id}>
                        <td className="py-1.5 font-bold">{t.packageName}</td>
                        <td className="text-right font-bold">{vnd(t.amountVnd)}</td>
                        <td className="text-right font-black text-gold-500">+{t.coins}</td>
                        <td className={`pl-2 font-extrabold ${st?.cls}`}>
                          {gatewayOf(t) && t.status === 'pending' ? (
                            <span className="flex flex-col items-start">
                              {resumable && t.payUrl && (
                                <a href={t.payUrl} className="underline">
                                  Thanh toán {gatewayOf(t).name}
                                </a>
                              )}
                              <button type="button" disabled={busy} onClick={() => run(() => syncGateway(t.id))} className="underline">
                                Kiểm tra kết quả
                              </button>
                            </span>
                          ) : resumable ? (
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
            </details>
          )}
        </section>
      </div>

      {playing && <AdPlayer key={playing.id} ad={playing} onClose={() => setPlaying(null)} onDone={onAdDone} />}
      {choosing && <MethodModal pack={choosing} busy={busy} onPick={buy} onClose={() => setChoosing(null)} />}
      {paying && <PaymentModal topup={paying} busy={busy} onConfirm={confirm} onCancel={cancel} onClose={() => setPaying(null)} />}
    </div>
  );
}
