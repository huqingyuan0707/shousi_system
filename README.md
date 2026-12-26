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
│   ├── data/menu.js             # 分类、菜品与优惠券（由 scripts/sync_miniprogram_data.py 从后端同步生成）
│   ├── utils/                   # pricing / cart / format / ui（纯函数与轻量提示）
│   ├── services/                # storage / menu / cart / coupon / store / user / address / order / payment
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
└── tests/                       # 小程序服务层 node:test 用例（95 项）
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

浏览器打开 `http://127.0.0.1:8000/`，主要路由：`#/menu`、`#/cart`、`#/checkout`、`#/address`、`#/coupons`、`#/favorites`、`#/orders`、`#/order/<orderNo>`、`#/profile`。

### 微信小程序

微信开发者工具 → 导入项目 → 选择本目录（`project.config.json` 已指定 `miniprogramRoot: miniprogram/`，AppID 为测试号 `touristappid`）。

### 运行测试

```powershell
# 后端测试（server 目录，58 项）
.\.venv\Scripts\python.exe -m pytest -q

# 小程序测试（项目根目录）
node --test tests
```

> `npm test` 等价于 `node --test "tests/*.test.js"`（需 Node 21+ 展开通配符，或 npm 自动将通配符展开）。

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
| POST | `/api/orders/{orderNo}/cancel` | 取消订单（待付款 / 待接单可取消；已支付模拟原路退款并退回优惠券） |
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

- `miniprogram/` 是**独立运行**的原生微信小程序（品牌「鮨 · 松本」，v1.0.0 本地演示版，订单/购物车/地址/收藏/优惠券核销存于本地 Storage，无需后端），换设备或清缓存后订单不可见。信息架构与后端对齐：底部 Tab 为 点餐 / 订单 / 我的（购物车为二级页），共 18 个页面，订单状态机、优惠券适用范围、库存扣减与回补规则与后端一致。
- `server/` + `web/` 是功能更完整的**服务端版**（v2.0.0，FastAPI + JSON 文件持久化，同源托管 Web SPA）。后端菜单数据是唯一数据源，通过 `scripts/sync_miniprogram_data.py` 同步生成 `miniprogram/data/menu.js` 与菜品图片。
- 小程序端为本地优先的混合数据层：本地 Storage 实现完整可离线运行；`miniprogram/config/rules.js` 的 `API_CONFIG.baseUrl` 配置后端地址后，菜单/地址/优惠券/收藏经 `/api/**` 刷新缓存、订单创建/支付/取消/流转/评价/售后优先调服务端（网络不可用自动兜底本地，业务错误原样提示）。支付仍为 mock 模式（服务端 `PAY_CONFIG.mode`）。

## 待办与说明

- 小程序菜品图片为 `miniprogram/assets/dishes/` 下的本地图片（由同步脚本从 `web/assets/dishes/` 复制），未接入真实图片服务（CDN）。
- 未校验配送范围；取餐/配送时间选项按营业时间与当前时刻动态生成（`genTimeSlots`，每 30 分钟一档），非门店实时排班预约；结算提交时校验营业时间（`isOpenNow`）。小程序地址支持手工填写与微信原生地址导入（`wx.chooseAddress`）。
- 登录为本地演示登录（昵称即可，无手机号验证码校验）；无独立商家端/骑手端，小程序订单详情的「演示操作」与 Web 的同名按钮用于模拟接单、出餐、骑手取餐、确认收货、拒单等流转。
- 支付为模拟实现（「模拟下次支付失败」演示开关默认隐藏，`PAY_CONFIG.showSimulateFail` 开启后可在结算页体验失败与重新支付）；已支付订单取消/商家拒单为模拟原路退款，未接入真实支付与退款接口。
- 评价图片在小程序端为本地临时文件路径，仅用于演示；售后审核结果暂无商家端处理入口（审核中状态会禁止重复申请）。
