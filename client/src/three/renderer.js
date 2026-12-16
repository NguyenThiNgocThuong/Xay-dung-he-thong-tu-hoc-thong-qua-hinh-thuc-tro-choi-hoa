import { WebGLRenderer } from 'three';

// Renderer dùng cho mọi <Canvas> của app. Mặc định WebGLRenderer (đo trên dự án này mượt hơn WebGPU của three r176:
// khu vườn 9.9 so với 13.7 ms/khung, sân thú cưng 15.3 so với 18.3).
// Muốn dùng WebGPU: thêm ?renderer=webgpu vào URL để thử, hoặc đổi DEFAULT thành 'webgpu'. Code đã sẵn cho cả hai:
// hiệu ứng tự viết có bản GLSL (onBeforeCompile) và bản TSL (positionNode/colorNode), mỗi renderer dùng bản của mình.
// R3F v9 nhận `gl` là hàm (có thể async) trả về renderer. extra: tùy chọn thêm, vd { alpha: true } cho nền trong suốt.
const DEFAULT = 'webgl';
const wanted = (typeof location !== 'undefined' && new URLSearchParams(location.search).get('renderer')) || DEFAULT;
// Renderer đang dùng ('webgl' | 'webgpu'), cho code cần khác nhau theo renderer (vd khóa chương trình shader)
export const RENDERER = wanted === 'webgpu' ? 'webgpu' : 'webgl';

export const makeRenderer = (extra = {}) =>
  async (props) => {
    if (wanted !== 'webgpu') {
      const r = new WebGLRenderer({ ...props, antialias: true, ...extra });
      if (/[?&]stats=/.test(location.search)) window.__gl = r; // trang xem trước đo hiệu năng
      return r;
    }
    const { WebGPURenderer } = await import('three/webgpu'); // chỉ tải khi bật WebGPU
    const renderer = new WebGPURenderer({ ...props, antialias: true, ...extra });
    await renderer.init();
    return renderer;
  };
