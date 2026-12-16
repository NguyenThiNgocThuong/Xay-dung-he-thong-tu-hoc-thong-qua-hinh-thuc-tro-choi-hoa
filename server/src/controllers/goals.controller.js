import pool, { withTransaction } from '../config/db.js';
import ApiError from '../utils/ApiError.js';
import { parseId, validate } from '../utils/validate.js';
import { emptyReward, mergeReward, rewardGoalDone, rewardTaskDone } from '../services/gamification.service.js';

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

async function findGoal(conn, userId, id) {
  const [rows] = await conn.query('SELECT * FROM goals WHERE id = ? AND user_id = ?', [id, userId]);
  if (rows.length === 0) throw new ApiError(404, 'Không tìm thấy mục tiêu');
  return rows[0];
}

async function findTask(conn, userId, id) {
  const [rows] = await conn.query(
    'SELECT t.* FROM tasks t JOIN goals g ON g.id = t.goal_id WHERE t.id = ? AND g.user_id = ?',
    [id, userId],
  );
  if (rows.length === 0) throw new ApiError(404, 'Không tìm thấy nhiệm vụ');
  return rows[0];
}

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

// Đánh dấu hoàn thành mục tiêu và thưởng (một lần cho mỗi mục tiêu nhờ UNIQUE của rewards)
async function completeGoal(conn, userId, goal, reward) {
  await conn.query("UPDATE goals SET status = 'completed', completed_at = NOW() WHERE id = ?", [goal.id]);
  mergeReward(reward, await rewardGoalDone(conn, userId, goal));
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
    const reward = emptyReward();

    const { sql, values } = buildUpdate('goals', {
      title: 'title', description: 'description', targetMinutes: 'target_minutes', deadline: 'deadline',
    }, data);
    if (sql) await conn.query(`UPDATE goals SET ${sql} WHERE id = ?`, [...values, id]);

    if (data.status === 'completed' && goal.status !== 'completed') {
      await completeGoal(conn, req.user.id, goal, reward);
    } else if (data.status && data.status !== goal.status) {
      await conn.query('UPDATE goals SET status = ?, completed_at = NULL WHERE id = ?', [data.status, id]);
    }
    return { goal: await loadGoal(conn, id), reward };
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

    const { sql, values } = buildUpdate('tasks', { title: 'title', estimatedPomodoros: 'estimated_pomodoros' }, data);
    if (sql) await conn.query(`UPDATE tasks SET ${sql} WHERE id = ?`, [...values, id]);

    const goal = await findGoal(conn, req.user.id, task.goal_id);
    if (data.status === 'done' && task.status !== 'done') {
      await conn.query("UPDATE tasks SET status = 'done', completed_at = NOW() WHERE id = ?", [id]);
      mergeReward(reward, await rewardTaskDone(conn, req.user.id, task));

      const [[{ remaining }]] = await conn.query(
        "SELECT COUNT(*) AS remaining FROM tasks WHERE goal_id = ? AND status = 'todo'",
        [goal.id],
      );
      if (remaining === 0 && goal.status === 'active') await completeGoal(conn, req.user.id, goal, reward);
    } else if (data.status === 'todo' && task.status !== 'todo') {
      await conn.query("UPDATE tasks SET status = 'todo', completed_at = NULL WHERE id = ?", [id]);
      if (goal.status === 'completed') {
        await conn.query("UPDATE goals SET status = 'active', completed_at = NULL WHERE id = ?", [goal.id]);
      }
    }

    const [[row]] = await conn.query('SELECT * FROM tasks WHERE id = ?', [id]);
    return { task: toTask(row), goal: await loadGoal(conn, goal.id), reward };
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
