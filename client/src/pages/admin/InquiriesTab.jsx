import { useCallback, useEffect, useState } from 'react';
import * as adminApi from '../../api/admin.api.js';
import { APP_NAME } from '../../data/brand.js';
import { INPUT, LABEL, MINI, pageCount, timeText, useRunner } from './ui.js';

// Tab Liên hệ QC: yêu cầu thuê quảng cáo gửi từ trang công khai /advertise. Admin đọc, trả lời đối tác bằng email
// (gửi qua SMTP của hệ thống, thư đã gửi hiện dưới yêu cầu), ghi chú và đánh dấu trạng thái;
// chiến dịch thật vẫn tạo ở tab Quảng cáo sau khi đã thống nhất với đối tác.

const STATUS = {
  new: { text: 'Mới', cls: '!border-gold-500 !text-gold-500' },
  contacted: { text: 'Đã liên hệ', cls: '!border-sky-500 !text-sky-500' },
  closed: { text: 'Đã xong', cls: '!border-ink-600 !text-ink-400' },
};

// Thư mẫu khi bấm Trả lời: admin sửa phần giữa rồi gửi
const replyDraft = (it) => ({
  subject: `Phản hồi yêu cầu hợp tác quảng cáo - ${APP_NAME}`,
  body: `Chào anh/chị ${it.contactName},\n\nCảm ơn ${it.company} đã quan tâm tới việc quảng cáo trên ${APP_NAME}.\n\n\n\nTrân trọng,\nĐội ngũ ${APP_NAME}`,
});

function ReplyForm({ it, busy, onSend, onCancel }) {
  const [form, setForm] = useState(() => replyDraft(it));
  return (
    <form
      className="space-y-2 rounded-xl border-2 border-ink-700 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSend(form);
      }}
    >
      <p className="text-xs font-bold text-ink-400">
        Gửi tới <span className="text-ink-200">{it.email}</span> từ email của hệ thống. Đối tác trả lời thư sẽ về hộp thư đó.
      </p>
      <label className="block">
        <span className={LABEL}>Tiêu đề</span>
        <input className={INPUT} maxLength={200} required value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
      </label>
      <label className="block">
        <span className={LABEL}>Nội dung</span>
        <textarea
          className={`${INPUT} min-h-48 resize-y font-semibold`}
          maxLength={5000}
          required
          value={form.body}
          onChange={(e) => setForm({ ...form, body: e.target.value })}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className="btn btn-green !px-4 !py-2 text-sm">
          {busy ? 'Đang gửi...' : 'Gửi email'}
        </button>
        <button type="button" onClick={onCancel} className={MINI}>
          Hủy
        </button>
      </div>
    </form>
  );
}

// Các thư đã gửi cho đối tác, mới nhất trước; bấm để xem nội dung
function Replies({ replies }) {
  if (!replies.length) return null;
  return (
    <div className="space-y-1.5">
      <p className={LABEL}>Đã trả lời ({replies.length})</p>
      {replies.map((r) => (
        <details key={r.id} className="rounded-xl bg-ink-700/40 px-3 py-2 text-sm">
          <summary className="cursor-pointer font-bold text-ink-200">
            {r.subject}
            <span className="ml-2 text-xs font-semibold text-ink-400">
              {timeText(r.sentAt)}
              {r.adminName && ` · ${r.adminName}`}
            </span>
          </summary>
          <p className="mt-2 whitespace-pre-line font-semibold text-ink-200">{r.body}</p>
          <p className="mt-1 text-xs font-semibold text-ink-400">Gửi tới {r.toEmail}</p>
        </details>
      ))}
    </div>
  );
}

function Inquiry({ it, budgetLabel, busy, mailEnabled, onSave, onReply }) {
  const [replying, setReplying] = useState(false);
  const [note, setNote] = useState(it.adminNote ?? '');
  const dirty = note !== (it.adminNote ?? '');

  return (
    <li className={`card space-y-3 p-4 ${it.status === 'closed' ? 'opacity-70' : ''}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-lg font-black">{it.company}</p>
          <p className="text-sm font-semibold text-ink-200">
            {it.contactName} ·{' '}
            <a href={`mailto:${it.email}`} className="text-sky-500">
              {it.email}
            </a>
            {it.phone && (
              <>
                {' · '}
                <a href={`tel:${it.phone.replace(/\s/g, '')}`} className="text-sky-500">
                  {it.phone}
                </a>
              </>
            )}
          </p>
          <p className="text-xs font-bold text-ink-400">
            Gửi lúc {timeText(it.createdAt)}
            {it.budget && ` · Ngân sách: ${budgetLabel(it.budget)}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Trạng thái">
          {Object.entries(STATUS).map(([key, s]) => (
            <button
              key={key}
              type="button"
              disabled={busy}
              aria-pressed={it.status === key}
              onClick={() => it.status !== key && onSave({ status: key }, `Đã chuyển "${it.company}" sang ${s.text}`)}
              className={`${MINI} ${it.status === key ? s.cls : 'opacity-60 hover:opacity-100'}`}
            >
              {s.text}
            </button>
          ))}
        </div>
      </div>
      <p className="whitespace-pre-line rounded-xl bg-ink-700/50 p-3 text-sm font-semibold text-ink-200">{it.message}</p>
      <Replies replies={it.replies ?? []} />
      {replying ? (
        <ReplyForm it={it} busy={busy} onCancel={() => setReplying(false)} onSend={(form) => onReply(form, () => setReplying(false))} />
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={!mailEnabled} onClick={() => setReplying(true)} className={`${MINI} !border-sky-500 !text-sky-500`}>
            Trả lời email
          </button>
          {!mailEnabled && <span className="text-xs font-bold text-ink-400">Chưa cấu hình SMTP trong server/.env nên chưa gửi được thư</span>}
        </div>
      )}
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          onSave({ adminNote: note }, 'Đã lưu ghi chú');
        }}
      >
        <input
          className={`${INPUT} !w-auto min-w-0 flex-1`}
          maxLength={500}
          placeholder="Ghi chú nội bộ (đã gọi, hẹn gửi video...)"
          aria-label={`Ghi chú cho ${it.company}`}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <button type="submit" disabled={busy || !dirty} className={MINI}>
          Lưu ghi chú
        </button>
      </form>
    </li>
  );
}

export default function InquiriesTab({ notify }) {
  const { busy, run } = useRunner(notify);
  const [query, setQuery] = useState({ status: '', page: 1 });
  const [data, setData] = useState(null);

  const load = useCallback(async () => {
    const params = Object.fromEntries(Object.entries(query).filter(([, v]) => v !== ''));
    setData(await adminApi.listInquiries(params));
  }, [query]);
  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const pages = data ? pageCount(data.total, data.pageSize) : 1;
  const budgetLabel = (key) => data?.budgets.find((b) => b.key === key)?.label ?? key;

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-center gap-3 p-4">
        <div className="min-w-0 flex-1">
          <p className="font-extrabold">Yêu cầu thuê quảng cáo</p>
          <p className="text-sm font-semibold text-ink-400">
            Đối tác gửi từ trang{' '}
            <a href="/advertise" target="_blank" rel="noreferrer" className="text-sky-500">
              /advertise
            </a>
            . Trả lời đối tác bằng nút Trả lời email, thống nhất xong thì tạo chiến dịch ở tab Quảng cáo.
          </p>
        </div>
        <select
          className={`${INPUT} !w-auto`}
          value={query.status}
          aria-label="Lọc trạng thái"
          onChange={(e) => setQuery({ status: e.target.value, page: 1 })}
        >
          <option value="">Mọi trạng thái{data ? ` (${data.newCount} mới)` : ''}</option>
          {Object.entries(STATUS).map(([k, v]) => (
            <option key={k} value={k}>
              {v.text}
            </option>
          ))}
        </select>
      </div>

      {data && data.inquiries.length === 0 && <p className="card p-4 text-sm font-bold text-ink-400">Chưa có yêu cầu nào.</p>}
      <ul className="space-y-3">
        {(data?.inquiries ?? []).map((it) => (
          <Inquiry
            key={`${it.id}-${it.updatedAt}`}
            it={it}
            busy={busy}
            budgetLabel={budgetLabel}
            mailEnabled={data?.mailEnabled}
            onSave={(body, text) => run(() => adminApi.updateInquiry(it.id, body), text, load)}
            onReply={(form, done) =>
              run(
                () => adminApi.replyInquiry(it.id, form),
                () => {
                  done();
                  return `Đã gửi email tới ${it.email}`;
                },
                load,
              )
            }
          />
        ))}
      </ul>

      {pages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm font-bold text-ink-200">
          <button type="button" className={MINI} disabled={query.page <= 1} onClick={() => setQuery({ ...query, page: query.page - 1 })}>
            Trước
          </button>
          Trang {query.page}/{pages}
          <button type="button" className={MINI} disabled={query.page >= pages} onClick={() => setQuery({ ...query, page: query.page + 1 })}>
            Sau
          </button>
        </div>
      )}
    </div>
  );
}
