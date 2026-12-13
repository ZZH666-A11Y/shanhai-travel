# 山海行最终交付审计

## 页面、API、数据库与测试追踪

以基线工作树的 `frontend/`、`backend/src/` 和 `database/schema.sql` 为准。下表的 API 路径省略统一的 `/api` 前缀，表名来自业务 SQL。登录用户校验共用 `users` 表，表中单独记录页面业务读写。编号指向[历史测试报告](test-report.md)的自动用例与人工用例，代码追踪只能确认实现位置。

| 页面 | 页面调用的 API | 业务表或存储 | 历史用例及覆盖范围 |
| --- | --- | --- | --- |
| `index.html`、根路径 `/` | 无业务 API。入口 HTML 导航到 `home.html`，根路径由 Express 直接返回首页 | 根路径收到 HTML 请求时记录 `page_views` | #39 验证根路径；`/index.html` 没有单列 |
| `home.html` | GET `/home`；POST `/ai/plan` | `destinations`、`guides`、`users`、`notices`、`posts`、`orders`、`favorites` | #2、#9、#40；U1–U3 |
| `destinations.html` | GET `/destinations` | `destinations`、登录态下的 `favorites` | #3–#4、#41；U4–U6 |
| `destination-detail.html` | GET `/destinations/:id`；POST `/destinations/:id/comments`、`/favorites/toggle` | `destinations`、`destination_images`、`tickets`、`experiences`、`packages`、`comments`、`users`、`favorites` | #5；U7–U9。#16–#17 验证切换收藏接口 |
| `booking.html` | GET `/catalog`；POST `/orders`、`/orders/:id/pay` | 目录读取 `packages`、`hotels`、`hotel_rooms`、`addons`、`tickets`、`destinations`；订单写入 `orders`、`order_items` | #8、#25、#27、#29；U10–U12 |
| `guides.html` | GET `/guides` | `guides`、`users`、`destinations` | #6；U13 |
| `guide-detail.html` | GET `/guides/:id`、`/guides`；POST `/guides/:id/comments`、`/favorites/toggle` | `guides`、`users`、`destinations`、`comments`、`favorites` | #7；U14。攻略评论与攻略收藏没有单列用例 |
| `favorites.html` | GET `/favorites`；POST `/favorites/toggle` | `favorites`、`destinations`、`guides`、`posts`、`users` | #15–#18，切换用例以目的地为例 |
| `login.html` | POST `/auth/login`、`/auth/register` | `users` | #10–#12、#42；U19–U20。注册有历史人工用例 |
| `profile.html` | GET `/me/stats`、`/auth/me`、`/orders`、`/posts?mine=1`、`/favorites`；POST `/orders/:id/pay`、`/orders/:id/cancel`、`/favorites/toggle`、`/ai/plan`；PUT `/auth/me`、`/auth/password`；DELETE `/posts/:id` | `users`、`orders`、`order_items`、`destinations`、`guides`、`posts`、`comments`、`favorites` | #9、#13–#17、#23–#24、#26–#28；U15。修改资料及密码未单列 |
| `publish.html` | GET `/destinations`、`/posts/:id`；POST `/upload`、`/posts`；PUT `/posts/:id` | `destinations`、`posts`、`users`、`comments`、`favorites`；上传文件保存到配置的上传目录 | #19–#20、#22；U16 覆盖图片上传和存草稿 |
| `admin.html` | GET `/admin/{overview,users,destinations,guides,posts,notices}`；POST `/admin/{destinations,notices}`；PUT `/admin/{users,destinations,guides,posts,notices}/:id`；DELETE `/admin/{destinations,guides,posts,notices}/:id` | `users`、`destinations`、`guides`、`posts`、`comments`、`orders`、`tickets`、`favorites`、`notices` | #30–#36、#43；U17 覆盖创建目的地和删除有订单的目的地 |
| `insights.html` | GET `/insights/overview?range=7/30/90`（每次传一个值） | `page_views`、`destinations`、`orders`、`users` | #37–#38、#43；U18 覆盖三种时间范围 |

API 补充入口包括健康检查 `GET /health`（数据库连接探测，历史 #1）、`POST /posts/:id/comments`（`posts`、`comments`、`users`，历史 #21）、订单详情 `GET /orders/:id`（`orders`、`order_items`、`destinations`）及 `GET /me/comments`（`comments`、`destinations`、`guides`、`posts`）。收藏接口另有独立添加与删除方法；页面切换收藏使用 `POST /favorites/toggle`。共用站点逻辑还调用 `GET /auth/me` 与 `POST /auth/logout`，退出时清理客户端会话。

## 历史记录与当前差异

| 项目 | 当前代码或交付快照 |
| --- | --- |
| 历史测试结果 | 原报告记载 2026-11-26 22:40（上海时间）`TOTAL=43 FAIL=0`，人工记录 U1–U20；截图与编号用于追溯该阶段。 |
| 历史计数口径 | 自动用例编号 #1–#43 连续。§2.6 标题写 12，正文列 #30–#38 共 9 项；§2.7 标题写 6，正文列 #39–#43 共 5 行，最后一行请求两个 URL。 |
| 历史复现入口 | 基线提交的 `scripts/` 有 `check-db.js`、`init-db.js`、`start-local.bat`。报告所列 `smoke-api.ps1` 未随基线交付，原命令与断言不能据基线复跑。 |
| 入口与统计 | 根路径直接返回首页 HTML；`index.html` 单独重定向。基线 `page_views` 记录调用在根路径或无扩展名路由中，普通 `.html` 静态路径未调用它。 |
| 测试明细 | 历史报告将状态码写为自动用例判定规则，部分条目同时描述响应体或数据库期望。当前无法从基线确认这些字段和数据库断言是否有自动执行。报告中 #21 的 B-03 引用与缺陷索引指向的 #38 不一致。 |
| 支付及库存 | 基线支付、退订为模拟状态流转，创建订单写入明细并根据提交的单价和数量计算小计；下单流程没有库存扣减或支付网关。 |
| 增量验证 | 本文矩阵来自当前代码与 SQL 的静态核对。现场运行结果以本轮回归日志、数据库检查和截图为准。 |
