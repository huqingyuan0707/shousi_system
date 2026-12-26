// 本文件由 scripts/sync_miniprogram_data.py 从 server/app/data.py 自动生成，请勿手工修改。
// 金额单位：分；categoryId、specGroups、stock、onSale、ingredients 与后端保持一致。
const CATEGORIES = [
  {
    "id": "chef",
    "name": "主厨推荐"
  },
  {
    "id": "nigiri",
    "name": "手握寿司"
  },
  {
    "id": "sashimi",
    "name": "刺身"
  },
  {
    "id": "roll",
    "name": "卷物"
  },
  {
    "id": "temaki",
    "name": "手卷"
  },
  {
    "id": "appetizer",
    "name": "前菜"
  },
  {
    "id": "drink",
    "name": "饮品"
  }
];

const DISHES = [
  {
    "id": "otoro",
    "categoryId": "chef",
    "name": "蓝鳍大腹手握寿司",
    "image": "/assets/dishes/otoro.jpg",
    "price": 3800,
    "priceUnit": "贯",
    "desc": "蓝鳍大腹 · 醋饭 · 现握",
    "detailDesc": "蓝鳍大腹，油脂丰富，搭配现磨山葵与醋饭",
    "sales": 128,
    "rating": "4.9",
    "badge": "招牌",
    "tags": [
      "刺身级",
      "现握制作",
      "建议即食"
    ],
    "specGroups": [
      {
        "id": "portion",
        "name": "规格",
        "defaultOptionId": "p2",
        "options": [
          {
            "id": "p1",
            "name": "1 贯",
            "priceDelta": 0
          },
          {
            "id": "p2",
            "name": "2 贯",
            "priceDelta": 3800
          },
          {
            "id": "p3",
            "name": "3 贯",
            "priceDelta": 7600
          }
        ]
      },
      {
        "id": "note",
        "name": "备注",
        "defaultOptionId": "less-wasabi",
        "options": [
          {
            "id": "less-wasabi",
            "name": "少山葵",
            "priceDelta": 0
          },
          {
            "id": "no-soy",
            "name": "不要酱油",
            "priceDelta": 0
          },
          {
            "id": "no-ginger",
            "name": "不加姜",
            "priceDelta": 0
          }
        ]
      }
    ],
    "stock": 12,
    "onSale": true,
    "ingredients": "蓝鳍金枪鱼大腹、越光米醋饭、现磨山葵",
    "icon": "🍣"
  },
  {
    "id": "uni",
    "categoryId": "chef",
    "name": "海胆军舰卷",
    "image": "/assets/dishes/uni.jpg",
    "price": 4200,
    "desc": "北海道海胆 · 海苔 · 醋饭",
    "detailDesc": "北海道海胆，绵密鲜甜，海苔包裹醋饭",
    "sales": 72,
    "rating": "4.9",
    "badge": "招牌",
    "tags": [
      "北海道直送",
      "现做",
      "建议即食"
    ],
    "specGroups": [
      {
        "id": "note",
        "name": "备注",
        "defaultOptionId": "less-wasabi",
        "options": [
          {
            "id": "less-wasabi",
            "name": "少山葵",
            "priceDelta": 0
          },
          {
            "id": "no-soy",
            "name": "不要酱油",
            "priceDelta": 0
          },
          {
            "id": "no-ginger",
            "name": "不加姜",
            "priceDelta": 0
          }
        ]
      }
    ],
    "stock": 0,
    "onSale": true,
    "ingredients": "北海道马粪海胆、海苔、越光米醋饭",
    "icon": "🍣"
  },
  {
    "id": "foie",
    "categoryId": "chef",
    "name": "炙烤鹅肝手握",
    "image": "/assets/dishes/foie.jpg",
    "price": 4600,
    "desc": "香煎鹅肝 · 苹果粒 · 照烧汁",
    "detailDesc": "香煎鹅肝配苹果粒，外焦里嫩，刷自制照烧汁",
    "sales": 56,
    "rating": "4.9",
    "badge": "主厨推荐",
    "tags": [
      "主厨推荐",
      "炙烤",
      "建议即食"
    ],
    "specGroups": [
      {
        "id": "note",
        "name": "备注",
        "defaultOptionId": "less-wasabi",
        "options": [
          {
            "id": "less-wasabi",
            "name": "少山葵",
            "priceDelta": 0
          },
          {
            "id": "no-soy",
            "name": "不要酱油",
            "priceDelta": 0
          },
          {
            "id": "no-ginger",
            "name": "不加姜",
            "priceDelta": 0
          }
        ]
      }
    ],
    "stock": 10,
    "onSale": true,
    "ingredients": "法国鸭肝、苹果粒、自制照烧汁、醋饭",
    "icon": "🍣"
  },
  {
    "id": "sashimi-platter",
    "categoryId": "chef",
    "name": "刺身拼盘",
    "image": "/assets/dishes/sashimi-platter.jpg",
    "price": 6800,
    "desc": "当日时令刺身 · 山葵 · 大叶",
    "detailDesc": "三文鱼、金枪鱼赤身、甜虾与北极贝，配紫苏叶与山葵",
    "sales": 64,
    "rating": "4.8",
    "badge": "招牌",
    "tags": [
      "当日鲜鱼",
      "多人分享"
    ],
    "specGroups": [
      {
        "id": "portion",
        "name": "份量",
        "options": [
          {
            "id": "double",
            "name": "双人份",
            "priceDelta": 0
          },
          {
            "id": "triple",
            "name": "三人份",
            "priceDelta": 4800
          }
        ]
      },
      {
        "id": "note",
        "name": "备注",
        "defaultOptionId": "less-wasabi",
        "options": [
          {
            "id": "less-wasabi",
            "name": "少山葵",
            "priceDelta": 0
          },
          {
            "id": "no-soy",
            "name": "不要酱油",
            "priceDelta": 0
          },
          {
            "id": "no-ginger",
            "name": "不加姜",
            "priceDelta": 0
          }
        ]
      }
    ],
    "stock": 8,
    "onSale": true,
    "ingredients": "三文鱼、金枪鱼赤身、甜虾、北极贝、紫苏叶、山葵",
    "icon": "🍣"
  },
  {
    "id": "salmon-nigiri",
    "categoryId": "nigiri",
    "name": "三文鱼手握寿司",
    "image": "/assets/dishes/salmon-nigiri.jpg",
    "price": 2800,
    "desc": "挪威三文鱼 · 醋饭 · 现握",
    "detailDesc": "挪威三文鱼中段，油脂分布均匀，入口即化",
    "sales": 96,
    "rating": "4.8",
    "badge": "招牌",
    "tags": [
      "现握制作",
      "建议即食"
    ],
    "specGroups": [
      {
        "id": "note",
        "name": "备注",
        "defaultOptionId": "less-wasabi",
        "options": [
          {
            "id": "less-wasabi",
            "name": "少山葵",
            "priceDelta": 0
          },
          {
            "id": "no-soy",
            "name": "不要酱油",
            "priceDelta": 0
          },
          {
            "id": "no-ginger",
            "name": "不加姜",
            "priceDelta": 0
          }
        ]
      }
    ],
    "stock": 20,
    "onSale": true,
    "ingredients": "挪威三文鱼中段、越光米醋饭、山葵",
    "icon": "🍣"
  },
  {
    "id": "ebi",
    "categoryId": "nigiri",
    "name": "甜虾手握寿司",
    "image": "/assets/dishes/ebi.jpg",
    "price": 3200,
    "desc": "北极甜虾 · 醋饭",
    "detailDesc": "北极甜虾，鲜甜软糯，搭配醋饭",
    "sales": 58,
    "rating": "4.8",
    "badge": "",
    "tags": [
      "现握制作",
      "建议即食"
    ],
    "stock": 15,
    "onSale": true,
    "ingredients": "北极甜虾、越光米醋饭",
    "icon": "🍣"
  },
  {
    "id": "eel",
    "categoryId": "nigiri",
    "name": "炙烤鳗鱼手握寿司",
    "image": "/assets/dishes/eel.jpg",
    "price": 3200,
    "desc": "蒲烧鳗鱼 · 照烧汁",
    "detailDesc": "蒲烧鳗鱼现烤，刷秘制照烧汁",
    "sales": 65,
    "rating": "4.7",
    "badge": "",
    "tags": [
      "现烤",
      "建议即食"
    ],
    "stock": 15,
    "onSale": true,
    "ingredients": "蒲烧鳗鱼、秘制照烧汁、越光米醋饭",
    "icon": "🍣"
  },
  {
    "id": "tamago",
    "categoryId": "nigiri",
    "name": "玉子烧手握",
    "image": "/assets/dishes/tamago.jpg",
    "price": 1600,
    "desc": "厚蛋烧 · 海苔",
    "detailDesc": "厚蛋烧微炙，海苔束腰，蛋香浓郁",
    "sales": 41,
    "rating": "4.7",
    "badge": "",
    "tags": [
      "经典",
      "不辣"
    ],
    "stock": 20,
    "onSale": false,
    "ingredients": "土鸡蛋厚蛋烧、海苔、越光米醋饭",
    "icon": "🍣"
  },
  {
    "id": "salmon-sashimi",
    "categoryId": "sashimi",
    "name": "三文鱼刺身",
    "image": "/assets/dishes/salmon-sashimi.jpg",
    "price": 5800,
    "desc": "厚切 · 配紫苏叶",
    "detailDesc": "厚切三文鱼刺身，配紫苏叶与山葵",
    "sales": 45,
    "rating": "4.8",
    "badge": "",
    "tags": [
      "厚切",
      "冰鲜"
    ],
    "specGroups": [
      {
        "id": "portion",
        "name": "份量",
        "options": [
          {
            "id": "p5",
            "name": "5 片",
            "priceDelta": 0
          },
          {
            "id": "p8",
            "name": "8 片",
            "priceDelta": 1800
          }
        ]
      },
      {
        "id": "note",
        "name": "备注",
        "defaultOptionId": "less-wasabi",
        "options": [
          {
            "id": "less-wasabi",
            "name": "少山葵",
            "priceDelta": 0
          },
          {
            "id": "no-soy",
            "name": "不要酱油",
            "priceDelta": 0
          },
          {
            "id": "no-ginger",
            "name": "不加姜",
            "priceDelta": 0
          }
        ]
      }
    ],
    "stock": 10,
    "onSale": true,
    "ingredients": "挪威三文鱼、紫苏叶、山葵",
    "icon": "🐟"
  },
  {
    "id": "sweet-shrimp-sashimi",
    "categoryId": "sashimi",
    "name": "甜虾刺身",
    "image": "/assets/dishes/sweet-shrimp-sashimi.jpg",
    "price": 4800,
    "desc": "北极甜虾 6 只 · 鲜甜软糯",
    "detailDesc": "北极甜虾 6 只，配紫苏叶与山葵",
    "sales": 37,
    "rating": "4.8",
    "badge": "",
    "tags": [
      "生食",
      "鲜甜"
    ],
    "stock": 12,
    "onSale": true,
    "ingredients": "北极甜虾、紫苏叶、山葵",
    "icon": "🐟"
  },
  {
    "id": "tuna-sashimi",
    "categoryId": "sashimi",
    "name": "金枪鱼刺身",
    "image": "/assets/dishes/tuna-sashimi.jpg",
    "price": 6200,
    "desc": "赤身 · 现切",
    "detailDesc": "金枪鱼赤身现切，肉质紧实，鲜味干净",
    "sales": 33,
    "rating": "4.9",
    "badge": "主厨推荐",
    "tags": [
      "现切",
      "赤身"
    ],
    "stock": 10,
    "onSale": true,
    "ingredients": "蓝鳍金枪鱼赤身、山葵",
    "icon": "🐟"
  },
  {
    "id": "salmon-roll",
    "categoryId": "roll",
    "name": "三文鱼细卷",
    "image": "/assets/dishes/salmon-roll.jpg",
    "price": 3600,
    "desc": "三文鱼 · 海苔 · 醋饭",
    "detailDesc": "细卷包裹三文鱼与醋饭，海苔清香",
    "sales": 52,
    "rating": "4.8",
    "badge": "招牌",
    "tags": [
      "现卷",
      "6 切"
    ],
    "specGroups": [
      {
        "id": "portion",
        "name": "份量",
        "options": [
          {
            "id": "p6",
            "name": "6 切",
            "priceDelta": 0
          },
          {
            "id": "p12",
            "name": "12 切",
            "priceDelta": 3000
          }
        ]
      }
    ],
    "stock": 14,
    "onSale": true,
    "ingredients": "三文鱼、海苔、越光米醋饭",
    "icon": "🍥"
  },
  {
    "id": "california",
    "categoryId": "roll",
    "name": "加州卷",
    "image": "/assets/dishes/california.jpg",
    "price": 2600,
    "desc": "蟹柳 · 牛油果 · 黄瓜 · 8 粒",
    "detailDesc": "蟹柳、牛油果与黄瓜，外侧米饭粘白芝麻",
    "sales": 48,
    "rating": "4.7",
    "badge": "",
    "tags": [
      "8 粒",
      "经典"
    ],
    "stock": 18,
    "onSale": true,
    "ingredients": "蟹柳、牛油果、黄瓜、白芝麻、越光米醋饭",
    "icon": "🍥"
  },
  {
    "id": "tempura-roll",
    "categoryId": "roll",
    "name": "炸虾天妇罗卷",
    "image": "/assets/dishes/tempura-roll.jpg",
    "price": 3400,
    "desc": "酥脆炸虾 · 飞鱼籽 · 8 粒",
    "detailDesc": "酥脆炸虾配飞鱼籽，外酥里糯",
    "sales": 40,
    "rating": "4.8",
    "badge": "",
    "tags": [
      "8 粒",
      "现炸"
    ],
    "stock": 12,
    "onSale": true,
    "ingredients": "炸虾天妇罗、飞鱼籽、越光米醋饭",
    "icon": "🍥"
  },
  {
    "id": "salmon-temaki",
    "categoryId": "temaki",
    "name": "三文鱼手卷",
    "image": "/assets/dishes/salmon-temaki.jpg",
    "price": 2200,
    "desc": "三文鱼 · 海苔脆筒",
    "detailDesc": "三文鱼配醋饭卷入海苔脆筒，建议立即食用",
    "sales": 36,
    "rating": "4.8",
    "badge": "",
    "tags": [
      "现卷",
      "建议即食"
    ],
    "stock": 16,
    "onSale": true,
    "ingredients": "三文鱼、海苔脆筒、越光米醋饭",
    "icon": "🌯"
  },
  {
    "id": "eel-temaki",
    "categoryId": "temaki",
    "name": "鳗鱼手卷",
    "image": "/assets/dishes/eel-temaki.jpg",
    "price": 2600,
    "desc": "蒲烧鳗鱼 · 黄瓜丝",
    "detailDesc": "蒲烧鳗鱼配黄瓜丝，卷入海苔脆筒",
    "sales": 29,
    "rating": "4.7",
    "badge": "",
    "tags": [
      "现卷",
      "建议即食"
    ],
    "stock": 14,
    "onSale": true,
    "ingredients": "蒲烧鳗鱼、黄瓜丝、海苔脆筒、越光米醋饭",
    "icon": "🌯"
  },
  {
    "id": "miso",
    "categoryId": "appetizer",
    "name": "味噌汤",
    "image": "/assets/dishes/miso.jpg",
    "price": 1200,
    "desc": "海带 · 豆腐 · 葱花",
    "detailDesc": "海带味噌汤，配豆腐与葱花",
    "sales": 88,
    "rating": "4.8",
    "badge": "",
    "tags": [
      "热汤",
      "暖胃"
    ],
    "specGroups": [
      {
        "id": "portion",
        "name": "份量",
        "options": [
          {
            "id": "std",
            "name": "标准份",
            "priceDelta": 0
          }
        ]
      }
    ],
    "stock": 30,
    "onSale": true,
    "ingredients": "海带、嫩豆腐、葱花、赤味噌",
    "icon": "🥗"
  },
  {
    "id": "edamame",
    "categoryId": "appetizer",
    "name": "盐水毛豆",
    "image": "/assets/dishes/edamame.jpg",
    "price": 1800,
    "desc": "北海道毛豆 · 海盐",
    "detailDesc": "北海道毛豆盐水煮制，清淡爽口",
    "sales": 44,
    "rating": "4.7",
    "badge": "",
    "tags": [
      "冷食",
      "素食"
    ],
    "stock": 20,
    "onSale": true,
    "ingredients": "北海道毛豆、海盐",
    "icon": "🥗"
  },
  {
    "id": "matcha",
    "categoryId": "drink",
    "name": "宇治抹茶",
    "image": "/assets/dishes/matcha.jpg",
    "price": 1800,
    "desc": "现点现刷 · 无糖",
    "detailDesc": "宇治抹茶现点现刷，茶香细腻",
    "sales": 31,
    "rating": "4.9",
    "badge": "",
    "tags": [
      "现刷",
      "无糖"
    ],
    "stock": 15,
    "onSale": true,
    "ingredients": "宇治抹茶粉、纯净水",
    "icon": "🥤"
  },
  {
    "id": "ramune",
    "categoryId": "drink",
    "name": "波子汽水",
    "image": "/assets/dishes/ramune.jpg",
    "price": 1500,
    "desc": "原味 · 200ml",
    "detailDesc": "原味波子汽水，冰镇更佳",
    "sales": 26,
    "rating": "4.7",
    "badge": "",
    "tags": [
      "冰饮",
      "经典"
    ],
    "specGroups": [
      {
        "id": "temp",
        "name": "温度",
        "options": [
          {
            "id": "iced",
            "name": "冰镇",
            "priceDelta": 0
          },
          {
            "id": "room",
            "name": "常温",
            "priceDelta": 0
          }
        ]
      }
    ],
    "stock": 6,
    "onSale": true,
    "ingredients": "碳酸水、砂糖、食用香精",
    "icon": "🥤"
  }
];

const COUPONS = [
  {
    "id": "c128",
    "amount": 1200,
    "threshold": 12800,
    "title": "满 128 减 12",
    "scope": "全场寿司",
    "scopeCategoryId": null,
    "validUntil": "2026-12-31",
    "status": "available"
  },
  {
    "id": "c68",
    "amount": 600,
    "threshold": 6800,
    "title": "满 68 减 6",
    "scope": "手握寿司",
    "scopeCategoryId": "nigiri",
    "validUntil": "2027-01-15",
    "status": "available"
  },
  {
    "id": "c100",
    "amount": 1000,
    "threshold": 10000,
    "title": "满 100 减 10",
    "scope": "全场寿司",
    "scopeCategoryId": null,
    "validUntil": "2026-11-30",
    "status": "expired"
  }
];

module.exports = { CATEGORIES, DISHES, COUPONS };
