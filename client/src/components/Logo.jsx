import { APP_NAME } from '../data/brand.js';

// Phần cuối của tên (từ chữ hoa cuối cùng) màu xanh lá, phần đầu màu đỏ như logo: Pomo|Grow
const [, first, last] = APP_NAME.match(/^(.*?)(\p{Lu}[^\p{Lu}]*)$/u) ?? [null, APP_NAME, ''];

// Logo đầy đủ (public/logo-full.webp, có sẵn chữ), chỉ dùng chỗ hiện lớn: thu nhỏ dưới khoảng 100px là rối chi tiết.
export function LogoFull({ className = 'h-44' }) {
  return <img src="/logo-full.webp" alt={APP_NAME} width={642} height={676} className={`w-auto ${className}`} />;
}

// Logo cho chỗ nhỏ: cùng hình với logo đầy đủ, bỏ chữ (public/logo-mark.webp, logo đầy đủ bỏ chữ) kèm tên web.
export default function Logo({ className = 'text-xl', markClass = 'h-12 w-auto' }) {
  return (
    <span className={`inline-flex items-center gap-2 font-black ${className}`}>
      <img src="/logo-mark.webp" alt="" className={markClass} />
      <span>
        <span className="text-berry-500">{first}</span>
        <span className="text-grass-600">{last}</span>
      </span>
    </span>
  );
}
