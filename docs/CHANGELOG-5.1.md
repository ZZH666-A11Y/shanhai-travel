# Ver5.0 → Ver5.1：服务器版加固移植记录

> 版本：Ver 5.1（2026-12-13）· 基线 A：Ver5.0 工作区（按《山海行-统一缺陷清单-草稿》改出的版本）· 基线 B：服务器线上 release（`/opt/shanhai-travel/current`，提交 `a550c1f`，HTTPS 8003）。
>
> 一句话：**5.1 = 5.0 的 62 条缺陷修复 + 服务器版独有的安全与一致性加固 + 数据库结构自校准 + 本地一键启动脚本**。功能面与 5.0 完全一致，行为差异只出现在“更严的校验、更安全的鉴权、更稳的库存/订单事务”。

---

## 一、为什么会有这一版

线上跑的是 11-28 部署的服务器版（带自建 TLS、加固过的鉴权/上传/静态服务），而 Ver5.0 是基于 Ver4.0 工作区按缺陷清单改出来的。两条线各自演进，直接拿 5.0 覆盖上去会**丢掉服务器版的加固**（金额校验、并发保护、魔数校验、CSP、限流、凭证版本等）。

因此 5.1 的做法是：以 5.0 为主体，把服务器版里“5.0 没有”的每一条都搬回来，逐文件 diff 核对；再用服务器版的字段习惯校准数据库（老库缺列是这次踩到的最痛问题）。

## 二、从服务器版搬回的加固（含缺陷对应关系）

| 编号 | 服务器版做法 | 5.1 落点 | 对应用户可见效果 |
| --- | --- | --- | --- |
| X1 | 下单只收 `itemId/数量`，金额一律服务端查库重算；前端传的价格字段被忽略 | `backend/src/routes/booking.js` 建单校验 + 事务内复核（`assert` + `FOR UPDATE` 读取真实价格） | 前端改价、改包价无法生效 |
| X2 / U53 | `/api/insights/*` 全部挂 `requireAdmin` | `backend/src/routes/admin.js`（insights 路由定义处） | 未登录访问看板接口返回 401 |
| X3 | 支付用「条件 UPDATE + 事务内二次读取」，重复支付直接返回已支付 | `backend/src/routes/booking.js` `pay` 分支 | 连点两次支付只成功一次，不重复扣库存 |
| X4 | 静态目录 `path.resolve` + 前缀包含校验，`..` 穿越 404 | `backend/src/app.js` 静态目录装配 | `/uploads/..%2f..%2fbackend%2f.env` → 404 |
| X5 | `orders.destination_id` 加外键；多态表（comments/favorites）不加 FK | `database/schema.sql` + 迁移脚本 | 目的地被删不会留下悬空订单 |
| — | JWT 令牌绑定密码哈希摘要（`credentialVersion`），改密/改状态立即失效旧令牌 | `backend/src/middleware/auth.js`（`credentialVersion(hash)` + 签发与校验两处） | 改密码后其它设备需重新登录 |
| — | `JWT_SECRET` 强制长度校验，弱口令直接拒绝启动 | `backend/src/config.js` | 部署时忘配密钥会立即报错而不是静默用默认值 |
| — | 上传白名单扩展名 + 魔数（文件头）校验 + 按 IP 限流 | `backend/src/routes/upload.js`（`matchesSignature` / `limitUploads`） | 把 txt 改名成 .jpg 上传 → 400“图片内容与格式不符” |
| — | 管理员不能改自己的角色/状态（事务内复核操作者权限） | `backend/src/routes/admin.js`（`SELF_EDIT` 断言 + 事务内 SELECT 复核） | 后台点“改自己” → 400 不能修改自己的角色或状态 |
| — | 删除目的地前检查被引用（guides/posts/orders/tickets…），事务内级联清理 | `backend/src/routes/admin.js`（目的地 DELETE 分支） | 删有游记/订单的目的地被拒绝并说明原因 |
| — | 游客/用户帖子可见性（草稿、隐藏、评论关闭）在 SQL 层过滤 | `backend/src/routes/social.js`（`visibleTarget` / `TARGET_TYPES`） | 隐藏游记的收藏、评论、点赞都不再出现 |
| — | 评论删除软删除 + 事务 + 事务内重算目的地评分 | `backend/src/routes/social.js` / `backend/src/routes/catalog.js` | 删评论后星级实时回落，不出现负数 |
| — | 取消/退订按 `order_items.item_id` 回滚各自库存 | `backend/src/routes/booking.js` | 退订后房型/门票余量恢复 |
| — | 页面访问与攻略阅读数按「访客+资源+日期」去重（`viewCache`） | `backend/src/app.js` | 刷新页面不再无限刷访问量 |
| — | CORS 白名单、CSP/安全响应头、JSON 体积上限、统一错误包（不泄栈） | `backend/src/app.js` | 生产环境报错只回业务提示 |
| — | 服务端 HTTPS 入口（`server.cjs`，`https.createServer`，TLSv1.2+） | 服务器专用，不进本地包；5.1 本地仍用 `src/app.js` 的 HTTP | 线上 `https://118.31.246.176:8003/` |

> 说明：`server.cjs`、`bin/shanhai`、`etc/*`、`systemd/*` 是**服务器运维文件**，不随 5.1 发布包分发（涉及证书与权限），只在 `docs/DEPLOY.md` 里描述部署方式。

## 三、缺陷清单对照

62 条用户侧缺陷（U01–U62）在 5.0 已全部修复并验证，5.1 原样保留；逐条证据见 [`DEFECT_MATRIX.md`](DEFECT_MATRIX.md)。5.1 相对 5.0 的增量只有上表那些“接口/安全层”条目，用户操作路径没有变化。

按页面汇总（数字为条数）：

| 页面 | 条数 | 编号 |
| --- | --- | --- |
| 首页 | 5 | U01–U05 |
| 攻略列表 / 详情 | 7 | U06–U12 |
| 目的地列表 / 详情 | 10 | U13–U22 |
| 预订页 | 13 | U23–U35 |
| 发布 / 收藏 | 5 | U36–U40 |
| 个人中心 | 12 | U41–U52 |
| 看板 | 4 | U53–U56 |
| 管理后台 | 4 | U57–U60 |
| 登录页 | 2 | U61–U62 |
| 接口 / 数据库层 | 5 | X1–X5（X5 为多态外键的设计取舍，其余已修） |

## 四、数据库结构自校准（这次最痛的一个坑）

**现象**：老库直接跑 5.x 代码，首页/详情页 500，日志是 `ER_BAD_FIELD_ERROR: Unknown column 'g.featured' in 'order clause'`。

**根因**：`scripts/check-db.js` 只检查“表在不在”，不检查“列全不全”；只要库里有同名表，`scripts/init-db.js` 就不会跑，于是 4.0 时期的老表结构一直留着。

**5.1 的做法**：新增 `scripts/migrate-db.js`（幂等、可反复执行、只补不删）：

- `guides.featured`（U58 推荐位）、`order_items.item_id`（U50 库存回滚）、`users.settings`（U48 通知偏好）、`posts.visibility` / `posts.comments_enabled`（U37）、`posts.likes`、`orders.destination_id`；
- 新表：`routes`、`guide_likes`、`follows`、`post_likes`；
- 宽表：`hotels` 补到 8 列、`hotel_rooms` 补到 9 列；`destination_details` 补到 15–18 列。

同时 `scripts/start-local.bat` 每次启动都先跑 migrate（失败就给中文提示，不阻塞启动），并把 `schema.sql` 里漏掉的 `posts.likes` 补上——5.0 的 `schema.sql` 建新库时游记点赞会直接 500。

**老库升级命令**（先备份）：

```bash
mysqldump -u root -p shanhai_travel > backup.sql
node scripts/migrate-db.js
```

## 五、本地运行（详见 `本地运行说明.txt`）

Windows 双击根目录 `启动山海行-Windows.bat`，或手动：

```bash
cd backend
npm install            # 首次
copy .env.example .env # 改数据库口令
node ../scripts/migrate-db.js   # 老库补列（新库可跳过）
node ../scripts/init-db.js      # 只在空库时执行：建表 + 演示数据
node src/app.js                 # http://localhost:3000/
```

`start-local.bat` 会依次：检测 Node → 确保 MySQL 服务 → 生成 `.env` → 缺 `node_modules` 才 `npm install` → 跑 migrate → 空库才 init-db → 启动并在 2 秒后开浏览器；端口被本系统占用则复用，被别的程序占用才提示。

## 六、部署到服务器（与现状对齐）

线上结构与本地不同，按下面来（`current` 是指向 release 的软链，升级靠切链而不是覆盖）：

1. 把 5.1 打包成 `release-5.1` 上传到 `/opt/shanhai-travel/`，属主保持 `shanhai-web:shanhai-web`；
2. `cd /opt/shanhai-travel/release-5.1/backend && npm ci --omit=dev`（服务器无外网时提前在本地打好 `node_modules` 压缩包）；
3. 写 `backend/.env`：`DB_HOST=127.0.0.1`、`DB_PORT=3307`、`DB_USER=shanhai`、`DB_PASSWORD=***`、`DB_NAME=shanhai_travel`、`JWT_SECRET=<32 位以上随机串>`；
4. `node scripts/migrate-db.js`（老库补列，幂等）；
5. 切链：`ln -sfn /opt/shanhai-travel/release-5.1 /opt/shanhai-travel/current`；
6. `sudo shanhai restart travel`，看 `sudo shanhai log travel`；
7. 验收：`curl -k https://127.0.0.1:8003/api/health` 返回 `{"ok":true,...,"data":{"db":"up"}}`（自签名证书，浏览器会提示“不安全”，选继续访问即可）。

访问地址注意：**山海行线上是 8003（HTTPS）**，8001 是 ContactHub、8000 是 Calculator，不要混。

## 七、5.1 已跑过的验证

- 接口冒烟：登录/注册、目的地列表与筛选、详情、攻略/游记详情与评论、收藏切换、发布、下单→支付→取消（库存回滚）、后台各 CRUD、insights 鉴权、上传（合法/非法/伪装）、路径穿越、隐私字段（公开列表不含 email/phone）；
- 浏览器端到端：首页、目的地详情、登录跳转、个人中心统计与账号设置、发布游记；
- 数据库自校准：对一台**缺列的老库**执行 `migrate-db.js` 后，原先 500 的接口恢复 200。

未做：真实支付、邮件/短信、多实例部署、HTTPS 在本地（本地走 HTTP:3000）。

## 八、与 5.0 的目录差异

新增 / 覆盖（都来自服务器版）：

```
backend/src/config.js          覆盖：JWT_SECRET 强度校验 + 生产必填项检查
backend/src/middleware/auth.js 覆盖：credentialVersion 绑定密码摘要
backend/src/routes/upload.js   覆盖：扩展名白名单 + 魔数校验 + 限流
backend/src/routes/*.js        覆盖：金额服务端重算、FOR UPDATE、自改拦截等
scripts/migrate-db.js          新增：数据库结构校准（幂等，只补不删）
scripts/ensure-env.js          新增：自动生成 .env（含随机 JWT_SECRET）
scripts/bootstrap-db.js        新增：用 root 建库建账号（首次安装用）
scripts/smoke-api.ps1          新增：接口冒烟脚本
backend/.env.example           更新：补 JWT_SECRET/端口/上传目录说明
本地运行说明.txt                重写为 5.1 版
docs/CHANGELOG-5.1.md          本文件（新增）
```

删除：

- `docs/2026-12-13-working.patch`（27 万字节的旧基线补丁，5.1 是独立目录交付，留着只会误导）；
- `node_modules`、`.env`、`frontend/uploads`、`backend/uploads`（与 5.0 一样不入包，运行时重装/生成）。
