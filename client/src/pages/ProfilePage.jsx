import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Field, FormError, FormNotice } from '../components/AuthShell.jsx';
import { changePassword, resendVerification } from '../api/auth.api.js';
import { errorMessage } from '../api/http.js';
import { getRewards } from '../api/users.api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { formatDate } from '../components/DatePicker.jsx';
import { FOCUS_RANGE, breaksFor } from '../data/pomodoro.js';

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
  market: 'Chợ nông sản',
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
          <Link to="/verify-email" className="block text-sky-500">
            Nhập mã xác minh
          </Link>
          <button type="button" onClick={resend} className="text-sky-500">
            Gửi lại mã xác minh
          </button>
          {verifyMsg && <p className="text-ink-200">{verifyMsg.message}</p>}
          {/* Server chưa cấu hình gửi email (SMTP) thì trả mã để vẫn thử được luồng xác minh */}
          {verifyMsg?.verificationCode && <p className="text-ink-200">(Chưa cấu hình email) Mã của bạn: {verifyMsg.verificationCode}</p>}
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
      soundEnabled: form.soundEnabled,
    }),
  );
  const breaks = breaksFor(form.focusMinutes); // hệ thống tự tính giờ nghỉ, đổi ngay khi nhập số phút học

  return (
    <form onSubmit={submit} className="card space-y-4 p-5">
      <h2 className="text-lg font-black">Cài đặt Pomodoro</h2>
      <Field label="Phút học mỗi phiên" type="number" min={FOCUS_RANGE.min} max={FOCUS_RANGE.max} value={form.focusMinutes} onChange={(e) => setForm({ ...form, focusMinutes: e.target.value })} required />
      <div className="space-y-2">
        <p className="text-sm font-bold text-ink-200">Giờ nghỉ hệ thống tính theo số phút học:</p>
        <dl className="grid grid-cols-3 gap-2 text-center">
          {[
            ['Nghỉ ngắn', `${breaks.short} phút`],
            ['Nghỉ dài', `${breaks.long} phút`],
            ['Nghỉ dài sau', `${breaks.sessionsBeforeLong} phiên`],
          ].map(([label, value]) => (
            <div key={label} className="flex flex-col-reverse rounded-xl bg-ink-800 px-2 py-3">
              <dt className="text-xs font-bold text-ink-400">{label}</dt>
              <dd className="font-black text-sky-500">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs font-bold text-ink-400">Học liền nhiều phiên không nghỉ thì giờ nghỉ sau đó tự dài thêm, tối đa 30 phút.</p>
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

// 'YYYY-MM-DD' -> Hôm nay / Hôm qua / dd/mm/yyyy
function dayLabel(day) {
  const ago = (n) => new Date(Date.now() - n * 86400000).toLocaleDateString('sv-SE');
  return day === ago(0) ? 'Hôm nay' : day === ago(1) ? 'Hôm qua' : formatDate(day);
}

// Danh sách cuộn bên trong khung: màn hình rộng thì khung cao vừa bằng cột bên trái, nên có thêm bao nhiêu phần thưởng
// trang cũng không dài ra
function RewardHistory() {
  const [rewards, setRewards] = useState(null);
  const { user } = useAuth();

  useEffect(() => {
    getRewards(50).then(setRewards).catch(() => setRewards([]));
  }, [user.xp, user.coins]); // nạp lại khi vừa nhận thưởng

  // server trả mới nhất trước nên các ngày cũng theo thứ tự đó
  const days = [...(rewards ?? []).reduce((map, r) => {
    const day = String(r.createdAt).slice(0, 10);
    return map.set(day, [...(map.get(day) ?? []), r]);
  }, new Map())];

  return (
    <section className="card relative lg:min-h-72 lg:flex-1">
      <div className="flex max-h-96 flex-col gap-3 p-5 lg:absolute lg:inset-0 lg:max-h-none">
        <h2 className="text-lg font-black">Phần thưởng gần đây</h2>
        {rewards === null && <p className="text-sm font-bold text-ink-400">Đang tải…</p>}
        {rewards?.length === 0 && <p className="text-sm font-bold text-ink-400">Chưa có phần thưởng nào. Hoàn thành một phiên học để nhận XP và xu.</p>}
        {days.length > 0 && (
          <div className="-mr-3 min-h-0 flex-1 space-y-4 overflow-y-auto pr-3 text-sm" tabIndex={0} role="region" aria-label="Danh sách phần thưởng">
            {days.map(([day, list]) => (
              <section key={day}>
                <h3 className="sticky top-0 bg-ink-800 pb-1 text-xs font-extrabold text-ink-400">{dayLabel(day)}</h3>
                <ul className="divide-y divide-ink-700">
                  {list.map((r) => {
                    // phần trong ngoặc của nội dung (thưởng thêm) xuống dòng phụ cho dễ đọc
                    const [, title, extra] = (r.content || REWARD_LABEL[r.type]).match(/^(.*?)(?: \((.*)\))?$/s);
                    return (
                      <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                        <span className="min-w-0">
                          <span className="block truncate font-bold">{title}</span>
                          <span className="block truncate text-xs font-semibold text-ink-400">
                            {String(r.createdAt).slice(11, 16)}
                            {extra && ` · ${extra.replaceAll(') (', ' · ')}`}
                          </span>
                        </span>
                        <span className="shrink-0 text-xs font-extrabold">
                          {r.xp > 0 && <span className="text-sky-500">+{r.xp} XP </span>}
                          {r.coins > 0 && <span className="text-gold-500">+{r.coins} xu</span>}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export default function ProfilePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const isAdmin = user.role === 'admin'; // quản trị viên không học nên ẩn chỉ số, Pomodoro và phần thưởng

  return (
    <div className="space-y-6 lg:grid lg:grid-cols-2 lg:gap-8 lg:space-y-0">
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
        <div className="flex flex-col gap-6">
          <PomodoroSettingsForm />
          <RewardHistory />
        </div>
      )}
    </div>
  );
}
