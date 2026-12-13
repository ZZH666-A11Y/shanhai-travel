# 可直接发给下一个 AI 的提示词

> 用法：整段复制粘贴给下一个 AI（它应能访问同一个代码工作区）。如果它从零开始，先把仓库克隆下来，再让它按第 2 步套用补丁。

---

你接手的是「山海行 ShanHai-Travel」旅游网站（Node/Express + MySQL + 原生 HTML/Tailwind，13 个页面）的缺陷修复。上一位 AI 已经完成了一轮修复，但**没有提交 git**，所有改动都在工作区。你的任务是：在不破坏已完成修复的前提下，继续修完剩余缺陷，并保持可验证。

## 1. 先读这三份文件（必须按顺序）

1. `docs/HANDOFF.md`：项目基线、启动方式、已修内容、接口契约、数据库变更、验证方式、剩余工作、风险与回滚。
2. `docs/DEFECT_MATRIX.md`：U01–U62 与 X1–X5 的逐条状态（已修/部分/未修），你的工作从“未修”和“部分”开始。
3. `docs/2026-12-13-working.patch`：上一位 AI 的完整改动快照。若工作区已经是改好的版本，不要重复套用；若是干净仓库，先 `git apply` 这个补丁。

仓库：`https://github.com/ZZH666-A11Y/shanhai-travel`，基线 commit `0c5a54a`。本地路径示例：`/home/user/Doubao/chats/38460287826547970/shanhai-travel`。缺陷原始清单：`山海行-统一缺陷清单-草稿.docx`（U01–U62 + X1–X5）；补充需求来自三篇 CSDN 博客（后台鉴权、评论删除、阅读数防刷、点赞/关注落库）。

## 2. 环境与红线

```bash
cd backend && npm install
cp .env.example .env
node ../scripts/init-db.js   # 仅限全新库！会 DROP 重建
node src/app.js              # http://localhost:3000/
```

- 演示账号：`linxiaoman / 123456`，管理员 `admin / admin123`。
- **绝对不要**执行 `init-db.js` 去改已有数据；老库升级只能用 `database/migrations/2026-12-13-security-and-consistency.sql`。
- **绝对不要** `git reset --hard` / `git checkout .`，会丢掉全部修复。
- **不要**把前端传来的 `unitPrice`、`itemName`、库存当可信数据。服务端已改为按 `itemId` 查库核价，这是安全底线。
- 不要改公式去“凑”测试结果；测试断言验证的是业务规则（套餐×人数、房型全价×晚×间、保险×人数×晚、支付幂等、库存回滚）。
- 当前仓库未提交、未推送；未经用户明确同意不要 push。

## 3. 先跑基线验证

```bash
LD_LIBRARY_PATH=/tmp/libaio/root/usr/lib/x86_64-linux-gnu \
NODE_OPTIONS=--dns-result-order=ipv4first \
node /tmp/run-tests.js
```

期望 `37/37 passed`。若 `/tmp/run-tests.js` 不存在，按 `HANDOFF.md` 第 6 节重建 MySQL 内存实例；若断言失败，先修到全绿再动新功能。

## 4. 本轮要完成的事（按优先级）

U 系列已全部处理完。除非发现回归，不要重做已修项；优先做下面的收尾：

### P1

1. **X5 多态外键**：`comments` / `favorites` 用 `target_type + target_id` 指向不同表，无法加单列外键，当前靠应用层校验。若要强约束，需拆表，属于结构重构，先和用户确认再动。
2. **阅读数去重持久化**：当前是 `backend/src/utils/viewCache.js` 的进程内 Map，重启清零、多实例不共享。生产可换 Redis，或给 `page_views` 加 `(visitor_key, path, view_date)` 唯一键。
3. **头像上传**：封面已接 `/api/upload`；头像仍只支持预设图片，若要真实上传，复用同一套上传与 `settings` 持久化即可。

### P2

4. 同步 `docs/API.md` 到 `HANDOFF.md` 第 4 节契约（新增 `hotels/guides`、`settings.coverImage`、后台分页参数）。
5. 把 `/tmp/run-tests.js`（37 条）整理进仓库（如 `backend/test/integration.js`），保证可复跑。
6. 更新 `docs/DEFECT_MATRIX.md` 状态列。
7. 提交前开分支 `fix/2026-12-audit`，一个主题一个 commit；未经用户同意不要 push。

## 5. 关键接口契约（不要改回去）

- `POST /api/orders` 只收 `items:[{itemType,itemId,quantity?}]`，金额服务端算；缺 `itemId` → 400 `BAD_ITEM_ID`。
- `POST /api/orders/:id/pay` 幂等；`cancel` 对 paid 订单返回 `refunded` 并回滚库存。
- `POST /api/guides/:id/like`、`POST /api/authors/:id/follow`、`POST /api/posts/:id/like` 都是切换语义，返回最新计数。
- `DELETE /api/comments/:id` 软删除，作者或管理员。
- `GET/PUT /api/me/settings` 管通知偏好。
- `GET /api/insights/overview` 必须管理员，支持 `range`，返回 `contentHealth`。

## 6. 验收标准

- 37 条后端断言仍全绿。
- 手动走通：首页搜索 → 目的地列表筛选/日期/翻页 → 详情页门票张数+AI → 预订三步下单/支付/取消 → 个人中心订单/收藏/通知 → 攻略点赞/关注/评论删除 → 后台编辑/推荐位/分页 → 看板 7/30/90 天。
- 所有 U 编号的修复都能在 `DEFECT_MATRIX.md` 找到对应文件与状态。
- 不引入新的硬编码统计数字；所有展示数据要么来自接口，要么明确标注为静态文案。

## 7. 交付格式

每完成一个主题，输出：

1. 改了哪些文件、对应哪些 U/X 编号；
2. 如何验证（命令或手动步骤）；
3. 还有什么没做、为什么；
4. 回滚方式（`git apply -R docs/2026-12-13-working.patch` 或具体文件）。

如果额度有限：**每完成一个 P0 主题就写一份进度交接**（更新 `HANDOFF.md` 的“还没做完的事”和 `DEFECT_MATRIX.md`），保证下一个 AI 能无缝接上。不要为了做完而跳过验证，也不要把“部分修复”写成“已修复”。