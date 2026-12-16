import { iconImage, itemIcon } from '../data/itemIcons.js';

// Icon vật phẩm: ảnh 3D từ Xưởng Icon nếu có, không thì emoji theo model_key/loại.
// className: cỡ ảnh (vd 'h-8 w-8'); emojiClass: cỡ chữ của emoji dự phòng (vd 'text-2xl').
// Ảnh không nhận chuột và không kéo được để không cản thao tác kéo thả của phần tử cha (khay hạt giống).
export default function ItemIcon({ modelKey, category, className = 'h-8 w-8', emojiClass = 'text-2xl leading-none' }) {
  const src = iconImage(modelKey);
  if (!src) return <span className={emojiClass}>{itemIcon(modelKey, category)}</span>;
  return <img src={src} alt="" width={64} height={64} decoding="async" draggable={false} className={`${className} pointer-events-none shrink-0 select-none object-contain`} />;
}

// Icon nút giao diện (ui_play, ui_bag, ui_water, ui_coin, ui_collection hoặc khóa vật phẩm như food_apple)
export function UiIcon({ name, className = 'h-7 w-7' }) {
  return <img src={iconImage(name)} alt="" width={64} height={64} decoding="async" draggable={false} className={`${className} pointer-events-none shrink-0 select-none object-contain`} />;
}
