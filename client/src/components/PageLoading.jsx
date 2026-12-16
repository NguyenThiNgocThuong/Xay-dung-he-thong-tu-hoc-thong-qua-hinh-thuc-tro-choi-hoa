// Hiện trong lúc tải file JS của trang (App dùng React.lazy cho từng trang)
export default function PageLoading() {
  return (
    <div role="status" className="flex min-h-[50vh] items-center justify-center text-sm font-bold text-ink-200">
      Đang tải...
    </div>
  );
}
