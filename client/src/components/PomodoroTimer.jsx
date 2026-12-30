/**
 * TẬP TIN: components/PomodoroTimer.jsx – đồng hồ Pomodoro, phần người học tương tác nhiều nhất (trang Mục tiêu).
 * VAI TRÒ: chạy chu kỳ Tập trung -> Nghỉ ngắn/Nghỉ dài, đồng bộ từng sự kiện với server qua api/sessions.api.js
 *   (bắt đầu, tạm dừng, tiếp tục, xác nhận còn học, hủy, hoàn thành), hiển thị thưởng nhận được, cảnh phòng học mưa
 *   (RainyStudioScene) và bé thú cưng đồng hành (PetCompanion).
 * HOẠT ĐỘNG: đồng hồ client chỉ để HIỂN THỊ; khi hết giờ gọi finishSession và server mới là bên tính phút + thưởng.
 *   Tải lại trang thì getCurrentSession khôi phục phiên đang chạy. Chi tiết luật chuỗi phiên/hỏi còn học xem chú
 *   thích ngay trên component PomodoroTimer bên dưới.
 */
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { cancelSession, changeSessionTask, checkInSession, finishSession, getCurrentSession, pauseSession, resumeSession, startSession } from '../api/sessions.api.js';
import { errorMessage } from '../api/http.js';
import { useAuth } from '../context/AuthContext.jsx';
import { getPet } from '../api/pet.api.js';
import { FOCUS_RANGE, breaksFor } from '../data/pomodoro.js';
import { SATIETY, companionResult, speciesLook } from '../data/petMilestones.js';
import { cheersFromSession, listenCheers, takeCheers, topCheer } from '../data/petCheer.js';

// Cảnh nặng hơn nên tải riêng, không làm chậm các trang khác
const RainyStudioScene = lazy(() => import('./RainyStudioScene.jsx'));
const PetCompanion = lazy(() => import('./PetCompanion.jsx'));

const LABEL = { focus: 'Tập trung', short: 'Nghỉ ngắn', long: 'Nghỉ dài' };

// Người dùng chỉ đặt số phút học, giờ nghỉ hệ thống tự tính theo (breaksFor)
const toDurations = (focus) => ({ focus, ...breaksFor(focus) });

// Thời gian server ghi dạng 'YYYY-MM-DD HH:mm:ss' theo giờ máy
const parseServerTime = (value) => new Date(String(value).replace(' ', 'T'));

const pad = (n) => String(n).padStart(2, '0');

// Luật mặc định (server gửi kèm phiên trong session.rules, khớp session trong gamification.config.js)
const DEFAULT_RULES = {
  checkInEveryMinutes: null, // tắt hỏi giữa phiên (khớp server)
  checkInGraceMinutes: 5,
  deepFocus: [],
  milestoneMinutes: 25,
  chain: {
    autoNextSeconds: 10,
    confirmFrom: 3,
    confirmGraceSeconds: 60,
    bonus: [
      { from: 2, coins: 5, water: 0 },
      { from: 3, coins: 10, water: 1 },
      { from: 4, coins: 15, water: 1 },
      { from: 6, coins: 25, water: 2 },
    ],
  },
};
// Chuỗi học chưa có phiên nào (server đếm chuỗi, xem loadChain trong gamification.service.js)
const NO_CHAIN = { sessions: 0, minutes: 0, runSessions: 0, runMinutes: 0, restMinutes: 0 };
// Thưởng chuyên cần khi số phút trong chuỗi đi từ before tới after (khớp milestoneReward trong server/src/utils/rules.js)
function milestoneBonus(rules, before, after) {
  const total = { coins: 0, water: 0 };
  for (let n = Math.floor(before / rules.milestoneMinutes) + 1; n <= Math.floor(after / rules.milestoneMinutes); n++) {
    const b = rules.chain.bonus.filter((x) => n >= x.from).at(-1);
    total.coins += b?.coins ?? 0;
    total.water += b?.water ?? 0;
  }
  return total;
}
const bonusText = (b) => [b.coins ? `+${b.coins} xu` : null, b.water ? `+${b.water}💧` : null].filter(Boolean).join(' ');

// Thông báo hệ thống khi người học đang ở tab khác (đã cho phép), kèm tiếng chuông ở trang
// urgent: thông báo không tự tắt (requireInteraction) và hiện cả khi đang ở tab này
function notify(title, body, urgent = false) {
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && (urgent || document.hidden)) {
      new Notification(title, { body, icon: '/logo-192.png', tag: 'study-garden-focus', requireInteraction: urgent, renotify: urgent });
    }
  } catch {
    // trình duyệt không hỗ trợ thì thôi
  }
}

// Mỗi phiên tập trung tạo một study_sessions qua API; hết giờ thì server tính thưởng (XP, xu, chuỗi ngày).
// Chuỗi phiên liên tiếp (rules.chain): hết phiên, phiên được ghi nhận ngay; nếu người học không bấm "Nghỉ" trong
// autoNextSeconds giây (đang chăm chú, không để ý giờ) thì tự mở phiên kế tiếp. Từ phiên thứ confirmFrom của chuỗi,
// hết phiên phải bấm "Vẫn đang học" mới mở phiên mới; không trả lời trong confirmGraceSeconds giây thì tạm dừng
// (chống treo máy). Giờ nghỉ tăng theo số phút vừa học liền; nghỉ đúng giờ vẫn giữ chuỗi, quá giờ mới tính chuỗi mới.
// Thưởng chuyên cần theo mốc rules.milestoneMinutes phút cộng dồn trong chuỗi, không theo số phiên (server tự đếm chuỗi
// theo giờ bắt đầu/kết thúc, trả về trong `chain` của phiên).
// Trong một phiên, cứ rules.checkInEveryMinutes phút hỏi "Bạn còn đang học chứ?"; không trả lời trong
// rules.checkInGraceMinutes phút thì tự tạm dừng. Tạm dừng/tiếp tục/xác nhận đều gửi lên server.
// tasks: nhiệm vụ chưa xong có thể gắn vào phiên; onSessionFinished(kết quả) báo cho trang cha khi phiên kết thúc.
// onToggleExpand (tùy chọn): hiện nút > / < để trang cha ẩn danh sách và phóng cảnh ra toàn màn hình
export default function PomodoroTimer({ expanded = false, onToggleExpand, tasks = [], onSessionFinished }) {
  const { settings, updateSettings, setUser, user } = useAuth();
  // Tài khoản demo thời gian ảo: đồng hồ phiên/nghỉ trôi nhanh `scale` lần (1 giây thật = 1 phút ảo khi 60)
  const scale = user?.timeScale ?? 1;
  const [durs, setDurs] = useState(() => toDurations(settings.focusMinutes));
  const SESSIONS_BEFORE_LONG = durs.sessionsBeforeLong;
  const [taskId, setTaskIdState] = useState('');
  const taskRef = useRef(''); // nhiệm vụ hiện tại (ref để phiên tự nối tiếp luôn dùng lựa chọn mới nhất)
  const setTaskId = (v) => {
    taskRef.current = v;
    setTaskIdState(v);
  };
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
  const [rules, setRules] = useState(DEFAULT_RULES);
  // prompt: null | 'next' (hết phiên, tự học tiếp sau vài giây) | 'confirm' (hết phiên từ phiên thứ 3: xác nhận còn học)
  //   | 'hold' (không xác nhận: chuỗi tạm dừng) | 'check' (giữa phiên: hỏi còn học) | 'idle' (giữa phiên: đã tự tạm dừng)
  const [prompt, setPrompt] = useState(null);
  const [promptLeft, setPromptLeft] = useState(0); // số giây còn lại để trả lời
  const promptDeadline = useRef(0);
  const lastActive = useRef(0); // lần xác nhận còn học gần nhất (giờ máy)
  const skipping = useRef(false); // bấm Bỏ qua: kết thúc phiên và nghỉ luôn
  const [chain, setChain] = useState(NO_CHAIN); // đang chạy phiên thì chain.minutes là số phút của các phiên trước
  const [keepUntil, setKeepUntil] = useState(0); // nghỉ tới lúc này (giờ máy) thì vẫn giữ chuỗi; 0 = đang học
  const [planned, setPlanned] = useState(0); // số phút dự kiến của phiên đang chạy
  const [restMin, setRestMin] = useState(0); // giờ nghỉ đang áp (tăng theo chuỗi)
  // Bé thú cưng đang mang theo đồng hành cùng phiên học
  const [companion, setCompanion] = useState(null);
  const [cheer, setCheer] = useState(false);
  const [companionMsg, setCompanionMsg] = useState('');
  const [reaction, setReaction] = useState(null); // { kind, n }: bé diễn phản ứng ăn mừng (petReactions.REACTIONS)
  const cheerTimer = useRef(null);
  const audio = useRef({ ctx: null });
  const rainAudio = useRef(null);

  // Rời khỏi phiên tập trung giữa chừng (đặt lại, đổi chế độ) thì hủy phiên trên server, không thưởng
  function abandonSession() {
    const id = sessionId.current;
    sessionId.current = null;
    if (!id) return;
    setChain(NO_CHAIN); // phiên sau bắt đầu thì server báo lại chuỗi còn nối hay không
    cancelSession(id).catch(() => {});
  }

  function switchMode(m, d = durs) {
    abandonSession();
    setRunning(false);
    setPrompt(null);
    setRestMin(0);
    setMode(m);
    setLeft(d[m] * 60);
  }

  const cheerWith = (msg, ms = 6000) => {
    setCompanionMsg(msg);
    setCheer(true);
    clearTimeout(cheerTimer.current);
    cheerTimer.current = setTimeout(() => {
      setCheer(false);
      setCompanionMsg('');
    }, ms);
  };

  // Mở một phiên tập trung mới trên server và chạy đồng hồ (dùng cho Bắt đầu và học tiếp trong chuỗi)
  const trackSession = (session) => {
    sessionId.current = session.id;
    setPlanned(session.plannedMinutes);
    setChain(session.chain ?? NO_CHAIN);
    setKeepUntil(0);
    if (session.rules) setRules((r) => ({ ...r, ...session.rules }));
  };
  // Nối vào phiên đang chạy trên server (tải lại trang, hoặc phiên mở ở tab khác)
  const restoreSession = (session) => {
    trackSession(session);
    if (session.taskId) setTaskId(String(session.taskId));
    lastActive.current = session.paused ? Date.now() : parseServerTime(session.lastActiveAt).getTime();
    setMode('focus');
    setLeft(Math.max(0, session.plannedMinutes * 60 - session.countedSeconds));
    setRunning(!session.paused);
  };
  const beginFocus = async () => {
    try {
      const session = await startSession({ plannedMinutes: durs.focus, ...(taskRef.current && { taskId: Number(taskRef.current) }) });
      trackSession(session);
    } catch (err) {
      // nhiệm vụ đang chọn vừa xong hoặc mục tiêu đã lưu trữ (danh sách ở client cũ hơn server): học tự do thay vì đứng yên
      if (err.response?.status === 400 && taskRef.current) {
        setTaskId('');
        setNote(`${errorMessage(err)}. Phiên này tính là học tự do.`);
        return beginFocus();
      }
      setPrompt(null); // không để kẹt ở lời nhắc "0 giây"
      setMode('focus');
      setLeft(durs.focus * 60);
      // Đã có phiên đang chạy (mở ở tab hoặc máy khác): nối vào phiên đó thay vì báo lỗi rồi đứng yên
      const running = err.response?.status === 409 ? await getCurrentSession().catch(() => null) : null;
      if (running) {
        restoreSession(running);
        setNote('Bạn đang có một phiên học mở ở tab khác nên mình nối tiếp phiên đó.');
        return true;
      }
      setNote(`${errorMessage(err)}. Bấm Bắt đầu để thử lại.`);
      return false;
    }
    setMode('focus');
    setLeft(durs.focus * 60);
    lastActive.current = Date.now();
    setPrompt(null);
    setRunning(true);
    return true;
  };

  // Kết thúc phiên tập trung trên server (tính thưởng); trả kết quả hoặc null
  const closeFocus = async () => {
    const id = sessionId.current;
    sessionId.current = null;
    if (!id) return null;
    try {
      const res = await finishSession(id);
      setUser(res.user);
      setNote(
        res.counted
          ? [
              `Đã ghi nhận phiên ${res.actualMinutes} phút`,
              res.milestones.coins ? `🔥 chuyên cần (chuỗi ${res.chain.minutes} phút): ${bonusText(res.milestones)}` : null,
              res.deepFocus ? `${res.deepFocus.label}: +${res.deepFocus.coins} xu` : null,
              res.water?.gained ? `+${res.water.gained}💧 nước tưới cây (${res.water.amount}/${res.water.capacity})` : null,
              res.pet?.levelUp ? `thú cưng lên cấp ${res.pet.level}` : null,
              res.hunger ? `bé đói (độ no ${res.hunger.satiety}) nên chỉ nhận ${Math.round(res.hunger.rate * 100)}% thưởng (−${res.hunger.lostXp} XP, −${res.hunger.lostCoins} xu)` : null,
            ].filter(Boolean).join(' · ')
          : `Phiên chỉ ${res.actualMinutes} phút nên không được tính`,
      );
      onSessionFinished?.(res);
      if (res.counted) celebrate(res);
      setDone((d) => d + (res.counted ? 1 : 0));
      setChain(res.counted ? res.chain : NO_CHAIN);
      setKeepUntil(res.counted ? Date.now() + res.chain.keepSeconds * 1000 : 0);
      return res;
    } catch (err) {
      setNote(errorMessage(err));
      return null;
    }
  };

  // Giờ nghỉ sau phiên thứ `count`: nghỉ dài theo chu kỳ, và nghỉ lâu hơn khi vừa học liền một mạch dài (server tính)
  const restPlan = (ch, count) => {
    const base = ch.sessions > 0 && count > 0 && count % SESSIONS_BEFORE_LONG === 0 ? 'long' : 'short';
    return { base, minutes: Math.max(durs[base], ch.restMinutes) };
  };
  // Vào giờ nghỉ; chuỗi vẫn giữ nếu học lại trước keepUntil
  const goRest = (ch = chain, count = done) => {
    const { base, minutes } = restPlan(ch, count);
    setPrompt(null);
    setMode(base);
    setRestMin(minutes);
    setLeft(minutes * 60);
    setRunning(true);
    if (ch.runSessions >= 2) cheerWith(`Học liền ${ch.runMinutes} phút giỏi quá! Nghỉ ${minutes} phút cho khỏe nhé ☕`, 7000);
  };

  // Hết giờ phiên tập trung: ghi nhận ngay, rồi tự học tiếp (đầu chuỗi) hoặc hỏi xác nhận (từ phiên thứ confirmFrom)
  const endFocus = async () => {
    setRunning(false);
    if (settings.soundEnabled) chime();
    const res = await closeFocus();
    if (!res?.counted || skipping.current) {
      skipping.current = false;
      return res?.counted ? goRest(res.chain, done + 1) : goRest(NO_CHAIN);
    }
    // Nhiệm vụ vừa học đã đủ số phiên dự kiến: phiên nối tiếp tự chuyển sang nhiệm vụ còn thiếu kế tiếp (hết thì học tự do)
    const cur = tasks.find((t) => String(t.id) === taskRef.current);
    if (cur && cur.estimated && cur.done + 1 >= cur.estimated) {
      const next = tasks.find((t) => t.id !== cur.id && (!t.estimated || t.done < t.estimated));
      setTaskId(next ? String(next.id) : '');
      const goalNote = res.autoCompleted?.goal ? ` 🎯 Mục tiêu "${res.autoCompleted.goal.title}" cũng đã hoàn thành!` : '';
      setNote((old) => `${old ? `${old} · ` : ''}✅ "${cur.title}" đã đủ ${cur.estimated} phiên, tự đánh dấu xong.${goalNote} Phiên sau: ${next ? `"${next.title}"` : 'học tự do'}`);
    }
    const c = rules.chain;
    const n = res.chain.runSessions; // số phiên học liền từ lần nghỉ gần nhất
    const nextBonus = milestoneBonus(rules, res.chain.minutes, res.chain.minutes + durs.focus);
    if (n < c.confirmFrom) {
      promptDeadline.current = Date.now() + c.autoNextSeconds * 1000;
      setPromptLeft(c.autoNextSeconds);
      setPrompt('next');
      notify('Hết phiên rồi! 🎉', `Phiên kế tiếp tự bắt đầu sau ${c.autoNextSeconds} giây, bấm Nghỉ nếu muốn nghỉ`);
      cheerWith(nextBonus.coins ? `Học tiếp nhé! Phiên sau ${bonusText(nextBonus)} chuyên cần 🔥` : 'Đang vào guồng, học tiếp cùng mình nhé! 💪', 9000);
    } else {
      promptDeadline.current = Date.now() + c.confirmGraceSeconds * 1000;
      setPromptLeft(c.confirmGraceSeconds);
      setPrompt('confirm');
      notify('⏰ Hết phiên! Bạn vẫn đang học chứ?', `Đã học liền ${n} phiên. Xác nhận trong ${c.confirmGraceSeconds} giây, nếu không sẽ chuyển sang nghỉ`, true);
      cheerWith(`Đã ${n} phiên liền rồi! Bạn còn ở đây chứ? ✋`, 9000);
    }
  };

  // Nghỉ xong hoặc bấm Kết thúc nghỉ: về chế độ tập trung, chờ bấm Bắt đầu
  // Hết giờ nghỉ: về chế độ tập trung và báo rõ cho người học (chuông báo thức lặp, lớp phủ, thông báo hệ thống)
  const endRest = (silent = false) => {
    const rested = restMin || durs[mode]; // số phút vừa nghỉ, hiện trên lớp phủ
    switchMode('focus');
    setRestMin(rested);
    if (silent) return; // tự bấm Bỏ qua giờ nghỉ thì không cần báo
    setPrompt('restEnd');
    notify('☕ Hết giờ nghỉ rồi!', 'Quay lại học phiên mới thôi, bé thú cưng đang chờ bạn', true);
    cheerWith('Hết giờ nghỉ rồi! Mình học tiếp nhé 📚', 10000);
  };

  // Nghỉ thêm vài phút sau khi hết giờ nghỉ
  const snooze = (minutes = 5) => {
    setPrompt(null);
    setMode('short');
    setRestMin(minutes);
    setLeft(minutes * 60);
    setRunning(true);
  };

  // Bé diễn một thành tích: thành tích lớn nhất trong danh sách (lên cấp > mục tiêu > chuỗi ngày > nhiệm vụ...)
  const showCheer = (list, fallback = null) => {
    const top = topCheer(list);
    const kind = top?.kind ?? (fallback ? 'session' : null);
    if (!kind) return;
    setReaction((r) => ({ kind, n: (r?.n ?? 0) + 1 }));
    const text = top ? top.text.replaceAll('{name}', companion?.name ?? 'Bé') : fallback;
    cheerWith(fallback && top ? `${text} · ${fallback}` : text, top ? 8000 : 6000);
  };

  // Phiên hợp lệ xong: bé ăn mừng (thành tích lớn thì diễn màn lớn) và báo kỹ năng đã giúp gì, rồi nạp lại thú cưng
  function celebrate(res) {
    const look = speciesLook(res.companion?.species);
    const helped = companionResult(res.companion);
    showCheer(cheersFromSession(res), helped ? `${look.perkName}: ${helped} cho bạn! 🎉` : 'Giỏi quá! 🎉');
    getPet().then(setCompanion).catch(() => {});
  }

  // Thành tích từ nơi khác trên trang (tự bấm xong nhiệm vụ/mục tiêu) và thành tích còn chờ: bé ăn mừng ngay
  useEffect(() => {
    if (!companion) return undefined;
    const waiting = takeCheers();
    if (waiting.length) showCheer(waiting);
    return listenCheers((items) => showCheer(items));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companion?.id]);

  // Trả lời "vẫn đang học" giữa phiên
  const confirmStudying = async () => {
    try {
      await checkInSession(sessionId.current);
      lastActive.current = Date.now();
      setPrompt(null);
      cheerWith('Tuyệt! Mình vẫn ở đây học cùng bạn ✨', 4000);
    } catch (err) {
      setNote(errorMessage(err));
    }
  };

  // Giữa phiên không trả lời kịp: tự tạm dừng trên server (phần sau lần hỏi không được tính)
  const autoPause = async () => {
    setRunning(false);
    setPrompt('idle');
    try {
      if (sessionId.current) await pauseSession(sessionId.current);
    } catch {
      // mất mạng thì server vẫn tự cắt ở lần hỏi
    }
  };

  useEffect(() => {
    getPet().then(setCompanion).catch(() => {});
    return () => clearTimeout(cheerTimer.current);
  }, []);

  // Tải lại trang giữa phiên: khôi phục phiên đang chạy với thời gian còn lại tính từ giờ bắt đầu
  useEffect(() => {
    let cancelled = false;
    getCurrentSession()
      .then((session) => {
        if (cancelled || !session) return;
        restoreSession(session);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Giữa phiên: hỏi "Bạn còn đang học chứ?" sau mỗi checkInEveryMinutes phút; hết thời gian chờ thì tự tạm dừng
  useEffect(() => {
    // luật tắt (checkInEveryMinutes = null): không hỏi giữa phiên, phiên đặt bao lâu thì chạy bấy lâu
    if (!running || mode !== 'focus' || !sessionId.current || !rules.checkInEveryMinutes) return undefined;
    const id = setInterval(() => {
      const now = Date.now();
      if (prompt === 'check') {
        const remain = Math.max(0, Math.ceil((promptDeadline.current - now) / 1000));
        setPromptLeft(remain);
        if (remain === 0) autoPause();
      } else if (!prompt && now - lastActive.current >= (rules.checkInEveryMinutes * 60000) / scale) {
        promptDeadline.current = lastActive.current + ((rules.checkInEveryMinutes + rules.checkInGraceMinutes) * 60000) / scale;
        setPromptLeft(Math.ceil((promptDeadline.current - now) / 1000));
        setPrompt('check');
        if (settings.soundEnabled) chime();
        notify('Bạn còn đang học chứ? ✋', `Bấm "Tôi vẫn đang học" trong ${rules.checkInGraceMinutes} phút để tiếp tục tính giờ`);
      }
    }, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, mode, prompt, rules]);

  // Hết phiên: đếm ngược tự học tiếp ('next') hoặc chờ xác nhận ('confirm', hết giờ thì thôi không mở phiên mới)
  useEffect(() => {
    if (prompt !== 'next' && prompt !== 'confirm') return undefined;
    const id = setInterval(() => {
      const remain = Math.max(0, Math.ceil((promptDeadline.current - Date.now()) / 1000));
      setPromptLeft(remain);
      if (remain > 0) return;
      clearInterval(id);
      if (prompt === 'next') beginFocus();
      else {
        // không xác nhận kịp: coi như đang nghỉ, không mở phiên mới; quay lại trước keepUntil thì vẫn giữ chuỗi
        setPrompt('hold');
        notify('Đã tạm dừng ⏸', 'Không thấy bạn xác nhận nên chưa mở phiên mới. Quay lại sớm để giữ chuỗi nhé');
      }
    }, 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prompt]);

  // Nghỉ quá giờ cho phép thì đứt chuỗi (server cũng tính chuỗi mới)
  useEffect(() => {
    if (!keepUntil) return undefined;
    const id = setTimeout(() => {
      setKeepUntil(0);
      setChain(NO_CHAIN);
    }, Math.max(0, keepUntil - Date.now()));
    return () => clearTimeout(id);
  }, [keepUntil]);

  // Hết giờ nghỉ: chuông báo thức kêu ngay rồi lặp 8 giây một lần trong 1 phút đầu, tiêu đề tab nhấp nháy, rung;
  // ngừng khi người học bấm Học tiếp / Nghỉ thêm
  useEffect(() => {
    if (prompt !== 'restEnd') return undefined;
    const original = document.title;
    const started = Date.now();
    let tick = 0;
    wakeChime();
    navigator.vibrate?.([200, 100, 200, 100, 400]);
    const id = setInterval(() => {
      tick += 1;
      document.title = tick % 2 ? '☕ Hết giờ nghỉ!' : '📚 Quay lại học thôi!';
      if (tick % 16 === 0 && Date.now() - started < 60000) {
        wakeChime();
        navigator.vibrate?.([200, 100, 200]);
      }
    }, 500);
    return () => {
      clearInterval(id);
      document.title = original;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prompt]);

  // Hỏi xác nhận cuối phiên (từ phiên thứ 3): làm cho người học chắc chắn nhận ra: chuông báo lặp lại (dồn dập dần
  // khi sắp hết giờ chờ), tiêu đề tab nhấp nháy, rung điện thoại; trả lại tiêu đề cũ khi trả lời xong
  useEffect(() => {
    if (prompt !== 'confirm') return undefined;
    const original = document.title;
    let tick = 0;
    let lastRing = 0;
    alarm();
    navigator.vibrate?.([300, 150, 300]);
    const id = setInterval(() => {
      tick += 1;
      document.title = tick % 2 ? '⏰ Bạn còn học không?' : '⚠️ Xác nhận để học tiếp!';
      const remain = (promptDeadline.current - Date.now()) / 1000;
      const every = remain > 30 ? 6 : remain > 10 ? 3 : 1.5; // càng gần hết giờ càng dồn dập
      if ((Date.now() - lastRing) / 1000 >= every) {
        lastRing = Date.now();
        alarm();
        if (remain <= 10) navigator.vibrate?.(200);
      }
    }, 500);
    return () => {
      clearInterval(id);
      document.title = original;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prompt]);

  // Tính theo giờ thực để không trôi khi tab chạy nền
  useEffect(() => {
    if (!running) return undefined;
    endAt.current = Date.now() + (left * 1000) / scale; // thời gian ảo: đồng hồ trôi nhanh scale lần
    const id = setInterval(() => {
      const remain = Math.max(0, Math.round(((endAt.current - Date.now()) * scale) / 1000));
      setLeft(remain);
      if (remain === 0) clearInterval(id);
    }, 250);
    return () => clearInterval(id);
    // chỉ chạy lại khi bấm bắt đầu/tạm dừng
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  useEffect(() => {
    if (!running || left !== 0) return;
    if (mode === 'focus' && sessionId.current) endFocus();
    else if (mode === 'focus') switchMode('focus');
    else endRest();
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
  const changeFocus = (raw) => setDurs(toDurations(Math.max(0, Math.round(Number(raw) || 0))));
  const commitFocus = async () => {
    const v = Math.min(FOCUS_RANGE.max, Math.max(FOCUS_RANGE.min, durs.focus || settings.focusMinutes));
    const next = toDurations(v);
    setDurs(next);
    if (v !== settings.focusMinutes) {
      try {
        await updateSettings({ focusMinutes: v });
      } catch (err) {
        setDurs(toDurations(settings.focusMinutes));
        setNote(errorMessage(err));
        return;
      }
    }
    if (!running && !sessionId.current) setLeft(next[mode] * 60);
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

  // Chuông báo xác nhận còn học: ba tiếng bíp vuông cao, to hơn chuông hết phiên; kêu cả khi tắt âm thanh trong cài đặt
  // Chuông hết giờ nghỉ: giai điệu báo thức vui (đô-mi-son-đô cao lặp hai lần), kêu cả khi tắt âm thanh trong cài đặt
  function wakeChime() {
    const { ctx } = ensureAudio();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    [523.25, 659.25, 783.99, 1046.5, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const t0 = ctx.currentTime + i * 0.14 + (i >= 4 ? 0.25 : 0);
      o.type = 'triangle';
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(0.22, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.45);
      o.connect(g).connect(ctx.destination);
      o.start(t0);
      o.stop(t0 + 0.5);
    });
  }

  function alarm() {
    const { ctx } = ensureAudio();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    [0, 0.18, 0.36].forEach((dt, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const t0 = ctx.currentTime + dt;
      o.type = 'square';
      o.frequency.value = i === 2 ? 1320 : 990;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(0.12, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.15);
      o.connect(g).connect(ctx.destination);
      o.start(t0);
      o.stop(t0 + 0.16);
    });
  }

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
    // Tạm dừng: ghi lên server để thời gian dừng không được tính
    if (running) {
      setRunning(false);
      if (sessionId.current) pauseSession(sessionId.current).catch((err) => setNote(errorMessage(err)));
      return;
    }
    ensureAudio(); // mở sẵn âm thanh để tiếng chuông kêu được khi hết giờ
    setNote('');
    // xin quyền thông báo một lần để nhắc khi người học ở tab khác
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
    if (mode === 'focus' && sessionId.current) {
      // Tiếp tục sau tạm dừng (hoặc sau khi tự dừng vì không phản hồi)
      try {
        const session = await resumeSession(sessionId.current);
        setLeft(Math.max(0, session.plannedMinutes * 60 - session.countedSeconds));
      } catch (err) {
        return setNote(errorMessage(err));
      }
    } else if (mode === 'focus') {
      return beginFocus();
    }
    lastActive.current = Date.now();
    setPrompt(null);
    setRunning(true);
  };
  const reset = () => switchMode(mode);
  const skip = () => {
    if (mode !== 'focus') return endRest(true);
    skipping.current = true;
    setLeft(0);
    setRunning(true);
  };
  // Đổi nhiệm vụ bất cứ lúc nào; đang có phiên thì cập nhật luôn trên server
  const pickTask = async (value) => {
    const prev = taskRef.current;
    setTaskId(value);
    if (!sessionId.current) return;
    try {
      await changeSessionTask(sessionId.current, value ? Number(value) : null);
    } catch (err) {
      setTaskId(prev);
      setNote(errorMessage(err));
    }
  };
  const toggleFx = (key) => setFx((f) => ({ ...f, [key]: !f[key] }));

  const m = Math.floor(left / 60);
  const s = left % 60;
  const untilLong = SESSIONS_BEFORE_LONG - (done % SESSIONS_BEFORE_LONG);
  const fresh = left === durs[mode] * 60;
  const c = rules.chain;
  const inSession = mode === 'focus' && Boolean(sessionId.current);
  // Số phút đã học trong chuỗi tới lúc này, và mốc thưởng kế tiếp
  const studied = chain.minutes + (inSession ? Math.max(0, planned - left / 60) : 0);
  const milestone = rules.milestoneMinutes;
  const toMilestone = Math.ceil(milestone - (studied % milestone));
  const milestoneGift = [bonusText(milestoneBonus(rules, studied, studied + toMilestone)), `+${SATIETY.perMilestone} độ no`].filter(Boolean).join(' ');
  const nextBonus = milestoneBonus(rules, chain.minutes, chain.minutes + durs.focus); // thưởng nếu học thêm một phiên
  const restCalc = restPlan(chain, done).minutes;
  const keepTime = keepUntil
    ? new Date(keepUntil).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', ...(scale > 1 && { second: '2-digit' }) })
    : '';
  const holdText = keepTime
    ? `Không thấy bạn xác nhận nên chưa mở phiên mới. Học tiếp trước ${keepTime} để giữ chuỗi ${chain.minutes} phút.`
    : 'Đã nghỉ quá lâu nên chuỗi đã đứt. Học tiếp sẽ bắt đầu chuỗi mới.';
  const status =
    mode === 'focus'
      ? inSession && chain.sessions > 1
        ? `🔥 Phiên thứ ${chain.sessions} của chuỗi`
        : `Phiên ${done + 1} · nghỉ dài sau ${untilLong} phiên`
      : `${LABEL[mode]}${restMin ? ` ${restMin} phút` : ''} · ${done} phiên đã xong`;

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
      {companion && (
        <Suspense fallback={null}>
          <PetCompanion pet={companion} studying={running && mode === 'focus'} cheer={cheer} react={reaction} message={companionMsg} rain={fx.rain} />
        </Suspense>
      )}

      <section
        className={`studio-panel absolute ${expanded ? 'bottom-24' : 'bottom-4'} left-4 grid w-[min(330px,calc(100%-2rem))] gap-3 rounded-2xl p-4 pb-[18px] ${hidden ? 'is-hidden' : ''}`}
        aria-label="Bộ đếm Pomodoro"
      >
        {scale > 1 && (
          <p className="-mb-1 rounded-full bg-[color:var(--studio-lantern)]/20 px-3 py-1 text-center text-[11px] font-extrabold text-[color:var(--studio-lantern)]">
            ⚡ Demo thời gian ảo ×{scale}: 1 giây = {scale / 60} phút
          </p>
        )}
        <div className="flex gap-1 rounded-full bg-black/25 p-[3px]" role="group" aria-label="Chế độ">
          {Object.entries(LABEL).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className="studio-mode"
              aria-pressed={mode === key}
              onClick={() => switchMode(key)}
              disabled={Boolean(prompt && prompt !== 'check')} // đang chờ trả lời cuối phiên thì khóa đổi chế độ
            >
              {label}
            </button>
          ))}
        </div>

        <div className="studio-time text-center text-[clamp(64px,18vw,84px)] leading-[0.9]">
          {pad(m)}
          <em>:</em>
          {pad(s)}
        </div>

        {/* Cuối phiên: tự học tiếp / xác nhận còn học / đã tạm dừng chuỗi; giữa phiên: hỏi còn học / đã tự tạm dừng */}
        {prompt && prompt !== 'restEnd' && (
          <div role="alertdialog" aria-live="assertive" className="grid gap-2 rounded-xl border border-[color:var(--studio-lantern)] bg-black/45 p-3 text-center">
            {prompt === 'next' && (
              <>
                <p className="text-sm font-extrabold text-[color:var(--studio-lantern)]">🎉 Xong phiên {chain.sessions}! Phiên kế tiếp bắt đầu sau {promptLeft} giây</p>
                <p className="text-[11px] text-[color:var(--studio-dim)]">
                  Đang chăm chú thì cứ học tiếp{nextBonus.coins ? `: phiên sau được ${bonusText(nextBonus)} chuyên cần` : ''}. Muốn nghỉ thì bấm Nghỉ, nghỉ đúng giờ vẫn giữ chuỗi.
                </p>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/15">
                  <div className="h-full bg-[color:var(--studio-lantern)] transition-all" style={{ width: `${(promptLeft / c.autoNextSeconds) * 100}%` }} />
                </div>
                <div className="flex gap-2">
                  <button type="button" className="studio-btn is-primary flex-1" onClick={beginFocus}>
                    🔥 Học tiếp ngay
                  </button>
                  <button type="button" className="studio-btn flex-1" onClick={() => goRest()}>
                    ☕ Nghỉ {restCalc} phút
                  </button>
                </div>
              </>
            )}
            {(prompt === 'confirm' || prompt === 'hold') && (
              <>
                <p className="text-sm font-extrabold text-[color:var(--studio-lantern)]">
                  {prompt === 'confirm' ? `✋ Đã học liền ${chain.runSessions} phiên! Bạn vẫn đang học chứ?` : '⏸ Đang tạm nghỉ'}
                </p>
                <p className="text-[11px] text-[color:var(--studio-dim)]">
                  {prompt === 'confirm'
                    ? `Bấm "Vẫn đang học" trong ${promptLeft} giây để mở phiên mới${nextBonus.coins ? ` (${bonusText(nextBonus)} chuyên cần)` : ''}, không thì chuyển sang nghỉ.`
                    : holdText}
                </p>
                <div className="flex gap-2">
                  <button type="button" className="studio-btn is-primary flex-1" onClick={beginFocus}>
                    {prompt === 'confirm' ? 'Vẫn đang học' : 'Học tiếp'}
                  </button>
                  <button type="button" className="studio-btn flex-1" onClick={() => goRest()}>
                    ☕ Dừng, nghỉ {restCalc} phút
                  </button>
                </div>
              </>
            )}
            {prompt === 'check' && (
              <>
                <p className="text-sm font-extrabold text-[color:var(--studio-lantern)]">✋ Bạn còn đang học chứ?</p>
                <p className="text-[11px] text-[color:var(--studio-dim)]">
                  Xác nhận trong {Math.floor(promptLeft / 60)}:{pad(promptLeft % 60)} để tiếp tục tính giờ, nếu không phiên sẽ tự tạm dừng.
                </p>
                <button type="button" className="studio-btn is-primary" onClick={confirmStudying}>
                  Tôi vẫn đang học
                </button>
              </>
            )}
            {prompt === 'idle' && (
              <>
                <p className="text-sm font-extrabold text-[color:var(--studio-lantern)]">⏸ Phiên đã tạm dừng</p>
                <p className="text-[11px] text-[color:var(--studio-dim)]">Không thấy bạn phản hồi nên thời gian sau lần hỏi không được tính. Quay lại thì bấm Tiếp tục nhé.</p>
                <button type="button" className="studio-btn is-primary" onClick={toggleRun}>
                  Tiếp tục
                </button>
              </>
            )}
          </div>
        )}

        {mode === 'focus' && tasks.length > 0 && (
          <select
            className="studio-input !py-1.5 text-sm"
            value={taskId}
            onChange={(e) => pickTask(e.target.value)}
            aria-label="Nhiệm vụ của phiên này"
            title="Đổi được bất cứ lúc nào: phiên đang chạy sẽ được tính cho nhiệm vụ mới chọn"
          >
            <option value="">Học tự do (không gắn nhiệm vụ)</option>
            {tasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title} — {t.goalTitle} ({t.done}/{t.estimated} phiên{t.estimated && t.done >= t.estimated ? ' ✓ đủ' : ''})
              </option>
            ))}
          </select>
        )}

        <div className={`flex items-center gap-2 ${prompt && prompt !== 'check' ? 'hidden' : ''}`}>
          <button type="button" className="studio-btn is-primary" onClick={toggleRun}>
            {running ? 'Tạm dừng' : fresh ? 'Bắt đầu' : 'Tiếp tục'}
          </button>
          <button type="button" className="studio-btn" onClick={reset}>
            Đặt lại
          </button>
          <button type="button" className="studio-btn" onClick={skip} title={mode === 'focus' ? 'Kết thúc phiên này và nghỉ' : 'Kết thúc giờ nghỉ'}>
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

        {/* Tiến độ tới mốc thưởng kế tiếp: tính theo phút cộng dồn của cả chuỗi, không theo số phiên */}
        {(inSession || chain.sessions > 0) && (
          <div className="grid gap-1 text-[11px] font-bold text-[color:var(--studio-dim)]">
            <p className="flex justify-between gap-2">
              <span>🔥 Chuỗi {Math.floor(studied)} phút</span>
              <span className="text-[color:var(--studio-lantern)]">còn {toMilestone} phút: {milestoneGift}</span>
            </p>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/15">
              <div className="h-full rounded-full bg-[color:var(--studio-lantern)]" style={{ width: `${((studied % milestone) / milestone) * 100}%` }} />
            </div>
            {!inSession && keepTime && <p>Học tiếp trước {keepTime} để giữ chuỗi.</p>}
          </div>
        )}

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
          <div className="mt-2 flex items-end gap-3">
            <label className="grid w-24 shrink-0 gap-1">
              {LABEL.focus}
              <input
                type="number"
                min={FOCUS_RANGE.min}
                max={FOCUS_RANGE.max}
                className="studio-input !px-2 !py-1.5 tabular-nums"
                value={durs.focus || ''}
                disabled={running || Boolean(sessionId.current)}
                onChange={(e) => changeFocus(e.target.value)}
                onBlur={commitFocus}
              />
            </label>
            <p>
              Tự tính giờ nghỉ: ngắn {durs.short} phút, dài {durs.long} phút sau {durs.sessionsBeforeLong} phiên.
            </p>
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

      {/* Hết phiên thứ 3+: lớp phủ toàn màn hình (hiện cả khi ẩn bảng hay cuộn trang), viền nhấp nháy, đếm ngược lớn */}
      {prompt === 'restEnd' && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4" role="alertdialog" aria-modal="true" aria-label="Hết giờ nghỉ">
          <div className="relative w-full max-w-md rounded-3xl border-4 border-sky-500 bg-ink-900 p-6 text-center text-fg">
            {/* chỉ vầng sáng quanh viền nhấp nháy, nội dung bảng luôn rõ */}
            <span className="pointer-events-none absolute -inset-1 animate-pulse rounded-3xl shadow-[0_0_60px_rgba(28,176,246,0.75)] [animation-duration:1.2s]" aria-hidden="true" />
            <p className="text-6xl leading-none">☕</p>
            <h2 className="mt-3 text-2xl font-black">Hết giờ nghỉ rồi!</h2>
            <p className="mt-1 font-bold text-ink-200">Bạn đã nghỉ {restMin || durs.short} phút. Sẵn sàng học phiên {durs.focus} phút tiếp theo chưa?</p>
            <p className="mt-2 text-sm font-extrabold text-gold-500">
              {keepTime ? `🔥 Học tiếp trước ${keepTime} để giữ chuỗi ${chain.minutes} phút` : 'Đã nghỉ quá giờ, học tiếp sẽ bắt đầu chuỗi mới'}
            </p>
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                autoFocus
                className="btn btn-green text-base"
                onClick={() => {
                  setPrompt(null);
                  beginFocus();
                }}
              >
                ▶ Học tiếp
              </button>
              <button type="button" className="btn btn-ghost text-base" onClick={() => snooze(5)}>
                😴 Nghỉ thêm 5 phút
              </button>
            </div>
            <button type="button" className="mt-3 text-xs font-bold text-ink-400 underline" onClick={() => setPrompt(null)}>
              Để sau
            </button>
          </div>
        </div>
      )}

      {(prompt === 'confirm' || prompt === 'hold') && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4" role="alertdialog" aria-modal="true" aria-label="Xác nhận còn đang học">
          <div
            className={`relative w-full max-w-md rounded-3xl border-4 bg-ink-900 p-6 text-center text-fg shadow-2xl ${prompt === 'confirm' ? 'border-gold-500' : 'border-white/30'}`}
          >
            {prompt === 'confirm' && (
              <span className="pointer-events-none absolute -inset-1 animate-pulse rounded-3xl shadow-[0_0_60px_rgba(255,200,0,0.8)] [animation-duration:0.9s]" aria-hidden="true" />
            )}
            <p className="text-6xl leading-none">{prompt === 'confirm' ? '⏰' : '⏸'}</p>
            <h2 className="mt-3 text-2xl font-black">{prompt === 'confirm' ? 'Hết giờ phiên học!' : 'Đang tạm nghỉ'}</h2>
            <p className="mt-1 font-bold text-ink-200">
              {prompt === 'confirm'
                ? `Bạn đã học liền ${chain.runSessions} phiên. Bạn vẫn đang ngồi học chứ?`
                : holdText}
            </p>
            {prompt === 'confirm' && (
              <>
                <p className={`mt-4 text-6xl font-black tabular-nums ${promptLeft <= 10 ? 'text-berry-500' : 'text-gold-500'}`}>{promptLeft}</p>
                <p className="text-xs font-bold text-ink-400">giây nữa sẽ chuyển sang nghỉ, không mở phiên mới</p>
                <div className="mx-auto mt-2 h-2 max-w-xs overflow-hidden rounded-full bg-white/15">
                  <div className={`h-full transition-all ${promptLeft <= 10 ? 'bg-berry-500' : 'bg-gold-500'}`} style={{ width: `${(promptLeft / c.confirmGraceSeconds) * 100}%` }} />
                </div>
                {nextBonus.coins > 0 && (
                  <p className="mt-3 text-sm font-extrabold text-grass-500">
                    Học tiếp được {bonusText(nextBonus)} chuyên cần 🔥
                  </p>
                )}
              </>
            )}
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              <button type="button" autoFocus className="btn btn-green text-base" onClick={beginFocus}>
                {prompt === 'confirm' ? '✋ Vẫn đang học' : '▶ Học tiếp'}
              </button>
              <button type="button" className="btn btn-ghost text-base" onClick={() => goRest()}>
                ☕ Dừng, nghỉ {restCalc} phút
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Góc dưới bên trái: góc phải là chỗ bé đồng hành đứng (PetCompanion), đặt đó sẽ bị bé che mất */}
      {hidden && (
        <button
          type="button"
          className={`absolute ${expanded ? 'bottom-24' : 'bottom-4'} left-4 z-[2] flex items-center gap-1.5 rounded-full border border-[color:var(--studio-lantern)]/70 bg-black/60 px-4 py-2 text-[13px] font-bold text-[color:var(--studio-lantern)] shadow-lg transition hover:bg-black/75 active:translate-y-0.5`}
          onClick={() => setHidden(false)}
        >
          Hiện bảng
        </button>
      )}
    </div>
  );
}
