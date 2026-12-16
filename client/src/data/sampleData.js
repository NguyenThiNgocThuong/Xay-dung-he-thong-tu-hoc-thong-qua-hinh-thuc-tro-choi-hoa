// Dữ liệu mẫu cho giao diện. Từ Đợt 2 thay bằng dữ liệu từ API.
export const SAMPLE_STATS = {
  streak: 5,
  coins: 120,
  level: 4,
  xp: 780,
  levelStartXp: 600, // tổng XP để đạt cấp 4 = 50 * 4 * 3 (khớp gamification.config.js)
  nextLevelXp: 1000, // tổng XP để đạt cấp 5 = 50 * 5 * 4
  dailyMinutes: 30,
  dailyGoalMinutes: 50,
};

export const SAMPLE_GOALS = [
  {
    id: 1,
    title: 'Nắm vững JavaScript cơ bản',
    deadline: '2026-12-20',
    tasks: [
      { id: 1, title: 'Biến, kiểu dữ liệu và toán tử', pomodoros: 2, done: true },
      { id: 2, title: 'Câu lệnh điều kiện và vòng lặp', pomodoros: 3, done: true },
      { id: 3, title: 'Hàm và phạm vi biến', pomodoros: 3, done: false },
      { id: 4, title: 'Mảng và đối tượng', pomodoros: 3, done: false },
      { id: 5, title: 'Bài tập tổng hợp: ứng dụng todo', pomodoros: 4, done: false },
    ],
  },
  {
    id: 2,
    title: 'Làm quen SQL và cơ sở dữ liệu',
    deadline: '2026-12-31',
    tasks: [
      { id: 6, title: 'SELECT, WHERE, ORDER BY', pomodoros: 2, done: false },
      { id: 7, title: 'JOIN nhiều bảng', pomodoros: 3, done: false },
      { id: 8, title: 'Thiết kế lược đồ và khóa ngoại', pomodoros: 3, done: false },
    ],
  },
];

export const SAMPLE_PET = {
  name: 'Bé Mầm',
  satiety: 70, // độ no (0-100)
  totalHours: 6, // tổng số giờ đã học, quyết định giai đoạn phát triển
};
