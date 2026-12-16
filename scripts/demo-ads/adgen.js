// Chạy trong trang Chrome (make.mjs nạp file này): vẽ quảng cáo minh họa 15 giây lên canvas,
// ghi bằng MediaRecorder thành WebM, trả base64. Đối tác là hư cấu, không dùng thương hiệu thật.
// WebM ghi kiểu này không có thời lượng trong metadata nên thời lượng lưu ở ad_campaigns.duration_seconds.
async function makeAd(kind) {
  const W = 960, H = 540, SECS = 15;
  const c = document.createElement('canvas'); c.width = W; c.height = H; document.body.appendChild(c);
  const g = c.getContext('2d');
  const A = kind === 'books'
    ? { bg: ['#ffe9c7', '#ffc9a8'], ink: '#6b3410', accent: '#e8572a', partner: 'Nhà sách Hạt Đậu', lines: ['Sách hay mùa thi', 'Đọc mỗi ngày, giỏi hơn mỗi ngày', 'Giảm 20% cho học sinh, sinh viên'], emoji: ['📚', '📖', '✏️', '⭐'] }
    : { bg: ['#d9f4ff', '#c9d8ff'], ink: '#1d3a66', accent: '#3f6da8', partner: 'Bút Chì Vàng', lines: ['Góc học tập xinh xắn', 'Bút, sổ, đèn bàn dễ thương', 'Học vui hơn với đồ dùng đẹp'], emoji: ['✏️', '📒', '🖍️', '💡'] };
  const stream = c.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9', videoBitsPerSecond: 1_200_000 });
  const chunks = []; rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise((r) => (rec.onstop = r));
  const ease = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
  const t0 = performance.now();
  rec.start(500);
  await new Promise((resolve) => {
    function frame() {
      const t = (performance.now() - t0) / 1000;
      const grd = g.createLinearGradient(0, 0, W, H); grd.addColorStop(0, A.bg[0]); grd.addColorStop(1, A.bg[1]);
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
      // hình tròn bay nhẹ phía sau
      for (let i = 0; i < 9; i++) {
        const x = (i * 137 + t * (20 + i * 6)) % (W + 200) - 100, y = 80 + ((i * 89) % 380) + Math.sin(t + i) * 18;
        g.globalAlpha = 0.18; g.fillStyle = i % 2 ? '#ffffff' : A.accent;
        g.beginPath(); g.arc(x, y, 30 + (i % 4) * 16, 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 1;
      // biểu tượng lớn nảy lên
      g.font = '120px "Segoe UI Emoji", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      A.emoji.forEach((e, i) => {
        const k = ease(t - 0.3 - i * 0.25);
        g.globalAlpha = k;
        g.fillText(e, 170 + i * 205, 175 - Math.abs(Math.sin(t * 2 + i)) * 20 + (1 - k) * 60);
      });
      g.globalAlpha = 1;
      // chữ theo từng cảnh: 0-5s tên đối tác + câu 1, 5-10s câu 2, 10-15s câu 3 + lời kêu gọi
      const scene = Math.min(2, Math.floor(t / 5));
      const k = ease((t % 5) / 0.6);
      g.fillStyle = A.ink; g.globalAlpha = k;
      g.font = 'bold 30px "Segoe UI", sans-serif'; g.fillText(A.partner, W / 2, 315);
      g.font = 'bold 54px "Segoe UI", sans-serif'; g.fillStyle = A.accent; g.fillText(A.lines[scene], W / 2, 380 + (1 - k) * 30);
      g.globalAlpha = 1;
      // thanh tiến trình và nhãn minh họa
      g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, H - 8, W, 8);
      g.fillStyle = A.accent; g.fillRect(0, H - 8, (W * Math.min(t, SECS)) / SECS, 8);
      g.font = 'bold 18px "Segoe UI", sans-serif'; g.fillStyle = 'rgba(0,0,0,0.55)'; g.textAlign = 'left';
      g.fillText('Quảng cáo minh họa (đối tác hư cấu) · Study Garden', 24, H - 34);
      g.textAlign = 'center';
      if (t < SECS) requestAnimationFrame(frame); else resolve();
    }
    frame();
  });
  rec.stop(); await done;
  const buf = await new Blob(chunks, { type: 'video/webm' }).arrayBuffer();
  let s = ''; const b = new Uint8Array(buf);
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  c.remove();
  return btoa(s);
}
