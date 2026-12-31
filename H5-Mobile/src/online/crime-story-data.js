// Pure data & state rules for the single-player crime campaign 《全城就这一辆》.
// Decoupled from Three.js and DOM so node:test can verify payout math,
// idempotent ledger transitions, branching consequences, and endings directly.
const CrimeStoryData = (() => {
  const TOTAL_BUDGET = 26400;

  const ACTS = [
    { id: 1, title: '车在谁手上', range: [0, 3], budget: 3600, day: '周一 — 周二', perk: '洗车铺地沟、专属金漆与共用车房' },
    { id: 2, title: '我们有钱了', range: [4, 7], budget: 5800, day: '周二 — 周三', perk: '商场吊车/专梯权限与劫库免费试装' },
    { id: 3, title: '分赃最伤感情', range: [8, 11], budget: 7400, day: '周三 — 周四', perk: '临时车房、舞厅侧台与双人领航' },
    { id: 4, title: '这条街归谁', range: [12, 15], budget: 9600, day: '周四 — 周五', perk: '海湾降落点、复原车与三大结局据点' }
  ];

  const ROLES = {
    lu: {
      id: 'lu', name: '陆响', title: '汽车工程系学生', color: '#ffca3a',
      ability: '精准转向', abilityHint: '短时高响应过弯与车身稳定',
      shirt: 0xffae22, pants: 0x263a51, hair: 0x202530
    },
    qiao: {
      id: 'qiao', name: '乔九', title: '九湾会当家', color: '#ff6d91',
      ability: '阿保增援', abilityHint: '派阿保开拖车挡追兵或侧面掩护',
      shirt: 0x7d1e3f, pants: 0x181c28, hair: 0x1c141a
    },
    shao: {
      id: 'shao', name: '邵正', title: '刑警队长', color: '#56c6ff',
      ability: '封控调车', abilityHint: '调度巡逻车封路改道，障碍跨视角保留',
      shirt: 0x1d4d82, pants: 0x152233, hair: 0x333942
    },
    liang: {
      id: 'liang', name: '梁万钧', title: '万钧资本董事长', color: '#d7a9ff',
      ability: '预算便利', abilityHint: '动用公司预算叫来吊车、专梯或包场',
      shirt: 0x433554, pants: 0x1f1d28, hair: 0x7f858f
    },
    su: {
      id: 'su', name: '苏禾', title: '车队工程师', color: '#69f0ae',
      ability: '双人领航', abilityHint: '提供精准过弯路线与瞬时修正提示',
      shirt: 0x1f6e5c, pants: 0x222c38, hair: 0x261d1c
    }
  };

  // Coordinates anchored to Software Park D4 (-165.18, 191.83) and real districts in atlas.js.
  // Short, exciting 90m-220m legs inside each act keep mobile driving crisp without empty commutes.
  const LANDMARKS = {
    d4Stage: { label: '软件园 D4 · 毕业车展', x: -165.18, z: 191.83, a: 1.58 },
    d4Track: { label: 'D4 东口试车道', x: -80, z: 191.83, a: 1.58 },
    d4Apex: { label: '锦江弯道海报点', x: 10, z: 222, a: 2.35 },
    d4Light: { label: '红灯路口 · 双金车相遇', x: 16, z: 292, a: 3.14 },
    d4Press: { label: '梁总发布会外场', x: -62, z: 335, a: -1.57 },
    bridgeLock: { label: '锦江绿道 · 警车封桥', x: 17.1, z: 247.5, a: 0.0 },
    friendTent: { label: '车友改装棚', x: -120, z: 286, a: -1.57 },
    towIntercept: { label: '市场棚顶近路', x: -195, z: 256, a: -2.0 },
    unloadYard: { label: '卸车场', x: -245, z: 205, a: 0.45 },
    alleySplit: { label: '街口记者拦截区', x: -198, z: 158, a: 1.1 },
    washShop: { label: '方姨洗车铺 · 地沟', x: -158, z: 170, a: 0.0 },
    // Ch03 Police / Switch set-pieces
    policeStart: { label: '颁奖台外 · 警车出发', x: -135, z: 192, a: 1.58 },
    policeSplit: { label: '河岸分岔封控点', x: -35, z: 205, a: 1.58 },
    policeBridge: { label: '大桥北口封锁点', x: 17, z: 245, a: 3.14 },
    policeGarage: { label: '车库坡道封锁点', x: -95, z: 265, a: -1.57 },
    fakeAppraiser: { label: '假鉴定车拦截点', x: 10, z: 310, a: 2.9 },
    luBreachStart: { label: '陆响突围起点', x: -155, z: 250, a: 1.2 },
    loadingDock: { label: '展车装卸区', x: -65, z: 195, a: 0.0 },
    // Ch08 Heist set-pieces
    galaStage: { label: '双塔庆典升降台', x: -162, z: 185, a: 1.58 },
    galaCorridor: { label: '员工疏散门 / 车道', x: -90, z: 202, a: 1.58 },
    heistCraneExit: { label: '吊车飞跃落地口', x: -18, z: 258, a: 2.5 },
    heistLiftExit: { label: '专梯地库出口', x: -92, z: 282, a: 3.14 },
    riverAmbush: { label: '河岸接应区', x: 25, z: 315, a: -1.8 },
    hallLift: { label: '舞厅后场升降台', x: -140, z: 288, a: -0.9 },
    // Ending locations (Ch16)
    endShop: { label: '老洗车铺 · 合作社', x: -175, z: 172, a: 0 },
    endTower: { label: '双塔地库 · 新房东', x: -115, z: 172, a: 0 },
    endStage: { label: '直播舞台 · 公开真相', x: -145, z: 240, a: 3.14 },
    // Landmark spots for other chapters
    clubHall: { label: '九湾会舞厅', x: -135, z: 285, a: -1.2 },
    harborDock: { label: '南湾码头', x: 18, z: 330, a: 3.14 },
    expoHall: { label: '新国际会展鉴定场', x: -55, z: 332, a: -1.57 },
    skpMall: { label: '万钧商业中心', x: -102, z: 230, a: 1.2 },
    oldGarage: { label: '共用改装车房', x: -158, z: 205, a: 1.58 }
  };

  const ENDINGS = {
    coop: {
      id: 'coop', title: '一人一把钥匙', landmark: 'endShop', spot: '老洗车铺',
      summary: '方姨把名册摊在引擎盖上，商户成立合作社。梁万钧戴着当年那顶假发来应聘，先从擦轮毂开始。',
      perk: '共用改装院与伙伴接应永久生效'
    },
    landlord: {
      id: 'landlord', title: '恭喜当上房东', landmark: 'endTower', spot: '双塔地库',
      summary: '你和梁令仪拿下经营权，换取旧户长期租约。第一个来投诉停车费的，正是你的母亲方姨。',
      perk: '高层办公室、专用车位与车库直达永久生效'
    },
    broadcast: {
      id: 'broadcast', title: '全城都看见了', landmark: 'endStage', spot: '直播舞台',
      summary: '三辆金车的旧镜头投上大屏，邵正交出签字页叫停交割。鲍一帆高喊「全球仅此一次」，身后却冒出三家重播标。',
      perk: '车队冠名权与复原赛车表演赛永久生效'
    }
  };

  const CHAPTERS = [
    {
      num: 1, id: 'ch01', act: 1, day: '周一', title: '全城就这一辆', role: 'lu', roles: ['lu'],
      budget: 600, playable: 'full', rewardNote: '解锁洗车铺地沟与专属金漆',
      hook: '毕业车展上领到「全球唯一」金车，开出校门第一个红灯就撞见第二辆。',
      twist: '你以为自己造了台假车，举升车底却擦出了冠军当年的鱼形补焊。',
      stages: [
        { id: 'ignite', label: '坐进金车并点火起步', payout: 100, spot: 'd4Stage', radius: 14, mode: 'action', actionText: '点火领车 +100',
          speaker: '陆响', line: '梁总，上星期替您布线的工钱什么时候结？', sub: '车载大屏跳出「实习工资已到账 +100」，彩纸吹上了梁总假发。' },
        { id: 'apex', label: '在试车道跑出漂亮过弯', payout: 0, spot: 'd4Apex', radius: 22, mode: 'drive',
          speaker: '苏禾', line: '方向盘背面那块口香糖还在吧？贴弯能攒精准转向！', sub: '解锁主动能力「精准转向」· 可随时在急弯触发。' },
        { id: 'light', label: '红灯路口与乔九斗气抢线', payout: 100, spot: 'd4Light', radius: 24, mode: 'drive',
          speaker: '乔九', line: '小朋友，你这辆哪儿买的？我花了八百万。', sub: '她踩油门的三连响声浪，跟你的展车完全不一样！' },
        { id: 'press', label: '发布会外决定镜头怎么拍', payout: 0, spot: 'd4Press', radius: 26, mode: 'choice', choiceKey: 'ch1_press',
          speaker: '马小满', line: '快！镜头框里现在有两辆金车，你要怎么抢头版？',
          options: [
            { value: 'both', label: '双车同框', desc: '乔九打灯引路走货台，第 4 章阿保到场增援' },
            { value: 'solo', label: '独占头条', desc: '马小满跳上副驾给记者证，第 4 章走看台捷径' }
          ] },
        { id: 'bridge', label: '突破警车封桥，驶入车友棚', payout: 150, spot: 'friendTent', radius: 26, mode: 'drive',
          speaker: '电台', line: '邵队，警局直播里那第三辆金车也被揭幕了！拦哪辆？', sub: '甩开封桥警车，车友掀布露出专属金漆试样！' },
        { id: 'chaseTow', label: '追上拖走金车的救援车', payout: 0, spot: 'towIntercept', radius: 24, mode: 'drive',
          speaker: '方姨', line: '车头冒烟了？接着！洗车水枪给你降降温！', sub: '鲍一帆的人连车带展台拖走了，切近路赶往卸车场。' },
        { id: 'recover', label: '在卸车场夺回金车并冲出拖板', payout: 150, spot: 'unloadYard', radius: 24, mode: 'drive',
          speaker: '陆响', line: '金漆翼子板还在，拿回来的时候顺便按个喇叭回敬！', sub: '夺回金色「孤金 01」，准备离开卸车场。' },
        { id: 'alley', label: '街口决定帮乔九还是先回铺子', payout: 0, spot: 'alleySplit', radius: 24, mode: 'choice', choiceKey: 'ch1_alley',
          speaker: '乔九', line: '记者把街口堵死了！我替你拉走后车，你要怎么选？',
          options: [
            { value: 'help', label: '回头帮乔九', desc: '她把第 2 章码头正门钥匙丢进你车窗' },
            { value: 'shop', label: '先抢进洗车铺', desc: '赢得墙上最快进店照，第 2 章改走舞厅后门' }
          ] },
        { id: 'lift', label: '驶入方姨洗车铺地沟验焊疤', payout: 100, spot: 'washShop', radius: 22, mode: 'drive',
          speaker: '方姨', line: '你们俩，一人给八十。黑社会把上个月的一起结了。', sub: '冠军鱼形焊疤曝光！永久解锁地沟车房与专属金漆，乔九扔来一只耳机……' }
      ]
    },
    {
      num: 2, id: 'ch02', act: 1, day: '周一夜', title: '九姐讲信用', role: 'qiao', roles: ['qiao'],
      budget: 700, playable: 'compact', rewardNote: '获得阿保增援，舞厅成为换装据点',
      hook: '听着耳机里的另一半追车记录，九姐追出卷款中间人。',
      twist: '她举手叫停海上流动拍卖，鲍一帆却给她又落了一槌：拍品是脚下这艘船。',
      stages: [
        { id: 's1', label: '从舞厅出发拦截中间人', payout: 70, spot: 'clubHall', radius: 24, mode: 'drive',
          speaker: '乔九', line: '动了弟兄们买舞厅的钱，今晚跑得出这条街算你赢。' },
        { id: 's2', label: '决定阿保去向并控制巷口', payout: 140, spot: 'alleySplit', radius: 24, mode: 'choice', choiceKey: 'ch2_abao',
          speaker: '阿保', line: '九姐，孩子家长会明天开，我今晚到底守哪边？',
          options: [
            { value: 'block', label: '开车堵巷', desc: '阿保拖车正面对冲，直接压住追兵' },
            { value: 'back', label: '守住后门', desc: '稳住舞厅退路，不让梅姐的账本外泄' }
          ] },
        { id: 's3', label: '赶往河岸压制冲突', payout: 210, spot: 'bridgeLock', radius: 24, mode: 'drive',
          speaker: '梅姐', line: '开一枪我就在墙上记一笔装修费，你自己看着办！' },
        { id: 's4', label: '快艇追上鲍一帆流动拍卖台', payout: 280, spot: 'harborDock', radius: 28, mode: 'drive',
          speaker: '鲍一帆', line: '恭喜九姐拍下脚下这艘船！成交，不能退货！' }
      ]
    },
    {
      num: 3, id: 'ch03', act: 1, day: '周二早', title: '模范警察', role: 'shao', roles: ['shao', 'lu'],
      budget: 800, playable: 'full', rewardNote: '开放警用训练场，可换边重玩追逐',
      hook: '刚领完模范奖杯，楼下的假鉴定车就开走了；更妙的是待会儿要闯自己刚设的路障。',
      twist: '徒弟林笛把邵正当年没验车就签字的入库单，装进了颁奖相框。',
      stages: [
        { id: 'siren', label: '拉响警笛驱散车队出发追查', payout: 80, role: 'shao', spot: 'policeStart', radius: 18, mode: 'action', actionText: '拉警笛出发 +80',
          speaker: '邵正', line: '先把直播给我关了！礼宾车全让开，追那辆假鉴定车！', sub: '路口飘下的彩纸，正是第一章陆响刚驶过的那场活动。' },
        { id: 'deploy', label: '在河岸决定巡逻车封控位置', payout: 0, role: 'shao', spot: 'policeSplit', radius: 26, mode: 'choice', choiceKey: 'ch3_block',
          speaker: '电台', line: '邵队，只剩一组机动巡逻车，您要封哪条路？',
          options: [
            { value: 'bridge', label: '封锁大桥北口', desc: '巡逻车与锥桶实装上桥，待会儿换陆响绕车库或钻缺口' },
            { value: 'garage', label: '封锁车库坡道', desc: '巡逻车实装堵坡道，待会儿换陆响走桥面或挑战路障' }
          ] },
        { id: 'intercept', label: '包夹截停假鉴定车', payout: 160, role: 'shao', spot: 'fakeAppraiser', radius: 26, mode: 'drive',
          speaker: '邵正', line: '假提车单上还写着第二辆？名单上那台金车刚进封锁区！', sub: '视角即将切向刚闯进街区的陆响……' },
        { id: 'breach', label: '切陆响突破你亲手设下的封锁', payout: 240, role: 'lu', spot: 'loadingDock', radius: 26, mode: 'drive',
          speaker: '陆响', line: '见鬼，谁把警车横停在这儿的？开精准转向钻过去！', sub: '你在邵正阶段放下的巡逻车与路障仍然实装在原地！' },
        { id: 'returnShao', label: '切回邵正截住冒充鉴定员', payout: 320, role: 'shao', spot: 'loadingDock', radius: 24, mode: 'action', actionText: '压下扣车单 +320',
          speaker: '林笛', line: '师父，签得真好。处分我的时候也是这个字。', sub: '陆响刚才停下的金车挡住了卡车去路，警用训练场永久开放！' }
      ]
    },
    {
      num: 4, id: 'ch04', act: 1, day: '周二晚', title: '拍卖自己的赃物', role: 'lu', roles: ['qiao', 'shao', 'lu'],
      budget: 1500, playable: 'compact', rewardNote: '开放第一间共用车房',
      hook: '三方约好公开鉴定，鲍一帆却办成甩卖场；罗隼敲遍三辆车：「都真，凑一辆刚好。」',
      twist: '三张修车工单背面，印着同一排即将被清场的旧港铺面编号。',
      stages: [
        { id: 's1', label: '乔九进场拖住买家', payout: 150, role: 'qiao', spot: 'expoHall', radius: 26, mode: 'drive',
          speaker: '乔九', line: '按之前那张报纸的关系，今天帮手准时到场！' },
        { id: 's2', label: '邵正救出被扣留的罗隼', payout: 300, role: 'shao', spot: 'policeGarage', radius: 24, mode: 'drive',
          speaker: '罗隼', line: '别急着扣车，三辆残骸拆下来刚好拼回一整台冠军车。' },
        { id: 's3', label: '陆响驾车冲下展台撤离', payout: 450, role: 'lu', spot: 'bridgeLock', radius: 26, mode: 'drive',
          speaker: '陆响', line: '坐稳了，工单背面写的全是咱家铺号！' },
        { id: 's4', label: '会合共用车房定下同盟', payout: 600, role: 'lu', spot: 'oldGarage', radius: 24, mode: 'drive',
          speaker: '罗隼', line: '第一间共用车房归你们了，挑套涂装，明儿去会会老梁。' }
      ]
    },
    {
      num: 5, id: 'ch05', act: 2, day: '周三早', title: '一分钟几个亿', role: 'liang', roles: ['liang'],
      budget: 1000, playable: 'compact', rewardNote: '留下商场吊车或专梯权限',
      hook: '梁万钧亲自接过直播救场，用最后两笔公司预算在被围堵的双塔间脱身。',
      twist: '开会迟到七分钟，女儿梁令仪坐到了主位；他只剩一张贵宾停车卡。',
      stages: [
        { id: 's1', label: '动用公司预算亲自救场', payout: 100, spot: 'skpMall', radius: 24, mode: 'action', actionText: '包场救场 +100',
          speaker: '梁万钧', line: '别切镜头！万钧资本每分钟都值几个亿，把灯全打开！' },
        { id: 's2', label: '决定保留哪项劫库便利设备', payout: 200, spot: 'd4Track', radius: 24, mode: 'choice', choiceKey: 'ch5_budget',
          speaker: '梁万钧', line: '预算只够留一项设备给明天备用，留吊车还是专梯？',
          options: [
            { value: 'crane', label: '保留重型吊车', desc: '第 8 章乔九能把整台展车吊上坡道，陆响空中落地' },
            { value: 'lift', label: '保留VIP专梯', desc: '第 8 章邵正护人下楼，陆响从地下停车楼突围' }
          ] },
        { id: 's3', label: '乘专车撤离围堵区', payout: 300, spot: 'friendTent', radius: 24, mode: 'drive',
          speaker: '梁万钧', line: '当年我第一间铺子也交不起租，可不能让女儿知道。' },
        { id: 's4', label: '开老拖车逃出停车场', payout: 400, spot: 'unloadYard', radius: 24, mode: 'drive',
          speaker: '梁令仪', line: '爸，您迟到七分钟。董事长位置，我先替您坐着。' }
      ]
    },
    {
      num: 6, id: 'ch06', act: 2, day: '周三午', title: '富二代自带赎金', role: 'qiao', roles: ['qiao', 'lu'],
      budget: 1100, playable: 'compact', rewardNote: '获得码头泊位与撤离路线',
      hook: '乔九登船讨退款，游艇却被讨债团围住；陆响驾艇抢先把梁令仪带上了岸。',
      twist: '梁令仪要求重拍自己被绑的画面，随后掏出合同：雇他们抢父亲的金库。',
      stages: [
        { id: 's1', label: '乔九登船追讨退款', payout: 110, role: 'qiao', spot: 'harborDock', radius: 26, mode: 'drive',
          speaker: '乔九', line: '连人带船都是你爸忽悠我的，今天必须兑现！' },
        { id: 's2', label: '切陆响接应并绕过浮桥', payout: 220, role: 'lu', spot: 'bridgeLock', radius: 24, mode: 'drive',
          speaker: '陆响', line: '九姐跳艇！后面讨债团快追上了！' },
        { id: 's3', label: '带梁令仪抢先登岸', payout: 330, role: 'lu', spot: 'd4Light', radius: 24, mode: 'drive',
          speaker: '梁令仪', line: '等一下，麻烦再摆一次我被绑架的角度，待会儿董事会有用。' },
        { id: 's4', label: '收下劫库委托合同', payout: 440, role: 'qiao', spot: 'clubHall', radius: 24, mode: 'drive',
          speaker: '梁令仪', line: '抢了我爸的金库，你们拿现金，我拿董事长席位。成交？' }
      ]
    },
    {
      num: 7, id: 'ch07', act: 2, day: '周三下午', title: '一个好人都别带', role: 'lu', roles: ['lu', 'shao'],
      budget: 1200, playable: 'compact', rewardNote: '选中帮手并解锁劫库救场绝活',
      hook: '车房试选逃跑司机与楼顶接应人；罗隼和督察同时指着邵正：「先把他换掉。」',
      twist: '选定的帮手将在第 8 章亲手替你兜底一次失误。',
      stages: [
        { id: 's1', label: '车房集合试车', payout: 120, role: 'lu', spot: 'oldGarage', radius: 22, mode: 'drive',
          speaker: '罗隼', line: '好车手不靠倒车镜，看我跑个弯你就知道带谁值钱。' },
        { id: 's2', label: '跑完变道追逐测试', payout: 240, role: 'lu', spot: 'd4Apex', radius: 24, mode: 'drive',
          speaker: '林笛', line: '要是信得过我，明天大楼侧门我替你们提前留锁。' },
        { id: 's3', label: '选定第 8 章的核心接应人', payout: 360, role: 'shao', spot: 'skpMall', radius: 24, mode: 'choice', choiceKey: 'ch7_ally',
          speaker: '邵正', line: '你们两个都指着我干嘛？选一个跟进明晚的行动吧！',
          options: [
            { value: 'luosun', label: '带罗隼（老车手）', desc: '翻车或失误时瞬间扶正，并开出极限跳台' },
            { value: 'lindi', label: '带林笛（女督察）', desc: '额外开放安全侧门，缩短一段追击绕行' }
          ] },
        { id: 's4', label: '部署行动图锁定路线', payout: 480, role: 'lu', spot: 'd4Press', radius: 24, mode: 'drive',
          speaker: '陆响', line: '吊车还是专梯、老罗还是林笛——钥匙摆桌上，明晚开工！' }
      ]
    },
    {
      num: 8, id: 'ch08', act: 2, day: '周三夜', title: '请抢本行', role: 'qiao', roles: ['qiao', 'shao', 'lu'],
      budget: 2500, playable: 'full', rewardNote: '免费试装车房配件，当场分钱',
      hook: '趁金库搬迁庆典抢下运钞展车，第 5 章的设备与第 7 章的帮手全部实装上阵！',
      twist: '现金箱里的钱是真的。刚换好的舞厅招牌旁边，升起了「新业主 梁令仪」。',
      stages: [
        { id: 'gala', label: '乔九登台剪彩升起展车', payout: 300, role: 'qiao', spot: 'galaStage', radius: 22, mode: 'action', actionText: '剪彩升台 +300',
          speaker: '鲍一帆', line: '上次举手买了艘船，九姐今天拿金剪刀别乱动啊！', sub: '礼炮掩护碰撞，梁令仪预付款 +300 到账！' },
        { id: 'evac', label: '切邵正决定先开出口还是车道', payout: 400, role: 'shao', spot: 'galaCorridor', radius: 24, mode: 'choice', choiceKey: 'ch8_door',
          speaker: '邵正', line: '一排卷门马上要落下，先开员工门还是先开起步车道？',
          options: [
            { value: 'crowd', label: '先疏散员工门', desc: '保安替你挡下第一波追兵，陆响多一段喷泉绕行' },
            { value: 'lane', label: '先开起步车道', desc: '陆响起步顺滑直冲出口，邵正殿后护送' }
          ] },
        { id: 'escape', label: '切陆响驾运钞展车冲出会场', payout: 500, role: 'lu', spot: 'heistCraneExit', radius: 28, mode: 'drive',
          speaker: '陆响', line: '好家伙，老梁第 5 章留的设备真派上用场了！', sub: '根据吊车/专梯路线冲出会场，所选队友全程提供救场！' },
        { id: 'cover', label: '切乔九在河岸接应掩护', payout: 500, role: 'qiao', spot: 'riverAmbush', radius: 26, mode: 'drive',
          speaker: '乔九', line: '后车交给我和阿保，你开着钱箱往舞厅升降台冲！', sub: '推开截车队伍，护送运钞展车安全进场。' },
        { id: 'split', label: '回陆响冲上舞厅升降台分钱', payout: 800, role: 'lu', spot: 'hallLift', radius: 26, mode: 'action', actionText: '拉开钱箱分账 +800',
          speaker: '梁令仪', line: '各位庆功快乐——顺便通知一声，这家舞厅的新业主是我。', sub: '累计到账 2500 金币！现金是真的，我们刚刚帮新房东付完了首付。' }
      ]
    },
    {
      num: 9, id: 'ch09', act: 3, day: '周四早', title: '钱包鼓了，家没了', role: 'lu', roles: ['lu'],
      budget: 1300, playable: 'compact', rewardNote: '洗车铺升级为街坊临时车房',
      hook: '开新车回家炫耀，却发现洗车铺上了清场名单。',
      twist: '方姨把钱拍回桌上：「你给了我一把车钥匙。我的门呢？」',
      stages: [
        { id: 's1', label: '驾新车回洗车铺查看名单', payout: 130, spot: 'washShop', radius: 22, mode: 'drive',
          speaker: '方姨', line: '你挣了钱不错，可整条旧港明天就要贴封条了。' },
        { id: 's2', label: '驾驶救援车抢出邻居老车', payout: 260, spot: 'unloadYard', radius: 24, mode: 'drive',
          speaker: '陆响', line: '先帮叔伯们把老伙计拖出来，一辆也不能留！' },
        { id: 's3', label: '推开封住出口的废车', payout: 390, spot: 'alleySplit', radius: 24, mode: 'drive',
          speaker: '方姨', line: '看清楚了，这是当年我们整条街第一份原始铺契！' },
        { id: 's4', label: '把街坊车辆安全停进临时车房', payout: 520, spot: 'oldGarage', radius: 24, mode: 'drive',
          speaker: '陆响', line: '妈，我明白了。这次不只争辆车，要把大家的门一起保住。' }
      ]
    },
    {
      num: 10, id: 'ch10', act: 3, day: '周四午', title: '今晚谁是老大', role: 'qiao', roles: ['qiao'],
      budget: 1400, playable: 'compact', rewardNote: '阿保车队支援或独占舞厅侧台',
      hook: '梅姐停掉音乐当众念账本，乔九必须在兄弟股份与个人地契之间选一边。',
      twist: '交出份额，阿保第一次喊她本名；留住股份，他带走车队仍替她挡下最后一击。',
      stages: [
        { id: 's1', label: '回到舞厅庆功宴听账', payout: 140, spot: 'clubHall', radius: 24, mode: 'drive',
          speaker: '梅姐', line: '别跳舞了，今晚先把旧港每间铺子的出资人念清楚！' },
        { id: 's2', label: '决定舞厅股份归属', payout: 280, spot: 'd4Press', radius: 24, mode: 'choice', choiceKey: 'ch10_share',
          speaker: '阿保', line: '九姐，你当初动了买铺的钱。今天这话得当着大家说清楚。',
          options: [
            { value: 'share', label: '交出自己的份额', desc: '阿保喊她本名，第 12 章带来两台支援车' },
            { value: 'keep', label: '保留控制权', desc: '阿保离开车队，改由乔九调度舞厅侧台升桥' }
          ] },
        { id: 's3', label: '击退突袭反击停车楼', payout: 420, spot: 'unloadYard', radius: 24, mode: 'drive',
          speaker: '乔九', line: '不管是哪伙人，敢在九湾会地盘动手就别想走！' },
        { id: 's4', label: '守住舞厅退路', payout: 560, spot: 'bridgeLock', radius: 24, mode: 'drive',
          speaker: '阿保', line: '账算完了，门外那帮人我再替你挡最后一次。' }
      ]
    },
    {
      num: 11, id: 'ch11', act: 3, day: '周四下午', title: '冠军的副驾驶', role: 'lu', roles: ['lu', 'su'],
      budget: 1500, playable: 'compact', rewardNote: '双人领航提示或单人转向进阶',
      hook: '飞车赛半程撞坏转向，你必须在维修区决定要不要把抢走的联合署名还给苏禾。',
      twist: '最后赛段短暂切入苏禾的车，亲手超越自己刚才跑出的路线。',
      stages: [
        { id: 's1', label: '发车争夺城市庆典领航权', payout: 150, role: 'lu', spot: 'd4Track', radius: 22, mode: 'drive',
          speaker: '陆响', line: '转向偏了半格，进维修区决定署名怎么写！' },
        { id: 's2', label: '维修区决定是否补上联合署名', payout: 300, role: 'lu', spot: 'friendTent', radius: 24, mode: 'choice', choiceKey: 'ch11_sign',
          speaker: '苏禾', line: '图纸是我跟你一起画的。这次喷漆，还要不要只留你一个人的名？',
          options: [
            { value: 'coauthor', label: '重印联合署名', desc: '苏禾坐进副驾共享领航，终局站在合作社这边' },
            { value: 'solo', label: '独占成绩署名', desc: '她把赛车开进梁家车队，单人精准转向进阶' }
          ] },
        { id: 's3', label: '切入苏禾视角跑完最后赛段', payout: 450, role: 'su', spot: 'd4Apex', radius: 24, mode: 'drive',
          speaker: '苏禾', line: '看好了，你刚才那个弯还有半秒能省出来！' },
        { id: 's4', label: '冲线拿下发车顺位', payout: 600, role: 'su', spot: 'd4Light', radius: 24, mode: 'drive',
          speaker: '苏禾', line: '胜负已定，明天的复原车会记住今天贴在门上的名字。' }
      ]
    },
    {
      num: 12, id: 'ch12', act: 3, day: '周四夜', title: '十佳警察落网记', role: 'shao', roles: ['shao', 'qiao', 'lu'],
      budget: 3200, playable: 'compact', rewardNote: '督察接应或最后一次巡逻车调度',
      hook: '林笛当着镜头给师父上铐，证人车队却半路遭袭；三人接力拖走整台警车！',
      twist: '邵正手里攥着那页旧入库单——交出去还是藏起来，决定师徒能否同台。',
      stages: [
        { id: 's1', label: '警车后座指挥接应', payout: 320, role: 'shao', spot: 'policeSplit', radius: 24, mode: 'drive',
          speaker: '林笛', line: '证人车队遇袭！师父，我现在先把你的手铐解开一只。' },
        { id: 's2', label: '切乔九冲开包围圈', payout: 640, role: 'qiao', spot: 'bridgeLock', radius: 24, mode: 'drive',
          speaker: '乔九', line: '别问我为什么救警察，他要是进去了明天谁作证！' },
        { id: 's3', label: '切陆响开救援车拖走警车', payout: 960, role: 'lu', spot: 'unloadYard', radius: 24, mode: 'drive',
          speaker: '陆响', line: '抓稳扶手，拖着警车闯街区这还是头一回！' },
        { id: 's4', label: '邵正决定是否留下自证材料', payout: 1280, role: 'shao', spot: 'policeGarage', radius: 24, mode: 'choice', choiceKey: 'ch12_page',
          speaker: '邵正', line: '这一页要是交出去，我这辈子的勋章就真悬了……',
          options: [
            { value: 'confess', label: '主动担责留证', desc: '林笛答应一起出庭，第 15 章开放执法船停靠位' },
            { value: 'hide', label: '先藏起入库单', desc: '保留最后一次调车权，但林笛与你决裂' }
          ] }
      ]
    },
    {
      num: 13, id: 'ch13', act: 4, day: '周五早', title: '董事长睡车里', role: 'liang', roles: ['liang'],
      budget: 1600, playable: 'compact', rewardNote: '开通老港拖车道',
      hook: '被赶出集团的老梁睡在破拖车里，反手救下当年一起开店的方姨。',
      twist: '样板间里抢回的第一本股东名册：第一页是方姨，第二页是梅姐。',
      stages: [
        { id: 's1', label: '开老拖车离开保安驱逐区', payout: 160, spot: 'unloadYard', radius: 24, mode: 'drive',
          speaker: '梁万钧', line: '我盖了一辈子大楼，最后还是睡回二十年前那辆破拖车。' },
        { id: 's2', label: '救下被困的方姨', payout: 320, spot: 'washShop', radius: 24, mode: 'drive',
          speaker: '方姨', line: '老梁，你那顶假发呢？快上来，带我去拿老股东的名册！' },
        { id: 's3', label: '翻进旧楼样板间抢名册', payout: 480, spot: 'skpMall', radius: 24, mode: 'drive',
          speaker: '梁万钧', line: '第一页签的是方姨，第二页是梅姐——我当年真是糊涂了。' },
        { id: 's4', label: '开通老港拖车道撤离', payout: 640, spot: 'oldGarage', radius: 24, mode: 'drive',
          speaker: '方姨', line: '名册齐了，走吧，去把那辆冠军车拼回来！' }
      ]
    },
    {
      num: 14, id: 'ch14', act: 4, day: '周五午', title: '一辆也不能少', role: 'lu', roles: ['lu', 'su'],
      budget: 1700, playable: 'compact', rewardNote: '试驾完整复原冠军车「孤金 01」',
      hook: '三家车房同时交出真底盘、真引擎、真车壳，罗隼跑完当年撞掉的最后一个弯。',
      twist: '车座底下掉出首届旧港车赛集资铭牌，足以逼梁家公开对账。',
      stages: [
        { id: 's1', label: '集齐三份真部件', payout: 170, role: 'lu', spot: 'oldGarage', radius: 24, mode: 'action', actionText: '合体拼装 +170',
          speaker: '罗隼', line: '真底盘、真引擎、真车壳——这一回，真全城就这一辆了！' },
        { id: 's2', label: '护送复原车穿过封锁', payout: 340, role: 'lu', spot: 'd4Track', radius: 24, mode: 'drive',
          speaker: '陆响', line: '声浪完全变了，比车展那天狠了不止一倍！' },
        { id: 's3', label: '接手救回罗隼失控的末弯', payout: 510, role: 'lu', spot: 'd4Apex', radius: 24, mode: 'drive',
          speaker: '罗隼', line: '好小子，替我补上了九个月前撞掉的最后一弯！' },
        { id: 's4', label: '在首章红灯路口与两台复制车同框', payout: 680, role: 'lu', spot: 'd4Light', radius: 24, mode: 'drive',
          speaker: '陆响', line: '座位底下这块铭牌，够让全城看明白老港是谁凑钱建起来的。' }
      ]
    },
    {
      num: 15, id: 'ch15', act: 4, day: '周五下午', title: '把拍卖会开上天', role: 'lu', roles: ['lu', 'shao'],
      budget: 1800, playable: 'compact', rewardNote: '解锁海湾降落点与直播策略',
      hook: '追上临时改址的海上拍卖会，决定把未剪原片交给谁播出。',
      twist: '谈判桌边，梁令仪替陆响拉开第四把椅子：交出名册就能独占整条街。',
      stages: [
        { id: 's1', label: '奔赴海湾追上拍卖船', payout: 180, role: 'lu', spot: 'harborDock', radius: 26, mode: 'drive',
          speaker: '陆响', line: '改到海上拍？那咱就追到船上去落槌！' },
        { id: 's2', label: '邵正开放登船通道', payout: 360, role: 'shao', spot: 'bridgeLock', radius: 24, mode: 'drive',
          speaker: '邵正', line: '老股东全跟上，这艘船今天谁也别想先开走。' },
        { id: 's3', label: '选择直播合作方', payout: 540, role: 'lu', spot: 'expoHall', radius: 24, mode: 'choice', choiceKey: 'ch15_media',
          speaker: '马小满', line: '两艘直播船同时抢信号！交给我播原片，还是给鲍一帆剪专访？',
          options: [
            { value: 'raw', label: '马小满未剪原片', desc: '老股东先看到证据，终局优先开放群众通道' },
            { value: 'edit', label: '鲍一帆黄金档独家', desc: '梁家先开买断价，终局优先开放贵宾通道' }
          ] },
        { id: 's4', label: '带着铭牌返回旧港交割', payout: 720, role: 'lu', spot: 'd4Press', radius: 24, mode: 'drive',
          speaker: '梁令仪', line: '第四把椅子给你留好了。把名册给我，或者回去找你妈。' }
      ]
    },
    {
      num: 16, id: 'ch16', act: 4, day: '周五决战', title: '全城都有一份', role: 'lu', roles: ['shao', 'qiao', 'liang', 'lu'],
      budget: 4500, playable: 'compact', rewardNote: '三大结局永久改变据点与专属车身',
      hook: '方姨拎着洗车毛巾坐进副驾，问你：「你这间铺子，以后打算跟谁干？」',
      twist: '第一章的红灯和金车再次出现——这次路口的广告牌上，写着新房东的名字。',
      stages: [
        { id: 's1', label: '邵正站出完成交割前表态', payout: 450, role: 'shao', spot: 'policeSplit', radius: 24, mode: 'drive',
          speaker: '邵正', line: '不管过去签了什么字，今天的账要在全城面前算清！' },
        { id: 's2', label: '乔九守住码头截下携款人', payout: 900, role: 'qiao', spot: 'harborDock', radius: 26, mode: 'drive',
          speaker: '乔九', line: '九湾会的人都在这儿，谁也别想拿着商户的钱溜号。' },
        { id: 's3', label: '梁万钧开老拖车截住买家车队', payout: 1350, role: 'liang', spot: 'd4Light', radius: 24, mode: 'drive',
          speaker: '梁万钧', line: '老伙计，最后一趟活——别让那帮财团跑了！' },
        { id: 's4', label: '陆响把车开进选定的结局据点', payout: 1800, role: 'lu', spot: 'd4Stage', radius: 24, mode: 'ending',
          speaker: '方姨', line: '我去跟他们谈。你这间铺子，以后打算跟谁干？',
          options: [
            { value: 'coop', label: '开到老洗车铺 · 一人一把钥匙', desc: '商户合作社成立，老梁来应聘先擦轮毂' },
            { value: 'landlord', label: '开进双塔地库 · 恭喜当上房东', desc: '和梁令仪拿经营权，旧户享长期租约' },
            { value: 'broadcast', label: '开上直播舞台 · 全城都看见了', desc: '公开真相叫停交割，开放复原赛车表演赛' }
          ] }
      ]
    }
  ];

  function createEmptyCampaign() {
    return {
      version: 1,
      activeChapter: 'ch01',
      stageIndex: 0,
      role: 'lu',
      choices: {},
      paidStages: {},
      clearedChapters: [],
      unlocked: {},
      parkedCar: null,
      ending: ''
    };
  }

  function ensureCampaign(g) {
    if (!g) return createEmptyCampaign();
    const ledger = (g.mainLedger ??= {});
    let c = ledger.campaign;
    if (!c || typeof c !== 'object') {
      c = ledger.campaign = createEmptyCampaign();
    }
    if (!c.choices || typeof c.choices !== 'object') c.choices = {};
    if (!c.paidStages || typeof c.paidStages !== 'object') c.paidStages = {};
    if (!Array.isArray(c.clearedChapters)) c.clearedChapters = [];
    if (!c.unlocked || typeof c.unlocked !== 'object') c.unlocked = {};
    if (typeof c.activeChapter !== 'string' || !CHAPTERS.some(ch => ch.id === c.activeChapter)) {
      c.activeChapter = 'ch01';
    }
    if (!Number.isInteger(c.stageIndex) || c.stageIndex < 0) c.stageIndex = 0;
    if (!c.role || !ROLES[c.role]) c.role = chapterById(c.activeChapter)?.role || 'lu';
    if (typeof c.ending !== 'string') c.ending = '';
    return c;
  }

  function chapterById(id) {
    return CHAPTERS.find(c => c.id === id) || null;
  }

  function stageKey(chapterId, stageId) {
    return `${chapterId}:${stageId}`;
  }

  function isStagePaid(campaign, chapterId, stageId) {
    return !!campaign?.paidStages?.[stageKey(chapterId, stageId)];
  }

  function markStagePaid(campaign, chapterId, stageId, amount) {
    const key = stageKey(chapterId, stageId);
    if (campaign.paidStages[key]) return 0;
    campaign.paidStages[key] = amount;
    return amount;
  }

  function totalPaid(campaign) {
    if (!campaign?.paidStages) return 0;
    let sum = 0;
    for (const val of Object.values(campaign.paidStages)) {
      if (Number.isFinite(val) && val > 0) sum += val;
    }
    return sum;
  }

  function totalPlannedBudget() {
    return CHAPTERS.reduce((sum, ch) => sum + ch.stages.reduce((s, st) => s + (st.payout || 0), 0), 0);
  }

  function setChoice(campaign, key, value) {
    if (!campaign || !key) return;
    campaign.choices[key] = value;
  }

  // Returns active cross-chapter consequences derived purely from saved choices.
  function resolveConsequences(campaign) {
    const ch = campaign?.choices || {};
    return {
      pressRoute: ch.ch1_press === 'solo' ? '马小满记者证（看台捷径）' : '乔九/阿保货台引路',
      ch2Entry: ch.ch1_alley === 'shop' ? '舞厅后门登船' : '码头正门钥匙',
      ch3Roadblock: ch.ch3_block === 'garage' ? 'garage' : 'bridge',
      ch3RoadblockLabel: ch.ch3_block === 'garage' ? '车库坡道' : '大桥北口',
      ch8Device: ch.ch5_budget === 'lift' ? 'lift' : 'crane',
      ch8DeviceLabel: ch.ch5_budget === 'lift' ? 'VIP专梯' : '重型吊车',
      ch8Ally: ch.ch7_ally === 'lindi' ? 'lindi' : 'luosun',
      ch8AllyLabel: ch.ch7_ally === 'lindi' ? '林笛（安全侧门）' : '罗隼（极限扶正）',
      ch8Lane: ch.ch8_door === 'lane' ? '起步车道直冲' : '员工门疏散掩护',
      ch10Team: ch.ch10_share === 'keep' ? '舞厅侧台升桥' : '阿保双车队支援',
      ch11Coauthor: ch.ch11_sign === 'coauthor',
      ch12Clean: ch.ch12_page === 'confess',
      ch15Channel: ch.ch15_media === 'edit' ? '贵宾通道（鲍一帆独家）' : '老股东通道（马小满原片）',
      ending: ch.ch16_ending ? ENDINGS[ch.ch16_ending] || null : null
    };
  }

  function resolveStageSpot(chapterId, stage, campaign) {
    if (chapterId === 'ch08' && stage.id === 'escape') {
      return campaign?.choices?.ch5_budget === 'lift' ? LANDMARKS.heistLiftExit : LANDMARKS.heistCraneExit;
    }
    if (chapterId === 'ch16' && stage.mode === 'ending' && campaign?.choices?.ch16_ending) {
      const end = ENDINGS[campaign.choices.ch16_ending];
      if (end) return LANDMARKS[end.landmark];
    }
    return LANDMARKS[stage.spot] || LANDMARKS.d4Stage;
  }

  function chapterProgress(campaign, chapterId) {
    const ch = chapterById(chapterId);
    if (!ch || !campaign) return { cleared: false, earned: 0, total: 0 };
    const total = ch.budget;
    let earned = 0;
    for (const st of ch.stages) {
      if (isStagePaid(campaign, ch.id, st.id)) earned += st.payout || 0;
    }
    return {
      cleared: campaign.clearedChapters.includes(ch.id),
      earned,
      total
    };
  }

  function nextUnfinishedChapter(campaign) {
    for (const ch of CHAPTERS) {
      if (!campaign.clearedChapters.includes(ch.id)) return ch;
    }
    return CHAPTERS[0];
  }

  return {
    TOTAL_BUDGET,
    ACTS,
    ROLES,
    LANDMARKS,
    ENDINGS,
    CHAPTERS,
    createEmptyCampaign,
    ensureCampaign,
    chapterById,
    stageKey,
    isStagePaid,
    markStagePaid,
    totalPaid,
    totalPlannedBudget,
    setChoice,
    resolveConsequences,
    resolveStageSpot,
    chapterProgress,
    nextUnfinishedChapter
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = CrimeStoryData;
