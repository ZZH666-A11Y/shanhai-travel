# 部署指南 · ShanHai-Travel Ver4.0

运行需要 Node.js 18 或以上、npm 和 MySQL 8。原验收使用 Node.js 26.13.1、MySQL 8.0.46 与 Chrome / Edge。前端为静态页面，无需构建。

## 1. 本机演示环境

先启动 MySQL 服务。Windows 安装器通常注册 `MySQL80`，可在 `services.msc` 查看实际服务名。以数据库管理员创建专用空库，并为本地演示账号授予建表和运行权限。执行 SQL 前替换示例密码。

```sql
CREATE DATABASE shanhai_demo CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'shanhai_demo'@'127.0.0.1' IDENTIFIED BY '<本地数据库随机密码>';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, REFERENCES
  ON shanhai_demo.* TO 'shanhai_demo'@'127.0.0.1';
```

从项目根目录配置并启动。在 `backend/.env` 中填入 `DB_NAME=shanhai_demo`、`DB_USER=shanhai_demo`、账号密码和命令生成的 `JWT_SECRET`。已有配置时直接编辑原文件。

```powershell
Copy-Item backend/.env.example backend/.env
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
npm --prefix backend ci
node scripts/init-db.js
node scripts/check-db.js
npm --prefix backend start
```

`init-db.js` 要求目标数据库已创建且没有表，默认建表并导入演示数据、生成近 30 天访问日志。`node scripts/init-db.js --schema` 可为本地空库只建表。两种模式都会拒绝生产配置和非空目标。重新演示时可另建空库，并在 `backend/.env` 中切换库名。

后续可双击 `scripts\start-local.bat`。自动化验收可指定 `--no-browser` 跳过打开浏览器和暂停。它会在配置文件缺失时复制模板并暂停，之后按需安装依赖、检查库表健康并启动服务。访问 <http://localhost:3000/>，就绪检查为 `GET /api/health`，返回 HTTP 200 且 `data.db` 为 `up`。本地演示账号为 `linxiaoman / 123456` 和 `admin / admin123`，其余账号见 [README](../README.md)。

## 2. 局域网演示

在配置文件中设置 `HOST=0.0.0.0` 后重启应用。用 `ipconfig` 查找本机内网 IPv4 地址，并按演示所在网段限制 Windows 防火墙权限。以管理员 PowerShell 执行，按需替换端口和网段。

```powershell
New-NetFirewallRule -DisplayName "ShanHai 3000" -Direction Inbound -Protocol TCP -LocalPort 3000 -RemoteAddress LocalSubnet -Profile Private -Action Allow
```

同网段设备可访问 `http://本机内网IP:3000/`。

## 3. 云生产部署

### 3.1 准备运行用户、源码和持久目录

在 Linux 服务器准备 Node.js、MySQL 客户端和 nginx。使用独立低权限系统用户（以下为 `shanhai`）运行 Node 进程。将源码解压至 `/opt/shanhai`，保留锁文件和 `frontend/assets` 静态素材，并为运行用户提供源码读取权限。为上传另建持久目录，使发布时替换源码不会覆盖用户图片。

```bash
sudo install -d -m 0750 -o shanhai -g shanhai /var/lib/shanhai/uploads
cd /opt/shanhai
npm --prefix backend ci --omit=dev
```

发布归档包含源码、锁文件、静态资源、数据库结构、脚本和部署说明。归档前排除 `backend/.env`、各目录的 `node_modules`、运行日志、上传目录和实际数据库备份。对已提交的交付版本，可运行 `git archive --format=zip --output=../shanhai-source.zip HEAD` 并检查归档内容是否满足上述要求。

### 3.2 初始化空生产库与运行账号

在自管数据库中，以数据库管理员创建空库并建立运行账号。示例适用于 MySQL 和 Node 在同一服务器并通过 TCP 连接的情况。远程或托管 MySQL 需要按实际的应用来源地址限制账号权限。

```sql
CREATE DATABASE shanhai_travel CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'shanhai_app'@'127.0.0.1' IDENTIFIED BY '<生产数据库随机密码>';
GRANT SELECT, INSERT, UPDATE, DELETE
  ON shanhai_travel.* TO 'shanhai_app'@'127.0.0.1';
```

首次部署时，由具备建表权限的独立账号将结构导入空库。自管 Linux 的示例使用本地管理员 socket 认证。

```bash
sudo mysql --default-character-set=utf8mb4 shanhai_travel < database/schema.sql
```

生产环境禁止导入 `database/seed.sql` 或运行 `scripts/init-db.js`。需要首个站点管理员时，通过受限入口注册一个使用独立随机密码的普通账号，由数据库管理员确认该用户名后，将该用户的 `users.role` 改为 `admin`，随后重新登录。景点等业务数据由管理员使用正式内容录入。

### 3.3 配置应用

在 `/opt/shanhai/backend` 复制 `.env.example` 为新环境的 `.env`，文件由应用运行用户读取，权限设为 `0600`。生成密钥可用 `openssl rand -hex 32`。终端或进程管理器中的同名环境变量优先于文件内配置。

```ini
NODE_ENV=production
HOST=127.0.0.1
PORT=3000
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=shanhai_travel
DB_USER=shanhai_app
DB_PASSWORD=<生产数据库随机密码>
DB_SSL=false
UPLOAD_DIR=/var/lib/shanhai/uploads
JWT_SECRET=<用命令生成的随机值>
JWT_EXPIRES=7d
```

远程或托管 MySQL 应走私网并按供应商要求启用 TLS。设置 `DB_SSL=true`，用与证书匹配的数据库主机名作为 `DB_HOST`。如需指定 CA，将提供商的 PEM CA 链放在应用用户可读的位置，设置 `DB_SSL_CA=/绝对路径/mysql-ca.pem`。TLS 模式会校验证书和主机名。`UPLOAD_DIR` 使用应用可写的绝对路径。

### 3.4 运行服务并配置 HTTPS

以 `shanhai` 系统用户运行 `npm --prefix backend start` 可先检查启动，再交给现有进程管理器。使用 pm2 的环境可由运行用户在项目根目录执行以下命令，并按 `pm2 startup` 的输出配置开机自启。

```bash
node scripts/check-db.js
pm2 start backend/src/app.js --name shanhai
pm2 save
pm2 startup
curl -fsS http://127.0.0.1:3000/api/health
```

在 nginx 站点配置中使用实际域名。上传接口每次最多九张、每张至多 5 MiB，代理限制预留了 multipart 开销。

```nginx
server {
    listen 80;
    server_name travel.example.com;
    client_max_body_size 50m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

启用站点后运行 `sudo nginx -t && sudo systemctl reload nginx`。安装 Certbot 的 nginx 插件后，运行 `sudo certbot --nginx -d travel.example.com` 并启用 HTTPS 跳转。公网业务入口开放 80 / 443，管理入口按管理员来源限制。3000 保持回环监听，3306 限本机或受控私网。部署完成后从 HTTPS 入口检查 `/api/health` 和首页。

## 4. 既有库迁移、备份与恢复

上线前，安排维护窗口并先备份数据库和持久上传目录。使用独立维护账号执行迁移，通过该进程的环境变量覆盖 `DB_USER`、`DB_PASSWORD`，沿用目标库、JWT 和 TLS 配置。维护账号应能检查 `page_views` 和 `orders` 的结构并对这两张表执行 `ALTER TABLE`（含创建索引）。执行完成后恢复到运行账号并收回临时权限。

```bash
node scripts/migrate-db.js
node scripts/check-db.js
```

迁移要求旧库已存在 `page_views` 和 `orders` 表。访问来源缺失时补列，既有记录标记为 `legacy`；订单表补入退款金额、可空的请求标识与摘要，以及用户范围的唯一索引。脚本通过数据库会话锁避免重复执行，字段已存在时直接结束。迁移完成后使用运行账号再做一次库表检查并启动新版本。

### 4.1 备份

使用对项目表有读取权限的受控备份账号，通过 `-p` 交互输入密码。PowerShell 下使用 `--result-file` 保持 SQL 文件的原始编码。以下示例适用于项目自带的表结构与数据，写入当前目录的备份文件，实际运行时应采用受限且命名唯一的备份路径。

```powershell
mysqldump --host=127.0.0.1 --user=shanhai_backup -p --default-character-set=utf8mb4 `
  --single-transaction --no-tablespaces --skip-lock-tables --skip-triggers --set-gtid-purged=OFF `
  --result-file=shanhai_travel.sql shanhai_travel
```

同一维护窗口备份 `UPLOAD_DIR`。如需搬迁，核对上传路径配置后将文件恢复到新目录，保留以 `/uploads/` 开头的现有 URL 映射。数据库备份、上传快照和配置凭据分别保存于授权位置。

### 4.2 恢复与交接

先创建独立空目标库，再用维护账号导入备份。备份可能含有清理同名表的 SQL，生产恢复前先在隔离库验证版本、表数、业务数据和上传访问。

```bash
mysql --host=127.0.0.1 --user=shanhai_restore -p --default-character-set=utf8mb4 shanhai_restore < shanhai_travel.sql
```

恢复后运行迁移与库表检查，再将应用配置切换到验证过的目标。源码交接附配置模板与部署说明。演示数据或业务备份以及上传文件通过受控渠道单独移交，数据库账号和密钥由接收环境独立配置。

## 5. 常见问题

| 现象 | 处理 |
| --- | --- |
| 端口 3000 被占用 | 确认进程归属，或修改 `PORT` 和反向代理目标 |
| 就绪检查返回 503 | 检查 MySQL 是否运行、连接配置、账号授权及 TLS 证书 |
| `check-db.js` 提示字段缺失 | 备份旧库后按第 4 节执行迁移 |
| 上传返回 413 | 检查代理的请求体上限；应用每张图片限 5 MiB |
| 图片无法访问 | 检查 `UPLOAD_DIR` 的权限和文件快照是否恢复 |
| 同账号切换域名需要重登 | 浏览器登录状态按站点来源存放 |

既有库运行迁移后同时具备 `page_views.source`、`orders.refund_amount` 以及订单重试使用的 `request_key`、`request_hash` 和用户范围的唯一索引。历史退款金额缺失时保留 NULL。
