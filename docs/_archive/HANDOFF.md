# 山海行 ShanHai-Travel · 交接文档（2026-12-13）

> 给下一位接手修改的 AI / 开发者。先读完本文件，再读同目录的 `NEXT_AGENT_PROMPT.md`（可直接粘贴给模型）和 `DEFECT_MATRIX.md`（62 条缺陷逐条状态）。
> 本文件描述的是**当前工作区真实状态**，不是计划、不是推测。所有“已修”都指工作区里已有改动；仓库尚未 commit。

---

## 1. 项目、仓库与基线

| 项 | 值 |
| --- | --- |
| 真实项目 | 山海行 ShanHai-Travel Ver4.0（Node/Express + MySQL + 原生 HTML/Tailwind，13 个页面） |
| 上游仓库 | `https://github.com/ZZH666-A11Y/shanhai-travel` |
| 本地路径 | `/home/user/Doubao/chats/38460287826547970/shanhai-travel` |
| 基线 commit | `0c5a54a`（信息：wire all 13 pages to the real API and drop localStorage demo state） |
| 当前分支 | 上游默认分支，**未提交、未推送**；全部改动都在工作区 |
| 补丁快照 | `docs/2026-12-13-working.patch`（含新增文件 `frontend/post-detail.html`，约 3180 行） |
| 缺陷来源 | `山海行-统一缺陷清单-草稿.docx`（U01–U62 + X1–X5）与三篇 CSDN 博客（后台鉴权、评论删除、阅读数防刷、点赞/关注落库） |

**关于“上一个 AI 的修改”**：在本环境中没有找到前序 AI 的 commit、分支或 stash，也没有残留补丁。因此本轮是按上游 `0c5a54a` 重新核对后直接改的。不要假设存在别人的分支；以当前工作区 + `docs/2026-12-13-working.patch` 为准。若你拿到的是另一份仓库，先 `git status`、`git log --oneline -5`、`git diff --stat` 对齐，再决定是否套用补丁。

**不要做的事**：
- 不要 `git reset --hard`、不要 `git checkout .`，会丢掉全部修复。
- 不要执行 `node scripts/init-db.js` 去“修数据”——它会 **DROP 并重建**所有表，老数据全没。改表结构请用 `database/migrations/2026-12-13-security-and-consistency.sql`。
- 不要相信前端传上来的价格、库存、商品名。服务端已经改为按 `itemId` 查库核价，这个约束必须保留。

---

## 2. 快速启动

```bash
cd backend
npm install
cp .env.example .env          # 默认 127.0.0.1:3306 / shanhai / Shanhai666 / shanhai_travel
node ../scripts/init-db.js    # 仅限全新库：建表 + 种子数据
node src/app.js               # http://localhost:3000/
```

- 演示账号：普通 `linxiaoman / 123456`；管理员 `admin / admin123`（登录页已不再展示这些账号）。
- MySQL 建议 8.0；5.7 也能跑，但 `JSON` 字段与部分窗口/聚合写法需回归。
- 静态页面由 Express 直接托管 `frontend/`，接口前缀 `/api`。
- 页面清单：home、destinations、destination-detail、guides、guide-detail、booking、profile、publish、favorites、login、insights、admin、post-detail（本轮新增）。

---

## 3. 本轮已完成的修复（按主题）

### 3.1 安全与鉴权

- `X2 / U53`：`/api/insights/overview` 挂上 `requireAdmin`，游客与普通用户 401/403，不再泄露营收。
- `X4`：`backend/src/app.js` 静态目录先 `path.resolve` 再做 containment 检查，`../` 穿越返回 404（已用断言验证）。
- `U39`：发布正文改为 `innerText` 存纯文本，详情页统一 `SH.esc` 转义，不再执行 `contenteditable` 里的 HTML。
- `U61`：登录页删除预填账号密码、删除“演示账号一键填充”、删除密码明文展示。
- `U62`：登录“记住我”生效：勾选写 `localStorage`，不勾选写 `sessionStorage`；`api.js` 统一读取。
- `X3`：支付改为 `UPDATE orders SET status='paid' ... WHERE id=? AND status='pending'`，用 `affectedRows` 判并发，重复支付不重复扣款。

### 3.2 预订与金额（重点，接口契约已变）

- `X1`：`POST /api/orders` **不再接收** `unitPrice / itemName`，只接收 `items:[{itemType,itemId,quantity?}]`；金额全部由服务端按库中单价计算：
  - `package`：套餐价 × 人数；
  - `room`：`orderType=hotel` 时按房型**全价** × 晚数 × 房间数，`orderType=package` 时只补房型升级差价；
  - `ticket`：单价 × 张数；
  - `addon`：`unit` 含“人/天”按人数×晚数，`人`按人数，`团/单程`按 1。
  - 缺 `itemId` 返回 400 `BAD_ITEM_ID`；前端传 0.01 元也按库价成交（已断言）。
- `U33 / U50`：房型与门票库存在事务内 `UPDATE ... WHERE stock >= ?` 条件扣减；取消订单按 `order_items.item_id` 回滚库存。
- `U34`：出行人校验：姓名 2–30 字且不能是“啊啊啊”这类常量重复、手机号 `^1[3-9]\d{9}$`、邮箱可选但格式校验、证件号可选但 18 位校验。
- `U23`：默认入住改为“今天 + 9 天”，退房按套餐天数推算，HTML 里写死的 `2026-11-07` 已删除。
- `U24`：城市匹配改为 `destination.name.split('·')[0].trim()`，并补种阿勒泰、甘南酒店与房型。
- `U27 / U28 / U29`：房间数 1–5、人数 1–8 都可选且参与计价。
- `U31`：退款文案统一为“≥3 天 100%、1–2 天 50%、当天 0%”。
- `U19 / U20`：详情页门票支持逐项张数，合计按“单价 × 张数”；跳预订页时 URL 带 `tickets=id:qty,...`，预订页恢复勾选与张数。
- `U35`：只有“未指定目的地且未指定套餐”才回退默认套餐；指定目的地无套餐时明确提示，不再偷偷下大理单。
- `U18`：详情页移除写死的“园景大床房 / 洱海景观房”，改为提示“房型与实时房态在下一步按目的地加载”。

### 3.3 登录态、收藏、点赞、关注、评论

- `U09`：`guide_likes` 表 + `POST /api/guides/:id/like`，切换点赞并返回最新 `like_count`；详情返回 `liked`。
- `U10`：`follows` 表 + `POST /api/authors/:id/follow`，切换关注并返回 `following`。
- `U52`：`post_likes` 表 + `POST /api/posts/:id/like`，个人中心“我的游记”显示真实点赞数。
- 博客补充项：`DELETE /api/comments/:id` 软删除，作者本人或管理员可删，删后重算目的地评分；攻略详情/游记详情都能删自己的评论。
- `U37`：`posts.visibility` 与 `posts.comments_enabled` 真正落库；发布页删除“原创/转载”假开关，改成说明文字。
- `U48`：`users.settings JSON` + `GET/PUT /api/me/settings`，字段 `notifyOrder / notifyComment / notifyFollow / notifyPromo / emailDigest`。

### 3.4 页面与交互

- `U02`：首页三张路线卡补 `id=1/2/3`，不再全部跳大理。
- `U03`：目的地收藏数改用真实 `favorite_count`，不再拿评论数冒充。
- `U04`：首页搜索改为真实表单提交 `destinations.html?q=&from=&guests=`。
- `U05`：全站页脚“收藏与心愿单”统一指向 `favorites.html`。
- `U07`：首页/攻略页硬编码统计改为接口数据；攻略页“本周封面故事”用真实第一篇填充，链接带 `?id=`。
- `U08`：攻略搜索后端支持标题/摘要/正文/作者名/目的地名。
- `U15`：目的地列表读写 URL 的 `q/from/to/region/category/sort/page`，刷新、分享、后退都能还原。
- `U13`：出发/返程日期先后校验，选反自动对齐并 toast；出发日期不能早于今天。
- `U16`：详情页缺少 `id` 时不再默认大理，提示后回列表；`Number(SH.query('id')) || 1` 已删除。
- `U17`：详情页“AI 行程建议”真正调用 `POST /api/ai/plan` 并渲染可点击的目的地结果。
- `U21`：评论框 placeholder 按城市生成“分享你在 XX 的真实感受”。
- `U12 / U22`：攻略详情在非大理时隐藏“喜洲·双廊·沙溪”等大理专属关联卡与“住这里”大理民宿卡；目的地详情在非大理时隐藏大理玩法/三日路线/大理贴士三块，概览正文改用 `description` 接口数据。
- `U36`：新增 `frontend/post-detail.html`；发布成功弹窗、收藏页、个人中心收藏卡片按 `target_type` 跳 `post-detail.html?id=`，不再把游记 id 当攻略 id。
- `U38`：发布页不再预置封面和 3 张示例图。
- `U41 / U42 / U43 / U44 / U49`：个人中心等级、获赞/收藏/城市、用户名、订单角标全部改为接口数据；等级按发帖/获赞计算；标签由收藏目的地的 region 生成。
- `U45 / U47`：`data-logout` 全部改 `data-sh-logout`；`showToast` 全部换 `SH.toast`。
- `U46`：更换封面、分享按钮给出真实反馈（未接上传时明确说明）。
- `U51`：订单筛选补“已退款”，后台标注 paid 的用户端/后台命名映射。
- `U22`：详情接口新增 `hotels`（按城市）与 `guides`（按目的地），侧栏“附近好住处”和底部“旅人故事”改为真实数据渲染；无数据时整块隐藏。
- `U25`：预订页侧栏标题不再重复追加天数，行程编号从 `days` 提取数字，避免“3 天 2 晚D”。
- `U46`：个人主页封面上传接通 `/api/upload`，地址存 `users.settings.coverImage`，刷新/换设备可恢复；分享走 Web Share 或剪贴板。
- `U60`：后台用户/目的地列表接后端分页，显示总数、页码、上一页/下一页。
- 阅读数防刷：新增 `backend/src/utils/viewCache.js`，同一访客同一攻略/页面每天只计一次。

### 3.5 后台

- `U57`：`PUT /api/admin/guides/:id` 支持 `title/excerpt/content/days/coverImage/guideType/destinationId/status/featured`，不再只存 status。
- `U58`：新增 `guides.featured` 独立列，“设为推荐”不再给 `like_count + 1`，重复点击幂等。
- `U60`（仅后端）：用户/目的地列表接口支持分页参数。

---

## 4. 接口契约变更（调用方必须同步）

| 接口 | 变更 |
| --- | --- |
| `POST /api/orders` | body 改为 `{ orderType, destinationId?, checkIn?, checkOut?, guests, rooms?, contact:{name,phone,email?,idCard?}, items:[{itemType,itemId,quantity?}], addons?:[...] }`；不接收前端单价；缺 `itemId` → 400 `BAD_ITEM_ID` |
| `POST /api/orders/:id/pay` | 幂等；已支付再次调用返回“订单已是已支付状态”，不重复扣款 |
| `POST /api/orders/:id/cancel` | paid 订单取消后置为 `refunded`，并按 `item_id` 回滚房型/门票库存 |
| `POST /api/guides/:id/like` | 切换点赞，返回 `{liked, like_count}` |
| `POST /api/authors/:id/follow` | 切换关注，返回 `{following, follower_count}` |
| `POST /api/posts/:id/like` | 切换游记点赞，返回 `{liked, like_count}` |
| `DELETE /api/comments/:id` | 软删除；作者本人或管理员；返回 success |
| `GET /api/me/settings` / `PUT /api/me/settings` | 通知偏好 5 个布尔字段 |
| `GET /api/guides` | 额外返回 `authors`（已发布攻略的作者去重数），`total` 为当前筛选结果数 |
| `GET /api/insights/overview` | 需要管理员；支持 `range=7/30/90`；返回 `contentHealth` |
| `GET /api/destinations/:id` | 返回 `favorited / liked` 等状态；门票、体验、套餐均来自库 |

更细的字段以 `backend/src/routes/*.js` 当前代码为准，`docs/API.md` 可能仍是旧版，改完代码记得同步。

---

## 5. 数据库变更

新增/修改集中在：

- `database/schema.sql`：`guides.featured`、`order_items.item_id`、`orders.destination_id` + FK、`users.settings JSON`、`posts.visibility`、`posts.comments_enabled`、`guide_likes`、`follows`、`post_likes`。
- `database/seed.sql`：阿勒泰酒店 8「禾木河畔木屋」、甘南酒店 9「扎尕那石城客栈」、房型 15–18；`UPDATE guides SET featured=1 WHERE id IN (1,3)`。
- 老库升级：`database/migrations/2026-12-13-security-and-consistency.sql`（只做加法，可重复执行但重复列会报 1060，属正常）。
- 已知限制：历史订单没有 `item_id`，取消时无法回滚库存；新订单不受影响。`comments`/`favorites` 是多态 `target_type + target_id`，无法加单列外键，这是设计取舍，不是漏改。

---

## 6. 验证方式（必跑）

本轮用真实 MySQL 8.0.40 内存实例 + Express 真接口跑了 37 条集成断言，**37/37 通过**。

```bash
LD_LIBRARY_PATH=/tmp/libaio/root/usr/lib/x86_64-linux-gnu \
NODE_OPTIONS=--dns-result-order=ipv4first \
node /tmp/run-tests.js
```

覆盖：看板未登录 401、管理员登录、看板 contentHealth/range、普通用户登录、攻略按作者搜索、目的地搜索+收藏数、订单核价（1280×2−200=2360）、乱填 400、前端传 0.01 仍按 1280−200 成交、支付幂等、点赞/取消、关注/取消、后台编辑三段字段持久化、设为推荐不加赞、阿勒泰房型下单、保险 2×2×30=120、库存 8→6、取消回 8、阿勒泰详情返回住宿、大理详情返回游记、封面地址保存/读回/非法拒绝、阅读数按天去重、后台目的地/用户分页与搜索、路径穿越 404。

若 `/tmp` 资产已被清空，按下面顺序重建（非 root 也能做）：

1. 下载 MySQL 8.0.40 minimal tar 到 `/tmp/mysqlmsn/binaries/8.0.40/mysql`；
2. `mysqld` 缺 `libaio.so.1`：从 Ubuntu jammy 的 `libaio1` deb 解包到 `/tmp/libaio/root/usr/lib/x86_64-linux-gnu`；
3. `npm i mysql-memory-server` 到 `/tmp/mysqltest`；
4. 注意 `mysql-memory-server` 没有 `getUri()`，只能拿 `{port, socket, dbName, username}` 自己拼连接；
5. `createDB` 建的用户只有 `'shanhai'@'localhost'` 且无密码，应用走 TCP 需另建 `'shanhai'@'127.0.0.1' IDENTIFIED BY 'Shanhai666'`；
6. npm 直连 MySQL CDN 会因 DNS 走 IPv6 失败，需要 `NODE_OPTIONS=--dns-result-order=ipv4first`，必要时 `curl -4` 手动下载。

前端没有自动化测试，改完至少手动走：首页搜索 → 目的地列表筛选/翻页/日期 → 详情页门票张数与 AI → 预订三步下单/支付/取消 → 个人中心订单/收藏/通知 → 攻略点赞/关注/评论删除 → 后台编辑与推荐位 → 看板 7/30/90 天。

---

## 7. 还没做完的事（按优先级）

U 系列 62 条已全部处理完，当前只剩工程化收尾与一个设计取舍：

### P1：可选增强

1. **X5 多态外键**：`comments` / `favorites` 使用 `target_type + target_id` 指向不同表，无法加单列外键；当前靠应用层校验。若要强约束，需要拆成 `comment_destinations / comment_guides / comment_posts` 三张表，属于结构性重构，不建议在验收前动。
2. **阅读数去重的持久化**：现在是进程内 `Map`，重启清零；多实例部署会各算各的。生产可换 Redis，或给 `page_views` 加 `(visitor_key, path, view_date)` 唯一键。
3. **`U46` 头像上传**：封面已可上传；头像仍只支持预设表情/图片，若要真实上传，复用同一套 `/api/upload` 即可。

### P2：工程化

4. 同步 `docs/API.md` 到第 4 节契约（新增 `hotels/guides`、`settings.coverImage`、分页参数）。
5. 把 `/tmp/run-tests.js`（37 条）整理进仓库，如 `backend/test/integration.js`。
6. 提交前决定是否推送 GitHub（用户未授权，当前只在本地）。建议开分支 `fix/2026-12-audit`，一个主题一个 commit。

---

## 8. 风险与回滚

- **金额逻辑**：`booking.js` 是全文重写，任何改动先跑 28 条断言；尤其别把 `unitPrice` 从 body 又加回来。
- **库存事务**：扣减与回滚必须在同一连接事务内；`withTransaction` 之外的查询不算。
- **schema 改动**：`init-db.js` 会 DROP，生产/演示库只能用 migration。
- **静态目录**：`app.js` 的 containment 检查别为了省事去掉，U4 是安全项。
- **回滚**：`git stash` 或 `git apply -R docs/2026-12-13-working.patch`；数据库回滚用执行迁移前的 `mysqldump`。

---

## 9. 交接约定

1. 开工前：`git status --short`、`git diff --stat`、`git log --oneline -3`，确认基线是 `0c5a54a` + 未提交改动。
2. 每完成一个主题：更新 `docs/DEFECT_MATRIX.md` 的状态列，并在 commit message 里写 U/X 编号。
3. 不要把 `node_modules`、`backend/.env`、`frontend/uploads/*` 提交进去。
4. 改完接口必须同步前端 `frontend/js/api.js` 与 `docs/API.md`。
5. 交付给用户时，附上：改了什么、怎么验证、还剩什么、如何回滚。不要只说“已修复”。

---

## 10. 本轮验证结论

- 后端 37/37 断言通过（2026-12-13）。
- 缺陷清单 U01–U62 **全部处理完**：62 条已修；X1–X4 已修，X5 为多态外键的设计取舍。
- 新增能力：详情页真实住宿/游记、封面上传与持久化、后台分页、阅读数按天去重。
- 逐条状态见 `docs/DEFECT_MATRIX.md`。
