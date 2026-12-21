# 雅舍网站上线准备清单

## 1. 前端 Cloudflare Pages

- 构建目录：`view`
- 构建命令：`npm run build`
- 输出目录：`dist`
- 环境变量：

```env
VITE_API_BASE_URL=https://api.admys.cn/api
VITE_TURNSTILE_SITE_KEY=<TURNSTILE_SITE_KEY>
```

`view/public/_redirects` 已配置 SPA 路由回退，刷新 `/about`、`/member`、`/admin/login` 不会 404。

## 2. 后端服务器建议

推荐初期使用一台云服务器同时放 Spring Boot 和 MySQL：

- Ubuntu 22.04 / 24.04 LTS
- 2 核 CPU
- 4GB RAM
- 50GB+ SSD
- 只开放 80 / 443 / 受限 22
- 不开放 3306 到公网
- Spring Boot 监听 `127.0.0.1:8080`
- Nginx 反代 `https://api.your-domain.cn` 到 `127.0.0.1:8080`

## 3. 后端环境变量

参考 `api/.env.example`：

```env
SERVER_PORT=8080
SERVER_ADDRESS=127.0.0.1
YASHE_DB_URL=jdbc:mysql://127.0.0.1:3306/yashe_db?useUnicode=true&characterEncoding=utf-8&serverTimezone=Asia/Shanghai
YASHE_DB_USERNAME=<YASHE_DB_USERNAME>
YASHE_DB_PASSWORD=<YASHE_DB_PASSWORD>
YASHE_JWT_SECRET=<YASHE_JWT_SECRET>
YASHE_JWT_ACCESS_TTL=PT60M
YASHE_ALLOWED_ORIGINS=https://www.admys.cn,https://admys.cn,https://yashe.pages.dev
YASHE_TURNSTILE_SECRET_KEY=<TURNSTILE_SECRET_KEY>
# 3D 方案私有素材目录：必须在 Web 根目录之外，仅后端运行用户可读写
YASHE_TOUR_STORAGE_DIR=/var/lib/yashe/private-tours
```

生产环境必须替换：

- 数据库密码
- YASHE_JWT_SECRET
- YASHE_TURNSTILE_SECRET_KEY
- YASHE_ALLOWED_ORIGINS
- API 域名

## 4. MySQL 初始化

服务器创建数据库后执行：

```bash
mysql -u root -p < sql/init.sql
```

建议单独创建应用用户，不使用 root 连接后端：

```sql
CREATE USER 'yashe_app'@'127.0.0.1' IDENTIFIED BY '强密码';
GRANT SELECT, INSERT, UPDATE, DELETE ON yashe_db.* TO 'yashe_app'@'127.0.0.1';
FLUSH PRIVILEGES;
```

### 已上线数据库的增量迁移

已有数据库按时间顺序执行 `sql/migrations/` 下尚未应用的脚本，执行前先备份：

```bash
mysqldump --defaults-extra-file=/etc/yashe/mysql-client.cnf yashe_db | gzip > /var/www/yashe/sql/backups/yashe_db_pre_tours_$(date +%Y%m%d_%H%M%S).sql.gz
mysql --defaults-extra-file=/etc/yashe/mysql-client.cnf < sql/migrations/20261221_interactive_tours.sql
```

## 4.1 3D 互动方案私有素材

3D 方案的 `.glb` 模型与实景图**不放在** `/api/uploads/`（公开目录），而是保存在 `YASHE_TOUR_STORAGE_DIR`，仅通过鉴权接口 `/api/tours/{id}/assets/{key}` 读取（会员只能读取自己已发布的方案，管理员可读取全部）。

```bash
sudo mkdir -p /var/lib/yashe/private-tours
sudo chown <api运行用户>:<api运行用户> /var/lib/yashe/private-tours
sudo chmod 700 /var/lib/yashe/private-tours
```

- **不要**在 Nginx 中为该目录配置 `location` / `alias` 静态访问。
- 每日调度脚本在 `/etc/yashe/maintenance.env` 配置 `TOUR_STORAGE_DIR` 后会自动打包归档（默认保留 7 天，`TOUR_BACKUP_RETENTION_DAYS` 可调）。数据库只保存素材元数据，恢复时需同时恢复数据库备份与素材归档。
- 上传限制：图片 ≤ 15MB（原图保存，不压缩），模型仅支持**未压缩、贴图已打包**的 `.glb` ≤ 50MB（Draco / Meshopt / KTX2 压缩与外部引用文件会被拒绝）。
- 当前查看器面向**桌面浏览器**（Chrome / Edge / Safari），暂不支持手机与微信内置浏览器的触控操作。
- 建模提示：在 Blender / SketchUp 中为需要切换的部件（门开/关、窗帘、天花板等）命名独立节点，后台 JSON 配置通过节点名控制显示；后台预览会提示找不到的节点。

## 5. Nginx 反代示例

```nginx
server {
    listen 80;
    server_name api.your-domain.cn;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name api.your-domain.cn;

    ssl_certificate /etc/letsencrypt/live/api.your-domain.cn/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.your-domain.cn/privkey.pem;

    location / {
        # 3D 方案 .glb 模型最大 50MB，请求体上限需 ≥ 60m
        client_max_body_size 60m;
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

## 6. 上线前必须确认

- 前端环境变量 `VITE_API_BASE_URL` 已指向正式 API
- 前端 `VITE_TURNSTILE_SITE_KEY` 与后端 `YASHE_TURNSTILE_SECRET_KEY` 属于同一 Turnstile 组件
- 后端 `YASHE_ALLOWED_ORIGINS` 已设置为正式前端域名
- MySQL 3306 未暴露公网
- `YASHE_JWT_SECRET` 已更换为至少 32 字节的生产随机密钥
- 管理员账号密码已更换
- Cloudflare SSL 模式使用 Full strict
- API 域名证书有效
- 已执行 `sql/migrations/20261221_interactive_tours.sql`
- `YASHE_TOUR_STORAGE_DIR` 目录已创建且权限为 700，并已加入每日备份（`TOUR_STORAGE_DIR`）
- Nginx `client_max_body_size` ≥ `60m`

## 7. 本地验证命令

```bash
cd view
npm run build
```

```bash
cd api
mvn -DskipTests "-Dmaven.compiler.useIncrementalCompilation=false" compile
```
