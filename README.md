# 鮨 · 松本 · 寿司点单项目

一套寿司外卖点单系统，包含**原生微信小程序**、**FastAPI 后端**与**原生 Web 单页前端**三套实现。核心约定：金额全链路使用整数「分」，禁止浮点参与金额计算；服务端按菜单与规则重算价格，不信任客户端传入金额。

## 功能特性

- **点餐**：分类浏览、菜品规格单选与加价、收藏、库存与售罄状态、多门店（含仅支持自取的门店）
- **购物车**：同菜品同规格合并、数量上下限、规格规整、持久化
- **结算**：外卖配送 / 到店自取、收货地址管理、优惠券抵扣、取餐/送达时段选择、订单备注
- **支付**：模拟支付（mock，支持支付方式选择与失败模拟），预留真实微信支付接入点
- **订单**：状态机流转、15 分钟未支付超时关闭、商家拒单、评价、售后、多状态筛选与详情
- **个人中心**：资料编辑、资产汇总（优惠券 / 收藏 / 订单数量 / 积分）

## 目录结构

```
shousi/
├── project.config.json          # 微信开发者工具配置（miniprogramRoot: miniprogram/，touristappid 测试号）
├── package.json                 # npm test
├── miniprogram/                 # 原生微信小程序（本地 Storage 服务层）
│   ├── app.js / app.json / app.wxss
│   ├── config/rules.js          # 业务规则与门店信息
│   ├── data/menu.js             # 分类与菜品（emoji 图标占位）
│   ├── utils/                   # pricing / cart / format（纯函数）
│   ├── services/                # storage / cart-service / address-service / order-service / payment
│   └── pages/                   # menu / dish-detail / cart / checkout / pay-result / orders / order-detail / profile / address / coupons / favorites / review / search / stores / aftersale / help / settings / login
├── server/                      # FastAPI 后端（同源托管 web/）
│   ├── app/
│   │   ├── main.py              # create_app 工厂、CORS、挂载 web/、注册路由
│   │   ├── config.py            # 规则、多门店、状态机、金额格式化、路径配置
│   │   ├── data.py              # 菜单与分类数据（与小程序对齐）
│   │   ├── pricing.py / cart.py # 计价与购物车纯函数
│   │   ├── store.py             # JSON 文件存储（线程锁 + 临时文件原子替换）
│   │   ├── routers/             # meta / addresses / coupons / favorites / profile / orders
│   │   └── services/            # address_service / coupon_service / order_service / payment
│   ├── tests/                   # pytest 用例（58 项）
│   ├── data/db.json             # 运行期数据（首次启动自动生成）
│   └── requirements.txt
├── web/                         # 原生 ES Module Web 前端（hash 路由）
│   ├── index.html
│   ├── css/
│   ├── js/                      # api / app / cart / format / store / ui / icons / constants / pages/
│   └── assets/                  # 菜品图片
└── tests/                       # 小程序服务层 node:test 用例（46 项）
```

## 快速开始

### 后端 + Web 前端

```powershell
cd server
# 首次安装依赖
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
# 启动（同时提供 /api/** 与 Web 页面）
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

浏览器打开 `http://127.0.0.1:8000/`，主要路由：`#/menu`、`#/cart`、`#/checkout`、`#/address`、`#/coupons`、`#/favorites`、`#/orders`、`#/order/<orderNo>`、`#/me`。

### 微信小程序

微信开发者工具 → 导入项目 → 选择本目录（`project.config.json` 已指定 `miniprogramRoot: miniprogram/`，AppID 为测试号 `touristappid`）。

### 运行测试

```powershell
# 后端测试（server 目录，58 项）
.\.venv\Scripts\python.exe -m pytest -q

# 小程序测试（项目根目录，46 项）
node --test tests
```

> `package.json` 中的 `npm test` 使用 `node --test "tests/*.test.js"`，需 Node 21+ 才能展开通配符；在 Node 20 下请直接使用 `node --test tests`。

## 业务规则

规则集中在 `server/app/config.py`，小程序端对应 `miniprogram/config/rules.js`。

| 规则 | 当前值 |
| --- | --- |
| 外卖起送价 | 30 元（仅外卖校验，到店自取不校验） |
| 配送费 | 6 元 |
| 免配送费门槛 | 商品小计满 68 元 |
| 打包费 | 0 元（暂不收取） |
| 待支付超时关闭 | 15 分钟 |
| 单品最大数量 | 99 |
| 支付方式 | mock 模拟支付（`PAY_CONFIG.mode`） |

门店：国贸店「鮨 · 松本」（支持配送）与望京店（堂食专门店，仅支持自取，用于「当前门店不支持配送」异常态演示）。

订单状态机：

```
PENDING_PAY（待付款）
    ├→ PENDING_ACCEPT（待接单，支付成功）→ MAKING（制作中）
    │                                         ├→ WAITING_PICKUP（待取餐）→ COMPLETED（已完成）
    │                                         └→ DELIVERING（配送中）→ COMPLETED（已完成）
    │                        PENDING_ACCEPT 可拒单 → CANCELLED（已取消）
    ├→ CANCELLED（用户取消）
    └→ CLOSED（超时关闭）
```

兼容历史数据的 `PAID` 状态。

## 接口一览

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 健康检查 |
| GET | `/api/meta` | 门店列表、业务规则、支付配置、时段选项、分类 |
| GET | `/api/menu` | 菜品列表（含库存、售罄、收藏、默认单价与规格标记） |
| GET / POST | `/api/addresses` | 地址列表 / 新增地址 |
| PUT / DELETE | `/api/addresses/{id}` | 编辑 / 删除地址 |
| GET | `/api/coupons` | 优惠券列表（`?status=`）与数量汇总 |
| GET / POST | `/api/favorites` | 收藏列表 / 添加收藏 |
| DELETE | `/api/favorites/{dish_id}` | 取消收藏 |
| GET / PUT | `/api/profile` | 个人资料与资产汇总 / 更新昵称头像 |
| POST / GET | `/api/orders` | 创建订单 / 订单列表（`?status=all\|pending\|awaiting\|delivering\|active\|done\|closed`） |
| GET | `/api/orders/{orderNo}` | 订单详情 |
| POST | `/api/orders/{orderNo}/pay` | 模拟支付（支持 `channel`、`simulateFail`） |
| POST | `/api/orders/{orderNo}/cancel` | 取消待付款订单 |
| POST | `/api/orders/{orderNo}/reject` | 商家拒单 |
| POST | `/api/orders/{orderNo}/transition` | 状态流转，body `{"toStatus": "..."}` |
| POST | `/api/orders/{orderNo}/review` | 订单评价 |
| POST | `/api/orders/{orderNo}/after-sale` | 申请售后 |

约定：金额全链路整数「分」；下单时由服务端按菜单与规则重算价格、规格文案和配送费；业务错误返回 `{"detail": "中文提示"}`，资源不存在返回 404。

## 配置与数据

- 数据文件默认 `server/data/db.json`，可用环境变量 `SHOUSI_DB_PATH` 覆盖（测试或多实例场景）。
- 重置演示数据：停止服务后删除 `server/data/db.json` 再启动。
- 支付为 mock 模式；接入真实微信支付需后端统一下单、商户号与证书、支付回调验签及退款接口。

## 两套实现的关系

- `miniprogram/` 是**独立运行**的原生微信小程序（品牌「元气寿司」，单门店，订单存于本地 Storage，无需后端），换设备或清缓存后订单不可见。
- `server/` + `web/` 是功能更完整的**升级版**（品牌「鮨 · 松本」，v2.0.0，新增多门店、优惠券、收藏、个人中心、库存、评价与售后），通过 JSON 文件持久化。
- 两套实现目前各自维护规则与菜单数据，尚未通过 API 打通；小程序端未接入后端服务。

## 待办与说明

- 小程序端菜品图片为本地 assets 占位图，未接入真实图片服务。
- 未校验营业时间，不支持预约时段、配送范围校验、微信原生地址选择。
- 登录为本地演示登录（昵称即可，无手机号验证码校验）；无独立商家端/骑手端，履约状态由演示操作或接口驱动。
- 支付为模拟实现，已支付订单不支持自助退款。
