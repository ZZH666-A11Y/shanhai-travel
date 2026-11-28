# 山海行 ShanHai Travel · Ver 4.0

> 一个前后端打通、数据落到 MySQL 的旅游平台：目的地浏览、攻略游记、收藏、三步预订（**全额模拟支付**）、个人中心、内容发布、管理后台、数据看板。
>
> 课程：软件工程（FZU–MU）· 项目组：**GOAT_666** · 版本：Ver 4.0

<p>
<img alt="Node" src="https://img.shields.io/badge/Node.js-18%2B-3c873a?style=flat-square">
<img alt="MySQL" src="https://img.shields.io/badge/MySQL-5.7%2B-00758f?style=flat-square">
<img alt="Express" src="https://img.shields.io/badge/Express-4.19-000?style=flat-square">
<img alt="Vanilla" src="https://img.shields.io/badge/Frontend-Vanilla%20JS-f7df1e?style=flat-square">
</p>

![首页](docs/screenshots/01-home.jpg)

---

## 一、这一版做了什么（相对 Ver 3.0）

Ver 3.0 是纯静态原型：13 个 HTML，数据写死在页面里，登录靠 `localStorage` 里的一个 `sh_role` 字符串，收藏和订单刷新就没了。

Ver 4.0 **保留全部页面结构与视觉体系**（Tailwind + iconify、同一套 sand/cream/ink/pine 色板、同样的栅格与留白），把"能不能真的用起来"这件事补齐：

| 维度 | Ver 3.0 | Ver 4.0 |
| --- | --- | --- |
| 数据来源 | 页面里的硬编码数组 | Node + MySQL 15 张业务表 / 17 张物理表 |
| 登录 | `localStorage.sh_role = 'user'` 就能"登录" | bcrypt 校验 + JWT（7 天），401 自动退出 |
| 目的地列表 | 静态 9 张卡 | 服务端筛选（地区/类别/关键词/日期/排序）+ 分页 |
| 预订 | 前端算完弹一个"成功" | 事务写 `orders + order_items`，拿到真实订单号，再走模拟支付 |
| 收藏 / 游记 / 评论 | 刷新即丢 | 落库，跨设备可见 |
| 后台 | 一排演示按钮 | 五个 Tab 的真实 CRUD + CSV 导出 |
| 看板 | 硬编码柱状图 | `/api/insights/overview` 聚合真实数据 |
| AI 助手 | "即将上线" | 本地关键词规则引擎，返回可点进详情的行程建议 |

### 功能一览

| 页面 | 路径 | 能力 |
| --- | --- | --- |
| 首页 | `frontend/home.html` | 公告、个性化推荐（按收藏重排）、本周精选、攻略、平台统计、AI 旅行助手 |
| 目的地 | `frontend/destinations.html` | 6 类筛选 + 关键词 + 出行日期 + 3 种排序 + 分页，空态兜底 |
| 目的地详情 | `frontend/destination-detail.html` | 相册、概览、门票多选合计、精选玩法、评论与星级、相关推荐、收藏 |
| 预订 | `frontend/booking.html` | 三步：选套餐/房型/门票/附加体验 → 填出行人 → 模拟支付，实时算价与早鸟优惠 |
| 攻略游记 | `frontend/guides.html` / `guide-detail.html` | 分类筛选、搜索、正文分段渲染、评论、收藏 |
| 我的行程 | `frontend/profile.html` | 概览、订单（支付/取消/退订）、我的游记、我的收藏、资料与改密码 |
| 收藏 | `frontend/favorites.html` | 按类型筛选、排序、取消收藏 |
| 发布游记 | `frontend/publish.html` | 封面与多图上传、标签、草稿/发布、字数与阅读时长 |
| 登录注册 | `frontend/login.html` | 真实登录、注册、演示账号一键填充 |
| 管理后台 | `frontend/admin.html` | 概况、目的地/攻略/游记/用户/公告 CRUD、CSV 导出 |
| 数据看板 | `frontend/insights.html` | 7/30/90 天趋势、类别环形图、地区排行、TOP6、CSV 导出 |

其他截图见 [`docs/screenshots/`](docs/screenshots/)。

---

## 二、快速开始

启动 MySQL 8 后，先创建单独的空演示库与数据库账号。复制一次 `backend/.env.example` 为 `backend/.env`，填入 `DB_USER`、`DB_PASSWORD` 和 `DB_NAME`。用以下命令生成随机值并填入 `JWT_SECRET`。已有配置时直接编辑原文件。

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
npm --prefix backend ci
node scripts/init-db.js
node scripts/check-db.js
npm --prefix backend start
```

在项目根目录执行。初始化脚本只接受已创建的空库，默认导入本地演示数据并生成访问日志。已有本项目数据库按[部署指南](docs/DEPLOY.md)备份并运行 `node scripts/migrate-db.js`。配置成功后也可双击 `scripts\start-local.bat`，脚本会检查依赖和库表并打开浏览器。默认入口为 <http://localhost:3000/>，就绪检查为 `/api/health`，响应的 `data.db` 应为 `up`。

以下账号只用于本地演示库。

| 账号 | 密码 | 角色 |
| --- | --- | --- |
| `linxiaoman` | `123456` | 普通用户（有订单、收藏、游记） |
| `admin` | `admin123` | 管理员 |
| `liuruizhi` / `zhangzexin` / `zhaozihan` / `hezhihua` / `alan` / `yezi` | `123456` | 普通用户 |

云生产新库由部署管理员导入 `database/schema.sql`，应用使用独立的运行数据库账号和持久上传目录。演示种子及上述账号仅供本地使用。TLS、权限、版本迁移与备份恢复见[部署指南](docs/DEPLOY.md)。

---

## 三、目录结构

```
ShanHai-Travel-Ver4.0/
├─ frontend/                  # 13 个页面（保留 Ver3.0 的结构与 Tailwind 类体系）
│  ├─ *.html                  # 首页 / 目的地 / 详情 / 预订 / 攻略 / 游记详情 /
│  │                          # 收藏 / 我的行程 / 发布 / 登录 / 后台 / 看板 / index 跳转
│  ├─ js/
│  │  ├─ api.js               # window.SH：会话、请求封装、SH.API.*、toast、格式化
│  │  ├─ site.js              # 导航栏会话挂载、退出登录、页面守卫
│  │  ├─ page-*.js            # 预订 / 目的地列表 / 我的行程 / 发布 的页面脚本
│  │  ├─ tailwindcss.js       # 本地 Tailwind 运行时（不要删，删了样式全失效）
│  │  ├─ iconify-icon.min.js  # 图标运行时
│  │  └─ mdi-icons.js         # 图标白名单
│  ├─ assets/img/             # 75 张配图
│  └─ uploads/                # 用户上传的图片（运行时生成，已 gitignore）
├─ backend/
│  ├─ src/
│  │  ├─ app.js               # express 装配、静态目录、页面日志、错误处理
│  │  ├─ config.js            # .env 读取
│  │  ├─ db.js                # mysql2 连接池 + 事务封装
│  │  ├─ middleware/auth.js   # JWT 签发与 optional/require/requireAdmin
│  │  ├─ utils/http.js        # 统一响应包与 ApiError
│  │  └─ routes/              # auth / catalog / social / booking / user / upload / admin
│  ├─ .env.example
│  └─ package.json
├─ database/
│  ├─ schema.sql              # 17 张表（utf8mb4，含外键与索引）
│  └─ seed.sql                # 9 个目的地、8 个账号、订单/游记/评论等初始数据
├─ scripts/
│  ├─ start-local.bat         # 一键启动
│  ├─ check-db.js             # 库表自检
│  ├─ init-db.js              # 本地空库建表、演示数据和访问日志
│  ├─ migrate-db.js           # 既有库补充访问日志来源字段
│  └─ smoke-api.ps1           # API 回归验证
└─ docs/
   ├─ API.md                  # 接口文档
   ├─ DEPLOY.md               # 本机 / 局域网 / 云服务器部署 + 数据迁移
   ├─ screenshots/            # 18 张运行截图
   └─ sprint/                 # Sprint Essay（英文一篇，含 burn-up 图，可直接发 CSDN）
```

---

## 四、技术选型与理由

| 层 | 选择 | 为什么 |
| --- | --- | --- |
| 前端 | 原生 JS + 既有 Tailwind 体系 | 需求是"不要改整体框架"；引框架就得重写 13 个页面，风险远大于收益 |
| 后端 | Node.js 18 + Express 4 | 与前端同一种语言，交付给同学后不用装第二套运行时；本项目 IO 密集、无重计算，Express 足够 |
| 数据库 | MySQL 8 + `mysql2/promise` | 课程要求且本机已装；连接池 + 事务，订单写入保证原子性 |
| 鉴权 | JWT（无状态）+ bcryptjs | 免 session 存储，云上多实例也不用共享状态；bcrypt cost 10 在本地毫秒级 |
| 支付 | **纯状态机模拟** | 明确要求"不得产生真实交易"，所以只写 `pending/paid/cancelled/refunded`，不引任何支付 SDK |
| 图片 | 本地 `multer` 落盘 | 课程验收在单机；上云再换 OSS 也只是改 `upload.js` 一处 |

后端使用 `express`、`mysql2`、`bcryptjs`、`jsonwebtoken`、`cors`、`dotenv`、`multer` 和 `sanitize-html`。

---

## 五、数据模型（要点）

17 张表，核心关系：

```
users ─┬─< orders ─< order_items
       ├─< posts ─< comments
       ├─< favorites >─ destinations / guides / posts
       └─< page_views

destinations ─┬─< destination_images
              ├─< tickets
              ├─< experiences
              ├─< packages
              └─< guides / posts / comments / orders

hotels ─< hotel_rooms        addons        notices
```

设计取舍：

- 金额统一 `DECIMAL(10,2)`，不用 `FLOAT`，避免 0.1+0.2 那类误差；
- `favorites` 用 `(user_id, target_type, target_id)` 唯一索引做"一人一次"，取消收藏靠 `DELETE`；
- `order_items` 单独成表而不是订单里存 JSON：订单详情、营收统计、类别占比都从它聚合；
- `page_views` 只存 `path / user_id / created_at`，页面访问日志的写入失败不影响主流程（`try/catch` 静默）。

---

## 六、模拟支付的边界（重要）

- 下单：`POST /api/orders` → 状态 `pending`，返回真实订单号；
- 支付：`POST /api/orders/:id/pay` → 状态改 `paid`，写 `paid_at` 与 `pay_method`（`mock-alipay` / `mock-wechat` / `mock-card` / `mock-balance`），响应里固定带 `mock: true`；
- 取消 / 退订：`pending → cancelled`，`paid → refunded`；
- 全站金额、营收、看板统计都来自这些模拟订单，**页面上多处标注"模拟支付 / 不涉及真实资金流转"**；
- 代码里没有任何支付 SDK、没有任何 `https://` 支付网关调用。

---

## 七、文档

- 接口：[`docs/API.md`](docs/API.md)
- 部署与迁移：[`docs/DEPLOY.md`](docs/DEPLOY.md)
- 使用报告（功能位置、后续可完善点、数据库交接）：[`使用报告.md`](使用报告.md)
- Sprint Essay（英文，覆盖完整 8 天 Sprint）：[`docs/sprint/sprint-essay.md`](docs/sprint/sprint-essay.md)

---

## 八、已知限制

1. 图片存本地磁盘，多实例部署要换对象存储；
2. 无邮件/短信服务，注册不发验证码、忘记密码只能找管理员重置；
3. AI 助手是本地关键词匹配，不是大模型，只做意图识别与目的地推荐；
4. 评论没有审核队列，只有管理员删除；
5. 前端无构建步骤，所以没有 Tree-shaking，`tailwindcss.js` 是完整运行时（约 410KB）。

这些都在 [`使用报告.md`](使用报告.md) 第五节列了改进方案。

---

## 九、团队

| 成员 | GitHub | 分工 |
| --- | --- | --- |
| 刘睿智 | [@Llzy-666](https://github.com/Llzy-666) | 后端（接口、鉴权、订单事务、部署脚本） |
| 张泽新 | [@zzx66689](https://github.com/zzx66689) | 测试（用例、接口冒烟、页面回归） |
| 赵子涵 | [@ZZH66-A11Y](https://github.com/ZZH66-A11Y) | 前端（页面结构与视觉、交互接线） |
| 何智铧 | [@LegendofLitang](https://github.com/LegendofLitang) | 测试（数据校验、看板核对、文档） |
