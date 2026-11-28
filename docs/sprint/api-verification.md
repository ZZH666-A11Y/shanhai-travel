# 最终交付版 API 回归验证

使用 Windows PowerShell 5.1 在本机隔离实例 `http://127.0.0.1:33180` 执行，数据库为单独的 MySQL 测试库 `shanhai_audit`。下列结果来自本次回归脚本，与历史测试报告的用例分组各自独立。

| 验证 | 结果 | 交付证据 |
| --- | --- | --- |
| 默认模式 | 21 项通过，退出码 0 | `test-evidence/api-smoke-read-only.txt` |
| 完整模式 | 39 项通过，退出码 0 | `test-evidence/api-smoke.txt` |
| 写入保护 | 两项检查通过。缺少确认参数或目标为非回环地址时，请求发出前退出，退出码 1 | `test-evidence/api-smoke-guards.txt` |

默认检查覆盖数据库就绪状态、首页聚合、景点分页和筛选、攻略及预订目录、旅行规划、帖子列表、匿名访问限制、三个统计时间范围和六个静态页面。写入模式另外验证注册与登录、密码更新和重登、收藏及订单账号隔离、草稿可见性、发帖与评论、图片上传和普通文本文件拒收、订单金额与模拟支付退款、管理员列表权限。

预订回归从目录读取城市键与房价，验证两间房住三晚的升级费等于六倍每晚房型差价，并核对提前出行折扣与订单总额。向同一订单并发提交两笔模拟支付，验证一笔成功、一笔返回 HTTP 409，持久化的支付方式对应成功请求，重复提交依然返回 HTTP 409，取消后进入已退款状态。PNG 原图和下载文件逐字节一致。密码更新后，原密码返回 HTTP 401，新密码登录后返回同一账号。

## 重跑

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/smoke-api.ps1 -BaseUrl http://127.0.0.1:33180

# 事先设置 SMOKE_ADMIN_USERNAME 和 SMOKE_ADMIN_PASSWORD，以执行管理员正向检查。
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/smoke-api.ps1 `
  -BaseUrl http://127.0.0.1:33180 -AllowTestWrites -ConfirmDisposableDatabase
```

写入模式使用带随机标识的测试账号和内容，需要已经导入种子的隔离数据库及隔离上传目录。脚本会删除自身创建的帖子并取消自身添加的收藏。测试账号、评论、订单和上传图片需随测试环境清理。管理员变量留空时，脚本会明确标记管理员正向用例跳过。
