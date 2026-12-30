// Nội dung bảng "Luật chơi" (nút ? cạnh tiêu đề trang Khu vườn và Thú cưng). Số liệu khớp
// server/src/config/gamification.config.js (plant.*, pet.*); đổi luật thì sửa cả hai nơi.
import { MOIST_HOURS, WATER } from './gardenRules.js';
import { HOURS_PER_LEVEL, HUNGER_PENALTY, PET_MILESTONES, SATIETY, STAGE_MIN_LEVEL } from './petMilestones.js';

export const GARDEN_RULES = [
  {
    icon: '💧',
    title: 'Lấy nước tưới',
    items: [
      `Học Pomodoro: cứ ${WATER.minutesPerDrop} phút học được 1 giọt, phút lẻ dồn sang phiên sau trong cùng chuỗi.`,
      `Xong một nhiệm vụ +${WATER.taskDone} giọt, xong một mục tiêu +${WATER.goalDone} giọt (chỉ khi đã học phiên cho nhiệm vụ đó).`,
      'Mang theo Cún Bông: thêm 2 giọt mỗi 25 phút học. Học bền từ 75 phút trong một chuỗi còn được thêm nước chuyên cần.',
      'Bình chứa tối đa 30 giọt, đầy thì phần dư bị bỏ.',
    ],
  },
  {
    icon: '🌱',
    title: 'Gieo hạt',
    items: [
      'Mở Túi đồ, kéo hạt thả vào ô trống (ô sáng xanh là gieo được).',
      'Gieo hàng loạt: bấm vào một hạt trong Túi đồ, rồi nhấn giữ và kéo qua các ô cỏ trống, thả tay để gieo.',
      'Lên cấp để mở thêm ô; các khu mở rộng mở ở cấp 10 (Hồ nước), 12 (Rừng thông), 15 (Đồi hoa), 20 (Núi đá).',
      'Hạt mua ở Cửa hàng; vài loại hạt đặc biệt chỉ có từ quà mốc của thú cưng.',
    ],
  },
  {
    icon: '🚿',
    title: 'Tưới và lớn lên',
    items: [
      `Mỗi lần tưới tốn ${WATER.perPlant} giọt. Tưới xong đất ẩm ${MOIST_HOURS} giờ, trong lúc đó tưới lại không tính thêm.`,
      'Cây lớn theo số lần tưới: Nảy mầm (1 lần) → Cây non (3) → Trưởng thành (6) → Ra hoa (10). Tưới đều mỗi ngày khoảng 10 ngày là ra hoa.',
      'Nút "Tưới tất cả" ưu tiên cây héo rồi tới cây khát, hết nước thì dừng.',
    ],
  },
  {
    icon: '🥀',
    title: 'Khát nước, héo và chết',
    items: [
      '2 ngày không tưới: cây khát nước (chỉ cảnh báo).',
      '3 ngày không tưới: cây héo, ngừng lớn. Tưới một lần là hồi lại (lần đó không tính lớn).',
      'Đang héo mà cứ thêm 3 ngày không tưới thì cây thụt lại một giai đoạn.',
      'Đã thụt về Nảy mầm mà thêm 3 ngày nữa vẫn không tưới thì cây chết: không cứu được và mất luôn hạt giống.',
      'Số ngày bỏ bê tới khi chết: Hạt và Nảy mầm 6, Cây non 9, Trưởng thành 12, Ra hoa 15.',
    ],
  },
  {
    icon: '🪙',
    title: 'Thu hoạch',
    items: [
      'Cây ra hoa (không héo) thu hoạch được 1 nông sản cùng loại (bó hoa hồng, bó tulip, cành anh đào...) vào kho, đem ra Chợ bán lấy xu.',
      'Thu hoạch xong cây về giai đoạn Cây non để ra hoa tiếp, thu hoạch được nhiều lần.',
      'Mỗi lần thu hoạch còn được 1 chậu hoa cùng loại để trang trí sân thú cưng.',
      'Nhổ cây thì không được hoàn hạt.',
    ],
  },
  {
    icon: '🧺',
    title: 'Chợ nông sản',
    items: [
      'Bấm Chợ để bán nông sản đã thu hoạch lấy xu. Mỗi loại nông sản có giá riêng, cây càng quý bán càng được nhiều xu.',
      'Chọn số lượng muốn bán (hoặc Tất cả) rồi bấm Bán, xu cộng ngay vào tài khoản.',
    ],
  },
  {
    icon: '🏡',
    title: 'Trang trí khu vườn',
    items: [
      'Mua công trình (nhà gỗ, cối xay gió, nhà nấm, bù nhìn, ghế, đèn lồng) và phong cảnh (Thu, Đông, Anh đào) bằng xu ngay trong khay Trang trí (không bán ở Cửa hàng). Phong cảnh Xuân có sẵn.',
      'Nút Trang trí: bấm phong cảnh đã có để đổi; phong cảnh chưa mua thì được xem thử.',
      'Bấm một công trình trong kho rồi bấm vào vườn để đặt (nhà, cối xay, nhà nấm chiếm 2×2 ô; vùng xanh là đặt được). Công trình chiếm ô nên ô đó không gieo hạt được.',
      'Bấm vào công trình trong vườn để dời chỗ hoặc cất vào kho (không mất món).',
    ],
  },
];

export const PET_RULES = [
  {
    icon: '📈',
    title: 'Lớn lên',
    items: [
      `Bé đang mang theo lớn lên khi bạn học: cứ ${HOURS_PER_LEVEL} giờ học là lên 1 cấp.`,
      'Giai đoạn: Sơ sinh (ngủ trong giỏ, cấp 1) → Bé con (cấp 2) → Thiếu niên (cấp 8) → Trưởng thành (cấp 15).',
    ],
  },
  {
    icon: '🍽️',
    title: 'Độ no và tâm trạng',
    items: [
      `Độ no tối đa 100, bé đang mang theo giảm ${SATIETY.lossPerDay} mỗi ngày; cứ 25 phút học +${SATIETY.perMilestone}. Cho ăn đồ trong kho để tăng thêm.`,
      `Bé còn non (Sơ sinh, Bé con) chỉ uống được sữa; từ cấp ${STAGE_MIN_LEVEL.teen} của bé (Thiếu niên) mới ăn được các món khác.`,
      `Dưới ${SATIETY.hungryBelow} độ no thì bé đói. 2 ngày không học thì bé buồn; vừa học hôm nay hoặc hôm qua thì bé vui.`,
      `Bé mang theo đói thì bạn học kém hứng: độ no ${HUNGER_PENALTY.map((t) => `dưới ${t.below} chỉ nhận ${t.rate * 100}%`).join(', ')} XP và xu của phiên học. Cho bé ăn no để nhận đủ thưởng.`,
      `Bé ở nhà cũng đói dần nhưng chậm hơn (${SATIETY.homeLossPerDay} mỗi ngày) và không tụt dưới ${SATIETY.homeFloor}. Trong khay Cho ăn, chọn bé muốn cho ăn, kể cả bé đang ở nhà.`,
    ],
  },
  {
    icon: '🐾',
    title: 'Bộ sưu tập và mang theo',
    items: [
      'Mở thêm bé theo cấp của bạn: Thỏ (cấp 1), Cún (cấp 3), Hamster (cấp 6), Mèo (cấp 9). Mỗi loài nuôi được một bé.',
      'Mỗi lúc mang theo một bé: bé học cùng bạn ở trang Mục tiêu và dùng kỹ năng riêng.',
      'Kỹ năng: Thỏ +10% XP mỗi phiên · Cún +2 giọt nước mỗi 25 phút học · Hamster +50% xu mỗi phiên · Mèo lớn nhanh hơn 50%.',
    ],
  },
  {
    icon: '🤗',
    title: 'Chơi đùa và ăn mừng',
    items: [
      'Chạm vào bé để bé phản ứng: xoa đầu thì bé dụi đầu, chạm tai thì lắc đầu, chạm mũi thì hắt xì, cù bụng thì cười lăn, chạm lưng thì xoay vòng đuổi đuôi, chạm chân thì nhún nhảy.',
      'Khi bạn xong phiên, nhiệm vụ, mục tiêu, lên cấp hay đạt chuỗi ngày, bé sẽ ăn mừng cùng bạn (bé chỉ ăn mừng việc học). Thành tích lúc bé vắng mặt, bé ăn mừng bù khi bạn ghé sân.',
    ],
  },
  {
    icon: '🪴',
    title: 'Trang trí sân',
    items: [
      'Mỗi lần thu hoạch một cây ra hoa ở Khu vườn, bạn nhận thêm 1 chậu hoa cùng loại.',
      'Mua thêm đồ trang trí bằng xu ngay trong khay Trang trí (không bán ở Cửa hàng): đèn lồng, ghế gỗ, bù nhìn, nhà nấm mini, cối xay gió mini.',
      'Bấm Trang trí để đặt đồ vào các chỗ trên sân (mỗi chỗ một món). Cất đi thì món đó về lại kho, đặt lại lúc nào cũng được.',
      'Phong cảnh sân: Anh đào có sẵn; Mùa thu, Sân tuyết, Hoa tím, Cầu vồng phải mua bằng xu (một lần, ngay trong khay Trang trí) mới đổi được. Chưa mua thì chỉ xem thử.',
      'Công trình sân: nhà (chuồng gỗ, nhà nấm, nhà tuyết, lều cắm trại), giếng (mái hồng, đá, hoa) và đài nước (đài phun, ao cá koi, bồn tắm chim). Mẫu gốc có sẵn, mẫu khác mua một lần bằng xu rồi đổi qua lại tùy thích.',
    ],
  },
  {
    icon: '🎁',
    title: 'Quà mốc',
    items: [
      `Bé đạt cấp mốc thì nhận quà một lần (${PET_MILESTONES.length} mốc từ cấp ${PET_MILESTONES[0].level} tới ${PET_MILESTONES.at(-1).level}).`,
      'Quà là vật phẩm độc quyền không bán ở cửa hàng: đồ ăn, hạt giống hiếm, phụ kiện đặc biệt và nước thần.',
      'Mỗi bé có quà mốc riêng.',
    ],
  },
  {
    icon: '👗',
    title: 'Tủ đồ',
    items: [
      'Bé đeo cùng lúc nhiều phụ kiện, mỗi chỗ (đầu, mặt, cổ, người) một món; đeo món mới thì món cùng chỗ tự tháo.',
      'Một vài món không hợp với dáng bé (hiện mờ "Không hợp") nên không đeo được.',
      'Nút "Đang đi dạo / Đứng yên" để bé đứng yên trước sân cho dễ ngắm.',
    ],
  },
  {
    icon: '🎮',
    title: 'Chơi với bé',
    items: ['Mỗi bé có trò chơi riêng (chỉ là hoạt ảnh vui, không đổi chỉ số). Chạm vào bé để bé nhảy lên.'],
  },
];
