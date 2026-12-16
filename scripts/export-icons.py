"""Xuất bộ icon 3D (Xưởng Icon) thành ảnh WebP vào client/public/icons/.
Cần client đang chạy (npm run dev, http://localhost:5173) và Google Chrome.
Chạy: python scripts/export-icons.py [đường dẫn chrome] [--only khóa1,khóa2]
"""
import base64, html, json, os, re, subprocess, sys

sys.stdout.reconfigure(encoding='utf-8')  # console Windows mặc định cp1252, in tiếng Việt bị lỗi

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'client', 'public', 'icons')
args = sys.argv[1:]
ONLY = None
if '--only' in args:
    i = args.index('--only')
    ONLY = args[i + 1]
    del args[i:i + 2]
CHROME = args[0] if args else r'C:\Program Files\Google\Chrome\Application\chrome.exe'
# Hai trang chụp: Xưởng Icon (icon-studio.html, mô hình three.js trong icons.js) và Xưởng Icon cảnh
# (icon-scenes.html, component R3F: công trình sân, phong cảnh)


def grab(page, only=None, query='export=1'):
    only = only or ONLY
    url = f'http://localhost:5173/{page}?{query}' + (f'&only={only}' if only else '')
    dom = subprocess.run(
        # Dùng GPU mặc định của Chrome (cờ --use-angle=swiftshader có máy không vẽ được khung hình nào)
        [CHROME, '--headless=new', '--virtual-time-budget=60000', '--dump-dom', url],
        capture_output=True, text=True, encoding='utf-8', timeout=300,
    ).stdout
    m = re.search(r'<textarea id="out">(.*?)</textarea>', dom, re.S)
    return json.loads(html.unescape(m.group(1))) if m and m.group(1).strip() else {}


data = grab('icon-studio.html')
# Trang cảnh R3F: chụp từng khóa một lần chạy (chụp liền nhiều cảnh trong một lần --dump-dom bị dừng giữa chừng)
for key in grab('icon-scenes.html', query='list=1') or []:
    shot = grab('icon-scenes.html', only=key) or grab('icon-scenes.html', only=key)  # thỉnh thoảng hụt một lần: chụp lại
    if not shot:
        print(f'Lỗi chụp {key}')
    data.update(shot)
if not data:
    sys.exit('Không lấy được dữ liệu icon (client đã chạy chưa? khóa --only có đúng không?)')
os.makedirs(OUT, exist_ok=True)
for name, url in data.items():
    with open(os.path.join(OUT, f'{name}.webp'), 'wb') as f:
        f.write(base64.b64decode(url.split(',', 1)[1]))
print(f'Đã xuất {len(data)} ảnh vào {OUT}')
