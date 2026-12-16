import { useState } from 'react';
import PomodoroTimer from '../components/PomodoroTimer.jsx';
import { isGoalDone, useGoals } from '../data/useGoals.js';

const INPUT = 'w-full rounded-xl border-2 border-ink-700 bg-ink-900 px-3 py-2 text-sm font-bold outline-none focus:border-sky-500';
const MINI = 'rounded-lg border-2 border-ink-700 px-2 py-1 text-xs font-extrabold text-ink-200 transition active:translate-y-0.5';

// Thông báo XP/xu vừa nhận, kể cả khi lên cấp
function RewardBanner({ reward, onClose }) {
  if (!reward) return null;
  return (
    <div role="status" className="card flex items-center justify-between gap-3 border-gold-500 p-4 text-sm font-extrabold">
      <span>
        🎉 Nhận được
        {reward.xp > 0 && <span className="text-sky-500"> +{reward.xp} XP</span>}
        {reward.coins > 0 && <span className="text-gold-500"> +{reward.coins} xu</span>}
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

function GoalCard({ goal, actions }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ title: goal.title, deadline: goal.deadline || '' });
  const [task, setTask] = useState({ title: '', pomodoros: 2 });
  const done = goal.tasks.filter((t) => t.status === 'done').length;
  const goalDone = isGoalDone(goal);
  const percent = goalDone ? 100 : goal.tasks.length ? Math.round((done / goal.tasks.length) * 100) : 0;

  const saveEdit = async () => {
    if (!draft.title.trim()) return;
    const res = await actions.editGoal(goal.id, { title: draft.title.trim(), deadline: draft.deadline || null });
    if (res) setEditing(false);
  };
  const addTask = async (e) => {
    e.preventDefault();
    if (!task.title.trim()) return;
    const res = await actions.addTask(goal.id, { title: task.title.trim(), estimatedPomodoros: Number(task.pomodoros) || 1 });
    if (res) setTask({ title: '', pomodoros: 2 });
  };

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
          <input
            type="date"
            className={INPUT}
            value={draft.deadline}
            onChange={(e) => setDraft({ ...draft, deadline: e.target.value })}
            aria-label="Hạn"
          />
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
            <p className="text-xs font-bold text-ink-400">Hạn: {goal.deadline || 'chưa đặt'}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="text-sm font-extrabold text-grass-500">{percent}%</span>
            <button
              type="button"
              className={`${MINI} ${goalDone ? 'text-grass-500' : ''}`}
              aria-pressed={goalDone}
              onClick={() => actions.editGoal(goal.id, { status: goalDone ? 'active' : 'completed' })}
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
      <div className="mt-3 h-3 overflow-hidden rounded-full bg-ink-700">
        <div className="h-full rounded-full bg-grass-500" style={{ width: `${percent}%` }} />
      </div>
      <ul className="mt-4 space-y-2.5 text-sm">
        {goal.tasks.map((t) => {
          const taskDone = t.status === 'done';
          return (
            <li key={t.id} className="flex items-center justify-between gap-3 rounded-xl border-2 border-ink-700 px-3 py-2.5">
              <button
                type="button"
                onClick={() => actions.editTask(t.id, { status: taskDone ? 'todo' : 'done' })}
                className={`min-w-0 flex-1 text-left font-bold ${taskDone ? 'text-ink-400 line-through' : ''}`}
                aria-pressed={taskDone}
                title="Bấm để đánh dấu xong hoặc chưa xong"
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
      <form onSubmit={addTask} className="mt-4 space-y-2 border-t-2 border-ink-700 pt-4">
        <input
          className={INPUT}
          placeholder="Thêm nhiệm vụ mới…"
          value={task.title}
          maxLength={200}
          onChange={(e) => setTask({ ...task, title: e.target.value })}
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
          <button type="submit" className="btn btn-blue">
            Thêm
          </button>
        </div>
      </form>
    </div>
  );
}

function AddGoalForm({ onAdd }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: '', deadline: '' });
  const reset = () => {
    setForm({ title: '', deadline: '' });
    setOpen(false);
  };
  const submit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    const res = await onAdd({ title: form.title.trim(), deadline: form.deadline || null });
    if (res) reset();
  };

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn btn-ghost w-full">
        + Thêm mục tiêu mới
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="card space-y-5 p-5">
      <div>
        <h3 className="text-lg font-black">Mục tiêu mới</h3>
        <p className="text-sm font-semibold text-ink-400">Tự đặt mục tiêu, rồi thêm nhiệm vụ nhỏ.</p>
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

      <label className="block">
        <span className="mb-1 block text-xs font-extrabold uppercase tracking-wide text-ink-400">Hạn hoàn thành (không bắt buộc)</span>
        <input type="date" className={INPUT} value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
      </label>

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
  const { goals, loading, error, reward, clearReward, notifyReward, reload, addGoal, ...actions } = useGoals();
  const [expanded, setExpanded] = useState(false); // true: ẩn danh sách, cảnh nền toàn màn hình

  // Nhiệm vụ chưa xong của các mục tiêu đang làm: chọn để gắn vào phiên Pomodoro
  const openTasks = goals
    .filter((g) => g.status === 'active')
    .flatMap((g) => g.tasks.filter((t) => t.status === 'todo').map((t) => ({ id: t.id, title: t.title, goalTitle: g.title })));

  return (
    <div className="space-y-8 lg:grid lg:grid-cols-5 lg:items-start lg:gap-8 lg:space-y-0">
      <section className="space-y-6 lg:sticky lg:top-16 lg:col-span-2">
        <div className={expanded ? 'hidden' : ''}>
          <h1 className="text-3xl font-black">Mục tiêu</h1>
          <p className="mt-2 font-semibold text-ink-200">
            Đặt mục tiêu của riêng bạn, bật Pomodoro và tập trung. Mỗi phiên hoàn thành sẽ cho XP và xu.
          </p>
        </div>
        <PomodoroTimer
          expanded={expanded}
          onToggleExpand={() => setExpanded((v) => !v)}
          tasks={openTasks}
          onSessionFinished={(res) => {
            reload(); // số phiên đã học của nhiệm vụ vừa đổi
            notifyReward(res.reward);
          }}
        />
      </section>

      <div className={`space-y-4 lg:col-span-3 ${expanded ? 'hidden' : ''}`}>
        <RewardBanner reward={reward} onClose={clearReward} />
        {error && (
          <p role="alert" className="rounded-xl border-2 border-berry-500 px-3 py-2 text-sm font-bold text-berry-500">
            {error}
          </p>
        )}
        {loading && <p className="text-sm font-bold text-ink-400">Đang tải mục tiêu…</p>}
        {!loading && goals.length === 0 && !error && (
          <p className="text-sm font-bold text-ink-400">Chưa có mục tiêu nào. Hãy thêm một mục tiêu.</p>
        )}
        {goals.map((g) => (
          <GoalCard key={g.id} goal={g} actions={actions} />
        ))}
        <AddGoalForm onAdd={addGoal} />
      </div>
    </div>
  );
}
