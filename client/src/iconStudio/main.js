import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ICONS, createShooter, disposeObject, frame, makeStage, setupRenderer } from './icons.js';

// Giao diện Xưởng Icon (icon-studio.html). ?export=1: chụp mọi icon ở 128/256px, ghi JSON { "<khóa>@<cỡ>": dataURL }
// vào #out để script xuất ảnh đọc lại (chạy Chrome headless --dump-dom), không mở khung xem.
const capture = createShooter();
const toBlob = (c) => new Promise((res) => c.toBlob(res, 'image/webp', 0.92));

if (new URLSearchParams(location.search).has('export')) {
  const out = {};
  // &only=a,b: chỉ chụp vài icon (xuất lại món mới mà không đụng ảnh cũ)
  const only = new URLSearchParams(location.search).get('only')?.split(',');
  for (const name of Object.keys(ICONS).filter((n) => !only || only.includes(n))) for (const size of [128, 256]) out[`${name}@${size}`] = capture(name, size).toDataURL('image/webp', 0.92);
  document.getElementById('out').textContent = JSON.stringify(out); // textContent để --dump-dom thấy được
  document.title = `EXPORTED ${Object.keys(out).length}`;
} else {
  async function download(name, size) {
    const blob = await toBlob(capture(name, size));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${name}@${size}.webp`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // Khung xem 3D
  const canvas = document.getElementById('view');
  const view = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  view.setPixelRatio(Math.min(devicePixelRatio, 2));
  setupRenderer(view);
  const VS = makeStage(view);
  const controls = new OrbitControls(VS.camera, canvas);
  controls.enableDamping = true;
  let current = null;
  let currentName = null;
  const show = (name) => {
    if (current) {
      VS.scene.remove(current);
      disposeObject(current);
    }
    current = ICONS[name]();
    currentName = name;
    VS.scene.add(current);
    const sp = frame(VS.camera, current, 1.25);
    controls.target.copy(sp.center);
    controls.update();
    document.querySelectorAll('.list button').forEach((b) => b.setAttribute('aria-current', String(b.dataset.n === name)));
  };
  const resize = () => {
    const r = canvas.getBoundingClientRect();
    view.setSize(r.width, r.height, false);
    VS.camera.aspect = r.width / r.height;
    VS.camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(canvas);
  view.setAnimationLoop(() => {
    controls.update();
    view.render(VS.scene, VS.camera);
  });

  // Danh sách món kèm ảnh thu nhỏ
  const list = document.getElementById('list');
  for (const name of Object.keys(ICONS)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.n = name;
    const im = document.createElement('img');
    im.alt = '';
    toBlob(capture(name, 72)).then((bl) => (im.src = URL.createObjectURL(bl)));
    b.append(im, document.createTextNode(name));
    b.onclick = () => show(name);
    list.appendChild(b);
  }
  show(Object.keys(ICONS)[0]);
  document.getElementById('dl256').onclick = () => download(currentName, 256);
  document.getElementById('dl128').onclick = () => download(currentName, 128);
  document.getElementById('reset').onclick = () => show(currentName);
  document.getElementById('dlall').onclick = async () => {
    const msg = document.getElementById('msg');
    for (const n of Object.keys(ICONS))
      for (const s of [128, 256]) {
        msg.textContent = `Đang tải ${n}@${s}…`;
        await download(n, s);
        await new Promise((r) => setTimeout(r, 250));
      }
    msg.textContent = 'Xong. Nếu trình duyệt hỏi, hãy cho phép tải nhiều tệp.';
  };
}
