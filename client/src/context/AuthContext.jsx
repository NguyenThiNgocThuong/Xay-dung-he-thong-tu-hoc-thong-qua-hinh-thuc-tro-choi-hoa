/**
 * TẬP TIN: context/AuthContext.jsx – trạng thái đăng nhập dùng chung toàn ứng dụng (React Context).
 * VAI TRÒ: giữ `user` (hồ sơ + chỉ số), `settings` (cài đặt Pomodoro), `loading`; cung cấp login, register, logout,
 *   refreshUser (nạp lại chỉ số sau khi nhận thưởng), updateProfile, updateSettings.
 * HOẠT ĐỘNG: tải trang mà có token trong localStorage -> gọi /users/me + /users/me/settings; lỗi thì xóa token.
 *   Trang dùng: const { user, login } = useAuth(); useStats() trả số liệu gọn cho thanh chỉ số.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { TOKEN_KEY, UNAUTHORIZED_EVENT } from '../api/http.js';
import * as authApi from '../api/auth.api.js';
import * as usersApi from '../api/users.api.js';

// Kênh chia sẻ dữ liệu đăng nhập cho mọi component con của AuthProvider
const AuthContext = createContext(null);

// Đọc token JWT đã lưu (trình duyệt chặn localStorage thì coi như chưa đăng nhập)
const readToken = () => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

// Cài đặt Pomodoro chỉ có ở người học; server từ chối tài khoản quản trị nên không gọi
const loadSettings = (me) => (me.role === 'admin' ? null : usersApi.getSettings());

// Component bọc ngoài App (trong main.jsx), giữ và cung cấp trạng thái đăng nhập
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(readToken())); // có token thì chờ nạp hồ sơ trước khi quyết định

  // Đăng xuất: xóa token và hồ sơ (gọi khi bấm Đăng xuất hoặc khi server trả 401)
  const clear = useCallback(() => {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      // bỏ qua nếu trình duyệt chặn lưu trữ
    }
    setUser(null);
    setSettings(null);
  }, []);

  // Nạp hồ sơ và cài đặt Pomodoro sau khi có token
  const load = useCallback(async () => {
    try {
      const me = await usersApi.getMe();
      const st = await loadSettings(me);
      setUser(me);
      setSettings(st);
    } catch {
      clear();
    } finally {
      setLoading(false);
    }
  }, [clear]);

  useEffect(() => {
    if (readToken()) load();
  }, [load]);

  useEffect(() => {
    window.addEventListener(UNAUTHORIZED_EVENT, clear);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, clear);
  }, [clear]);

  // Sau khi đăng nhập/đăng ký thành công: lưu token, lưu hồ sơ, nạp cài đặt Pomodoro
  const startSession = async ({ token, user: me }) => {
    localStorage.setItem(TOKEN_KEY, token);
    setUser(me);
    setSettings(await loadSettings(me));
    return me;
  };

  const value = useMemo(
    () => ({
      user,
      settings,
      loading,
      login: async (email, password) => startSession(await authApi.login({ email, password })),
      // Trả thêm emailSent, và verificationToken khi server chưa cấu hình gửi email
      register: async (data) => {
        const res = await authApi.register(data);
        await startSession(res);
        return res;
      },
      logout: clear,
      refreshUser: async () => setUser(await usersApi.getMe()),
      updateProfile: async (data) => setUser(await usersApi.updateMe(data)),
      updateSettings: async (data) => setSettings(await usersApi.updateSettings(data)),
      setUser,
    }),
    // startSession chỉ dùng setter ổn định nên không cần khai báo
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user, settings, loading, clear],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// Hook lấy dữ liệu đăng nhập; chỉ dùng được bên trong AuthProvider
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth phải nằm trong AuthProvider');
  return ctx;
}

// Chỉ số hiển thị gom từ hồ sơ người dùng (cấp, XP, xu, chuỗi ngày, phút hôm nay) để các trang dùng chung
export function useStats() {
  const { user } = useAuth();
  return useMemo(() => {
    if (!user) return { level: 1, xp: 0, levelStartXp: 0, nextLevelXp: 1, coins: 0, streak: 0, dailyMinutes: 0, dailyGoalMinutes: 50 };
    const { level } = user;
    return {
      level: level.id,
      xp: user.xp,
      levelStartXp: level.minXp,
      nextLevelXp: level.nextMinXp ?? Math.max(user.xp, level.minXp) + 1, // cấp cao nhất: thanh gần đầy
      hasNextLevel: level.nextMinXp != null,
      coins: user.coins,
      streak: user.streak,
      dailyMinutes: user.todayMinutes,
      dailyGoalMinutes: user.dailyGoalMinutes,
    };
  }, [user]);
}
