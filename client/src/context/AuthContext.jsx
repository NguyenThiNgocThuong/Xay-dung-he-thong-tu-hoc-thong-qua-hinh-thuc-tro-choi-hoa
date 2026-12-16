import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { TOKEN_KEY, UNAUTHORIZED_EVENT } from '../api/http.js';
import * as authApi from '../api/auth.api.js';
import * as usersApi from '../api/users.api.js';

const AuthContext = createContext(null);

const readToken = () => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(readToken())); // có token thì chờ nạp hồ sơ trước khi quyết định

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
      const [me, st] = await Promise.all([usersApi.getMe(), usersApi.getSettings()]);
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

  const startSession = async ({ token, user: me }) => {
    localStorage.setItem(TOKEN_KEY, token);
    setUser(me);
    setSettings(await usersApi.getSettings());
    return me;
  };

  const value = useMemo(
    () => ({
      user,
      settings,
      loading,
      login: async (email, password) => startSession(await authApi.login({ email, password })),
      // Trả thêm verificationToken (chỉ có ngoài môi trường thật, vì chưa có dịch vụ gửi email)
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
      coins: user.coins,
      streak: user.streak,
      dailyMinutes: user.todayMinutes,
      dailyGoalMinutes: user.dailyGoalMinutes,
    };
  }, [user]);
}
