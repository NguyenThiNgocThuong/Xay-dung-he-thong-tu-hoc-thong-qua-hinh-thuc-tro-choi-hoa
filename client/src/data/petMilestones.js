// Bản sao phía client của pet.hoursPerLevel và pet.milestones trong gamification.config.js (hai nơi phải khớp).
// Server trả về cấp, tiến độ và mốc đã nhận; ở đây chỉ giữ biểu tượng và nhãn để hiển thị.
export const HOURS_PER_LEVEL = 1;
// Độ no (khớp pet.satietyLossPerDay, homeSatietyLossPerDay, homeSatietyFloor của gamification.config.js)
export const SATIETY = { lossPerDay: 20, perMilestone: 10, hungryBelow: 30, homeLossPerDay: 10, homeFloor: 30 };
// Bé mang theo đói thì thưởng phiên (XP, xu) giảm: khớp pet.hungerPenalty trong gamification.config.js
export const HUNGER_PENALTY = [
  { below: 30, rate: 0.5 },
  { below: 50, rate: 0.75 },
];
export const hungerRate = (satiety) =>
  satiety == null ? 1 : ([...HUNGER_PENALTY].sort((a, b) => a.below - b.below).find((t) => satiety < t.below)?.rate ?? 1);
// Cấp tối thiểu của từng giai đoạn (khớp pet.stageMinLevel trong gamification.config.js)
export const STAGE_MIN_LEVEL = { egg: 1, baby: 2, teen: 8, adult: 15 };

// Bộ sưu tập thú cưng: tên, biểu tượng, tên kỹ năng để hiển thị. Cấp mở khóa và số liệu kỹ năng lấy từ server
// (pet.collection, theo pet.species trong gamification.config.js); khớp SPECIES trong three/Pet.jsx
export const PET_SPECIES = [
  { value: 'bunny', label: 'Thỏ Cúc Họa Mi', icon: '🐰', perkName: 'Chăm chỉ', desc: 'Thỏ trắng lông xù mặc áo len, lớn lên sẽ ôm bó cúc họa mi' },
  { value: 'dog', label: 'Cún Bông', icon: '🐶', perkName: 'Người làm vườn', desc: 'Cún Phốc Sóc trắng lông bông xù, mắt xanh tròn, tai dựng, hay vẫy đuôi và nhìn theo bạn' },
  { value: 'hamster', label: 'Bé Hamster', icon: '🐹', perkName: 'Tích trữ', desc: 'Hamster tròn ủm lông cam trắng, chơi cùng thì ôm hạt gặm phồng má' },
  { value: 'cat', label: 'Mèo Bông Tuyết', icon: '🐱', perkName: 'Lanh lợi', desc: 'Mèo con trắng muốt lông xù, mắt xanh lấp lánh, đeo nơ hồng chấm bi, hay giơ tay vẫy chào' },
];

// Ngăn trong tủ đồ thú cưng theo chỗ đeo (items.model_key); món mới chưa khai báo chỉ hiện ở ngăn Tất cả.
// Chỗ đeo thật (món nào thay món nào) do server quyết: pet.accessorySlots trong gamification.config.js
// (kính đeo ở mặt nên đeo kèm mũ được; poncho có cổ áo nên thay cả khăn/vòng cổ)
export const WARDROBE_GROUPS = [
  { id: 'head', label: 'Đầu & mặt', icon: '🎩', keys: ['acc_beanie', 'acc_crown_gold', 'acc_bow', 'acc_glasses', 'acc_halo', 'acc_star_glasses', 'acc_flower_crown'] },
  { id: 'neck', label: 'Quàng cổ', icon: '🧣', keys: ['acc_scarf', 'acc_bell', 'acc_ribbon_pink'] },
  { id: 'body', label: 'Áo & balo', icon: '🎒', keys: ['acc_poncho', 'acc_backpack', 'acc_wings'] },
];
export const wardrobeGroupOf = (modelKey) => WARDROBE_GROUPS.find((g) => g.keys.includes(modelKey))?.id ?? 'other';

// Thức ăn riêng từng loài (khớp pet.speciesFood trong gamification.config.js): chỉ đúng loài ăn được
export const SPECIES_FOOD = { food_carrot: 'bunny', food_bone: 'dog', food_seeds: 'hamster', food_fish: 'cat' };
export const foodFits = (species, modelKey) => !SPECIES_FOOD[modelKey] || SPECIES_FOOD[modelKey] === species;

// Bé còn non chỉ uống sữa, bé lớn hơn ăn được mọi món kể cả sữa (khớp pet.youngStages, pet.youngFood)
const YOUNG_STAGES = ['egg', 'baby'];
const YOUNG_FOOD = ['food_milk'];
export const isYoung = (stage) => YOUNG_STAGES.includes(stage);
export const isYoungFood = (modelKey) => YOUNG_FOOD.includes(modelKey);
export const stageCanEat = (stage, modelKey) => !isYoung(stage) || isYoungFood(modelKey);
// Cấp của bé bắt đầu ăn được mọi món
export const GROWN_LEVEL = STAGE_MIN_LEVEL.teen;

// Tên giai đoạn trưởng thành (pets.stage)
export const STAGE_LABELS = { egg: 'Sơ sinh', baby: 'Bé con', teen: 'Thiếu niên', adult: 'Trưởng thành' };

export const speciesLook = (id) => PET_SPECIES.find((s) => s.value === id) ?? PET_SPECIES[0];

// Mô tả kỹ năng khi mang theo bé (perk từ server)
export function perkText(perk) {
  if (!perk) return '';
  if (perk.type === 'xpBonus') return `+${perk.percent}% XP mỗi phiên học`;
  if (perk.type === 'coinBonus') return `+${perk.percent}% xu mỗi phiên học`;
  if (perk.type === 'extraWater') return `+${perk.drops} giọt nước tưới mỗi 25 phút học`;
  if (perk.type === 'petGrowthBonus') return `Thú cưng lớn nhanh hơn ${perk.percent}%`;
  return '';
}

// Bé đã giúp gì trong phiên vừa xong (companion trong kết quả POST /sessions/:id/finish)
export function companionResult(c) {
  if (!c) return '';
  if (c.bonusXp > 0) return `+${c.bonusXp} XP`;
  if (c.bonusCoins > 0) return `+${c.bonusCoins} xu`;
  if (c.extraWater > 0) return `+${c.extraWater} giọt nước tưới cây`;
  if (c.bonusGrowth > 0) return `thú cưng lớn thêm ${c.bonusGrowth} phút`;
  return '';
}

// Quà mốc thú cưng (khớp pet.milestones trong gamification.config.js). Mọi quà là vật phẩm độc quyền, không bán ở cửa
// hàng. icon = khóa icon 3D (vật phẩm hoặc ui_*), rarity: common | rare | epic | legendary (màu thẻ và nhãn)
export const PET_MILESTONES = [
  { level: 3, icon: 'food_paw_cookie', label: 'Bánh quy dấu chân', rarity: 'common', reward: { type: 'food', item: 'food_paw_cookie', amount: 2 } },
  { level: 5, icon: 'seed_rose_gold', label: 'Hạt hồng vàng', rarity: 'common', reward: { type: 'seed', item: 'seed_rose_gold', amount: 1 } },
  { level: 8, icon: 'acc_ribbon_pink', label: 'Nơ hồng chấm bi', rarity: 'rare', reward: { type: 'accessory', item: 'acc_ribbon_pink' } },
  { level: 10, icon: 'food_macaron', label: 'Macaron cầu vồng', rarity: 'common', reward: { type: 'food', item: 'food_macaron', amount: 2 } },
  { level: 12, icon: 'food_cake', label: 'Bánh kem sinh nhật', rarity: 'rare', reward: { type: 'food', item: 'food_cake', amount: 1 } },
  { level: 15, icon: 'seed_rainbow', label: 'Hạt cây cầu vồng', rarity: 'rare', reward: { type: 'seed', item: 'seed_rainbow', amount: 2 } },
  { level: 18, icon: 'ui_potion', label: '20 giọt nước thần', rarity: 'rare', reward: { type: 'water', amount: 20 } },
  { level: 20, icon: 'acc_crown_gold', label: 'Vương miện vàng', rarity: 'epic', reward: { type: 'accessory', item: 'acc_crown_gold' } },
  { level: 25, icon: 'acc_wings', label: 'Đôi cánh thiên thần', rarity: 'epic', reward: { type: 'accessory', item: 'acc_wings' } },
  { level: 30, icon: 'acc_star_glasses', label: 'Kính ngôi sao', rarity: 'epic', reward: { type: 'accessory', item: 'acc_star_glasses' } },
  { level: 35, icon: 'seed_moon_tulip', label: 'Hạt tulip ánh trăng', rarity: 'epic', reward: { type: 'seed', item: 'seed_moon_tulip', amount: 3 } },
  { level: 40, icon: 'acc_halo', label: 'Vầng hào quang', rarity: 'legendary', reward: { type: 'accessory', item: 'acc_halo' } },
  { level: 50, icon: 'acc_flower_crown', label: 'Vòng hoa cầu vồng', rarity: 'legendary', reward: { type: 'accessory', item: 'acc_flower_crown' } },
];
// Kiểu thẻ theo độ hiếm (bảng màu pastel của trang thú cưng)
export const RARITY = {
  common: { label: null, card: 'border-[#f6c6d6] bg-white', tile: 'bg-[#ffe8f0]', chip: '' },
  rare: { label: 'Hiếm', card: 'border-[#8fd0f5] bg-[#f0f9ff]', tile: 'bg-[#dff2ff]', chip: 'bg-[#3fa9e8] text-white' },
  epic: { label: 'Quý', card: 'border-[#c4a3f2] bg-gradient-to-r from-[#f6efff] to-[#fff0f8]', tile: 'bg-[#ece0ff]', chip: 'bg-[#8f5fd8] text-white' },
  legendary: {
    label: 'Huyền thoại',
    card: 'border-[#f5c542] bg-gradient-to-r from-[#fff6d6] via-[#ffefd0] to-[#ffe3ef] shadow-[0_0_14px_rgba(245,197,66,0.45)]',
    tile: 'bg-gradient-to-br from-[#fff2b8] to-[#ffd6e6]',
    chip: 'bg-gradient-to-r from-[#f5a623] to-[#ff6fa3] text-white',
  },
};

// Trò chơi trong khay "Chơi" ở trang Thú cưng: mỗi bé có trò riêng (id khớp hàm play() của mô hình trong three/*.js),
// cộng một trò chung. Chỉ là hoạt ảnh, không đổi dữ liệu. say: câu thông báo, {name} = tên thú cưng.
// minStage: trò cần bé đã lớn tới giai đoạn đó (thỏ từ teen mới ôm bó hoa).
export const PET_PLAYS = {
  bunny: [
    { id: 'give', icon: '💐', label: 'Tặng hoa', say: '{name} tặng bạn bó cúc họa mi!', minStage: 'teen' },
    { id: 'wave', icon: '👋', label: 'Vẫy tay', say: '{name} vẫy tay chào bạn' },
    { id: 'hop', icon: '🐇', label: 'Nhảy cao', say: '{name} nhảy cao thật cao!' },
  ],
  dog: [
    { id: 'fetch', icon: '🎾', label: 'Ném bóng', say: '{name} chạy đi nhặt bóng!' },
    { id: 'wag', icon: '🐕', label: 'Vẫy đuôi', say: '{name} vẫy đuôi tít mù' },
    { id: 'tilt', icon: '❓', label: 'Nghiêng đầu', say: '{name} nghiêng đầu: "Hả?"' },
  ],
  hamster: [
    { id: 'eat', icon: '🌻', label: 'Ăn hạt', say: '{name} gặm hạt hướng dương, má phồng to!' },
    { id: 'roll', icon: '🔄', label: 'Lăn tròn', say: '{name} lăn một vòng tròn vo' },
    { id: 'wave', icon: '👋', label: 'Vẫy tay', say: '{name} vẫy tay chào bạn' },
  ],
  cat: [
    { id: 'sit', icon: '🪑', label: 'Ngồi xuống', say: '{name} ngồi xuống ngoan ngoãn' },
    { id: 'yarn', icon: '🧶', label: 'Vờn len', say: '{name} vờn cuộn len say sưa' },
    { id: 'hello', icon: '👋', label: 'Vẫy chào', say: '{name} giơ tay vẫy chào bạn' },
    { id: 'tail', icon: '🐈', label: 'Ngoe nguẩy', say: '{name} ngoe nguẩy cái đuôi xù' },
  ],
};
const COMMON_PLAYS = [];
const EGG_PLAYS = [{ id: 'shake', icon: '🧺', label: 'Đưa nôi', say: '{name} cựa mình trong giỏ, ngủ ngon lành!' }];
const STAGE_ORDER = ['egg', 'baby', 'teen', 'adult'];

export function playsFor(species, stage) {
  if (stage === 'egg') return EGG_PLAYS;
  const own = (PET_PLAYS[species] ?? []).filter((p) => !p.minStage || STAGE_ORDER.indexOf(stage) >= STAGE_ORDER.indexOf(p.minStage));
  return [...own, ...COMMON_PLAYS];
}
