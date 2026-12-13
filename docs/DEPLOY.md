# 部署指南 · ShanHai-Travel Ver5.1

> 三种部署形态：本机一键启动（当前验收方式）、局域网其他人访问、云服务器公网访问。
> 项目只用 Node.js + MySQL，没有 Redis / 消息队列 / 对象存储等外部依赖，所以部署很轻。
>
> **先读 §0.1**：线上那台 ECS 是定制部署（systemd + HTTPS 8003 + 独立 MySQL 3307 + `current` 软链），和下面 §3 的“从零装一台新机器”不是一回事。Ver5.1 升级现有服务器请按 §0.1 的步骤走。

---

## 0. 环境要求

| 组件 | 版本 | 说明 |
| --- | --- | --- |
| Node.js | ≥ 18（实测 26.13.1） | 只用标准库 + 8 个 npm 包，不需要构建步骤 |
| MySQL | ≥ 5.7（实测 8.0.46） | 字符集 utf8mb4，时区 +08:00 |
| 浏览器 | Chrome / Edge 最新版 | 用了 `conic-gradient`、`backdrop-filter`，老 IE 不支持 |

### 0.1 线上服务器现状（2026-12-13 实测）

| 项 | 值 |
| --- | --- |
| 主机 | `118.31.246.176`（阿里云 ECS，Ubuntu 24.04，2C2G，杭州） |
| 登录 | `ssh -i ~/.ssh/collab2_ecs collab2@118.31.246.176`（私钥在 `C:\Users\<你>\.ssh\collab2_ecs`） |
| 代码目录 | `/opt/shanhai-travel/`，其中 `current` 是软链，指向某个 `release*` 目录 |
| 运行时 | `/opt/shanhai-travel/runtime/node/bin/node`（自带绿色 Node） |
| 应用入口 | `/opt/shanhai-travel/server.cjs` → `https.createServer` + `app`，监听 **8003** |
| 配置 | `/etc/shanhai-travel/app.env`（`EnvironmentFile`，权限 root 只读） |
| TLS | `/etc/shanhai-travel/server.key` + `server.pem`（自签名，CN=118.31.246.176，2026-11-28 ~ 2027-02-26） |
| 服务 | `shanhai-travel.service`（User=shanhai-web）、`shanhai-travel-db.service`（User=shanhai-db） |
| 数据库 | 独立 mysqld，**端口 3307**，socket `/run/shanhai-travel-db/mysql.sock`，datadir `/var/lib/shanhai-travel/mysql` |
| 上传目录 | `/var/lib/shanhai-travel/uploads`（`ReadWritePaths`） |
| 备份 | `/var/lib/shanhai-travel/backups/daily`（database.sql.gz、uploads.tar.gz、SHA256SUMS） |
| 运维命令 | `sudo shanhai {start\|stop\|restart\|status\|log} {travel\|travel-db}`；`shanhai list` |
| 访问 | **`https://118.31.246.176:8003/`**（自签名证书，浏览器提示“不安全”→ 继续访问） |

> 端口别混：8001 是 ContactHub、8000 是 Calculator，山海行是 **8003**。

**Ver5.1 升级现有服务器的步骤**（不覆盖旧目录，可回滚）：

```bash
# 1. 上传新 release（本地执行）
scp -i ~/.ssh/collab2_ecs -r ShanHai-Travel-Ver5.1/shanhai-travel collab2@118.31.246.176:/tmp/release-5.1

# 2. 服务器上：落到 /opt 并装依赖（无外网就提前打包 node_modules）
sudo mv /tmp/release-5.1 /opt/shanhai-travel/release-5.1
sudo chown -R shanhai-web:shanhai-web /opt/shanhai-travel/release-5.1
cd /opt/shanhai-travel/release-5.1/backend && sudo -u shanhai-web npm ci --omit=dev

# 3. 配置（沿用线上 app.env，只确认这几项）
#    DB_PORT=3307  DB_USER=shanhai  JWT_SECRET=<≥32 位随机串>

# 4. 数据库结构校准（老库必跑，幂等）
cd /opt/shanhai-travel/release-5.1
sudo -u shanhai-web /opt/shanhai-travel/runtime/node/bin/node scripts/migrate-db.js

# 5. 切软链 + 重启（可回滚：把 current 指回旧 release）
sudo ln -sfn /opt/shanhai-travel/release-5.1 /opt/shanhai-travel/current
sudo shanhai restart travel
sudo shanhai log travel        # 看日志

# 6. 验收
curl -k https://127.0.0.1:8003/api/health
```

---

## 1. 本机一键启动（Windows）

```bat
:: 双击根目录的「启动山海行-Windows.bat」，等价于：
scripts\start-local.bat
```

脚本会依次做五件事：

1. 检查 Node.js 与 `MySQL80` 服务，没启动就 `net start MySQL80`；
2. 检查 `backend\.env`，没有就生成（`ensure-env.js`，含随机 JWT_SECRET）；
3. 检查 `backend\node_modules`，没有就 `npm install`；
4. 跑 `scripts\migrate-db.js` 做结构校准（补老库缺列，幂等）；
5. 用 `scripts\check-db.js` 检查表，缺表才跑 `scripts\init-db.js` 建库灌初始数据，然后启动 `backend\src\app.js` 并打开浏览器。

启动后地址：<http://localhost:3000/>

演示账号：

| 账号 | 密码 | 角色 |
| --- | --- | --- |
| `linxiaoman` | `123456` | 普通用户（带订单、收藏、游记） |
| `admin` | `admin123` | 管理员（可进 `admin.html`、`insights.html`） |
| `liuruizhi` / `zhangzexin` / `zhaozihan` / `hezhihua` / `alan` / `yezi` | `123456` | 普通用户 |

### 手动启动（排查问题用）

```powershell
cd ShanHai-Travel-Ver5.1\backend
node src\app.js                  # 前台运行，Ctrl+C 停止
# 或后台常驻
Start-Process -WindowStyle Hidden node -ArgumentList 'src\app.js'
```

### 只重建数据库

```powershell
cd ShanHai-Travel-Ver5.1
node scripts\init-db.js          # 建表 + 灌初始数据 + 生成近 30 天访问日志
node scripts\init-db.js --schema # 只建表，不灌数据（清空数据时用）
```

> `init-db.js` 会 **DROP 并重建** 所有表，只用于初始化 / 重置演示数据。

---

## 2. 局域网访问（同宿舍/同实验室）

1. 确认 `backend\.env` 里 `HOST=0.0.0.0`（默认就是）；
2. 查本机内网 IP：`ipconfig` → IPv4 地址，例如 `192.168.1.23`；
3. 放行防火墙端口（管理员 PowerShell）：

```powershell
New-NetFirewallRule -DisplayName "ShanHai 3000" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow
```

4. 其他设备浏览器打开 `http://192.168.1.23:3000/`。

---

## 3. 从零装一台新服务器（阿里云 / 腾讯云 / 华为云）

> 只在新机器上用。**现有线上机器不要按这节做**（它已经是 §0.1 的定制部署）。

以 Ubuntu 22.04 + 1 核 2G 为例，全程约 15 分钟。

### 3.1 安装运行时

```bash
sudo apt update
sudo apt install -y mysql-server nginx
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
```

### 3.2 建库建账号

```bash
sudo mysql -e "CREATE DATABASE shanhai_travel CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
sudo mysql -e "CREATE USER 'shanhai'@'localhost' IDENTIFIED BY '换成你的强密码';"
sudo mysql -e "GRANT ALL PRIVILEGES ON shanhai_travel.* TO 'shanhai'@'localhost'; FLUSH PRIVILEGES;"
```

### 3.3 上传代码

```bash
# 本地执行：只传源码，不传 node_modules
scp -r ShanHai-Travel-Ver5.1 user@你的服务器IP:/opt/shanhai
```

或者直接 `git clone`（见 README 的仓库地址）。**注意 `frontend\assets\img` 有 75 张图片（约 60MB）**，scp 慢的话可以只传代码、图片用 OSS/CDN 而改 `cover_image` 前缀——但当前版本是本地静态资源，整目录传即可。

### 3.4 改配置

```bash
cd /opt/shanhai/backend
cp .env.example .env
nano .env
```

```ini
PORT=3000
HOST=127.0.0.1          # 只监听本机，由 nginx 转发
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=shanhai
DB_PASSWORD=换成你的强密码
DB_NAME=shanhai_travel
JWT_SECRET=用 openssl rand -hex 32 生成一串
JWT_EXPIRES=7d
```

> `JWT_SECRET` 一定要改。用默认值时任何人都能伪造管理员令牌。

### 3.5 初始化数据

```bash
cd /opt/shanhai
npm --prefix backend install --omit=dev
node scripts/init-db.js
```

### 3.6 用 pm2 常驻

```bash
sudo npm install -g pm2
cd /opt/shanhai/backend
pm2 start src/app.js --name shanhai
pm2 save
pm2 startup          # 按提示复制执行它输出的那行命令，实现开机自启
```

### 3.7 nginx 反向代理

```nginx
server {
    listen 80;
    server_name travel.example.com;      # 换成你的域名；没有域名就填服务器 IP

    client_max_body_size 10m;            # 上传图片最大 5MB/张，留余量

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/shanhai /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

### 3.8 HTTPS（可选但强烈建议）

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d travel.example.com
```

### 3.9 云厂商安全组

在控制台放行 **80 / 443**；**不要**放行 3000 和 3306。应用已改为只监听 `127.0.0.1`，MySQL 默认也只监听本机。

---

## 4. 数据迁移（把本机数据搬到服务器 / 搬给下一位同学）

### 4.1 导出

```powershell
& "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqldump.exe" `
  -u shanhai -pShanhai666 --default-character-set=utf8mb4 `
  --single-transaction --routines --triggers shanhai_travel `
  > E:\backup\shanhai_travel_2026-11-22.sql
```

> 用 `mysqldump` 而不是直接拷 `Data` 目录：跨机器、跨 MySQL 小版本都安全。

### 4.2 导入

```bash
mysql -u shanhai -p shanhai_travel < shanhai_travel_2026-11-22.sql
```

### 4.3 交接给其他成员时，至少给这几样

1. 本文件（部署指南）+ 根目录 `README.md`；
2. `database\schema.sql`、`database\seed.sql`（结构 + 初始数据，能重建一个空库）；
3. 一份 `mysqldump` 全量备份（含真实演示数据）；
4. `backend\.env.example`（密码等敏感项不要写进仓库，口头/私下给）；
5. MySQL root 与 `shanhai` 账号的口令（当面给，不要进 git）。

---

## 5. 常见问题

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| `EADDRINUSE :::3000` | 3000 端口被占用（旧进程没退） | `netstat -ano \| findstr :3000` 找到 PID，`taskkill /PID <pid> /F`；或改 `.env` 的 `PORT` |
| 页面能开，但列表全空 | 后端没起来 / 数据库没数据 | 浏览器 F12 看 `/api/*` 是否 502；跑 `node scripts\check-db.js` |
| 接口 500，日志 `ER_BAD_FIELD_ERROR: Unknown column ...` | 老库缺列（4.0 时期的表结构） | 跑 `node scripts\migrate-db.js` 补列后重启 |
| 登录后一会儿就被踢下线 | 改过密码/状态或换了 `JWT_SECRET`（令牌绑定密码摘要） | 重新登录即可 |
| 启动报 `[db] ER_ACCESS_DENIED_ERROR` | `backend\.env` 里的密码不对 | 检查 MySQL `shanhai` 账号口令，或重建账号 |
| 启动报 `ER_NOT_SUPPORTED_AUTH_MODE` | MySQL 账号是 `caching_sha2_password` 且 mysql2 版本旧 | `ALTER USER 'shanhai'@'localhost' IDENTIFIED WITH mysql_native_password BY '...';` |
| 中文全是问号 | 连接字符集不对 | `.env` 无须配，`src\config.js` 已固定 `charset: utf8mb4`；确认建库时用了 utf8mb4 |
| 上传图片 413 | nginx 默认 1MB | 加 `client_max_body_size 10m;` |
| 登录后刷新又变游客 | 浏览器禁用了 localStorage / 换了域名 | 同一域名下访问；清一次站点数据重登 |

---

## 6. 安全清单（公网部署前逐条过）

- [ ] `JWT_SECRET` 已改成随机 32 字节；
- [ ] MySQL `root` 不可远程登录，应用只用 `shanhai` 账号且只授权 `shanhai_travel.*`；
- [ ] `.env` 不在版本库里（`.gitignore` 已排除）；
- [ ] 安全组只开所需端口（本项目线上只开 22 与 8003），3306 与 3000 不对公网开放；
- [ ] 已开 HTTPS（线上是自带证书 8003；`server.cjs` 只加载 `server.key/server.pem`，证书过期要及时换）；
- [ ] 支付相关接口依旧只有 `pending → paid → cancelled/refunded` 的状态流转，**没有任何真实支付网关调用**；
- [ ] 定期 `mysqldump` 备份（建议 crontab 每天 3:00）。
