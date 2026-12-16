import { lazy, Suspense, useEffect, useRef, useState } from 'react';

// Cảnh nặng hơn nên tải riêng, không làm chậm các trang khác
const RainyStudioScene = lazy(() => import('./RainyStudioScene.jsx'));

// Mặc định khớp gamification.config.js (session.defaultMinutes); Đợt 2 lấy từ user_settings
const DEFAULT_DURATIONS = { focus: 25, short: 5, long: 15 };
const LABEL = { focus: 'Tập trung', short: 'Nghỉ ngắn', long: 'Nghỉ dài' };
const SESSIONS_BEFORE_LONG = 4;
const DURATIONS_KEY = 'sg-pomodoro-durations';

function readDurations() {
  try {
    return { ...DEFAULT_DURATIONS, ...JSON.parse(localStorage.getItem(DURATIONS_KEY) || '{}') };
  } catch {
    return { ...DEFAULT_DURATIONS };
  }
}

const pad = (n) => String(n).padStart(2, '0');

// Đồng hồ xem trước; Đợt 2 mỗi phiên tập trung hoàn thành sẽ tạo study_sessions qua API
// onToggleExpand (tùy chọn): hiện nút > / < để trang cha ẩn danh sách và phóng cảnh ra toàn màn hình
export default function PomodoroTimer({ expanded = false, onToggleExpand }) {
  const [durs, setDurs] = useState(readDurations);
  const [mode, setMode] = useState('focus');
  const [left, setLeft] = useState(durs.focus * 60);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(0);
  const [fx, setFx] = useState({ rain: true, lantern: true });
  const [soundOn, setSoundOn] = useState(false);
  const [hidden, setHidden] = useState(false);
  const endAt = useRef(0);
  const audio = useRef({ ctx: null });
  const rainAudio = useRef(null);

  function switchMode(m, d = durs) {
    setRunning(false);
    setMode(m);
    setLeft(d[m] * 60);
  }

  const finish = () => {
    setRunning(false);
    chime();
    if (mode === 'focus') {
      const next = done + 1;
      setDone(next);
      switchMode(next % SESSIONS_BEFORE_LONG === 0 ? 'long' : 'short');
    } else switchMode('focus');
  };

  // Tính theo giờ thực để không trôi khi tab chạy nền
  useEffect(() => {
    if (!running) return undefined;
    endAt.current = Date.now() + left * 1000;
    const id = setInterval(() => {
      const remain = Math.max(0, Math.round((endAt.current - Date.now()) / 1000));
      setLeft(remain);
      if (remain === 0) clearInterval(id);
    }, 250);
    return () => clearInterval(id);
    // chỉ chạy lại khi bấm bắt đầu/tạm dừng
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  useEffect(() => {
    if (running && left === 0) finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left, running]);

  useEffect(
    () => () => {
      audio.current.ctx?.close();
      rainAudio.current?.src?.stop();
    },
    [],
  );

  const changeDuration = (m, raw, max) => {
    const v = Math.min(max, Math.max(1, Math.round(Number(raw) || durs[m])));
    const next = { ...durs, [m]: v };
    setDurs(next);
    try {
      localStorage.setItem(DURATIONS_KEY, JSON.stringify(next));
    } catch {
      // bỏ qua nếu trình duyệt chặn lưu trữ
    }
    if (m === mode && !running) setLeft(v * 60);
  };

  // AudioContext chỉ dùng cho tiếng chuông; khởi tạo sau khi người dùng bấm
  const ensureAudio = () => {
    if (audio.current.ctx) return audio.current;
    try {
      audio.current = { ctx: new (window.AudioContext || window.webkitAudioContext)() };
    } catch {
      audio.current = { ctx: null };
    }
    return audio.current;
  };

  // Tiếng mưa 
  const toggleSound = async () => {
    const next = !soundOn;
    setSoundOn(next);
    if (!next) {
      rainAudio.current?.src?.stop();
      if (rainAudio.current) rainAudio.current.src = null;
      return;
    }
    const { ctx } = ensureAudio();
    if (!ctx) return setSoundOn(false);
    try {
      if (ctx.state === 'suspended') await ctx.resume();
      if (!rainAudio.current) rainAudio.current = { buffer: null, src: null };
      const r = rainAudio.current;
      if (!r.buffer) {
        const res = await fetch('/studio/rain.mp3');
        r.buffer = await ctx.decodeAudioData(await res.arrayBuffer());
      }
      if (r.src) return; // đã bật lại trong lúc đang tải
      const gain = ctx.createGain();
      gain.gain.value = 0.5;
      const src = ctx.createBufferSource();
      src.buffer = r.buffer;
      src.loop = true;
      src.connect(gain).connect(ctx.destination);
      src.start();
      r.src = src;
    } catch {
      setSoundOn(false);
    }
  };

  function chime() {
    const { ctx } = audio.current;
    if (!ctx) return;
    [659.25, 880, 1318.5].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const t0 = ctx.currentTime + i * 0.22;
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(0.18, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.6);
      o.connect(g).connect(ctx.destination);
      o.start(t0);
      o.stop(t0 + 1.7);
    });
  }

  const toggleRun = () => {
    if (!running) ensureAudio(); // mở sẵn âm thanh để tiếng chuông kêu được khi hết giờ
    setRunning((r) => !r);
  };
  const reset = () => switchMode(mode);
  const skip = () => {
    setLeft(0);
    setRunning(true);
  };
  const toggleFx = (key) => setFx((f) => ({ ...f, [key]: !f[key] }));

  const m = Math.floor(left / 60);
  const s = left % 60;
  const untilLong = SESSIONS_BEFORE_LONG - (done % SESSIONS_BEFORE_LONG);
  const fresh = left === durs[mode] * 60;
  const status = mode === 'focus' ? `Phiên ${done + 1} · nghỉ dài sau ${untilLong} phiên` : `${LABEL[mode]} · ${done} phiên đã xong`;

  return (
    <div
      className={`studio isolate overflow-hidden ${
        expanded ? 'fixed inset-0 z-20' : 'relative h-[34rem] rounded-2xl border-2 border-ink-700 md:h-[38rem]'
      }`}
    >
      <Suspense fallback={null}>
        <RainyStudioScene fx={fx} />
      </Suspense>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_45%,transparent_55%,rgb(5_6_14/0.55)_100%)]" />

      <section
        className={`studio-panel absolute ${expanded ? 'bottom-24' : 'bottom-4'} left-4 grid w-[min(330px,calc(100%-2rem))] gap-3 rounded-2xl p-4 pb-[18px] ${hidden ? 'is-hidden' : ''}`}
        aria-label="Bộ đếm Pomodoro"
      >
        <div className="flex gap-1 rounded-full bg-black/25 p-[3px]" role="group" aria-label="Chế độ">
          {Object.entries(LABEL).map(([key, label]) => (
            <button key={key} type="button" className="studio-mode" aria-pressed={mode === key} onClick={() => switchMode(key)}>
              {label}
            </button>
          ))}
        </div>

        <div className="studio-time text-center text-[clamp(64px,18vw,84px)] leading-[0.9]">
          {pad(m)}
          <em>:</em>
          {pad(s)}
        </div>

        <div className="flex items-center gap-2">
          <button type="button" className="studio-btn is-primary" onClick={toggleRun}>
            {running ? 'Tạm dừng' : fresh ? 'Bắt đầu' : 'Tiếp tục'}
          </button>
          <button type="button" className="studio-btn" onClick={reset}>
            Đặt lại
          </button>
          <button type="button" className="studio-btn" onClick={skip}>
            Bỏ qua
          </button>
        </div>

        <div className="flex items-center justify-between text-xs text-[color:var(--studio-dim)]">
          <span>{status}</span>
          <span className="flex gap-1.5" aria-hidden="true">
            {Array.from({ length: SESSIONS_BEFORE_LONG }, (_, i) => (
              <i
                key={i}
                className={`block h-2 w-2 rounded-full border border-[color:var(--studio-lantern)] ${
                  i < done % SESSIONS_BEFORE_LONG || (done > 0 && done % SESSIONS_BEFORE_LONG === 0 && mode === 'long')
                    ? 'bg-[color:var(--studio-lantern)] shadow-[0_0_8px_var(--studio-lantern)]'
                    : ''
                }`}
              />
            ))}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Hiệu ứng">
          <button type="button" className="studio-chip" aria-pressed={fx.rain} onClick={() => toggleFx('rain')}>
            Mưa
          </button>
          <button type="button" className="studio-chip" aria-pressed={fx.lantern} onClick={() => toggleFx('lantern')}>
            Đèn lồng
          </button>
          <button type="button" className="studio-chip" aria-pressed={soundOn} onClick={toggleSound}>
            Tiếng mưa
          </button>
          <button type="button" className="studio-chip" onClick={() => setHidden(true)}>
            Ẩn bảng
          </button>
        </div>

        <details className="text-xs text-[color:var(--studio-dim)]">
          <summary className="cursor-pointer list-none">Thời lượng (phút)</summary>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {[
              ['focus', 120],
              ['short', 60],
              ['long', 60],
            ].map(([key, max]) => (
              <label key={key} className="grid gap-1">
                {LABEL[key]}
                <input
                  type="number"
                  min="1"
                  max={max}
                  className="studio-input !px-2 !py-1.5 tabular-nums"
                  value={durs[key]}
                  onChange={(e) => changeDuration(key, e.target.value, max)}
                />
              </label>
            ))}
          </div>
        </details>
      </section>

      {onToggleExpand && (
        <button
          type="button"
          className="studio-expand absolute right-3 top-1/2 z-10 -translate-y-1/2"
          aria-label={expanded ? 'Hiện danh sách mục tiêu' : 'Ẩn danh sách, xem toàn màn hình'}
          title={expanded ? 'Hiện danh sách mục tiêu' : 'Ẩn danh sách, xem toàn màn hình'}
          onClick={onToggleExpand}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={expanded ? 'M10 3L5 8l5 5' : 'M6 3l5 5-5 5'} />
          </svg>
        </button>
      )}

      {hidden && (
        <button type="button" className={`studio-btn absolute ${expanded ? 'bottom-24' : 'bottom-4'} right-4 opacity-60 hover:opacity-100`} onClick={() => setHidden(false)}>
          Hiện bộ đếm
        </button>
      )}
    </div>
  );
}
