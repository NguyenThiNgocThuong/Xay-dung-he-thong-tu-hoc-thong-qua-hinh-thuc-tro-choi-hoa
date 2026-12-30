/**
 * TẬP TIN: pages/LeaderboardPage.jsx – trang Bảng xếp hạng (/leaderboard), Đợt 4.
 * VAI TRÒ: top người học theo phút học tuần này, tổng XP, chuỗi ngày; luôn hiện hạng của chính mình dù ngoài top.
 * HOẠT ĐỘNG: GET /api/leaderboard?board=; bảng đang xem nằm ở ?board= trên URL. Là một tab của thanh dưới.
 */
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { errorMessage } from '../api/http.js';
import { getLeaderboard } from '../api/leaderboard.api.js';
import { duration, shortDate } from '../components/StatsPanel.jsx';
import { speciesLook } from '../data/petMilestones.js';

const number = (n) => n.toLocaleString('vi-VN');
const BOARDS = [
  { key: 'week', label: 'Tuần này', format: duration, empty: 'Tuần này chưa ai học phiên nào. Học một phiên để đứng đầu bảng.', noScore: 'Bạn chưa có phiên học nào trong tuần này.' },
  { key: 'xp', label: 'Tổng XP', format: (n) => `${number(n)} XP`, empty: 'Chưa ai có XP.', noScore: 'Bạn chưa có XP. Học một phiên để có tên trong bảng.' },
  { key: 'streak', label: 'Chuỗi ngày', format: (n) => `${number(n)} ngày`, empty: 'Chưa ai đang giữ chuỗi ngày học.', noScore: 'Bạn đang không có chuỗi ngày nào. Học hôm nay để bắt đầu chuỗi mới.' },
];

const PLACE_STYLE = {
  1: 'bg-gold-500 text-ink-900',
  2: 'bg-ink-200 text-ink-900',
  3: 'bg-flame-500 text-ink-900',
};

function Entry({ entry, format }) {
  return (
    <li
      aria-current={entry.isMe ? 'true' : undefined}
      className={`flex items-center gap-3 rounded-xl border-2 px-3 py-2.5 ${entry.isMe ? 'border-sky-500 bg-sky-500/15' : 'border-transparent bg-ink-900'}`}
    >
      <span className={`flex h-9 min-w-9 shrink-0 items-center justify-center rounded-full px-1.5 text-sm font-black ${PLACE_STYLE[entry.rank] ?? 'text-ink-200'}`}>
        {entry.rank}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex gap-1 font-extrabold">
          <span className="truncate">{entry.name}</span>
          {entry.isMe && <span className="shrink-0 text-sky-500">(bạn)</span>}
        </span>
        <span className="block truncate text-xs font-bold text-ink-400">
          Cấp {entry.level} · {speciesLook(entry.species).label}
        </span>
      </span>
      <span className="shrink-0 text-right text-sm font-black">{format(entry.score)}</span>
    </li>
  );
}

function Unranked({ reason, noScore }) {
  if (reason === 'demo') return <p>Tài khoản demo thời gian ảo không được xếp hạng.</p>;
  if (reason === 'unverified') {
    return (
      <p>
        Xác minh email để có tên trong bảng xếp hạng. <Link to="/verify-email" className="text-sky-500">Nhập mã xác minh</Link>
      </p>
    );
  }
  return (
    <p>
      {noScore} <Link to="/study" className="text-sky-500">Vào học</Link>
    </p>
  );
}

export default function LeaderboardPage() {
  const [params, setParams] = useSearchParams();
  const board = BOARDS.find((b) => b.key === params.get('board')) ?? BOARDS[0];
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    setData(null);
    setError('');
    getLeaderboard(board.key)
      .then((d) => alive && setData(d))
      .catch((e) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, [board.key]);

  const outsideTop = data?.me && !data.top.some((e) => e.isMe);

  return (
    <div className="mx-auto max-w-3xl space-y-4 pt-2">
      <h1 className="text-2xl font-black">Bảng xếp hạng</h1>

      <div className="grid grid-cols-3 gap-2">
        {BOARDS.map((b) => (
          <button
            key={b.key}
            type="button"
            aria-pressed={b.key === board.key}
            onClick={() => setParams({ board: b.key }, { replace: true })}
            className={`rounded-xl border-2 px-2 py-2.5 text-sm font-extrabold ${
              b.key === board.key ? 'border-sky-500 bg-sky-500/15 text-sky-500' : 'border-ink-700 text-ink-200'
            }`}
          >
            {b.label}
          </button>
        ))}
      </div>

      <section className="card space-y-3 p-4 sm:p-5">
        {error && <p className="font-bold text-berry-500">{error}</p>}
        {!error && !data && <p className="text-center text-ink-400">Đang tải bảng xếp hạng…</p>}
        {data && (
          <>
            <p className="text-xs font-bold text-ink-400">
              {board.key === 'week' && `${shortDate(data.week.start)}–${shortDate(data.week.end)} · `}
              {data.total} người có trong bảng
            </p>
            {data.top.length === 0 ? (
              <p className="py-4 text-center font-bold text-ink-200">{board.empty}</p>
            ) : (
              <ol className="space-y-2">
                {data.top.map((e, i) => (
                  <Entry key={i} entry={e} format={board.format} />
                ))}
              </ol>
            )}
            {outsideTop && (
              <ol className="border-t-2 border-ink-700 pt-3" aria-label="Hạng của bạn">
                <Entry entry={data.me} format={board.format} />
              </ol>
            )}
            {!data.me && (
              <div className="border-t-2 border-ink-700 pt-3 text-center text-sm font-bold text-ink-200">
                <Unranked reason={data.reason} noScore={board.noScore} />
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
