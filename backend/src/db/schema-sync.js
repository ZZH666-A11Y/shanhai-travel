'use strict';
/**
 * 数据库结构自校准（幂等）—— Ver5.1
 *
 * 作用：把「Ver4.0 时代建的库」补齐到 Ver5.1 需要的结构，只做加法，不删表、不清数据。
 * 两处入口共用：
 *   1. `scripts/migrate-db.js`（命令行/一键启动脚本）
 *   2. `backend/src/app.js` 启动时（AUTO_SCHEMA=0 可关闭）
 * 老库升级必须靠它，否则会出现 `Unknown column 'g.featured' in 'order clause'` 这类报错。
 */

const NEW_TABLES = [
  ['routes', `CREATE TABLE IF NOT EXISTS \`routes\` (
  \`id\`             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`title\`          VARCHAR(120) NOT NULL,
  \`summary\`        VARCHAR(255) DEFAULT NULL,
  \`destination_id\` INT UNSIGNED DEFAULT NULL,
  \`days\`           TINYINT UNSIGNED NOT NULL DEFAULT 1,
  \`route_json\`     JSON DEFAULT NULL,
  \`cover_image\`    VARCHAR(255) DEFAULT NULL,
  \`sort_order\`     SMALLINT NOT NULL DEFAULT 0,
  \`status\`         ENUM('published','hidden') NOT NULL DEFAULT 'published',
  \`created_at\`     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  \`updated_at\`     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_route_status\` (\`status\`, \`sort_order\`),
  KEY \`idx_route_dest\` (\`destination_id\`),
  CONSTRAINT \`fk_route_dest\` FOREIGN KEY (\`destination_id\`) REFERENCES \`destinations\` (\`id\`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`],
  ['guide_likes', `CREATE TABLE IF NOT EXISTS \`guide_likes\` (
  \`id\`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`user_id\`    INT UNSIGNED NOT NULL,
  \`guide_id\`   INT UNSIGNED NOT NULL,
  \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`uk_guide_like\` (\`user_id\`,\`guide_id\`),
  KEY \`idx_guide_like_guide\` (\`guide_id\`),
  CONSTRAINT \`fk_glike_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE,
  CONSTRAINT \`fk_glike_guide\` FOREIGN KEY (\`guide_id\`) REFERENCES \`guides\` (\`id\`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`],
  ['follows', `CREATE TABLE IF NOT EXISTS \`follows\` (
  \`id\`          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`follower_id\` INT UNSIGNED NOT NULL,
  \`author_id\`   INT UNSIGNED NOT NULL,
  \`created_at\`  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`uk_follow\` (\`follower_id\`,\`author_id\`),
  KEY \`idx_follow_author\` (\`author_id\`),
  CONSTRAINT \`fk_follow_follower\` FOREIGN KEY (\`follower_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE,
  CONSTRAINT \`fk_follow_author\` FOREIGN KEY (\`author_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`],
  ['post_likes', `CREATE TABLE IF NOT EXISTS \`post_likes\` (
  \`id\`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`user_id\`    INT UNSIGNED NOT NULL,
  \`post_id\`    INT UNSIGNED NOT NULL,
  \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`uk_post_like\` (\`user_id\`,\`post_id\`),
  KEY \`idx_post_like_post\` (\`post_id\`),
  CONSTRAINT \`fk_plike_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE,
  CONSTRAINT \`fk_plike_post\` FOREIGN KEY (\`post_id\`) REFERENCES \`posts\` (\`id\`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`]
];

async function hasColumn(conn, table, column) {
  const [rows] = await conn.query(
    'SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?',
    [table, column]
  );
  return rows.length > 0;
}

async function hasIndex(conn, table, indexName) {
  const [rows] = await conn.query(
    'SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?',
    [table, indexName]
  );
  return rows.length > 0;
}

async function hasTable(conn, table) {
  const [rows] = await conn.query(
    'SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?',
    [table]
  );
  return rows.length > 0;
}

/**
 * @param {import('mysql2/promise').PoolConnection} conn
 * @param {(msg: string) => void} [log]
 * @returns {Promise<string[]>} 实际执行的变更说明
 */
async function syncSchema(conn, log = () => {}) {
  const done = [];

  async function addColumn(table, column, definition) {
    if (await hasColumn(conn, table, column)) return;
    await conn.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
    done.push(`${table}.${column} 已补齐`);
    log(`${table}.${column} 已补齐`);
  }

  const [[lock]] = await conn.execute("SELECT GET_LOCK(CONCAT('shanhai-', LEFT(SHA2(DATABASE(), 256), 48)), 10) AS acquired");
  if (!lock.acquired) throw new Error('已有数据库迁移正在运行');

  try {
    // 1) 攻略推荐位与点赞数解耦（U58）
    await addColumn('guides', 'featured', "TINYINT(1) NOT NULL DEFAULT 0 COMMENT '推荐位（与点赞数无关）'");

    // 2) 订单明细记录商品主键，服务端核价 / 库存回滚要用（X1 / U33 / U50）
    await addColumn('order_items', 'item_id', 'INT UNSIGNED DEFAULT NULL');

    // 3) 订单记录目的地（U35 非大理下单核对、后台统计）
    await addColumn('orders', 'destination_id', 'INT UNSIGNED DEFAULT NULL');
    if (!(await hasIndex(conn, 'orders', 'idx_order_dest'))) {
      await conn.query('ALTER TABLE `orders` ADD KEY `idx_order_dest` (`destination_id`)');
      done.push('orders.idx_order_dest 已补齐');
      log('orders.idx_order_dest 已补齐');
    }

    // 4) 用户通知偏好（U48）
    await addColumn('users', 'settings', 'JSON DEFAULT NULL');

    // 5) 游记可见范围、评论开关与点赞数（U37 / U52）
    await addColumn('posts', 'visibility', "ENUM('public','followers','private') NOT NULL DEFAULT 'public'");
    await addColumn('posts', 'comments_enabled', 'TINYINT(1) NOT NULL DEFAULT 1');
    await addColumn('posts', 'likes', "INT NOT NULL DEFAULT 0 COMMENT '点赞数'");

    // 6) 点赞 / 关注落库（U09 / U10 / U52）
    for (const [name, ddl] of NEW_TABLES) {
      if (!(await hasTable(conn, name))) {
        await conn.query(ddl);
        done.push(`表 ${name} 已创建`);
        log(`表 ${name} 已创建`);
      }
    }

    // 7) 补阿勒泰 / 甘南的酒店与房型，避免「该城市暂无房型数据」（U24）
    await conn.query(`INSERT INTO hotels (id, name, city, level, rating, price, cover_image, tags, description) VALUES
      (8, '禾木河畔木屋', '阿勒泰', '精品民宿', 4.8, 598.00, 'assets/img/generated_images_2026-10-29_d7327673191f46d08f7bfbb85ffe4fa1.jpg', '河景,含早,观星', '禾木村口的原木小屋，清晨能看见河谷起雾'),
      (9, '扎尕那石城客栈', '甘南', '特色客栈', 4.7, 428.00, 'assets/img/generated_images_2026-10-29_335d1b2d158d49e08be5a4044ba4f521.jpg', '山景,含早,可停车', '推窗就是石城与草场，晚上有篝火')
      ON DUPLICATE KEY UPDATE name = VALUES(name)`);
    await conn.query(`INSERT INTO hotel_rooms (id, hotel_id, name, price, capacity, breakfast, stock) VALUES
      (15, 8, '河景木屋大床房', 598.00, 2, 1, 8),
      (16, 8, '家庭木屋套房', 898.00, 4, 1, 4),
      (17, 9, '石城景观房', 428.00, 2, 1, 9),
      (18, 9, '草场双床房', 388.00, 2, 0, 10)
      ON DUPLICATE KEY UPDATE name = VALUES(name)`);

    return done;
  } finally {
    await conn.query("SELECT RELEASE_LOCK(CONCAT('shanhai-', LEFT(SHA2(DATABASE(), 256), 48)))");
  }
}

module.exports = { syncSchema };
