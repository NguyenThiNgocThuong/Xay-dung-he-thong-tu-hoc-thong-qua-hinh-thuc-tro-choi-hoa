import { validate } from '../utils/validate.js';
import { BOARD_KEYS, loadLeaderboard } from '../services/leaderboard.service.js';

// GET /api/leaderboard?board=week|xp|streak - mặc định phút học tuần này
export async function getLeaderboard(req, res) {
  const { board = 'week' } = validate(req.query, { board: { type: 'enum', label: 'Bảng xếp hạng', values: BOARD_KEYS } });
  res.json(await loadLeaderboard(req.user.id, board));
}
