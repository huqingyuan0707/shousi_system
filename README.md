# 鮨 · 松本 · 寿司点单项目

生产级寿司外卖点单系统。金额全链路使用整数「分」；服务端按菜单与规则重算价格，不信任客户端传入金额。

当前技术栈：

- **用户端**：Taro 4 + React + TypeScript（`apps/client`，一套代码出微信小程序与 H5）
- **商家端**：React + Vite（`apps/admin`）
- **后端**：FastAPI + SQLAlchemy 2 + Alembic，数据全部落在 MySQL；生产可叠加 Redis
- **用户端唯一实现**：Taro 同时产出 H5 与微信小程序，不再维护旧版 `web/` 与原生 `miniprogram/`

接口与数据模型见 [docs/接口与数据模型.md](docs/接口与数据模型.md)。

## 功能特性

- **点餐**：分类浏览、规格加价、收藏、按门店库存与售罄、多门店
- **购物车**：同菜品同规格合并、数量上下限、本地持久化
- **结算**：外卖 / 自取、地址、优惠券、动态时段、营业时间服务端校验
- **支付**：mock 通道可完整走通；配置商户号后切换微信支付统一下单与回调验签
- **订单**：状态机、15 分钟未支付关单（读时清理 + 后台任务）、评价、售后
- **商家后台**：经营概览、订单履约、取餐核销、拒单、售后审核、库存上下架

## 目录结构

```
shousi/
├── apps/client/          # Taro 用户端（H5 / 微信小程序）
├── apps/admin/           # 商家后台
├── server/               # FastAPI
├── docker-compose.yml
└── docs/
```

## 快速开始

### 后端

```powershell
cd server
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

默认连接本机 MySQL：`mysql+pymysql://shousi:shousi@127.0.0.1:3307/shousi`。可用环境变量覆盖：

- `DATABASE_URL=mysql+pymysql://...`
- `MYSQL_HOST` / `MYSQL_PORT` / `MYSQL_USER` / `MYSQL_PASSWORD` / `MYSQL_DATABASE`
- `REDIS_URL=redis://...`
- `SHOUSI_JWT_SECRET`
- `SHOUSI_PAY_MODE=mock|wechat`

菜单、门店、优惠券、规则、库存、订单与用户数据均从 MySQL 读取。启动时只补缺失的演示记录，不会覆盖已有菜品、价格和规则。需要重置演示目录时设置 `SHOUSI_SEED_RESET=1`。

商家后台默认账号：`admin` / `shousi-admin`。

用户登录：

- H5 / 演示：`POST /api/auth/login` `{ "nickname": "食客" }`
- 小程序：`POST /api/auth/wechat` `{ "code": "wx.login code" }`

### Taro 用户端

```powershell
cd apps/client
pnpm install
pnpm dev:h5
```

H5 开发地址 `http://127.0.0.1:10086`，接口代理到 `8000`。

微信小程序：`pnpm dev:weapp`，用开发者工具打开 `apps/client`。

> Windows 若开启 Smart App Control，可能拦截 Taro 未签名的原生编译模块。此时用 `pnpm dev:h5:vite` 启动同一套页面的 H5 开发服务，地址为 `http://127.0.0.1:10086/h5.html`。正式小程序与官方 H5 包请在 Linux / Docker / CI 中构建。

### 商家后台

```powershell
cd apps/admin
pnpm install
pnpm dev
```

打开 `http://127.0.0.1:5173`。

### Docker

```powershell
docker compose up --build
```

会启动 MySQL、Redis 与 API。

## 测试

```powershell
server\.venv\Scripts\python.exe -m pytest server/tests -q
```

## 业务规则

| 规则 | 当前值 |
| --- | --- |
| 外卖起送价 | 15 元 |
| 配送费 | 6 元 |
| 免配送费门槛 | 商品小计满 34 元 |
| 待支付超时关闭 | 15 分钟 |
| 单品最大数量 | 99 |

订单状态：待付款 → 待接单 → 制作中 → 待取餐 / 配送中 → 已完成；用户可在待付款、待接单、制作中、待取餐取消，配送中不可取消。超时关闭展示为「已取消」。售后仅已完成订单可申请，由商家后台审核。

## 上线准备

- 配置备案域名、HTTPS、小程序 request 合法域名
- 设置微信 `WECHAT_APPID` / `WECHAT_SECRET`
- 真实支付需 `WECHAT_MCH_ID`、证书与 `WECHAT_NOTIFY_URL`，并将 `SHOUSI_PAY_MODE=wechat`
- 健康检查：`/api/health` 存活，`/api/ready` 就绪
- 日志为 JSON，并带 `X-Request-Id`；需要把 OpenTelemetry span 打到控制台时设置 `SHOUSI_OTEL_CONSOLE=1`
- OpenAPI 契约：`docs/openapi.json`，前端类型由 `pnpm gen:api` 生成
