// Tên web dùng trong email và API, lấy từ brand.json ở thư mục gốc (client cũng đọc file này)
import { readFileSync } from 'node:fs';

export const APP_NAME = JSON.parse(readFileSync(new URL('../../../brand.json', import.meta.url), 'utf8')).name;
