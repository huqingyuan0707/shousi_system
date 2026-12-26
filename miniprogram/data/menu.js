// 菜品数据（示例数据，金额单位：分）。
// icon 为展示用占位图标，后续可替换为真实图片地址（image 字段）。
const CATEGORIES = [
  { id: 'signature', name: '招牌寿司' },
  { id: 'sashimi', name: '刺身' },
  { id: 'roll', name: '卷物' },
  { id: 'hot', name: '热食' },
  { id: 'drink', name: '饮品' }
];

const DISHES = [
  {
    id: 's1',
    categoryId: 'signature',
    name: '三文鱼厚切寿司',
    icon: '🍣',
    price: 2800,
    desc: '挪威三文鱼中段厚切，入口即化',
    specGroups: [
      {
        id: 'portion',
        name: '份量',
        options: [
          { id: 'std', name: '标准 2 贯', priceDelta: 0 },
          { id: 'plus', name: '加量 3 贯', priceDelta: 900 }
        ]
      },
      {
        id: 'wasabi',
        name: '山葵',
        options: [
          { id: 'normal', name: '标配山葵', priceDelta: 0 },
          { id: 'none', name: '不要山葵', priceDelta: 0 }
        ]
      }
    ]
  },
  {
    id: 's2',
    categoryId: 'signature',
    name: '炙烤鳗鱼寿司',
    icon: '🍣',
    price: 3200,
    desc: '蒲烧鳗鱼现烤，刷秘制照烧汁',
    specGroups: [
      {
        id: 'portion',
        name: '份量',
        options: [
          { id: 'std', name: '标准 2 贯', priceDelta: 0 },
          { id: 'plus', name: '加量 3 贯', priceDelta: 1000 }
        ]
      },
      {
        id: 'sauce',
        name: '酱汁',
        options: [
          { id: 'normal', name: '标准酱汁', priceDelta: 0 },
          { id: 'less', name: '少酱', priceDelta: 0 }
        ]
      }
    ]
  },
  {
    id: 's3',
    categoryId: 'signature',
    name: '鹅肝握寿司',
    icon: '🍣',
    price: 3800,
    desc: '香煎鹅肝配苹果粒，外焦里嫩'
  },
  {
    id: 's4',
    categoryId: 'signature',
    name: '明太子炙烤三文鱼',
    icon: '🍣',
    price: 3600,
    desc: '明太子酱炙烤，咸香微辣'
  },
  {
    id: 'a1',
    categoryId: 'sashimi',
    name: '三文鱼刺身',
    icon: '🐟',
    price: 5800,
    desc: '厚切刺身，配紫苏叶',
    specGroups: [
      {
        id: 'portion',
        name: '份量',
        options: [
          { id: 'p5', name: '5 片', priceDelta: 0 },
          { id: 'p8', name: '8 片', priceDelta: 1800 }
        ]
      },
      {
        id: 'wasabi',
        name: '芥末',
        options: [
          { id: 'normal', name: '标配芥末', priceDelta: 0 },
          { id: 'none', name: '不要芥末', priceDelta: 0 }
        ]
      }
    ]
  },
  {
    id: 'a2',
    categoryId: 'sashimi',
    name: '甜虾刺身',
    icon: '🦐',
    price: 4800,
    desc: '北极甜虾 6 只，鲜甜软糯'
  },
  {
    id: 'a3',
    categoryId: 'sashimi',
    name: '刺身拼盘',
    icon: '🍱',
    price: 12800,
    desc: '三文鱼、甜虾、北极贝、金枪鱼',
    specGroups: [
      {
        id: 'portion',
        name: '份量',
        options: [
          { id: 'double', name: '双人份', priceDelta: 0 },
          { id: 'triple', name: '三人份', priceDelta: 4800 }
        ]
      }
    ]
  },
  {
    id: 'r1',
    categoryId: 'roll',
    name: '加州卷',
    icon: '🍥',
    price: 2600,
    desc: '蟹柳、牛油果、黄瓜，8 粒'
  },
  {
    id: 'r2',
    categoryId: 'roll',
    name: '三文鱼牛油果卷',
    icon: '🍥',
    price: 3600,
    desc: '三文鱼配牛油果，清爽不腻',
    specGroups: [
      {
        id: 'portion',
        name: '份量',
        options: [
          { id: 'half', name: '半条 8 粒', priceDelta: 0 },
          { id: 'whole', name: '整条 16 粒', priceDelta: 2200 }
        ]
      }
    ]
  },
  {
    id: 'r3',
    categoryId: 'roll',
    name: '炸虾天妇罗卷',
    icon: '🍥',
    price: 3400,
    desc: '酥脆炸虾配飞鱼籽，8 粒'
  },
  {
    id: 'h1',
    categoryId: 'hot',
    name: '味噌汤',
    icon: '🍲',
    price: 800,
    desc: '海带味噌汤，配豆腐与葱花'
  },
  {
    id: 'h2',
    categoryId: 'hot',
    name: '章鱼小丸子',
    icon: '🐙',
    price: 1800,
    desc: '外酥里嫩，木鱼花照烧酱',
    specGroups: [
      {
        id: 'portion',
        name: '份量',
        options: [
          { id: 'p6', name: '6 粒', priceDelta: 0 },
          { id: 'p8', name: '8 粒', priceDelta: 500 }
        ]
      }
    ]
  },
  {
    id: 'h3',
    categoryId: 'hot',
    name: '日式煎饺',
    icon: '🥟',
    price: 1600,
    desc: '猪肉白菜馅，6 只'
  },
  {
    id: 'd1',
    categoryId: 'drink',
    name: '乌龙茶',
    icon: '🍵',
    price: 800,
    desc: '冰镇无糖乌龙茶 500ml'
  },
  {
    id: 'd2',
    categoryId: 'drink',
    name: '可尔必思',
    icon: '🥤',
    price: 1200,
    desc: '乳酸菌饮料 400ml',
    specGroups: [
      {
        id: 'temp',
        name: '温度',
        options: [
          { id: 'iced', name: '冰饮', priceDelta: 0 },
          { id: 'room', name: '常温', priceDelta: 0 }
        ]
      }
    ]
  },
  {
    id: 'd3',
    categoryId: 'drink',
    name: '波子汽水',
    icon: '🍾',
    price: 1500,
    desc: '原味波子汽水 200ml'
  }
];

function getDishById(id) {
  return DISHES.find(function (d) {
    return d.id === id;
  }) || null;
}

module.exports = { CATEGORIES, DISHES, getDishById };