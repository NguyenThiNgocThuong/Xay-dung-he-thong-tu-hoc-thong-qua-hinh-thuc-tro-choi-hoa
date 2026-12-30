import { useEffect, useRef, useState } from 'react';
import DatePicker, { dueText, formatDate } from '../components/DatePicker.jsx';
import PomodoroTimer from '../components/PomodoroTimer.jsx';
import { isGoalDone, useGoals } from '../data/useGoals.js';

const INPUT = 'w-full rounded-xl border-2 border-ink-700 bg-ink-900 px-3 py-2 text-sm font-bold outline-none focus:border-sky-500';
const KEEP_DONE = 2; // số mục tiêu đã xong gần nhất còn để ngoài danh sách, cũ hơn thì vào Kho lưu trữ
const MINI = 'rounded-lg border-2 border-ink-700 px-2 py-1 text-xs font-extrabold text-ink-200 transition active:translate-y-0.5';
const GOALS_PER_PAGE = 4; // danh sách dài thì chia trang để Pomodoro và nút thêm luôn trong tầm tay

// Quy chuẩn sắp xếp mục tiêu: mục chưa xong luôn đứng trước mục đã xong (mục đã xong mới hoàn thành nằm trên),
// trong nhóm chưa xong thì xếp theo lựa chọn của người dùng (mặc định: hạn gần nhất trước, chưa đặt hạn xếp sau,
// cùng hạn thì mục mới tạo trước).
const dueKey = (g) => (g.deadline ? String(g.deadline).slice(0, 10) : '9999-12-31');
const progressOf = (g) => (g.tasks.length ? g.tasks.filter((t) => t.status === 'done').length / g.tasks.length : 0);
const GOAL_SORTS = [
  { key: 'deadline', label: 'Hạn gần nhất', cmp: (a, b) => dueKey(a).localeCompare(dueKey(b)) || b.id - a.id },
  { key: 'newest', label: 'Mới tạo', cmp: (a, b) => b.id - a.id },
  { key: 'oldest', label: 'Tạo sớm nhất', cmp: (a, b) => a.id - b.id },
  { key: 'progress', label: 'Gần xong nhất', cmp: (a, b) => progressOf(b) - progressOf(a) || dueKey(a).localeCompare(dueKey(b)) },
  { key: 'name', label: 'Tên A → Z', cmp: (a, b) => a.title.localeCompare(b.title, 'vi') },
];
const byRecentDone = (a, b) => new Date(b.completedAt || 0) - new Date(a.completedAt || 0) || b.id - a.id;
function sortGoals(list, sortKey) {
  const cmp = (GOAL_SORTS.find((s) => s.key === sortKey) ?? GOAL_SORTS[0]).cmp;
  return [...list].sort((a, b) => isGoalDone(a) - isGoalDone(b) || (isGoalDone(a) ? byRecentDone(a, b) : cmp(a, b)));
}
// Nhiệm vụ trong thẻ: chưa xong lên trước, xong xuống cuối; trong mỗi nhóm giữ thứ tự tạo
const sortTasks = (tasks) => [...tasks].sort((a, b) => (a.status === 'done') - (b.status === 'done') || a.id - b.id);

// Thanh phân trang Trước / Sau
function Pager({ page, pages, total, onChange }) {
  if (pages <= 1) return <p className="text-xs font-bold text-ink-400">{total} mục tiêu</p>;
  return (
    <div className="flex items-center justify-between text-xs font-bold text-ink-400">
      <span>{total} mục tiêu</span>
      <span className="flex items-center gap-2">
        <button type="button" className={`${MINI} disabled:opacity-40`} disabled={page <= 1} onClick={() => onChange(page - 1)}>
          ← Trước
        </button>
        Trang {page}/{pages}
        <button type="button" className={`${MINI} disabled:opacity-40`} disabled={page >= pages} onClick={() => onChange(page + 1)}>
          Sau →
        </button>
      </span>
    </div>
  );
}
const pageOf = (list, page) => {
  const pages = Math.max(1, Math.ceil(list.length / GOALS_PER_PAGE));
  const current = Math.min(Math.max(1, page), pages);
  return { pages, current, items: list.slice((current - 1) * GOALS_PER_PAGE, current * GOALS_PER_PAGE) };
};

// Thông báo XP/xu vừa nhận, kể cả khi lên cấp; tự ẩn sau vài giây (lên cấp thì giữ lâu hơn), có thanh thời gian
const REWARD_MS = 5000;
const LEVEL_UP_MS = 9000;
function RewardBanner({ reward, onClose }) {
  const ms = reward?.levelUps?.length ? LEVEL_UP_MS : REWARD_MS;
  useEffect(() => {
    if (!reward) return undefined;
    const id = setTimeout(onClose, ms);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reward]);
  if (!reward) return null;
  return (
    <div role="status" className="card relative flex items-center justify-between gap-3 overflow-hidden border-gold-500 p-4 text-sm font-extrabold">
      {/* thanh thời gian còn lại trước khi tự ẩn */}
      <span key={JSON.stringify(reward)} className="absolute bottom-0 left-0 h-1 w-full origin-left bg-gold-500/70" style={{ animation: `reward-timer ${ms}ms linear forwards` }} aria-hidden="true" />
      <span>
        🎉 Nhận được
        {reward.xp > 0 && <span className="text-sky-500"> +{reward.xp} XP</span>}
        {reward.coins > 0 && <span className="text-gold-500"> +{reward.coins} xu</span>}
        {reward.water > 0 && <span className="text-sky-500"> +{reward.water}💧</span>}
        {reward.levelUps?.map((l) => (
          <span key={l.id} className="text-grass-500"> · Lên {l.name}!</span>
        ))}
      </span>
      <button type="button" className={MINI} onClick={onClose} aria-label="Đóng thông báo">
        ✕
      </button>
    </div>
  );
}

// Lời nhắc từ server (vd đánh dấu xong nhưng không có thưởng): nổi cố định phía trên thanh tab dưới nên cuộn tới đâu
// cũng thấy, tự ẩn sau INFO_SECONDS giây
const INFO_SECONDS = 5;
function InfoToast({ info, onClose }) {
  const closeRef = useRef(onClose); // onClose đổi mỗi lần render; bộ đếm chỉ chạy lại khi có lời nhắc mới
  closeRef.current = onClose;
  useEffect(() => {
    if (!info) return undefined;
    const timer = setTimeout(() => closeRef.current(), INFO_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [info]);
  if (!info) return null;
  return (
    <div
      role="status"
      className="card fixed bottom-24 left-1/2 z-[70] flex w-[calc(100%-2.5rem)] max-w-xl -translate-x-1/2 items-center justify-between gap-3 border-sky-500 p-4 text-sm font-bold shadow-2xl"
    >
      <span>💡 {info}</span>
      <button type="button" className={MINI} onClick={onClose} aria-label="Đóng lời nhắc">
        ✕
      </button>
    </div>
  );
}

// select: đang ở chế độ chọn nhiều ({ checked, onToggle }): thẻ thu gọn còn tiêu đề, bấm cả thẻ để chọn/bỏ chọn
function GoalCard({ goal, actions, select = null, autoOpen = false }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ title: goal.title, deadline: goal.deadline || '' });
  const [task, setTask] = useState({ title: '', pomodoros: 2 });
  // Ô thêm nhiệm vụ thu gọn thành một nút để thẻ ngắn; mục tiêu vừa tạo thì mở sẵn để thêm nhiệm vụ ngay
  const [adding, setAdding] = useState(autoOpen);
  const closeAdd = () => {
    setTask({ title: '', pomodoros: 2 });
    setAdding(false);
  };
  const done = goal.tasks.filter((t) => t.status === 'done').length;
  const goalDone = isGoalDone(goal);
  const percent = goalDone ? 100 : goal.tasks.length ? Math.round((done / goal.tasks.length) * 100) : 0;
  const [warn, setWarn] = useState(''); // nhắc ngay trong thẻ khi bấm Xong mục tiêu lúc còn nhiệm vụ chưa xong

  // Tự bấm xong mục tiêu: phải xong hết nhiệm vụ trước (server cũng kiểm tra lại)
  const toggleGoalDone = () => {
    const left = goal.tasks.length - done;
    if (!goalDone && left > 0) {
      setWarn(`Bạn phải hoàn thành ${left} nhiệm vụ còn lại trước khi đánh dấu xong mục tiêu.`);
      return;
    }
    setWarn('');
    actions.editGoal(goal.id, { status: goalDone ? 'active' : 'completed' });
  };

  const saveEdit = async () => {
    if (!draft.title.trim()) return;
    const res = await actions.editGoal(goal.id, { title: draft.title.trim(), deadline: draft.deadline || null });
    if (res) setEditing(false);
  };
  const addTask = async (e) => {
    e.preventDefault();
    if (!task.title.trim()) return;
    const res = await actions.addTask(goal.id, { title: task.title.trim(), estimatedPomodoros: Number(task.pomodoros) || 1 });
    if (res) setTask({ title: '', pomodoros: 2 }); // giữ ô mở để thêm liền nhiều nhiệm vụ
  };

  if (select) {
    return (
      <button
        type="button"
        onClick={select.onToggle}
        aria-pressed={select.checked}
        className={`card flex w-full items-center gap-3 p-4 text-left transition ${select.checked ? '!border-berry-500 bg-berry-500/10' : ''}`}
      >
        <span
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 text-sm font-black ${
            select.checked ? 'border-berry-500 bg-berry-500 text-white' : 'border-ink-400'
          }`}
        >
          {select.checked && '✓'}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-extrabold">{goal.title}</span>
          <span className="block text-xs font-bold text-ink-400">
            Hạn: {goal.deadline ? `${formatDate(goal.deadline)} · ${dueText(goal.deadline)}` : 'chưa đặt'} · {goal.tasks.length} nhiệm vụ
          </span>
        </span>
        <span className="shrink-0 text-sm font-extrabold text-grass-500">{percent}%</span>
      </button>
    );
  }

  return (
    <div className="card p-5">
      {editing ? (
        <div className="space-y-2">
          <input
            className={INPUT}
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            maxLength={200}
            aria-label="Tên mục tiêu"
          />
          <DatePicker value={draft.deadline} onChange={(deadline) => setDraft({ ...draft, deadline })} placeholder="Chưa đặt hạn" ariaLabel="Hạn" />
          <div className="flex gap-2">
            <button type="button" onClick={saveEdit} className="btn btn-green">
              Lưu
            </button>
            <button type="button" onClick={() => setEditing(false)} className="btn btn-ghost">
              Hủy
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-extrabold">{goal.title}</p>
            <p className="text-xs font-bold text-ink-400">
              Hạn: {goal.deadline ? `${formatDate(goal.deadline)} · ${dueText(goal.deadline)}` : 'chưa đặt'}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="text-sm font-extrabold text-grass-500">{percent}%</span>
            <button
              type="button"
              className={`${MINI} ${goalDone ? 'text-grass-500' : ''}`}
              aria-pressed={goalDone}
              onClick={toggleGoalDone}
              title="Xong hết nhiệm vụ mới đánh dấu xong mục tiêu được; nhiệm vụ đủ số phiên Pomodoro sẽ tự xong"
            >
              {goalDone ? '✓ Xong' : 'Xong?'}
            </button>
            <button
              type="button"
              className={MINI}
              onClick={() => {
                setDraft({ title: goal.title, deadline: goal.deadline || '' });
                setEditing(true);
              }}
            >
              Sửa
            </button>
            <button
              type="button"
              className={`${MINI} text-berry-500`}
              onClick={() => window.confirm(`Xóa mục tiêu "${goal.title}"?`) && actions.removeGoal(goal.id)}
            >
              Xóa
            </button>
          </div>
        </div>
      )}
      {warn && (
        <p role="alert" className="mt-3 flex items-center justify-between gap-3 rounded-xl border-2 border-flame-500 px-3 py-2 text-sm font-bold text-flame-500">
          <span>⚠️ {warn}</span>
          <button type="button" className={MINI} onClick={() => setWarn('')} aria-label="Đóng lời nhắc">
            ✕
          </button>
        </p>
      )}
      <div className="mt-3 h-3 overflow-hidden rounded-full bg-ink-700">
        <div className="h-full rounded-full bg-grass-500" style={{ width: `${percent}%` }} />
      </div>
      <ul className="mt-4 space-y-2.5 text-sm">
        {sortTasks(goal.tasks).map((t) => {
          const taskDone = t.status === 'done';
          return (
            <li key={t.id} className="flex items-center justify-between gap-3 rounded-xl border-2 border-ink-700 px-3 py-2.5">
              <button
                type="button"
                onClick={() => actions.editTask(t.id, { status: taskDone ? 'todo' : 'done' })}
                className={`min-w-0 flex-1 text-left font-bold ${taskDone ? 'text-ink-400 line-through' : ''}`}
                aria-pressed={taskDone}
                title={t.donePomodoros > 0 ? 'Bấm để đánh dấu xong hoặc chưa xong' : 'Chưa học phiên nào: đánh dấu xong sẽ không có thưởng. Chọn nhiệm vụ này ở đồng hồ Pomodoro để học'}
              >
                <span className={taskDone ? 'text-gold-500' : 'text-ink-400'}>{taskDone ? '✓ ' : '○ '}</span>
                {t.title}
              </button>
              <span className="shrink-0 text-xs font-bold text-sky-500">
                {t.donePomodoros}/{t.estimatedPomodoros} phiên
              </span>
              <button
                type="button"
                aria-label={`Xóa nhiệm vụ ${t.title}`}
                className="shrink-0 text-ink-400"
                onClick={() => actions.removeTask(t.id)}
              >
                ✕
              </button>
            </li>
          );
        })}
      </ul>
      {goal.tasks.length === 0 && !adding && (
        <p className="mt-3 text-sm font-semibold text-ink-400">Chưa có nhiệm vụ. Chia mục tiêu thành vài nhiệm vụ nhỏ để học theo phiên.</p>
      )}
      {!adding ? (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="mt-3 w-full rounded-xl border-2 border-dashed border-ink-700 px-3 py-2 text-left text-sm font-extrabold text-sky-500 transition hover:border-sky-500"
        >
          + Thêm nhiệm vụ
        </button>
      ) : (
      <form onSubmit={addTask} className="mt-4 space-y-2 border-t-2 border-ink-700 pt-4">
        <input
          className={INPUT}
          placeholder="Tên nhiệm vụ mới…"
          value={task.title}
          maxLength={200}
          autoFocus
          onChange={(e) => setTask({ ...task, title: e.target.value })}
          onKeyDown={(e) => e.key === 'Escape' && closeAdd()}
        />
        <div className="flex items-center gap-3">
          <label className="flex flex-1 items-center gap-2 text-xs font-extrabold uppercase text-ink-400">
            Số phiên
            <input
              type="number"
              min="1"
              max="12"
              className="w-20 rounded-xl border-2 border-ink-700 bg-ink-900 px-3 py-2 text-sm font-bold normal-case text-fg outline-none focus:border-sky-500"
              value={task.pomodoros}
              onChange={(e) => setTask({ ...task, pomodoros: e.target.value })}
            />
          </label>
          {/* Đóng ô thêm (hoặc nhấn Esc) */}
          <button type="button" className="btn btn-ghost" onClick={closeAdd}>
            Đóng
          </button>
          <button type="submit" className="btn btn-blue" disabled={!task.title.trim()}>
            Thêm
          </button>
        </div>
      </form>
      )}
    </div>
  );
}

function AddGoalForm({ onAdd, onClose }) {
  const [form, setForm] = useState({ title: '', deadline: '' });
  const reset = () => {
    setForm({ title: '', deadline: '' });
    onClose();
  };
  const submit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    const res = await onAdd({ title: form.title.trim(), deadline: form.deadline || null });
    if (res) reset();
  };

  return (
    <form onSubmit={submit} className="card space-y-5 p-5">
      <div>
        <h3 className="text-lg font-black">Mục tiêu mới</h3>
        <p className="text-sm font-semibold text-ink-400">Tự đặt mục tiêu; tạo xong, ô thêm nhiệm vụ của mục tiêu sẽ mở sẵn.</p>
      </div>

      <label className="block">
        <span className="mb-1 block text-xs font-extrabold uppercase tracking-wide text-ink-400">Tên mục tiêu</span>
        <input
          className={INPUT}
          placeholder="Ví dụ: Học xong Python cơ bản"
          value={form.title}
          maxLength={200}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          autoFocus
        />
      </label>

      <div>
        <span className="mb-1 block text-xs font-extrabold uppercase tracking-wide text-ink-400">Hạn hoàn thành (không bắt buộc)</span>
        <DatePicker
          value={form.deadline}
          onChange={(deadline) => setForm({ ...form, deadline })}
          placeholder="Chọn ngày hạn"
          ariaLabel="Hạn hoàn thành"
        />
      </div>

      <div className="flex gap-2">
        <button type="submit" className="btn btn-green flex-1">
          Tạo mục tiêu
        </button>
        <button type="button" onClick={reset} className="btn btn-ghost">
          Hủy
        </button>
      </div>
    </form>
  );
}

export default function StudyPage() {
  const { goals, loading, error, reward, info, clearInfo, notifyInfo, clearReward, notifyReward, reload, addGoal, ...actions } = useGoals();
  const [expanded, setExpanded] = useState(false); // true: ẩn danh sách, cảnh nền toàn màn hình
  const [selecting, setSelecting] = useState(false); // chế độ chọn nhiều mục tiêu để xóa một lần
  const [picked, setPicked] = useState(() => new Set());
  const [showArchive, setShowArchive] = useState(false);
  const [adding, setAdding] = useState(false); // đang mở form mục tiêu mới (ở đầu danh sách)
  const [sortKey, setSortKey] = useState(() => localStorage.getItem('goal-sort') || GOAL_SORTS[0].key);
  const [page, setPage] = useState(1);
  const [archivePage, setArchivePage] = useState(1);
  const [focusId, setFocusId] = useState(null); // mục tiêu vừa tạo: chuyển tới trang của nó và mở sẵn ô thêm nhiệm vụ
  const listTop = useRef(null);
  const changeSort = (key) => {
    setSortKey(key);
    setPage(1);
    localStorage.setItem('goal-sort', key);
  };
  const goPage = (n) => {
    setPage(n);
    listTop.current?.scrollTo({ top: 0, behavior: 'smooth' }); // về đầu khung danh sách
  };
  const createGoal = async (data) => {
    const goal = await addGoal(data);
    if (goal) setFocusId(goal.id);
    return goal;
  };
  const togglePick = (id) =>
    setPicked((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const stopSelecting = () => {
    setSelecting(false);
    setPicked(new Set());
  };
  const pickWhere = (test) => setPicked(new Set(goals.filter(test).map((g) => g.id)));
  // Mục tiêu trùng tên (giữ lại mục tạo sớm nhất, chọn các bản sao còn lại)
  const duplicateIds = goals
    .slice()
    .sort((a, b) => a.id - b.id)
    .filter((g, i, arr) => arr.findIndex((o) => o.title.trim().toLowerCase() === g.title.trim().toLowerCase()) !== i)
    .map((g) => g.id);
  const deletePicked = async () => {
    const ids = [...picked];
    if (!ids.length || !window.confirm(`Xóa ${ids.length} mục tiêu đã chọn cùng toàn bộ nhiệm vụ của chúng? Không hoàn tác được.`)) return;
    const res = await actions.removeGoals(ids);
    if (res) stopSelecting();
  };

  // Lưu trữ: chỉ giữ ngoài màn hình mục tiêu đang làm và KEEP_DONE mục vừa hoàn thành gần nhất, mục đã xong cũ hơn
  // gom vào "Kho lưu trữ" (chỉ ẩn ở giao diện, dữ liệu không đổi). Đang chọn nhiều để xóa thì hiện hết.
  const doneByRecent = goals.filter(isGoalDone).sort(byRecentDone);
  const archivedIds = new Set(doneByRecent.slice(KEEP_DONE).map((g) => g.id));
  const sortedGoals = sortGoals(goals, sortKey);
  const shownGoals = selecting ? sortedGoals : sortedGoals.filter((g) => !archivedIds.has(g.id));
  const archivedGoals = doneByRecent.slice(KEEP_DONE);
  // Chế độ chọn nhiều để xóa là các dòng gọn nên hiện hết, không chia trang
  const paged = pageOf(shownGoals, page);
  const archivePaged = pageOf(archivedGoals, archivePage);
  const visibleGoals = selecting ? shownGoals : paged.items;

  // Vừa tạo mục tiêu: nhảy tới trang có mục đó
  useEffect(() => {
    if (focusId == null) return;
    const at = shownGoals.findIndex((g) => g.id === focusId);
    if (at >= 0) setPage(Math.floor(at / GOALS_PER_PAGE) + 1);
  }, [focusId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Nhiệm vụ chưa xong của các mục tiêu đang làm: chọn để gắn vào phiên Pomodoro
  const openTasks = goals
    .filter((g) => g.status === 'active')
    .flatMap((g) =>
      g.tasks
        .filter((t) => t.status === 'todo')
        .map((t) => ({ id: t.id, title: t.title, goalTitle: g.title, done: t.donePomodoros, estimated: t.estimatedPomodoros })),
    );

  return (
    <div className="space-y-8 lg:grid lg:grid-cols-5 lg:items-start lg:gap-8 lg:space-y-0">
      <section className="space-y-6 lg:sticky lg:top-16 lg:col-span-2">
        <div className={expanded ? 'hidden' : ''}>
          <h1 className="text-3xl font-black">Mục tiêu</h1>
        </div>
        <PomodoroTimer
          expanded={expanded}
          onToggleExpand={() => setExpanded((v) => !v)}
          tasks={openTasks}
          onSessionFinished={(res) => {
            reload(); // số phiên đã học của nhiệm vụ vừa đổi
            notifyReward(res.reward);
            const auto = res.autoCompleted;
            if (auto) {
              notifyInfo(
                `Nhiệm vụ "${auto.task.title}" đã đủ phiên, hệ thống tự đánh dấu xong.` +
                  (auto.goal ? ` 🎯 Mục tiêu "${auto.goal.title}" cũng đã hoàn thành!` : ''),
              );
            }
          }}
        />
      </section>
      {/* Nằm ngoài cột danh sách để vẫn hiện khi đồng hồ mở toàn màn hình (cột danh sách bị ẩn) */}
      <InfoToast info={info} onClose={clearInfo} />

      <div className={`space-y-4 lg:col-span-3 ${expanded ? 'hidden' : ''}`}>
        <RewardBanner reward={reward} onClose={clearReward} />
        {error && (
          <p role="alert" className="rounded-xl border-2 border-berry-500 px-3 py-2 text-sm font-bold text-berry-500">
            {error}
          </p>
        )}
        {/* Khung riêng của danh sách mục tiêu: thanh công cụ ở đầu, phân trang ở đáy luôn thấy, danh sách cuộn bên trong
            khung nên trang không bị kéo dài */}
        <section
          aria-label="Danh sách mục tiêu"
          className="flex max-h-[80vh] flex-col overflow-hidden rounded-3xl border-2 border-ink-700 bg-ink-700/20 lg:h-[calc(100vh-10rem)] lg:max-h-none"
        >
        <header className="space-y-3 border-b-2 border-ink-700 px-4 pb-3 pt-4">
          <h2 className="flex items-baseline gap-2 text-lg font-black">
            Mục tiêu của bạn
            <span className="text-xs font-extrabold text-ink-400">
              {goals.filter((g) => !isGoalDone(g)).length} đang làm · {goals.filter(isGoalDone).length} đã xong
            </span>
          </h2>
        {!selecting && (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setAdding((v) => !v)} aria-expanded={adding} className="btn btn-green !px-4 !py-2 !text-sm">
              {adding ? 'Đóng' : '+ Mục tiêu mới'}
            </button>
            {goals.length > 1 && (
              <label className="flex items-center gap-1.5 text-xs font-extrabold text-ink-400">
                Sắp xếp
                <select
                  value={sortKey}
                  onChange={(e) => changeSort(e.target.value)}
                  className="rounded-lg border-2 border-ink-700 bg-ink-900 px-2 py-1 text-xs font-extrabold text-ink-200 outline-none focus:border-sky-500"
                  title="Mục tiêu chưa xong luôn đứng trước mục đã xong"
                >
                  {GOAL_SORTS.map((o) => (
                    <option key={o.key} value={o.key}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {goals.length > 0 && (
              <span className="ml-auto flex flex-wrap gap-2">
                <button
              type="button"
              onClick={() => setShowArchive((v) => !v)}
              aria-expanded={showArchive}
              className={`${MINI} ${showArchive ? '!border-sky-500 text-sky-500' : ''}`}
            >
               Kho lưu trữ ({archivedGoals.length}) {showArchive ? '▲' : '▼'}
            </button>
            {goals.length > 1 && (
              <button type="button" onClick={() => setSelecting(true)} className={MINI}>
                ☑ Chọn nhiều để xóa
              </button>
            )}
              </span>
            )}
          </div>
        )}
        </header>
        <div ref={listTop} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {loading && <p className="text-sm font-bold text-ink-400">Đang tải mục tiêu…</p>}
        {!loading && goals.length === 0 && !error && (
          <p className="text-sm font-bold text-ink-400">Chưa có mục tiêu nào. Bấm "+ Mục tiêu mới" để bắt đầu.</p>
        )}
        {adding && !selecting && <AddGoalForm onAdd={createGoal} onClose={() => setAdding(false)} />}
        {showArchive && !selecting && (
          <div className="space-y-4 rounded-2xl border-2 border-dashed border-ink-700 p-3">
            <div className="flex items-center justify-between gap-3 px-1">
              <p className="text-sm font-extrabold text-ink-200">
                 Kho lưu trữ · {archivedGoals.length} mục tiêu đã hoàn thành
              </p>
              <button type="button" className={MINI} onClick={() => setShowArchive(false)} aria-label="Đóng kho lưu trữ">
                ✕
              </button>
            </div>
            {archivedGoals.length === 0 ? (
              <p className="px-1 pb-1 text-sm font-semibold text-ink-400">
                Chưa có mục tiêu nào được lưu trữ. Khi bạn hoàn thành hơn {KEEP_DONE} mục tiêu, các mục đã xong cũ hơn sẽ
                tự chuyển vào đây để danh sách gọn gàng.
              </p>
            ) : (
              <>
                {archivePaged.items.map((g) => <GoalCard key={g.id} goal={g} actions={actions} />)}
                <Pager page={archivePaged.current} pages={archivePaged.pages} total={archivedGoals.length} onChange={setArchivePage} />
              </>
            )}
          </div>
        )}
        {selecting && (
          <div className="card sticky top-0 z-10 flex flex-wrap items-center gap-2 p-3">
            <span className="mr-auto text-sm font-extrabold">
              Đã chọn <span className="text-berry-500">{picked.size}</span>/{goals.length}
            </span>
            <button type="button" className={MINI} onClick={() => pickWhere(() => true)}>
              Chọn tất cả
            </button>
            {duplicateIds.length > 0 && (
              <button type="button" className={MINI} onClick={() => setPicked(new Set(duplicateIds))} title="Chọn các mục tiêu trùng tên, giữ lại mục tạo đầu tiên">
                Chọn mục trùng ({duplicateIds.length})
              </button>
            )}
            {goals.some(isGoalDone) && (
              <button type="button" className={MINI} onClick={() => pickWhere(isGoalDone)}>
                Chọn mục đã xong
              </button>
            )}
            <button type="button" className={MINI} onClick={() => setPicked(new Set())} disabled={picked.size === 0}>
              Bỏ chọn
            </button>
            <button type="button" className="btn btn-ghost !px-3 !py-1.5 !text-xs" onClick={stopSelecting}>
              Hủy
            </button>
            <button
              type="button"
              disabled={picked.size === 0}
              onClick={deletePicked}
              className="btn !bg-berry-500 !px-3 !py-1.5 !text-xs text-white disabled:opacity-40"
            >
              🗑 Xóa {picked.size > 0 ? picked.size : ''}
            </button>
          </div>
        )}
        {visibleGoals.map((g) => (
          <GoalCard
            key={g.id}
            goal={g}
            actions={actions}
            autoOpen={g.id === focusId}
            select={selecting ? { checked: picked.has(g.id), onToggle: () => togglePick(g.id) } : null}
          />
        ))}
        </div>
        {!selecting && goals.length > 0 && (
          <footer className="border-t-2 border-ink-700 px-4 py-3">
            <Pager page={paged.current} pages={paged.pages} total={shownGoals.length} onChange={goPage} />
          </footer>
        )}
        </section>
      </div>
    </div>
  );
}
