// Giờ nghỉ phù hợp với phiên `focus` phút, để xem trước ngay khi đang nhập. PHẢI khớp session.breaks trong
// server/src/config/gamification.config.js và breaksFor trong server/src/utils/rules.js.
const BREAKS = { focusPerRest: 5, minShort: 3, maxShort: 20, longFactor: 2, minLong: 15, maxLong: 30, longEveryMinutes: 100, minSessions: 2, maxSessions: 10 };
const clamp = (v, min, max) => Math.min(max, Math.max(min, Math.round(v)));

export const FOCUS_RANGE = { min: 5, max: 120 };

export function breaksFor(focus) {
  const f = clamp(Number(focus) || 0, FOCUS_RANGE.min, FOCUS_RANGE.max);
  const short = clamp(f / BREAKS.focusPerRest, BREAKS.minShort, BREAKS.maxShort);
  return {
    short,
    long: clamp(short * BREAKS.longFactor, BREAKS.minLong, BREAKS.maxLong),
    sessionsBeforeLong: clamp(BREAKS.longEveryMinutes / f, BREAKS.minSessions, BREAKS.maxSessions),
  };
}
