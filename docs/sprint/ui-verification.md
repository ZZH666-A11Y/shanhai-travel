# 本轮浏览器验收

使用 Playwright CLI 驱动 Microsoft Edge，无头访问 `http://127.0.0.1:33180`，后端连接独立验收数据库。视口高度均为 900 CSS 像素。截图与原始日志位于交付目录的 `test-evidence/ui/`。本页记录本轮操作，[历史报告](test-report.md)保留 Sprint 当期记录。

## 页面与视口

13 个 HTML 文件在 375、768 和 1280 三种宽度共发起 39 次导航，初始 HTTP 状态均为 200。`index.html` 自动到达 `home.html`；详情页使用种子 ID 1；收藏、个人中心和发布页在普通用户会话下打开，后台在管理员会话下打开。检查页面标题、最终路径和根文档横向宽度。本轮页面遍历未捕获未处理的 JavaScript 页面异常。

| 页面 | 375 | 768 | 1280 |
| --- | --- | --- | --- |
| `index.html`（首页跳转） | 375 | 768 | 1280 |
| `home.html` | 375 | 768 | 1280 |
| `destinations.html` | 375 | 768 | 1280 |
| `destination-detail.html?id=1` | 375 | 768 | 1280 |
| `booking.html` | 375 | 768 | 1280 |
| `guides.html` | 375 | 768 | 1280 |
| `guide-detail.html?id=1` | 375 | 768 | 1280 |
| `favorites.html` | 375 | 768 | 1280 |
| `login.html` | 375 | 768 | 1280 |
| `profile.html` | 375 | 768 | 1280 |
| `publish.html` | 375 | 768 | 1280 |
| `admin.html`（修复后复验） | 375 | 768 | 1280 |
| `insights.html` | 375 | 768 | 1280 |

数据为根文档 `scrollWidth`，单位为 CSS 像素。后台首次在 375 和 1280 宽度下出现整页横向滚动，根宽分别为 706 和 1444。为概览订单、用户网格卡片加 `min-w-0` 后，1280 的溢出消失，375 的根宽仍为 685，由默认目的地面板的 640 像素表格撑开。为五个管理面板表格外壳加 `overflow-x-auto` 后，重新登录并切换目的地、攻略、游记、用户、公告共 15 次，三个视口下的根宽均等于视口宽度。375 下表格可在各自 285 像素外壳内横向滚动。首次、过渡、最终记录见 `overflow.log`、`overflow-recheck.log`、`admin-final.log`；最终截图为 `admin-final-375.png`、`admin-final-768.png`、`admin-final-1280.png`。

## 实际操作

| 操作 | 观察结果 | 证据文件 |
| --- | --- | --- |
| 普通用户、管理员分别登录 | 登录接口均为 200，角色分别为 `user` 和 `admin`，跳转到个人中心和后台 | `run.log` |
| 游客访问收藏 | 跳到登录页，`next=favorites.html` | `actions.log` |
| 目的地收藏 | 两次点击均为 200，服务端状态从已收藏切到未收藏，再恢复为已收藏 | `actions.log`、`favorite-operation.png` |
| 新建草稿 | 发布页填写标题正文，保存得到草稿 ID 23、状态 `draft` | `run.log`、`draft-operation.png` |
| 发布、编辑与打开游记 | 从草稿发布后可从成功弹窗进入游记详情；编辑返回 200，最新游记列表和详情显示编辑后的标题 | `content.log`、`publish-operation.png`、`post-detail-operation.png` |
| 预订与模拟支付 | 选择未来日期，填出行人及同意条款。创建和支付均为 200，订单 ID 26、状态 `paid`，`mock:true`，页面出现成功弹窗 | `booking.log`、`mock-payment-operation.png` |
| 后台切换用户、公告面板 | 两个目标面板依次可见，分别显示 14、2 行。切换复用初始化数据 | `actions.log`、`admin-panels-operation.png` |
| 看板 7 / 30 / 90 天 | 分别匹配实际请求的 `range`，HTTP 均为 200，时间序列分别有 7、30、90 点 | `actions.log`、`insights-90-operation.png` |

首次动作脚本曾捕获到初始化的 30 天请求，后台选项卡也因等待本地切换时不会发生的网络请求而超时。随后按查询参数和可见面板分别复测。预订流程初次尝试未到达出行人步骤，随后用明确的未来日期及完整必填字段复测成功。以上结果覆盖所列视口与操作。

## Chrome 复核

已安装的 Chrome 158 以无头模式运行。首页、目的地列表与详情、攻略列表与详情、预订、登录和看板各在 375、1280 宽度访问一次，16 次导航均为 HTTP 200，页面根宽均等于视口宽度。证据为 `chrome.log` 与 `chrome-*.png`。375 宽度下另用新账号验证协议提示、注册和重新登录，再提交一条目的地评价并重载详情。单独设置旧版角色键后访问后台会跳转登录。

## 历史缺陷对照

| 历史编号 | 本轮证据及范围 |
| --- | --- |
| B-01 | Chrome 在目的地详情提交五星评论。API 返回 HTTP 200、评论 ID 27，返回正文与提交值一致；重载详情后以相同 ID 找到相同正文与评分。见 `chrome-regression.log`。此次验证目的地评价分支。 |
| B-02 | 新冒烟脚本显式请求 `/api/destinations?page=2&pageSize=4&sort=rating` 并通过分页检查，见 `api-smoke.txt`。 |
| B-03 | 看板 7、30、90 天请求均成功并返回相应点数。此次 UI 脚本重点验证范围切换和序列长度。见 `actions.log`。 |
| B-04 | 预订页成功完成模拟支付。冒烟脚本另验证升级房型金额、早鸟折扣和并发模拟支付。此次 UI 脚本没有断言旧版房型数量文案。见 `booking.log`、`api-smoke.txt`。 |
| B-05 | Chrome 清空会话后只设置旧版 `sh_role=admin`，访问后台仍跳到登录页。API 冒烟也验证普通用户无法访问后台总览。见 `chrome-regression.log`、`api-smoke.txt`。 |
| B-06 | 代码核对确认只允许 `active`、`banned`；本页列出的浏览器运行验证了用户面板展示，未发出 `status=disabled` 更新请求。 |
| B-07 | Edge 普通和管理员登录成功，Chrome 新注册账号重新登录成功。分别见 `run.log`、`chrome.log`。 |
| B-08 | 浏览器验收连接已启动的服务。启动脚本启动、端口复用需以独立脚本运行证据判断。 |
| B-09 | Chrome 375 下填写合法注册输入，未勾选协议时显示提示且发送 0 次注册请求，勾选后发送 1 次请求、返回 200 并跳转个人中心。见 `chrome.log`。 |
