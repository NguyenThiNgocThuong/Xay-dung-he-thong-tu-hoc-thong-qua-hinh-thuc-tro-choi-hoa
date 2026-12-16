import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Field, FormError, FormNotice } from '../components/AuthShell.jsx';
import { changePassword, resendVerification } from '../api/auth.api.js';
import { errorMessage } from '../api/http.js';
import { getRewards } from '../api/users.api.js';
import { useAuth } from '../context/AuthContext.jsx';

const REWARD_LABEL = {
  session: 'Phiên học',
  task: 'Nhiệm vụ',
  goal: 'Mục tiêu',
  streak: 'Chuỗi ngày',
  level_up: 'Lên cấp',
  pet_milestone: 'Mốc thú cưng',
  harvest: 'Thu hoạch',
  ad: 'Xem quảng cáo',
  event: 'Quà sự kiện',
};

// Biểu mẫu nhỏ có trạng thái lưu/lỗi riêng
function useSubmit(action) {
  const [state, setState] = useState({ busy: false, error: '', notice: '' });
  const run = async (e) => {
    e.preventDefault();
    setState({ busy: true, error: '', notice: '' });
    try {
      const notice = await action();
      setState({ busy: false, error: '', notice: notice || 'Đã lưu' });
    } catch (err) {
      setState({ busy: false, error: errorMessage(err), notice: '' });
    }
  };
  return [state, run];
}

function ProfileForm() {
  const { user, updateProfile } = useAuth();
  const [form, setForm] = useState({ displayName: user.displayName, dailyGoalMinutes: user.dailyGoalMinutes });
  const [state, submit] = useSubmit(() =>
    updateProfile({ displayName: form.displayName.trim(), dailyGoalMinutes: Number(form.dailyGoalMinutes) }),
  );
  const [verifyMsg, setVerifyMsg] = useState(null);

  const resend = async () => {
    try {
      setVerifyMsg(await resendVerification());
    } catch (err) {
      setVerifyMsg({ message: errorMessage(err) });
    }
  };

  return (
    <form onSubmit={submit} className="card space-y-4 p-5">
      <h2 className="text-lg font-black">Hồ sơ</h2>
      <Field label="Email" value={user.email} disabled readOnly />
      {!user.emailVerified && (
        <div className="space-y-1 text-sm font-bold text-gold-500">
          <p>Email chưa được xác minh.</p>
          <button type="button" onClick={resend} className="text-sky-500">
            Gửi lại liên kết xác minh
          </button>
          {verifyMsg && <p className="text-ink-200">{verifyMsg.message}</p>}
          {/* Server chưa cấu hình gửi email (SMTP) thì trả token để vẫn thử được luồng xác minh */}
          {verifyMsg?.verificationToken && (
            <Link to={`/verify-email?token=${verifyMsg.verificationToken}`} className="block text-sky-500">
              (Chưa cấu hình email) Mở liên kết xác minh →
            </Link>
          )}
        </div>
      )}
      <Field label="Tên hiển thị" value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} minLength={2} maxLength={100} required />
      {user.role !== 'admin' && <Field label="Mục tiêu phút học mỗi ngày" type="number" min="5" max="720" value={form.dailyGoalMinutes} onChange={(e) => setForm({ ...form, dailyGoalMinutes: e.target.value })} required />}
      <FormError>{state.error}</FormError>
      <FormNotice>{state.notice}</FormNotice>
      <button type="submit" disabled={state.busy} className="btn btn-green">
        Lưu hồ sơ
      </button>
    </form>
  );
}

function PomodoroSettingsForm() {
  const { settings, updateSettings } = useAuth();
  const [form, setForm] = useState({ ...settings });
  const [state, submit] = useSubmit(() =>
    updateSettings({
      focusMinutes: Number(form.focusMinutes),
      shortBreakMinutes: Number(form.shortBreakMinutes),
      longBreakMinutes: Number(form.longBreakMinutes),
      sessionsBeforeLongBreak: Number(form.sessionsBeforeLongBreak),
      soundEnabled: form.soundEnabled,
    }),
  );
  const num = (key, label, min, max) => (
    <Field label={label} type="number" min={min} max={max} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} required />
  );

  return (
    <form onSubmit={submit} className="card space-y-4 p-5">
      <h2 className="text-lg font-black">Cài đặt Pomodoro</h2>
      <div className="grid grid-cols-2 gap-3">
        {num('focusMinutes', 'Phút học', 5, 120)}
        {num('shortBreakMinutes', 'Phút nghỉ ngắn', 1, 30)}
        {num('longBreakMinutes', 'Phút nghỉ dài', 5, 60)}
        {num('sessionsBeforeLongBreak', 'Phiên trước nghỉ dài', 2, 10)}
      </div>
      <label className="flex items-center gap-2 text-sm font-bold">
        <input type="checkbox" checked={form.soundEnabled} onChange={(e) => setForm({ ...form, soundEnabled: e.target.checked })} />
        Phát tiếng chuông khi hết giờ
      </label>
      <FormError>{state.error}</FormError>
      <FormNotice>{state.notice}</FormNotice>
      <button type="submit" disabled={state.busy} className="btn btn-green">
        Lưu cài đặt
      </button>
    </form>
  );
}

function PasswordForm() {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '' });
  const [state, submit] = useSubmit(async () => {
    await changePassword(form);
    setForm({ currentPassword: '', newPassword: '' });
    return 'Đã đổi mật khẩu';
  });

  return (
    <form onSubmit={submit} className="card space-y-4 p-5">
      <h2 className="text-lg font-black">Đổi mật khẩu</h2>
      <Field label="Mật khẩu hiện tại" type="password" autoComplete="current-password" value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} required />
      <Field label="Mật khẩu mới (tối thiểu 6 ký tự)" type="password" autoComplete="new-password" value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} minLength={6} required />
      <FormError>{state.error}</FormError>
      <FormNotice>{state.notice}</FormNotice>
      <button type="submit" disabled={state.busy} className="btn btn-blue">
        Đổi mật khẩu
      </button>
    </form>
  );
}

function RewardHistory() {
  const [rewards, setRewards] = useState(null);
  const { user } = useAuth();

  useEffect(() => {
    getRewards(15).then(setRewards).catch(() => setRewards([]));
  }, [user.xp, user.coins]); // nạp lại khi vừa nhận thưởng

  return (
    <section className="card space-y-3 p-5">
      <h2 className="text-lg font-black">Phần thưởng gần đây</h2>
      {rewards === null && <p className="text-sm font-bold text-ink-400">Đang tải…</p>}
      {rewards?.length === 0 && <p className="text-sm font-bold text-ink-400">Chưa có phần thưởng nào. Hoàn thành một phiên học để nhận XP và xu.</p>}
      <ul className="space-y-2 text-sm">
        {rewards?.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 rounded-xl border-2 border-ink-700 px-3 py-2">
            <span className="min-w-0">
              <span className="block truncate font-bold">{r.content || REWARD_LABEL[r.type]}</span>
              <span className="text-xs font-bold text-ink-400">
                {REWARD_LABEL[r.type]} · {r.createdAt}
              </span>
            </span>
            <span className="shrink-0 text-xs font-extrabold">
              {r.xp > 0 && <span className="text-sky-500">+{r.xp} XP </span>}
              {r.coins > 0 && <span className="text-gold-500">+{r.coins} xu</span>}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function ProfilePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const isAdmin = user.role === 'admin'; // quản trị viên không học nên ẩn chỉ số, Pomodoro và phần thưởng

  return (
    <div className="space-y-6 lg:grid lg:grid-cols-2 lg:items-start lg:gap-8 lg:space-y-0">
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-black">{user.displayName}</h1>
          <p className="mt-1 text-sm font-bold text-ink-400">
            {isAdmin ? 'Quản trị viên' : `${user.level.name} · ${user.xp} XP · ${user.coins} xu · chuỗi ${user.streak} ngày`}
          </p>
        </div>
        <ProfileForm />
        <PasswordForm />
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            logout();
            navigate('/login');
          }}
        >
          Đăng xuất
        </button>
      </div>
      {!isAdmin && (
        <div className="space-y-6">
          <PomodoroSettingsForm />
          <RewardHistory />
        </div>
      )}
    </div>
  );
}
