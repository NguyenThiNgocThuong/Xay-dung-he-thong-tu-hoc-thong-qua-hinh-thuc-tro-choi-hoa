// Hình dáng theo giai đoạn dùng chung cho mọi loài (ngoài thu phóng cả con ở SPECIES[].scale của Pet.jsx).
// Theo tỉ lệ con vật thật: bé con đầu to, mắt to, tai và đuôi còn nhỏ, lông bông xù như cục bông; thiếu niên dáng thon,
// lông gọn; trưởng thành đầu cân đối, tai và đuôi dài, lông dày mượt.
// head/eye/ear/tail: hệ số nhân lên cỡ gốc của bộ phận; fur: hệ số độ dài lông.
// Giai đoạn 'egg' là giỏ nôi (Cradle.js), không dùng bảng này.
export const STAGE_LOOK = {
  baby: { head: 1.2, eye: 1.15, ear: 0.72, tail: 0.65, fur: 1.25 },
  teen: { head: 1.08, eye: 1.05, ear: 0.9, tail: 0.88, fur: 0.92 },
  adult: { head: 1, eye: 1, ear: 1.08, tail: 1.18, fur: 1 },
};
export const stageLook = (stage) => STAGE_LOOK[stage] ?? STAGE_LOOK.adult;

const FUR_BASE = new WeakMap();

// Nhân cỡ gốc (ghi lại lần đầu trong userData.stageBase) với hệ số k
export function scaleFrom(obj, k) {
  if (!obj) return;
  obj.userData.stageBase ??= obj.scale.clone();
  obj.scale.copy(obj.userData.stageBase).multiplyScalar(k);
}

// Áp hình dáng giai đoạn lên các bộ phận của mô hình: { head, eyes, ears, tails, furU }.
// Mắt: hoạt ảnh chớp mắt ghi scale.y = độ mở × userData.size, nên cỡ mắt đi qua userData.size.
export function applyStageLook({ head, eyes = [], ears = [], tails = [], furU }, stage) {
  const look = stageLook(stage);
  scaleFrom(head, look.head);
  ears.forEach((e) => scaleFrom(e, look.ear));
  tails.forEach((t) => scaleFrom(t, look.tail));
  eyes.forEach((e) => {
    e.userData.sizeBase ??= e.userData.size ?? e.scale.x;
    e.userData.size = e.userData.sizeBase * look.eye;
    e.scale.x = e.scale.z = e.userData.size;
    e.scale.y = e.userData.size;
  });
  if (furU) {
    // furU được chép thẳng vào uniforms của shader nên không gắn thêm khóa lạ vào nó; cỡ gốc giữ ở WeakMap
    if (!FUR_BASE.has(furU)) FUR_BASE.set(furU, { len: furU.uFurLen.value, gravity: furU.uGravity.value });
    const base = FUR_BASE.get(furU);
    furU.uFurLen.value = base.len * look.fur;
    furU.uGravity.value = base.gravity * look.fur;
  }
}
