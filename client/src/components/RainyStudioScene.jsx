import { useEffect, useRef } from 'react';

// Phòng thu đêm mưa: ảnh nền + lớp lá đung đưa, mưa trên cửa kính, đèn lồng nhấp nháy.
// Ảnh nằm ở public/studio (night = nền, fol = lá, mask = vùng kính để mưa chỉ rơi trong cửa sổ).
const W = 636;
const H = 425;
const S = 2; // hệ số phóng để nét hơn trên màn hình mật độ cao

const LANTERNS = [
  [102, 11], [133, 23], [174, 33], [213, 39], [254, 40], [295, 34], [334, 22],
  [400, 22], [437, 34], [478, 39], [519, 38], [557, 33], [598, 24], [630, 12],
].map(([x, y], i) => ({ x: x * S, y: y * S, ph: Math.random() * 10, sp: 0.8 + Math.random() * 1.6, i }));

function newDrop(any) {
  const z = Math.random(); // độ sâu: giọt xa thì mảnh, chậm, mờ
  return {
    x: Math.random() * (W * S + 200) - 100,
    y: any ? Math.random() * H * S : -40 - Math.random() * 200,
    len: ((10 + z * 26) * S) / 2,
    v: ((7 + z * 12) * S) / 2,
    a: 0.12 + z * 0.33,
    w: z > 0.7 ? 1.4 : 0.8,
  };
}

function newStreak() {
  return {
    x: (90 + Math.random() * 540) * S,
    y: (20 + Math.random() * 250) * S,
    v: 0.15 + Math.random() * 0.5,
    r: (0.7 + Math.random() * 1.1) * S,
    life: 0,
    max: 300 + Math.random() * 500,
  };
}

const loadImage = (src) =>
  new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.src = src;
  });

// fx = { rain, lantern }; đọc qua ref nên đổi tùy chọn không phải dựng lại cảnh
export default function RainyStudioScene({ fx }) {
  const canvasRef = useRef(null);
  const fxRef = useRef(fx);
  const redrawRef = useRef(null);

  useEffect(() => {
    fxRef.current = fx;
    redrawRef.current?.();
  }, [fx]);

  useEffect(() => {
    const cv = canvasRef.current;
    const ctx = cv.getContext('2d');
    cv.width = W * S;
    cv.height = H * S;
    const rainCv = document.createElement('canvas');
    rainCv.width = W * S;
    rainCv.height = H * S;
    const rctx = rainCv.getContext('2d');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const drops = Array.from({ length: 420 }, () => newDrop(true));
    const streaks = Array.from({ length: 26 }, newStreak);
    let flash = 0;
    let nextFlash = performance.now() + 14000 + Math.random() * 20000;
    let raf = 0;
    let alive = true;

    const glow = (x, y, r, c) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, c);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };

    Promise.all([loadImage('/studio/night.jpg'), loadImage('/studio/fol.png'), loadImage('/studio/mask.png')]).then(
      ([night, fol, mask]) => {
        if (!alive) return;
        const folCv = document.createElement('canvas');
        folCv.width = W;
        folCv.height = H;
        folCv.getContext('2d').drawImage(fol, 0, 0);

        const frame = (now) => {
          const fxNow = fxRef.current;
          const t = now / 1000;
          ctx.imageSmoothingEnabled = true;
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = 1;
          ctx.drawImage(night, 0, 0, W * S, H * S);

          // lá đung đưa: các dải ngang dịch theo sóng sin (gió giật)
          const gust = 0.6 + 0.4 * Math.sin(t * 0.35) + 0.25 * Math.sin(t * 0.9 + 1.3);
          const strip = 3;
          for (let y = 0; y < H; y += strip) {
            const dx = Math.sin(y * 0.05 + t * 1.6) * 1.1 * gust + Math.sin(y * 0.13 - t * 2.3) * 0.35;
            ctx.drawImage(folCv, 0, y, W, strip, dx * S, y * S, W * S, strip * S);
          }

          if (fxNow.rain && now > nextFlash) {
            flash = 1;
            nextFlash = now + 18000 + Math.random() * 30000;
          }

          // mưa, cắt theo vùng kính cửa sổ
          if (fxNow.rain) {
            rctx.globalCompositeOperation = 'source-over';
            rctx.clearRect(0, 0, W * S, H * S);
            if (flash > 0) {
              rctx.fillStyle = `rgba(190,210,255,${0.5 * flash})`;
              rctx.fillRect(0, 0, W * S, H * S);
            }
            rctx.lineCap = 'round';
            for (const d of drops) {
              rctx.strokeStyle = `rgba(185,205,255,${d.a})`;
              rctx.lineWidth = d.w;
              rctx.beginPath();
              rctx.moveTo(d.x, d.y);
              rctx.lineTo(d.x - d.len * 0.18, d.y + d.len);
              rctx.stroke();
              if (!reduce) {
                d.y += d.v;
                d.x -= d.v * 0.18;
                if (d.y > H * S) Object.assign(d, newDrop(false));
              }
            }
            // giọt trượt trên kính
            for (const s of streaks) {
              const fade = Math.min(1, s.life / 40, (s.max - s.life) / 60);
              rctx.fillStyle = `rgba(200,220,255,${0.35 * fade})`;
              rctx.beginPath();
              rctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
              rctx.fill();
              rctx.fillStyle = `rgba(200,220,255,${0.12 * fade})`;
              rctx.fillRect(s.x - s.r * 0.35, s.y - 40 * s.v * S, s.r * 0.7, 40 * s.v * S);
              if (!reduce) {
                s.y += s.v * (Math.random() < 0.08 ? 4 : 1);
                s.life++;
                if (s.life > s.max || s.y > 320 * S) Object.assign(s, newStreak());
              }
            }
            rctx.globalCompositeOperation = 'destination-in';
            rctx.drawImage(mask, 0, 0, W * S, H * S);
            ctx.drawImage(rainCv, 0, 0);
            if (flash > 0) flash = Math.max(0, flash - (flash > 0.6 ? 0.06 : 0.025));
          }

          ctx.globalCompositeOperation = 'lighter';
          const mf = 0.85 + 0.15 * Math.sin(t * 3.1) * Math.sin(t * 1.7);
          glow(363 * S, 168 * S, 70 * S, `rgba(120,150,255,${0.1 * mf})`);
          if (fxNow.lantern) {
            for (const L of LANTERNS) {
              const n = Math.sin(t * L.sp * 2 + L.ph) * 0.5 + Math.sin(t * L.sp * 5.3 + L.ph * 2) * 0.25 + Math.sin(t * 0.7 + L.i) * 0.25;
              const k = reduce ? 0.85 : 0.72 + 0.28 * n;
              glow(L.x, L.y, 26 * S, `rgba(255,140,60,${0.2 * k})`);
              glow(L.x, L.y, 9 * S, `rgba(255,190,120,${0.55 * k})`);
              glow(L.x, L.y, 3.2 * S, `rgba(255,235,200,${0.9 * k})`);
            }
            glow(370 * S, 30 * S, 260 * S, 'rgba(255,120,50,0.045)');
          }
          ctx.globalCompositeOperation = 'source-over';
          if (!reduce && alive) raf = requestAnimationFrame(frame);
        };

        redrawRef.current = () => {
          if (reduce) requestAnimationFrame(frame);
        };
        raf = requestAnimationFrame(frame);
      },
    );

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, []);

  return <canvas ref={canvasRef} className="absolute inset-0 h-full w-full object-cover object-[50%_45%]" aria-hidden="true" />;
}
