# 接口文档 · ShanHai-Travel Ver4.0

- 基础地址：`http://localhost:3000/api`
- 统一响应包：成功 `{ "ok": true, "message": "...", "data": ... }`；失败 `{ "ok": false, "message": "...", "code": "..." }`
- 鉴权：登录后拿到 JWT，放在 `Authorization: Bearer <token>`（也兼容 `x-token: <token>`），有效期 7 天。
- 金额字段全部是 `DECIMAL(10,2)` 转成的字符串/数字，**仅用于模拟支付统计**，不接任何真实支付网关。

---

## 1. 健康检查

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 返回 `{db:'up', time}`，用于排查"页面开了但接口挂了" |

---

## 2. 账号 `/api/auth`

| 方法 | 路径 | 鉴权 | 请求体 / 参数 | 说明 |
| --- | --- | --- | --- | --- |
| POST | `/register` | — | `{username, password, displayName?, email?}` | 用户名 3–20 位字母数字下划线，密码 ≥6，重名返回 409 |
| POST | `/login` | — | `{username?, email?, password}` | 返回 `{token, user}`；用户名或邮箱都可登录 |
| POST | `/logout` | 需要 | — | 无状态 JWT，仅前端清本地会话，接口用于日志 |
| GET | `/me` | 需要 | — | 当前用户资料 |
| PUT | `/me` | 需要 | `{displayName?, avatar?, bio?, city?, email?, phone?}` | 改资料 |
| PUT | `/password` | 需要 | `{oldPassword, newPassword}` | 改密码，旧密码错误返回 400 |

用户对象字段：`id, username, displayName, avatar, bio, city, email, phone, role, status, createdAt`。

---

## 3. 我的 `/api/me`

| 方法 | 路径 | 鉴权 | 说明 |
| --- | --- | --- | --- |
| GET | `/stats` | 需要 | `{totalOrders, byStatus{pending,paid,cancelled,refunded}, upcoming, favorites, posts, comments, totalSpent, note}`，个人中心四张卡用它 |
| GET | `/comments` | 需要 | 我发过的评论（目的地 / 攻略两类） |

---

## 4. 目录 `/api`（公开）

| 方法 | 路径 | 参数 | 说明 |
| --- | --- | --- | --- |
| GET | `/destinations` | `region, category, q, from, to, sort=default\|rating\|price, page, pageSize(≤24)` | 分页 `{total,page,pageSize,pages,items[]}`，登录时每项带 `favorited` |
| GET | `/destinations/:id` | — | `{...dest, images[], tickets[], experiences[], packages[], comments[], related[3], favorited}` |
| POST | `/destinations/:id/comments` | 需要，`{content, rating}` | 写评论并重算该目的地 `rating / review_count` |
| GET | `/guides` | `type=guide\|story, q, destinationId` | 攻略 / 游记列表，含 `author_name / destination_name` |
| GET | `/guides/:id` | — | 详情，`read_count` 自增，含 `comments[]` |
| POST | `/guides/:id/comments` | 需要，`{content}` | 攻略评论 |
| GET | `/catalog` | — | 一次拉全 `{packages, hotels, rooms, addons, tickets, destinations}`，预订页用 |
| GET | `/home` | 可选鉴权 | `{destinations[8], guides[3], notices[3], stats{destinationCount,guideCount,postCount,orderCount}, favorites, personalized}` |
| POST | `/ai/plan` | — | `{message}` → `{reply, days, plans[{destination, suggestion}]}`，本地关键词规则引擎，不调用任何大模型 API |

---

## 5. 收藏 `/api/favorites`

| 方法 | 路径 | 鉴权 | 说明 |
| --- | --- | --- | --- |
| GET | `/favorites?type=destination\|guide\|post` | 需要 | 扁平结果，含 `dest_* / guide_* / post_*` 前缀字段，前端按 `target_type` 拆 |
| POST | `/favorites` | 需要，`{targetType, targetId}` | 新增收藏，重复收藏返回既有记录 |
| DELETE | `/favorites/:type/:id` | 需要 | 取消收藏 |
| POST | `/favorites/toggle` | 需要，`{targetType, targetId}` | 返回 `{favorited}`，详情页心形按钮用它 |

---

## 6. 游记 / 帖子 `/api/posts`

| 方法 | 路径 | 鉴权 | 说明 |
| --- | --- | --- | --- |
| GET | `/posts?mine=1&status=&destinationId=&q=&page=` | 可选 | 列表；`mine=1` 只看自己 |
| GET | `/posts/:id` | 可选 | 详情，`views+1`，返回 `comments[], favorited, isOwner`，`images` 已解析成数组、`tagList` 已拆分 |
| POST | `/posts` | 需要，`{title, content, destinationId?, tags[], images[], status:'draft'\|'published'}` | **封面取 `images[0]`**，所以封面图必须放数组第一位 |
| PUT | `/posts/:id` | 需要（本人或管理员） | 同上，编辑 |
| DELETE | `/posts/:id` | 需要（本人或管理员） | 删除 |
| POST | `/posts/:id/comments` | 需要，`{content}` | 评论 |

---

密码更新后，已有会话失效，需要重新登录。游记编辑与详情使用相同的富文本标签白名单。

## 7. 订单（模拟支付）`/api/orders`

| 方法 | 路径 | 鉴权 | 说明 |
| --- | --- | --- | --- |
| GET | `/orders?status=` | 需要 | `{total, items[]}`，每单含 `items[]` |
| GET | `/orders/:id` | 需要 | 单笔详情（仅本人或管理员） |
| POST | `/orders` | 需要 | `{orderType:'package'\|'hotel'\|'ticket', destinationId, checkIn, checkOut, guests, roomCount?, items:[{itemType,itemId}], contactName, contactPhone, remark, requestKey?}`，服务端按目录、出行人数、晚数、早鸟规则计价，事务写 `orders + order_items`，`order_no` 为 `SH` 开头的唯一字符串，首次创建状态为 `pending` |
| POST | `/orders/:id/pay` | 需要 | `{payMethod:'mock-alipay'\|'mock-wechat'\|'mock-card'\|'mock-balance'}`，**只把 status 改成 `paid` 并写 `paid_at`**，返回 `mock:true` |
| POST | `/orders/:id/cancel` | 需要 | `pending → cancelled`；`paid → refunded`（模拟退款）。返回并持久保存 `refund_amount`，距入住 ≥3 天为全额，1–2 天为半额，当天及以后为 0。 |

新客户端为一次确认生成 32 个小写十六进制字符的 `requestKey`。同账号以相同内容重试会返回同一笔订单和最新状态，变更内容使用同一个标识会收到 HTTP 409（`ORDER_REQUEST_CONFLICT`）。不同账号可独立使用相同标识。旧客户端仍可省略标识，每次提交都创建一笔订单。页面在同一标签页重试时复用标识；HTTPS 或本机回环环境支持刷新后恢复相同填写内容的提交。更换标签页时可在「我的行程」查看原订单。

订单状态机：

```
pending ──pay──> paid ──cancel──> refunded
   └────────cancel──────────────> cancelled
```

**没有任何一个接口会调用第三方支付、扣款、开票或核销。**

---

## 8. 上传 `/api/upload`

| 方法 | 路径 | 鉴权 | 说明 |
| --- | --- | --- | --- |
| POST | `/upload` | 需要 | `form-data` 字段名 `files`，≤9 张、单张 ≤5MB、仅 jpg/png/webp/gif → `{urls:['/uploads/xxx.jpg'], files[]}`，落盘到 `frontend/uploads/` |

---

## 9. 管理端 `/api/admin`（全部需要管理员）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/admin/overview` | `{counts{}, revenue{paidAmount,paidCount,avgAmount,note}, recentOrders[8], recentUsers[6]}` |
| GET | `/admin/users?q=` | 用户列表 + 搜索 |
| PUT | `/admin/users/:id` | `{role, status}`，不能改自己的角色 |
| GET/POST | `/admin/destinations` | 列表 / 新增 |
| PUT/DELETE | `/admin/destinations/:id` | 编辑 / 删除；有订单时删除返回 409，提示改为下线（`status='offline'`） |
| GET | `/admin/guides` | 攻略列表 |
| PUT/DELETE | `/admin/guides/:id` | 改状态 / 删除 |
| GET | `/admin/posts` | 游记列表 |
| PUT/DELETE | `/admin/posts/:id` | 改状态 / 删除 |
| GET/POST | `/admin/notices` | 公告列表 / 新增 |
| PUT/DELETE | `/admin/notices/:id` | 编辑 / 删除 |

---

## 10. 数据看板 `/api/insights`

| 方法 | 路径 | 参数 | 说明 |
| --- | --- | --- | --- |
| GET | `/insights/overview` | `range=7\|30\|90` | `{range, series[{date,views,orders,amount}], category[{category,destinations,amount,orders}], region[{region,destinations,orders,amount}], totals{views,orders,amount,users}, topDestinations[6], note}` |

`series` 在服务端按日补零对齐，缺的日期也会返回 `0`，前端不用再补。

---

## 11. 错误码约定

| code | HTTP | 含义 |
| --- | --- | --- |
| `EMPTY` | 400 | 必填项为空 |
| `BAD_CREDENTIAL` | 401 | 用户名或密码不正确 |
| `UNAUTHORIZED` | 401 | 未登录 / token 失效 |
| `FORBIDDEN` | 403 | 没有权限（非本人或非管理员） |
| `NOT_FOUND` | 404 | 资源不存在 |
| `DUPLICATE` | 409 | 唯一键冲突（用户名、slug 等） |
| `IN_USE` | 409 | 有关联数据（目的地有订单） |
| `BAD_FILE_TYPE` | 400 | 上传类型不在白名单 |
| `DB_ERROR` | 500 | 数据库异常，响应里不含 SQL 细节 |
