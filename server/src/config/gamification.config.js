/**
 * TẬP TIN: config/gamification.config.js – bảng hằng số của toàn bộ luật trò chơi hóa.
 * VAI TRÒ: chứa mọi con số chỉnh được: XP/xu mỗi phút, trần XP ngày, mốc chuỗi ngày, luật phiên học (tối thiểu,
 *   hỏi "còn học không", chuỗi phiên, tập trung sâu), thú cưng (loài, mở khóa, kỹ năng, độ no, quà mốc, chỗ đeo
 *   phụ kiện), cây trồng (bình nước, số lần tưới mỗi giai đoạn, héo, thu hoạch, mở rộng vườn, khu vực), cửa hàng.
 * HOẠT ĐỘNG: chỉ là dữ liệu; utils/rules.js và các service đọc các giá trị này để tính toán.
 * SỬA KHI: muốn đổi luật chơi (vd. xu mỗi phút, số lần tưới để ra hoa). LƯU Ý: một số bảng có bản sao phía client
 *   (client/src/data/gardenExpansion.js, gardenZones.js, gardenRules.js, petMilestones.js) – sửa ở đây thì sửa cả bên đó.
 */
// Mọi hằng số của luật trò chơi hóa nằm ở đây để chỉnh sau buổi kiểm thử với GVHD
// mà không phải sửa code xử lý.
const gamificationConfig = {
  // Tài khoản chạy demo bằng thời gian ảo (chỉ để trình diễn, không dùng cho người học thật): đồng hồ phiên học,
  // giờ nghỉ, câu hỏi "còn học không" và chuỗi phiên trôi nhanh timeScale lần (60: 1 giây thật = 1 phút ảo); server tính
  // phút học theo cùng tỉ lệ nên vẫn được ghi nhận và thưởng. Thời gian người dùng phản ứng (tự học tiếp sau 10 giây,
  // xác nhận trong 60 giây) vẫn là giây thật. Có thêm nút "Tua tới 1 ngày" (POST /api/users/me/demo/skip-day) và "Tua về 1 ngày" (POST .../rewind-day).
  demo: {
    emails: ['demo-nhanh@studygarden.vn'],
    timeScale: 60,
  },
  session: {
    defaultMinutes: 25,
    // Mốc thưởng: cứ bấy nhiêu phút học cộng dồn trong chuỗi là một mốc (thưởng chuyên cần, độ no, kỹ năng thêm nước).
    // Tính theo phút nên 1 phiên 100 phút và 4 phiên 25 phút được thưởng như nhau
    milestoneMinutes: 25,
    minValidMinutes: 5, // dừng sớm dưới mức này thì không tính
    // Chế độ Dòng chảy: hết giờ phiên mà người học còn tập trung thì chọn học tiếp, phiên kéo dài tối đa maxMinutes
    maxMinutes: 180,
    checkInEveryMinutes: null,
    checkInGraceMinutes: 5,
    // Giờ nghỉ tự tính theo số phút học của phiên (breaksFor trong rules.js, bản sao client/src/data/pomodoro.js):
    // nghỉ ngắn = 1 phút cho mỗi focusPerRest phút học; nghỉ dài = longFactor lần nghỉ ngắn, cứ khoảng longEveryMinutes
    // phút học thì tới một lần nghỉ dài. 25 phút -> nghỉ 5/15, dài sau 4 phiên; 50 phút -> nghỉ 10/20, dài sau 2 phiên
    breaks: { focusPerRest: 5, minShort: 3, maxShort: 20, longFactor: 2, minLong: 15, maxLong: 30, longEveryMinutes: 100, minSessions: 2, maxSessions: 10 },
    chain: {
      autoNextSeconds: 10,// tự mở phiên kế tiếp sau bấy nhiêu giây nếu người học không bấm nghỉ
      confirmFrom: 3, // từ phiên thứ 3 học liền không nghỉ thì phải xác nhận còn học (chống treo máy)
      confirmGraceSeconds: 60,
      gapSlackSeconds: 15, // trễ mạng/thao tác cho phép thêm sau thời gian chờ xác nhận
      // Nghỉ trong giờ cho phép thì vẫn giữ chuỗi: restPerMilestone phút cho mỗi mốc vừa học liền, tối đa maxRestMinutes,
      // không ít hơn giờ nghỉ dài (breaks ở trên)
      restPerMilestone: 5,
      maxRestMinutes: 30,
      // Thưởng chuyên cần của mốc thứ `from` trở đi trong chuỗi
      bonus: [
        { from: 2, coins: 5, water: 0 },
        { from: 3, coins: 10, water: 1 },
        { from: 4, coins: 15, water: 1 },
        { from: 6, coins: 25, water: 2 },
      ],
    },
    // Thưởng tập trung sâu theo độ dài phiên đã tắt: phiên dài đã được thưởng chuyên cần theo mốc (milestoneMinutes),
    // thưởng thêm ở đây sẽ thành thưởng hai lần
    deepFocus: [],
  },
  xp: {
    perMinute: 1,
    taskCompleted: 10,
    goalCompleted: 50,
    // Chống ăn gian khi tự bấm "xong": nhiệm vụ chỉ được thưởng khi đã có ít nhất bấy nhiêu phiên học hợp lệ gắn vào nó
    // (tasks.done_pomodoros); mục tiêu chỉ được thưởng khi có nhiệm vụ và mọi nhiệm vụ đều đạt điều kiện này.
    // Vẫn cho đánh dấu xong, chỉ là không có thưởng.
    minSessionsPerTask: 1,
    dailyCapFromSessions: 300,
  },
  coins: {
    minutesPerCoin: 5,
    streakMilestones: { 3: 10, 7: 30, 30: 100 }, // số ngày: số xu thưởng
  },
  level: {
    // Tổng XP cần để đạt cấp n = base * n * (n - 1)  =>  lên cấp n+1 cần thêm 100 * n XP
    base: 50,
    // Dữ liệu cấp độ nằm ở bảng levels (database/seed.sql sinh theo công thức trên); 
    // Xu thưởng khi lên cấp n = bonusCoinsPerLevel * n (cột levels.bonus_coins).
    bonusCoinsPerLevel: 5,
  },
  pet: {
    maxSatiety: 100,
    satietyLossPerDay: 20,// mỗi ngày trôi qua mà không học thì độ no giảm bấy nhiêu
    satietyPerMilestone: 10, // mỗi mốc session.milestoneMinutes phút học cộng bấy nhiêu độ no
    // Bé ở nhà (không mang theo) cũng đói dần nhưng chậm hơn và không tụt dưới mức sàn: cất bé về nhà không
    // "đóng băng" được độ no, mà nuôi nhiều bé cũng không bị phạt nặng. Bé nào trong bộ sưu tập cũng cho ăn được.
    homeSatietyLossPerDay: 10,
    homeSatietyFloor: 30,
    hungryBelow: 30,
    // Bé mang theo đói thì học kém hứng: độ no lúc xong phiên dưới `below` thì XP và xu của phiên (kể cả xu chuyên
    // cần) chỉ còn `rate` phần; xét bậc thấp nhất trước. Không giảm nước tưới, thưởng nhiệm vụ/mục tiêu/chuỗi ngày.
    // Khớp HUNGER_PENALTY trong client/src/data/petMilestones.js
    hungerPenalty: [
      { below: 30, rate: 0.5 }, // đói: còn 50%
      { below: 50, rate: 0.75 }, // dưới trung bình: còn 75%
    ],
    sadAfterIdleDays: 2,
    happyWithinDays: 1, 
    maxNameLength: 20,
    // Trang trí sân thú cưng: mỗi lần thu hoạch cây được 1 chậu hoa loại đó (vật phẩm loại decor, model_key =
    // keyPrefix + khóa hạt), đặt vào `spots` chỗ cố định trên sân (vị trí vẽ ở DECOR_SPOTS của client/three/PetScene.jsx)
    decor: { spots: 6, keyPrefix: 'decor_', harvestPrefix: 'decor_seed_', perHarvest: 1 },
    // Phong cảnh sân thú cưng (vật phẩm loại pet_theme, mua một lần); khóa khớp YARD_THEMES trong client/src/three/PetScene.jsx
    // Công trình cố định của sân (nhà, giếng, đài nước): mẫu đầu tiên miễn phí, mẫu khác là vật phẩm pet_landmark
    // (model_key = prefix + chỗ + '_' + mẫu, vd lm_house_igloo) mua một lần. Khớp LANDMARKS trong client/src/three/yardLandmarks.jsx
    landmarks: {
      prefix: 'lm_',
      slots: {
        house: ['kennel', 'mushroom', 'igloo', 'teepee'],
        well: ['classic', 'stone', 'flower'],
        fountain: ['classic', 'koi', 'birdbath'],
      },
    },
    yard: { themes: ['sakura', 'autumn', 'winter', 'lilac', 'rainbow'], defaultTheme: 'sakura', themePrefix: 'yard_' },
    // Bộ sưu tập thú cưng: mỗi bé mở khóa khi người dùng đạt cấp unlockLevel (cấp người dùng, không phải cấp thú cưng).
    // Mỗi bé là một dòng pets riêng (UNIQUE user_id + species) với tên, cấp trưởng thành, độ no, phụ kiện, quà mốc riêng;
    // tên mặc định là defaultName. pets.is_carried = bé đang mang theo:
    // chỉ bé này lớn lên khi học; bé ở nhà đói chậm hơn (homeSatiety*). Bé mang theo đi cùng phiên Pomodoro và có kỹ năng:
    //   xpBonus: +percent% XP của phiên học (vẫn tính trần XP theo ngày)
    //   extraWater: mỗi mốc session.milestoneMinutes phút học được thêm `drops` giọt nước vào bình tưới
    //   coinBonus: +percent% xu của phiên học
    //   petGrowthBonus: số phút học tính cho thú cưng lớn (growth_points) được cộng thêm percent%
    // Khớp SPECIES trong client/src/three/Pet.jsx và PET_SPECIES trong client/src/data/petMilestones.js
    // unfitAccessories: phụ kiện (items.model_key) không hợp dáng bé, không cho đeo; tủ đồ hiện mờ kèm lý do (unfitReason)
    species: [
      { id: 'bunny', unlockLevel: 1, defaultName: 'Bé Bông', perk: { type: 'xpBonus', percent: 10 }, unfitAccessories: [] },
      {
        id: 'dog', unlockLevel: 3, defaultName: 'Cún Con', perk: { type: 'extraWater', drops: 2 },
        // cún dài người, lông bờm ngực dày: poncho dựng theo cổ thành cái váy trùm kín chân trước;
        // balo nằm ngang trên lưng bốn chân, quai đeo lọt thỏm trong lông trông như cục gù
        unfitAccessories: ['acc_poncho', 'acc_backpack'],
        unfitReason: 'Cún đi bốn chân, lông bờm dày nên áo poncho trùm kín chân, balo đeo lên lưng trông như cục gù',
      },
      { id: 'hamster', unlockLevel: 6, defaultName: 'Hami', perk: { type: 'coinBonus', percent: 50 }, unfitAccessories: [] },
      {
        id: 'cat', unlockLevel: 9, defaultName: 'Tuyết', perk: { type: 'petGrowthBonus', percent: 50 },
        // mèo có sẵn nơ hồng chấm bi trên tai: thêm nơ đỏ thành hai nơ, mũ len thì nơ đâm xuyên qua mũ;
        // balo trên lưng bốn chân bị đuôi to xù che, quai thòng dưới ngực
        unfitAccessories: ['acc_bow', 'acc_beanie', 'acc_backpack'],
        unfitReason: 'Mèo đã có sẵn nơ hồng trên tai nên đội thêm đồ bị vướng nơ; mèo đi bốn chân nên balo bị đuôi che, quai thòng dưới ngực',
      },
    ],
    defaultSpecies: 'bunny',
    // Thức ăn riêng từng loài (items.model_key -> loài ăn được): no hơn đồ ăn chung cùng giá nhưng chỉ đúng loài đó ăn.
    // Món không có trong bảng này (sữa, bánh quy, bữa tiệc, quà mốc...) thì bé nào cũng ăn được.
    // Khớp SPECIES_FOOD trong client/src/data/petMilestones.js
    speciesFood: { food_carrot: 'bunny', food_bone: 'dog', food_seeds: 'hamster', food_fish: 'cat' },
    // Bé còn non (các giai đoạn youngStages) chỉ ăn được các món trong youngFood; bé lớn hơn cũng ăn được những món này.
    // Khớp YOUNG_STAGES, YOUNG_FOOD trong client/src/data/petMilestones.js
    youngStages: ['egg', 'baby'],
    youngFood: ['food_milk'],
    // Chỗ đeo của từng phụ kiện (items.model_key): mỗi bé đeo cùng lúc nhiều món, mỗi chỗ một món; đeo món mới
    // thì tự tháo món đang chiếm cùng chỗ. Một món có thể chiếm nhiều chỗ (poncho có cổ áo nên chiếm cả cổ).
    // Món chưa khai báo chiếm chỗ 'other' (một món mỗi lúc). Khớp WARDROBE_GROUPS trong client/src/data/petMilestones.js
    accessorySlots: {
      acc_beanie: ['head'],
      acc_crown_gold: ['head'],
      acc_bow: ['head'],
      acc_glasses: ['face'],
      acc_star_glasses: ['face'],
      acc_flower_crown: ['head'],
      acc_scarf: ['neck'],
      acc_bell: ['neck'],
      acc_ribbon_pink: ['neck'],
      acc_poncho: ['body', 'neck'],
      acc_backpack: ['body'],
      acc_wings: ['body'],
      acc_halo: ['halo'], // lơ lửng trên đầu, đeo kèm mũ/vương miện được
    },
    // Cấp thú cưng = 1 + số giờ học / hoursPerLevel. Đạt cấp mốc thì nhận thưởng một lần (khớp client/src/data/petMilestones.js)
    hoursPerLevel: 1,
    // Giai đoạn (pets.stage) suy ra từ cấp thú cưng, chỉ là cột lưu sẵn: đạt cấp tối thiểu nào thì vào giai đoạn đó.
    // pets.growth_points = tổng phút học đã tính cho thú cưng (cấp = 1 + growth_points / 60 / hoursPerLevel)
    stageMinLevel: { egg: 1, baby: 2, teen: 8, adult: 15 },
    // Loại quà: seed/food (vào kho, amount cái), accessory (phụ kiện, sở hữu 1), water (giọt nước thần cộng thẳng vào
    // bình tưới, không vượt dung tích), coins (vẫn hỗ trợ nhưng hiện không dùng). Độ hiếm hiển thị ở PET_MILESTONES
    // (client/src/data/petMilestones.js).
    milestones: [
      { level: 3, reward: { type: 'food', item: 'food_paw_cookie', amount: 2 } },
      { level: 5, reward: { type: 'seed', item: 'seed_rose_gold', amount: 1 } },
      { level: 8, reward: { type: 'accessory', item: 'acc_ribbon_pink' } }, 
      { level: 10, reward: { type: 'food', item: 'food_macaron', amount: 2 } },
      { level: 12, reward: { type: 'food', item: 'food_cake', amount: 1 } },
      { level: 15, reward: { type: 'seed', item: 'seed_rainbow', amount: 2 } },
      { level: 18, reward: { type: 'water', amount: 20 } },
      { level: 20, reward: { type: 'accessory', item: 'acc_crown_gold' } },
      { level: 25, reward: { type: 'accessory', item: 'acc_wings' } },
      { level: 30, reward: { type: 'accessory', item: 'acc_star_glasses' } },
      { level: 35, reward: { type: 'seed', item: 'seed_moon_tulip', amount: 3 } },
      { level: 40, reward: { type: 'accessory', item: 'acc_halo' } },
      { level: 50, reward: { type: 'accessory', item: 'acc_flower_crown' } },
    ],
  },
  plant: {
    // Giai đoạn theo số lần tưới hợp lệ (cột plants.watered_sessions). Chăm đều mỗi ngày một lần thì ~10 ngày ra hoa.
    stageWaterings: { seed: 0, sprout: 1, young: 3, mature: 6, bloom: 10 },
    moistHours: 24, 
    thirstyAfterDays: 2, 
    witherAfterDays: 3, 
    regressEveryDays: 3, // đang héo, cứ thêm bấy nhiêu ngày thì thụt một giai đoạn; hết giai đoạn để thụt thì cây chết
    // Bình nước tưới (cột users.water): học thì có nước, tưới mỗi cây tốn 1 giọt
    water: {
      minutesPerDrop: 10, // mỗi 10 phút học cộng dồn trong chuỗi được 1 giọt
      taskDone: 1,
      goalDone: 3,
      capacity: 30, // bình đầy thì nước thêm bị bỏ
      perPlant: 1,
    },
    // Thu hoạch cây đã ra hoa: nhận nông sản (xem nhóm market), cây quay về giai đoạn resetStage để ra hoa lại.
    // coinRate/minCoins: giá bán lẻ nông sản = giá hạt x coinRate (làm tròn, tối thiểu minCoins), ghi vào items.price
    harvest: { coinRate: 1.5, resetStage: 'young', minCoins: 10 },
    // Khu vườn hình chữ nhật (tối đa 15 x 9 ô). Cấp độ quyết định vùng cols x rows ở giữa được mở khóa,
    // tọa độ ô tính từ tâm khu vườn. Khớp client/src/data/gardenExpansion.js
    expansion: [
      { level: 1, cols: 7, rows: 5 },
      { level: 3, cols: 9, rows: 7 },
      { level: 5, cols: 13, rows: 7 },
      { level: 8, cols: 15, rows: 9 },
    ],
    // Ô sát công trình trang trí (lâu đài, chòi, đài phun, nhà nấm) không trồng được.
    // Ô không cho trồng trong khu vườn chính. Hiện không có công trình trang trí nên không chặn ô nào;
    // giữ lại để dùng nếu sau này đặt vật trang trí trong vườn.
    blockedSlots: [],
    mainZone: 'main', // giá trị cột plants.zone của khu vườn chính
    // Khu vực mở rộng ngoài khu vườn chính, mỗi khu mở khóa ở một cấp, cols x rows ô. Khớp client/src/data/gardenZones.js
    zones: [
      { id: 'lake', level: 10, cols: 5, rows: 7 },
      { id: 'forest', level: 12, cols: 5, rows: 7 },
      { id: 'meadow', level: 15, cols: 11, rows: 5 },
      { id: 'mountain', level: 20, cols: 9, rows: 5 },
    ],
  },
  // Trang trí khu vườn bằng xu (cửa hàng): công trình (loại vật phẩm garden_decor) đặt lên ô đất đã mở khóa như gieo
  // cây, chiếm footprint [rộng, sâu] ô tính từ ô góc (x, y) (món chưa khai báo chiếm 1 ô), cất thì trả lại kho đồ;
  // phong cảnh (loại garden_theme, model_key = themePrefix + khóa) mua một lần dùng mãi, khóa defaultTheme miễn phí.
  // Khóa phong cảnh khớp THEMES trong client/src/three/GardenScene.jsx; footprint khớp client/src/data/gardenDecor.js
  gardenDecor: {
    footprint: {
      garden_cottage: [2, 2],
      garden_windmill: [2, 2],
      garden_mushroom_house: [2, 2],
      garden_scarecrow: [1, 1],
      garden_bench: [1, 1],
      garden_lamp: [1, 1],
    },
    themes: ['spring', 'autumn', 'winter', 'sakura'],
    defaultTheme: 'spring',
    themePrefix: 'theme_',
  },
  shop: {
    // phụ kiện và phong cảnh chỉ mua 1 và không mua lại
    uniqueCategories: ['accessory', 'garden_theme', 'pet_theme', 'pet_landmark'],
    // Đồ trang trí và phong cảnh chỉ bán trong khay Trang trí của trang tương ứng (Khu vườn / Thú cưng), không hiện ở Cửa hàng;
    // vẫn mua qua POST /api/shop/purchases
    trayOnlyCategories: ['decor', 'garden_decor', 'garden_theme', 'pet_theme', 'pet_landmark'],
    retiredCategories: ['pot'], // loại của tính năng đã bỏ, chỉ còn dòng cũ trong CSDL: trang quản trị không hiện, không mở bán lại
    maxQuantityPerPurchase: 20, // thức ăn, hạt giống mua tối đa bấy nhiêu mỗi lần; phụ kiện chỉ mua 1 và không mua lại
    maxOwnedPerItem: 999, // giới hạn số lượng sở hữu một vật phẩm (cột inventories.quantity)
  },
  // Xem quảng cáo nhận xu (chiến dịch do admin đăng): giới hạn để xu vẫn chủ yếu đến từ việc học
  ads: {
    maxViewsPerDay: 3, // mỗi người được thưởng tối đa bấy nhiêu lượt xem mỗi ngày (mọi chiến dịch cộng lại)
    slackSeconds: 2, // dung sai khi kiểm tra đã xem đủ thời lượng (độ trễ mạng)
    expireMinutes: 30, // lượt xem bắt đầu quá lâu mà chưa báo xem xong thì không thưởng nữa
  },
  // Nạp xu bằng tiền: thanh toán GIẢ LẬP (đồ án không kết nối cổng thanh toán thật)
  topup: {
    codePrefix: 'SG', // mã giao dịch: SG + 8 ký tự
    expireMinutes: 15, // giao dịch chờ thanh toán quá hạn thì không xác nhận được nữa
    gatewayTimeoutSeconds: 20, // chờ cổng MoMo/ZaloPay trả lời tối đa bấy nhiêu giây
    maxPendingPerUser: 3, // số giao dịch đang chờ tối đa của một người
  },
  // Liên hệ thuê quảng cáo (trang công khai /advertise, không cần đăng nhập): giới hạn để chống gửi tràn
  contact: {
    maxPerEmailPerDay: 3, // một email gửi tối đa bấy nhiêu yêu cầu trong 24 giờ
    // tổng số yêu cầu mọi người gửi trong 1 giờ (chặn gửi tràn; không giới hạn theo IP vì qua proxy của Vite mọi
    // request đều mang IP 127.0.0.1)
    maxPerHour: 30,
    // khoảng ngân sách cho đối tác chọn (khóa lưu ở ad_inquiries.budget)
    budgets: [
      { key: 'under5m', label: 'Dưới 5 triệu đồng' },
      { key: '5to20m', label: '5 – 20 triệu đồng' },
      { key: '20to50m', label: '20 – 50 triệu đồng' },
      { key: 'over50m', label: 'Trên 50 triệu đồng' },
      { key: 'unknown', label: 'Chưa xác định' },
    ],
    // Admin trả lời yêu cầu bằng email (Quản trị > Liên hệ QC): độ dài thư, chống bấm gửi hai lần cùng một nội dung
    reply: {
      subjectMax: 200,
      bodyMin: 10,
      bodyMax: 5000,
      duplicateWindowMinutes: 10, // cùng nội dung gửi lại cho cùng yêu cầu trong bấy nhiêu phút thì coi là bấm trùng
      maxPerInquiryPerDay: 10, // mỗi yêu cầu nhận tối đa bấy nhiêu thư mỗi ngày
    },
  },
  // Chống dò mật khẩu và gửi email tràn (đếm trong bộ nhớ server, khởi động lại thì đếm lại)
  auth: {
    maxLoginFailures: 5, // sai mật khẩu bấy nhiêu lần liên tiếp với một email thì tạm khóa đăng nhập email đó
    loginLockMinutes: 15, // thời gian tạm khóa đăng nhập
    maxMailsPerHour: 3, // một email nhận tối đa bấy nhiêu thư đặt lại mật khẩu / xác minh trong 1 giờ
    verifyCodeMinutes: 10, // mã xác minh email (6 chữ số) có hiệu lực ít nhất bấy nhiêu phút (tối đa gấp đôi)
    maxCodeFailures: 5, // nhập sai mã bấy nhiêu lần thì phải chờ loginLockMinutes phút (chống dò mã)
  },
  // Quà sự kiện: bấm phát hai lần liền (cùng tên) trong khoảng này thì từ chối lần sau để không phát trùng
  gifts: {
    duplicateWindowMinutes: 10,
  },
  // Trang quản trị
  admin: {
    pageSize: 20, // số dòng mỗi trang danh sách tài khoản / giao dịch
    statsDays: 14, // số ngày của biểu đồ thống kê hệ thống
    // Thống kê doanh thu nạp xu: các kỳ chọn được (ngày tính theo ngày, 12m gộp theo tháng) và số người nạp nhiều nhất
    revenueRanges: { '7d': 7, '30d': 30, '90d': 90, '12m': 12 },
    revenueDefaultRange: '30d',
    revenueTopPayers: 5,
  },
  // Chợ nông sản: thu hoạch cây được nông sản (vật phẩm loại `produce`, khóa crop_<tên hạt bỏ "seed_">) chứ không được
  // xu ngay; nông sản đem bán ở Chợ lấy xu theo giá items.price của từng món (admin chỉnh ở trang Quản trị > Vật phẩm;
  // giá ban đầu = xu thu hoạch cũ harvestCoins). Mỗi lần bán ghi bảng produce_sales và rewards loại `market`.
  market: {
    category: 'produce',
    keyPrefix: 'crop_', // seed_rose -> crop_rose
    perHarvest: 1, // mỗi lần thu hoạch một cây được bấy nhiêu nông sản
    maxSellPerTrade: 99, // bán tối đa bấy nhiêu món mỗi lần
  },
  // Thống kê (Đợt 4): tính bằng truy vấn tổng hợp study_sessions và rewards, không có bảng riêng
  stats: {
    maxRangeDays: 92, // GET /api/stats/days lấy tối đa bấy nhiêu ngày một lần (đủ một quý / lịch 3 tháng)
    topGoals: 5, // số mục tiêu học nhiều nhất hiện trong thống kê tuần
  },
  leaderboard: {
    topSize: 10, // số người hiện trong mỗi bảng xếp hạng (người xem ngoài top vẫn thấy hạng của mình)
  },
};

export default gamificationConfig;
