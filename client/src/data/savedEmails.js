// Email đã đăng nhập thành công trên máy này, để gợi ý ở trang đăng nhập.
// Chỉ lưu email trong localStorage của trình duyệt, KHÔNG BAO GIỜ lưu mật khẩu
// (mật khẩu để trình quản lý mật khẩu của trình duyệt lo, nhờ autocomplete="username"/"current-password").
const KEY = 'sg-saved-emails';
const MAX = 5;

export function getSavedEmails() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(list) ? list.filter((e) => typeof e === 'string') : [];
  } catch {
    return [];
  }
}

function write(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // trình duyệt chặn lưu trữ thì bỏ qua, chỉ mất phần gợi ý
  }
}

// Đưa email lên đầu danh sách (dùng gần nhất trước), giữ tối đa MAX email
export function rememberEmail(email) {
  const e = email.trim().toLowerCase();
  if (!e) return;
  write([e, ...getSavedEmails().filter((x) => x !== e)].slice(0, MAX));
}

export function forgetEmail(email) {
  write(getSavedEmails().filter((x) => x !== email));
}

// Gợi ý cho chuỗi đang gõ: email đã lưu khớp phần đầu (hoặc chứa chuỗi), rồi thêm đuôi @gmail.com nếu chưa gõ @
export function suggestEmails(input, saved) {
  const q = input.trim().toLowerCase();
  const matches = q ? saved.filter((e) => e.startsWith(q) || e.includes(q)) : saved;
  const list = matches.filter((e) => e !== q).map((value) => ({ value, saved: true }));
  if (q && !q.includes('@') && /^[a-z0-9._%+-]+$/.test(q)) {
    const gmail = `${q}@gmail.com`;
    if (!list.some((s) => s.value === gmail)) list.push({ value: gmail, saved: false });
  }
  return list.slice(0, 6);
}
