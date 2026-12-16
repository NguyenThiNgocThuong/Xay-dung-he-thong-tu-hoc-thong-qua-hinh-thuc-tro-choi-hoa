import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { cancelSession, finishSession, getCurrentSession, startSession } from '../api/sessions.api.js';
import { errorMessage } from '../api/http.js';
import { useAuth } from '../context/AuthContext.jsx';

// Cảnh nặng hơn nên tải riêng, không làm chậm các trang khác
const RainyStudioScene = lazy(() => import('./RainyStudioScene.jsx'));

const LABEL = { focus: 'Tập trung', short: 'Nghỉ ngắn', long: 'Nghỉ dài' };

// Thời lượng lấy từ cài đặt Pomodoro của người dùng (bảng pomodoro_settings)
const toDurations = (st) => ({ focus: st.focusMinutes, short: st.shortBreakMinutes, long: st.longBreakMinutes });
const SETTING_KEY = { focus: 'focusMinutes', short: 'shortBreakMinutes', long: 'longBreakMinutes' };

// Thời gian server ghi dạng 'YYYY-MM-DD HH:mm:ss' theo giờ máy
const parseServerTime = (value) => new Date(String(value).replace(' ', 'T'));

const pad = (n) => String(n).padStart(2, '0');

// Mỗi phiên tập trung tạo một study_sessions qua API; hết giờ thì server tính thưởng (XP, xu, chuỗi ngày).
// tasks: nhiệm vụ chưa xong có thể gắn vào phiên; onSessionFinished(kết quả) báo cho trang cha khi phiên kết thúc.
// onToggleExpand (tùy chọn): hiện nút > / < để trang cha ẩn danh sách và phóng cảnh ra toàn màn hình
export default function PomodoroTimer({ expanded = false, onToggleExpand, tasks = [], onSessionFinished }) {
  const { settings, updateSettings, setUser } = useAuth();
  const SESSIONS_BEFORE_LONG = settings.sessionsBeforeLongBreak;
  const [durs, setDurs] = useState(() => toDurations(settings));
  const [taskId, setTaskId] = useState('');
  const [note, setNote] = useState(''); // kết quả phiên vừa xong hoặc lỗi
  const sessionId = useRef(null); // phiên đang chạy trên server (chỉ có ở chế độ tập trung)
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

  // Rời khỏi phiên tập trung giữa chừng (đặt lại, đổi chế độ) thì hủy phiên trên server, không thưởng
  function abandonSession() {
    const id = sessionId.current;
    sessionId.current = null;
    if (id) cancelSession(id).catch(() => {});
  }

  function switchMode(m, d = durs) {
    abandonSession();
    setRunning(false);
    setMode(m);
    setLeft(d[m] * 60);
  }

  const finish = async () => {
    setRunning(false);
    if (settings.soundEnabled) chime();
    if (mode !== 'focus') return switchMode('focus');

    const id = sessionId.current;
    sessionId.current = null;
    if (id) {
      try {
        const res = await finishSession(id);
        setUser(res.user);
        setNote(
          res.counted
            ? `Đã ghi nhận phiên ${res.actualMinutes} phút`
            : `Phiên chỉ ${res.actualMinutes} phút nên không được tính`,
        );
        onSessionFinished?.(res);
      } catch (err) {
        setNote(errorMessage(err));
      }
    }
    const next = done + 1;
    setDone(next);
    switchMode(next % SESSIONS_BEFORE_LONG === 0 ? 'long' : 'short');
  };

  // Tải lại trang giữa phiên: khôi phục phiên đang chạy với thời gian còn lại tính từ giờ bắt đầu
  useEffect(() => {
    let cancelled = false;
    getCurrentSession()
      .then((session) => {
        if (cancelled || !session) return;
        sessionId.current = session.id;
        if (session.taskId) setTaskId(String(session.taskId));
        const remain = Math.max(0, session.plannedMinutes * 60 - Math.floor((Date.now() - parseServerTime(session.startedAt)) / 1000));
        setMode('focus');
        setLeft(remain);
        setRunning(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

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

  // Sửa số phút trong ô nhập (chỉ cập nhật tạm); lưu vào cài đặt khi rời khỏi ô
  const changeDuration = (m, raw) => {
    const v = Math.max(0, Math.round(Number(raw) || 0));
    setDurs((d) => ({ ...d, [m]: v }));
  };
  const commitDuration = async (m, min, max) => {
    const v = Math.min(max, Math.max(min, durs[m] || settings[SETTING_KEY[m]]));
    setDurs((d) => ({ ...d, [m]: v }));
    if (v !== settings[SETTING_KEY[m]]) {
      try {
        await updateSettings({ [SETTING_KEY[m]]: v });
      } catch (err) {
        setDurs(toDurations(settings));
        setNote(errorMessage(err));
        return;
      }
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

  const toggleRun = async () => {
    if (running) return setRunning(false);
    ensureAudio(); // mở sẵn âm thanh để tiếng chuông kêu được khi hết giờ
    setNote('');
    // Bắt đầu một phiên tập trung mới: tạo study_sessions trên server (phiên được khôi phục thì đã có sẵn id)
    if (mode === 'focus' && !sessionId.current) {
      try {
        const session = await startSession({ plannedMinutes: durs.focus, ...(taskId && { taskId: Number(taskId) }) });
        sessionId.current = session.id;
      } catch (err) {
        return setNote(errorMessage(err));
      }
    }
    setRunning(true);
  };
  const reset = () => switchMode(mode);
  const skip = () => {
    setLeft(0);
    setRunning(true);
  };
  const canPickTask = mode === 'focus' && !sessionId.current && !running;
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

        {mode === 'focus' && tasks.length > 0 && (
          <select
            className="studio-input !py-1.5 text-sm"
            value={taskId}
            onChange={(e) => setTaskId(e.target.value)}
            disabled={!canPickTask}
            aria-label="Nhiệm vụ của phiên này"
          >
            <option value="">Học tự do (không gắn nhiệm vụ)</option>
            {tasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title} — {t.goalTitle}
              </option>
            ))}
          </select>
        )}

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

        {note && (
          <p role="status" className="text-xs font-bold text-[color:var(--studio-lantern)]">
            {note}
          </p>
        )}

        <details className="text-xs text-[color:var(--studio-dim)]">
          <summary className="cursor-pointer list-none">Thời lượng (phút)</summary>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {[
              ['focus', 5, 120],
              ['short', 1, 30],
              ['long', 5, 60],
            ].map(([key, min, max]) => (
              <label key={key} className="grid gap-1">
                {LABEL[key]}
                <input
                  type="number"
                  min={min}
                  max={max}
                  className="studio-input !px-2 !py-1.5 tabular-nums"
                  value={durs[key] || ''}
                  disabled={running || (key === 'focus' && Boolean(sessionId.current))}
                  onChange={(e) => changeDuration(key, e.target.value)}
                  onBlur={() => commitDuration(key, min, max)}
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
