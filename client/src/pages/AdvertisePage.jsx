import { useEffect, useState } from 'react';
import Logo from '../components/Logo.jsx';
import { Link } from 'react-router';
import { getAdInfo, sendAdInquiry } from '../api/contact.api.js';
import { errorMessage } from '../api/http.js';
import { FormError, INPUT } from '../components/AuthShell.jsx';
import { APP_NAME } from '../data/brand.js';

// Trang công khai (không cần đăng nhập) cho doanh nghiệp muốn thuê quảng cáo: giới thiệu hình thức quảng cáo
// trong ứng dụng và form gửi yêu cầu. Yêu cầu lưu ở ad_inquiries, admin xem ở Quản trị > Liên hệ QC.

const EMPTY = { company: '', contactName: '', email: '', phone: '', budget: '', message: '', website: '' };

const STEPS = [
  ['Gửi yêu cầu', 'Cho chúng tôi biết sản phẩm, đối tượng và thời gian bạn muốn chạy.'],
  ['Trao đổi', 'Chúng tôi liên hệ lại qua email hoặc điện thoại để thống nhất nội dung video và ngân sách.'],
  ['Lên chiến dịch', 'Video được duyệt rồi phát cho người học; bạn nhận số liệu lượt xem và tỉ lệ xem hết.'],
];

function Label({ text, hint, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-extrabold uppercase tracking-wide text-ink-400">
        {text}
        {hint && <span className="ml-1 normal-case tracking-normal text-ink-600">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

export default function AdvertisePage() {
  const [info, setInfo] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    getAdInfo()
      .then(setInfo)
      .catch(() => {});
  }, []);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setErrors({});
    try {
      await sendAdInquiry({ ...form, phone: form.phone || undefined, budget: form.budget || undefined });
      setSent(true);
      setForm(EMPTY);
    } catch (err) {
      const details = err.response?.data?.details;
      setErrors(details ?? {});
      // lỗi theo từng ô đã hiện dưới ô đó, ở đây chỉ nhắc chung
      setError(details ? 'Vui lòng kiểm tra lại các ô được đánh dấu đỏ.' : errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const fieldError = (key) => errors[key] && <span className="mt-1 block text-xs font-bold text-berry-500">{errors[key]}</span>;

  return (
    <div className="min-h-screen bg-ink-900 px-5 py-8 text-fg sm:py-12">
      <div className="mx-auto max-w-6xl space-y-8">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link to="/" >
            <Logo />
          </Link>
          <Link to="/login" className="text-sm font-bold text-sky-500">
            Đăng nhập
          </Link>
        </header>

        <div className="grid gap-8 lg:grid-cols-[1fr_minmax(0,28rem)]">
          <section className="space-y-6">
            <div className="space-y-3">
              <p className="text-xs font-extrabold uppercase tracking-widest text-gold-500">Hợp tác quảng cáo</p>
              <h1 className="text-3xl font-black leading-tight sm:text-4xl">Đưa thương hiệu của bạn đến người học mỗi ngày</h1>
              <p className="max-w-2xl text-base font-semibold text-ink-200">
                {APP_NAME} giúp người học tự đặt mục tiêu, học theo phiên Pomodoro và nhận xu để chăm thú cưng, trồng vườn. Người học có thể chủ
                động xem một video ngắn của đối tác để nhận thêm xu, nên quảng cáo đến với người đang muốn xem chứ không chen vào giờ học.
              </p>
              {/* điện thoại: form nằm cuối trang nên có nút nhảy tới */}
              <a href="#contact" className="btn btn-green inline-block lg:hidden">
                Liên hệ ngay
              </a>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="card p-4">
                <p className="text-3xl font-black text-grass-500">{info ? info.learners.toLocaleString('vi-VN') : '–'}</p>
                <p className="text-sm font-bold text-ink-400">người học đang hoạt động</p>
              </div>
              <div className="card p-4">
                <p className="text-3xl font-black text-sky-500">15–60 giây</p>
                <p className="text-sm font-bold text-ink-400">video ngắn, xem hết mới nhận xu</p>
              </div>
              <div className="card p-4">
                <p className="text-3xl font-black text-gold-500">{info ? `${info.adsPerDay} lượt` : '–'}</p>
                <p className="text-sm font-bold text-ink-400">tối đa mỗi người một ngày</p>
              </div>
            </div>

            <div className="card space-y-3 p-5">
              <h2 className="text-lg font-black">Quảng cáo hiển thị thế nào</h2>
              <ul className="list-disc space-y-2 pl-5 text-sm font-semibold text-ink-200">
                <li>Video phát trong thẻ Xem quảng cáo ở trang Cửa hàng, chỉ khi người học tự bấm xem.</li>
                <li>Không tua được, chuyển tab thì video dừng, nên mỗi lượt được tính là một lượt xem trọn vẹn.</li>
                <li>Giới hạn lượt xem mỗi ngày để quảng cáo không lấn át việc học.</li>
                <li>Bạn được báo số lượt xem, lượt xem hết và thời gian chạy của từng chiến dịch.</li>
                <li>Nội dung cần phù hợp với người học: không cờ bạc, không chất kích thích, không nội dung người lớn.</li>
              </ul>
            </div>

            <ol className="grid gap-3 sm:grid-cols-3">
              {STEPS.map(([title, text], i) => (
                <li key={title} className="rounded-2xl border-2 border-ink-700 p-4">
                  <p className="text-xs font-extrabold uppercase tracking-wide text-ink-400">Bước {i + 1}</p>
                  <p className="font-black">{title}</p>
                  <p className="mt-1 text-sm font-semibold text-ink-200">{text}</p>
                </li>
              ))}
            </ol>
          </section>

          <section id="contact" className="card h-fit scroll-mt-6 space-y-5 p-6" aria-labelledby="contact-title">
            {sent ? (
              <div className="space-y-4 py-6 text-center" role="status">
                <h2 id="contact-title" className="text-2xl font-black text-grass-500">
                  Đã nhận yêu cầu
                </h2>
                <p className="text-sm font-semibold text-ink-200">Cảm ơn bạn đã quan tâm. Chúng tôi sẽ liên hệ lại qua email hoặc số điện thoại bạn để lại.</p>
                <button type="button" onClick={() => setSent(false)} className="btn btn-ghost w-full">
                  Gửi yêu cầu khác
                </button>
              </div>
            ) : (
              <>
                <div>
                  <h2 id="contact-title" className="text-2xl font-black">
                    Liên hệ thuê quảng cáo
                  </h2>
                  <p className="mt-1 text-sm font-semibold text-ink-400">Điền thông tin, chúng tôi sẽ phản hồi sớm.</p>
                </div>
                <form className="space-y-4" onSubmit={submit} noValidate>
                  <Label text="Công ty / thương hiệu">
                    <input className={INPUT} required maxLength={150} autoComplete="organization" value={form.company} onChange={set('company')} />
                    {fieldError('company')}
                  </Label>
                  <Label text="Người liên hệ">
                    <input className={INPUT} required maxLength={100} autoComplete="name" value={form.contactName} onChange={set('contactName')} />
                    {fieldError('contactName')}
                  </Label>
                  <Label text="Email">
                    <input className={INPUT} type="email" required maxLength={150} autoComplete="email" value={form.email} onChange={set('email')} />
                    {fieldError('email')}
                  </Label>
                  <Label text="Số điện thoại" hint="(không bắt buộc)">
                    <input className={INPUT} type="tel" maxLength={20} autoComplete="tel" value={form.phone} onChange={set('phone')} />
                    {fieldError('phone')}
                  </Label>
                  <Label text="Ngân sách dự kiến" hint="(không bắt buộc)">
                    <select className={INPUT} value={form.budget} onChange={set('budget')}>
                      <option value="">Chọn khoảng ngân sách</option>
                      {(info?.budgets ?? []).map((b) => (
                        <option key={b.key} value={b.key}>
                          {b.label}
                        </option>
                      ))}
                    </select>
                  </Label>
                  <Label text="Nội dung">
                    <textarea
                      className={`${INPUT} min-h-32 resize-y`}
                      required
                      maxLength={2000}
                      placeholder="Sản phẩm muốn quảng cáo, thời gian chạy, thời lượng video..."
                      value={form.message}
                      onChange={set('message')}
                    />
                    {fieldError('message')}
                  </Label>
                  {/* ô bẫy chống bot: người dùng không thấy, bot điền vào thì server bỏ qua */}
                  <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" value={form.website} onChange={set('website')} />
                  <FormError>{error}</FormError>
                  <button type="submit" disabled={busy} className="btn btn-green w-full">
                    {busy ? 'Đang gửi...' : 'Gửi yêu cầu'}
                  </button>
                </form>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
