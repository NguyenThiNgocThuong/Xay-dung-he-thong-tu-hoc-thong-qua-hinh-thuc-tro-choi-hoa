import * as THREE from 'three';

// Texture vẽ bằng canvas dùng chung cho khu vườn và sân thú cưng (cầu, hàng rào, thân đảo, chuồng, đài phun nước).
// Không tải ảnh từ mạng. Mỗi texture dựng một lần rồi lưu lại; không dispose.
const TEX = {};
export function canvasTex(key, w, h, draw, repeat = [1, 1]) {
  if (TEX[key]) return TEX[key];
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 4;
  TEX[key] = t;
  return t;
}

// Ván gỗ dọc có vân
export function plankTex() {
  return canvasTex('plank', 256, 256, (g, w, h) => {
    const cols = ['#a8703f', '#9a6436', '#b27a46', '#94602f'];
    for (let i = 0; i < 8; i++) {
      g.fillStyle = cols[i % cols.length];
      g.fillRect(i * 32, 0, 32, h);
      g.strokeStyle = 'rgba(60,35,15,0.35)';
      g.lineWidth = 1;
      for (let k = 0; k < 4; k++) {
        g.beginPath();
        g.moveTo(i * 32 + 6 + k * 6, 0);
        g.bezierCurveTo(i * 32 + 10 + k * 6, h * 0.3, i * 32 + 2 + k * 6, h * 0.7, i * 32 + 6 + k * 6, h);
        g.stroke();
      }
      g.fillStyle = 'rgba(40,22,10,0.55)';
      g.fillRect(i * 32, 0, 2, h);
    }
  });
}
// Ngói vảy cá xếp hàng
export function shingleTex(color, key) {
  return canvasTex(`shingle-${key}`, 256, 256, (g, w, h) => {
    const base = new THREE.Color(color);
    g.fillStyle = `#${base.clone().multiplyScalar(0.6).getHexString()}`;
    g.fillRect(0, 0, w, h);
    for (let j = 0; j < 8; j++) {
      const off = j % 2 ? 16 : 0;
      for (let x = -32; x < w + 32; x += 32) {
        const c = base.clone().multiplyScalar(0.85 + ((x + j * 7) % 5) * 0.05);
        g.fillStyle = `#${c.getHexString()}`;
        g.beginPath();
        g.ellipse(x + off + 16, j * 32 + 20, 15, 18, 0, 0, Math.PI);
        g.lineTo(x + off + 1, j * 32);
        g.lineTo(x + off + 31, j * 32);
        g.fill();
      }
    }
  });
}

// Vách đất bên hông đảo (lặp ngang, 1 ô texture = 2 đơn vị cảnh x chiều cao vách): mép cỏ rủ xuống ở trên,
// lớp đất nhiều tầng màu, sỏi và rễ cây. lip = màu mép cỏ (mùa đông là tuyết), soil = màu đất.
export function soilTex(lip, soil) {
  return canvasTex(`soil-${lip}-${soil}`, 512, 256, (g, w, h) => {
    let seed = 11;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const base = new THREE.Color(soil);
    const hex = (c) => `#${c.getHexString()}`;
    // các tầng đất ngang, tầng dưới sẫm dần
    const bands = 6;
    for (let i = 0; i < bands; i++) {
      const c = base.clone().multiplyScalar(1.08 - i * 0.07 + (i % 2) * 0.04);
      g.fillStyle = hex(c);
      g.fillRect(0, (i / bands) * h, w, h / bands + 1);
    }
    // ranh giới tầng gợn sóng
    g.strokeStyle = hex(base.clone().multiplyScalar(0.7));
    g.globalAlpha = 0.35;
    for (let i = 1; i < bands; i++) {
      g.lineWidth = 2 + r() * 2;
      g.beginPath();
      const y0 = (i / bands) * h;
      for (let x = 0; x <= w; x += 16) g.lineTo(x, y0 + Math.sin((x / w) * Math.PI * 2 * (2 + i)) * 4);
      g.stroke();
    }
    g.globalAlpha = 1;
    // sỏi
    for (let i = 0; i < 26; i++) {
      const x = r() * w;
      const y = h * 0.3 + r() * h * 0.68;
      const rx = 4 + r() * 8;
      const c = base.clone().lerp(new THREE.Color('#bfb2a0'), 0.25 + r() * 0.2);
      g.fillStyle = hex(c);
      g.beginPath();
      g.ellipse(x, y, rx, rx * (0.55 + r() * 0.3), r() * 3, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.beginPath();
      g.ellipse(x + 1, y + rx * 0.35, rx * 0.9, rx * 0.25, 0, 0, Math.PI);
      g.fill();
    }
    // rễ cây mảnh
    g.strokeStyle = hex(base.clone().multiplyScalar(0.55));
    g.lineWidth = 1.5;
    for (let i = 0; i < 14; i++) {
      let x = r() * w;
      let y = h * 0.18;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 5; k++) g.lineTo((x += (r() - 0.5) * 18), (y += 8 + r() * 14));
      g.stroke();
    }
    // mép cỏ rủ xuống, viền dưới lượn sóng; lặp liền ở hai mép trái/phải
    const lipC = new THREE.Color(lip);
    g.fillStyle = hex(lipC.clone().multiplyScalar(0.8));
    g.beginPath();
    g.moveTo(0, 0);
    for (let x = 0; x <= w; x += 8) g.lineTo(x, h * 0.2 + Math.sin((x / w) * Math.PI * 12) * 6 + Math.sin((x / w) * Math.PI * 34) * 4 + 4);
    g.lineTo(w, 0);
    g.fill();
    g.fillStyle = hex(lipC);
    g.beginPath();
    g.moveTo(0, 0);
    for (let x = 0; x <= w; x += 8) g.lineTo(x, h * 0.15 + Math.sin((x / w) * Math.PI * 12) * 6 + Math.sin((x / w) * Math.PI * 34) * 4);
    g.lineTo(w, 0);
    g.fill();
    // lá cỏ lấm tấm trên mép
    for (let i = 0; i < 160; i++) {
      g.fillStyle = hex(lipC.clone().multiplyScalar(0.85 + r() * 0.3));
      g.fillRect(r() * w, r() * h * 0.14, 2, 3 + r() * 4);
    }
  });
}

// Biển tên chuồng thú cưng: bảng gỗ kem bo góc, viền hồng, dấu chân hồng ở giữa
export function pawPlateTex() {
  return canvasTex('paw-plate', 256, 128, (g, w, h) => {
    const rr = (x, y, ww, hh, r) => {
      g.beginPath();
      g.moveTo(x + r, y);
      g.arcTo(x + ww, y, x + ww, y + hh, r);
      g.arcTo(x + ww, y + hh, x, y + hh, r);
      g.arcTo(x, y + hh, x, y, r);
      g.arcTo(x, y, x + ww, y, r);
      g.closePath();
    };
    g.fillStyle = '#f08fb0';
    rr(0, 0, w, h, 30);
    g.fill();
    g.fillStyle = '#fff6e8';
    rr(8, 8, w - 16, h - 16, 24);
    g.fill();
    g.fillStyle = '#e5668a';
    const cx = w / 2;
    const cy = h / 2 + 10;
    g.beginPath();
    g.ellipse(cx, cy, 26, 21, 0, 0, Math.PI * 2);
    g.fill();
    [
      [-30, -22, 10, 13],
      [-11, -36, 10, 13],
      [11, -36, 10, 13],
      [30, -22, 10, 13],
    ].forEach(([dx, dy, rx, ry]) => {
      g.beginPath();
      g.ellipse(cx + dx, cy + dy, rx, ry, dx * 0.012, 0, Math.PI * 2);
      g.fill();
    });
    // hai trái tim nhỏ hai bên
    const heart = (x, y, s) => {
      g.beginPath();
      g.moveTo(x, y + s * 0.3);
      g.bezierCurveTo(x - s, y - s * 0.5, x - s * 0.4, y - s * 1.1, x, y - s * 0.45);
      g.bezierCurveTo(x + s * 0.4, y - s * 1.1, x + s, y - s * 0.5, x, y + s * 0.3);
      g.fill();
    };
    g.fillStyle = '#f7a8c2';
    heart(52, 70, 16);
    heart(w - 52, 70, 16);
  });
}
