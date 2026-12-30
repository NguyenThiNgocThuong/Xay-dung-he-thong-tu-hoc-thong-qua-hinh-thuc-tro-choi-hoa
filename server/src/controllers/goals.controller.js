/**
 * TẬP TIN: controllers/goals.controller.js – API mục tiêu và nhiệm vụ (/api/goals, /api/tasks).
 * VAI TRÒ: CRUD mục tiêu/nhiệm vụ của chính người dùng; đánh dấu xong thì gọi rewardTaskDone/rewardGoalDone.
 * HOẠT ĐỘNG: chỉ thưởng khi nhiệm vụ đã có phiên học hợp lệ (taskEarnsReward) để chống tự bấm xong; mọi nhiệm vụ
 *   xong thì mục tiêu tự hoàn thành; phản hồi kèm `reward` và `note` (lời nhắc khi không được thưởng).
 */
import pool, { withTransaction } from '../config/db.js';
import ApiError from '../utils/ApiError.js';
import { parseId, validate } from '../utils/validate.js';
import { dateString, taskEarnsReward } from '../utils/rules.js';
import { completeGoal, emptyReward, mergeReward, rewardTaskDone } from '../services/gamification.service.js';

// Dòng tasks -> object nhiệm vụ gửi client
const toTask = (t) => ({
  id: t.id,
  goalId: t.goal_id,
  title: t.title,
  estimatedPomodoros: t.estimated_pomodoros,
  donePomodoros: t.done_pomodoros,
  status: t.status,
  completedAt: t.completed_at,
  createdAt: t.created_at,
});

// Dòng goals + danh sách nhiệm vụ -> object mục tiêu gửi client (kèm tiến độ)
const toGoal = (g, tasks = []) => ({
  id: g.id,
  title: g.title,
  description: g.description,
  targetMinutes: g.target_minutes,
  deadline: g.deadline,
  status: g.status,
  completedAt: g.completed_at,
  createdAt: g.created_at,
  tasks: tasks.map(toTask),
});

const goalRules = {
  title: { type: 'string', label: 'Tên mục tiêu', min: 1, max: 200 },
  description: { type: 'string', label: 'Mô tả', max: 5000, nullable: true },
  targetMinutes: { type: 'int', label: 'Số phút mục tiêu', min: 0, max: 100000 },
  deadline: { type: 'date', label: 'Hạn hoàn thành', nullable: true },
};

// Hạn hoàn thành không được nằm trong quá khứ (chỉ kiểm khi đặt hạn mới; mục tiêu cũ đã quá hạn vẫn sửa tên được)
function checkDeadline(deadline, current = null) {
  if (!deadline || deadline === current) return;
  if (deadline < dateString()) throw new ApiError(400, 'Dữ liệu không hợp lệ', { deadline: 'Hạn hoàn thành không được là ngày đã qua' });
}

// Lấy mục tiêu theo id, chỉ khi thuộc người dùng; không có thì 404
async function findGoal(conn, userId, id) {
  const [rows] = await conn.query('SELECT * FROM goals WHERE id = ? AND user_id = ?', [id, userId]);
  if (rows.length === 0) throw new ApiError(404, 'Không tìm thấy mục tiêu');
  return rows[0];
}

// Lấy nhiệm vụ theo id, chỉ khi mục tiêu chứa nó thuộc người dùng; không có thì 404
async function findTask(conn, userId, id) {
  const [rows] = await conn.query(
    'SELECT t.* FROM tasks t JOIN goals g ON g.id = t.goal_id WHERE t.id = ? AND g.user_id = ?',
    [id, userId],
  );
  if (rows.length === 0) throw new ApiError(404, 'Không tìm thấy nhiệm vụ');
  return rows[0];
}

// Đọc lại một mục tiêu kèm toàn bộ nhiệm vụ để trả về sau khi sửa
async function loadGoal(conn, goalId) {
  const [[goal]] = await conn.query('SELECT * FROM goals WHERE id = ?', [goalId]);
  const [tasks] = await conn.query('SELECT * FROM tasks WHERE goal_id = ? ORDER BY id', [goalId]);
  return toGoal(goal, tasks);
}

// Câu lệnh UPDATE chỉ gồm các trường client gửi lên
function buildUpdate(table, columns, data) {
  const keys = Object.keys(data).filter((k) => data[k] !== undefined && columns[k]);
  return { sql: keys.map((k) => `${columns[k]} = ?`).join(', '), values: keys.map((k) => data[k]) };
}

// GET /api/goals?status=active|completed|archived
export async function listGoals(req, res) {
  const status = ['active', 'completed', 'archived'].includes(req.query.status) ? req.query.status : null;
  const [goals] = await pool.query(
    `SELECT * FROM goals WHERE user_id = ? ${status ? 'AND status = ?' : "AND status <> 'archived'"} ORDER BY id DESC`,
    status ? [req.user.id, status] : [req.user.id],
  );
  let tasks = [];
  if (goals.length > 0) {
    [tasks] = await pool.query('SELECT * FROM tasks WHERE goal_id IN (?) ORDER BY id', [goals.map((g) => g.id)]);
  }
  res.json({ goals: goals.map((g) => toGoal(g, tasks.filter((t) => t.goal_id === g.id))) });
}

// POST /api/goals
export async function createGoal(req, res) {
  const data = validate(req.body, { ...goalRules, title: { ...goalRules.title, required: true } });
  checkDeadline(data.deadline);
  const [result] = await pool.query(
    'INSERT INTO goals (user_id, title, description, target_minutes, deadline) VALUES (?, ?, ?, ?, ?)',
    [req.user.id, data.title, data.description ?? null, data.targetMinutes ?? 0, data.deadline ?? null],
  );
  res.status(201).json({ goal: await loadGoal(pool, result.insertId) });
}

// PATCH /api/goals/:id - đổi status sang completed thì nhận thưởng mục tiêu
export async function updateGoal(req, res) {
  const id = parseId(req.params.id);
  const data = validate(req.body, {
    ...goalRules,
    status: { type: 'enum', label: 'Trạng thái', values: ['active', 'completed', 'archived'] },
  });

  const result = await withTransaction(async (conn) => {
    const goal = await findGoal(conn, req.user.id, id);
    checkDeadline(data.deadline, goal.deadline ? String(goal.deadline).slice(0, 10) : null); // dateStrings: cột DATE là chuỗi
    const reward = emptyReward();

    // Tự bấm xong mục tiêu: phải xong hết nhiệm vụ trước
    if (data.status === 'completed' && goal.status !== 'completed') {
      const [[{ remaining }]] = await conn.query("SELECT COUNT(*) AS remaining FROM tasks WHERE goal_id = ? AND status = 'todo'", [id]);
      if (remaining > 0) {
        throw new ApiError(400, `Bạn phải hoàn thành ${remaining} nhiệm vụ còn lại trước khi đánh dấu xong mục tiêu`);
      }
    }

    const { sql, values } = buildUpdate('goals', {
      title: 'title', description: 'description', targetMinutes: 'target_minutes', deadline: 'deadline',
    }, data);
    if (sql) await conn.query(`UPDATE goals SET ${sql} WHERE id = ?`, [...values, id]);

    let note = null;
    if (data.status === 'completed' && goal.status !== 'completed') {
      note = await completeGoal(conn, req.user.id, goal, reward);
    } else if (data.status && data.status !== goal.status) {
      await conn.query('UPDATE goals SET status = ?, completed_at = NULL WHERE id = ?', [data.status, id]);
    }
    return { goal: await loadGoal(conn, id), reward, note };
  });
  res.json(result);
}

// DELETE /api/goals/:id
export async function deleteGoal(req, res) {
  const id = parseId(req.params.id);
  await findGoal(pool, req.user.id, id);
  await pool.query('DELETE FROM goals WHERE id = ?', [id]);
  res.status(204).end();
}

// POST /api/goals/delete { ids } - xóa nhiều mục tiêu một lần (kèm nhiệm vụ của chúng); chỉ xóa mục tiêu của chính
// người dùng, có id không thuộc về họ thì từ chối cả lô để không xóa nhầm một phần
export async function deleteGoals(req, res) {
  const { ids } = validate(req.body, { ids: { type: 'intList', label: 'Mục tiêu', required: true, max: 200 } });
  const deleted = await withTransaction(async (conn) => {
    const [own] = await conn.query('SELECT id FROM goals WHERE user_id = ? AND id IN (?) FOR UPDATE', [req.user.id, ids]);
    if (own.length !== ids.length) throw new ApiError(404, 'Có mục tiêu không tồn tại hoặc không phải của bạn');
    const [r] = await conn.query('DELETE FROM goals WHERE user_id = ? AND id IN (?)', [req.user.id, ids]);
    return r.affectedRows;
  });
  res.json({ deleted });
}

// POST /api/goals/:goalId/tasks
export async function createTask(req, res) {
  const goalId = parseId(req.params.goalId);
  const data = validate(req.body, {
    title: { type: 'string', label: 'Tên nhiệm vụ', required: true, min: 1, max: 200 },
    estimatedPomodoros: { type: 'int', label: 'Số phiên ước tính', min: 1, max: 99 },
  });

  const task = await withTransaction(async (conn) => {
    const goal = await findGoal(conn, req.user.id, goalId);
    const [result] = await conn.query('INSERT INTO tasks (goal_id, title, estimated_pomodoros) VALUES (?, ?, ?)', [
      goalId,
      data.title,
      data.estimatedPomodoros ?? 1,
    ]);
    // Thêm nhiệm vụ mới vào mục tiêu đã xong thì mục tiêu quay lại trạng thái đang làm
    if (goal.status === 'completed') {
      await conn.query("UPDATE goals SET status = 'active', completed_at = NULL WHERE id = ?", [goalId]);
    }
    const [[row]] = await conn.query('SELECT * FROM tasks WHERE id = ?', [result.insertId]);
    return toTask(row);
  });
  res.status(201).json({ task });
}

// PATCH /api/tasks/:id - đổi status sang done thì nhận thưởng nhiệm vụ; xong hết nhiệm vụ thì mục tiêu tự hoàn thành
export async function updateTask(req, res) {
  const id = parseId(req.params.id);
  const data = validate(req.body, {
    title: { type: 'string', label: 'Tên nhiệm vụ', min: 1, max: 200 },
    estimatedPomodoros: { type: 'int', label: 'Số phiên ước tính', min: 1, max: 99 },
    status: { type: 'enum', label: 'Trạng thái', values: ['todo', 'done'] },
  });

  const result = await withTransaction(async (conn) => {
    const task = await findTask(conn, req.user.id, id);
    const reward = emptyReward();
    let note = null; // nhắc vì sao không có thưởng (chưa học phiên nào)

    const { sql, values } = buildUpdate('tasks', { title: 'title', estimatedPomodoros: 'estimated_pomodoros' }, data);
    if (sql) await conn.query(`UPDATE tasks SET ${sql} WHERE id = ?`, [...values, id]);

    const goal = await findGoal(conn, req.user.id, task.goal_id);
    if (data.status === 'done' && task.status !== 'done') {
      await conn.query("UPDATE tasks SET status = 'done', completed_at = NOW() WHERE id = ?", [id]);
      // chỉ thưởng khi nhiệm vụ đã có phiên học hợp lệ, tránh tạo nhiệm vụ rồi bấm xong liên tục để lấy XP
      if (taskEarnsReward(task)) mergeReward(reward, await rewardTaskDone(conn, req.user.id, task));
      else note = 'Đã đánh dấu xong. Nhiệm vụ chưa có phiên Pomodoro nào nên không có thưởng: học ít nhất 1 phiên cho nhiệm vụ để nhận thưởng.';

      const [[{ remaining }]] = await conn.query(
        "SELECT COUNT(*) AS remaining FROM tasks WHERE goal_id = ? AND status = 'todo'",
        [goal.id],
      );
      if (remaining === 0 && goal.status === 'active') {
        const goalNote = await completeGoal(conn, req.user.id, goal, reward);
        if (goalNote) note = note ? `${note} Mục tiêu "${goal.title}" cũng đã xong nhưng không có thưởng.` : goalNote;
      }
    } else if (data.status === 'todo' && task.status !== 'todo') {
      await conn.query("UPDATE tasks SET status = 'todo', completed_at = NULL WHERE id = ?", [id]);
      if (goal.status === 'completed') {
        await conn.query("UPDATE goals SET status = 'active', completed_at = NULL WHERE id = ?", [goal.id]);
      }
    }

    const [[row]] = await conn.query('SELECT * FROM tasks WHERE id = ?', [id]);
    return { task: toTask(row), goal: await loadGoal(conn, goal.id), reward, note };
  });
  res.json(result);
}

// DELETE /api/tasks/:id
export async function deleteTask(req, res) {
  const id = parseId(req.params.id);
  await findTask(pool, req.user.id, id);
  await pool.query('DELETE FROM tasks WHERE id = ?', [id]);
  res.status(204).end();
}
