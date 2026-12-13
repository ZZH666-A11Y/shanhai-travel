-- =============================================================
--  ShanHai-Travel Ver4.0  ·  MySQL 8.0 schema
--  Database : shanhai_travel
--  Charset  : utf8mb4 / utf8mb4_unicode_ci
--  Note     : all money columns are DECIMAL(10,2) and are only
--             used by the *simulated* payment flow (no real charge).
-- =============================================================

CREATE DATABASE IF NOT EXISTS `shanhai_travel`
  DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `shanhai_travel`;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- -------------------------------------------------------------
-- 1. users  用户表
-- -------------------------------------------------------------
DROP TABLE IF EXISTS `users`;
CREATE TABLE `users` (
  `id`            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `username`      VARCHAR(40)  NOT NULL COMMENT '登录名',
  `email`         VARCHAR(120) DEFAULT NULL,
  `phone`         VARCHAR(20)  DEFAULT NULL,
  `password_hash` VARCHAR(100) NOT NULL COMMENT 'bcrypt hash',
  `display_name`  VARCHAR(60)  NOT NULL COMMENT '昵称',
  `avatar`        VARCHAR(255) DEFAULT NULL COMMENT '头像标识（emoji 或图片路径）',
  `bio`           VARCHAR(255) DEFAULT NULL,
  `city`          VARCHAR(40)  DEFAULT NULL,
  `role`          ENUM('user','admin') NOT NULL DEFAULT 'user',
  `status`        ENUM('active','banned') NOT NULL DEFAULT 'active',
  `last_login_at` DATETIME     DEFAULT NULL,
  `settings`      JSON         DEFAULT NULL COMMENT '通知偏好等个人设置',
  `created_at`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_users_username` (`username`),
  UNIQUE KEY `uk_users_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户';

-- -------------------------------------------------------------
-- 2. destinations  目的地
-- -------------------------------------------------------------
DROP TABLE IF EXISTS `destinations`;
CREATE TABLE `destinations` (
  `id`           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `slug`         VARCHAR(60)  NOT NULL COMMENT 'URL 用短名',
  `name`         VARCHAR(80)  NOT NULL,
  `subtitle`     VARCHAR(120) DEFAULT NULL COMMENT '英文副标题',
  `region`       ENUM('southwest','east','south','northwest','north') NOT NULL DEFAULT 'southwest',
  `category`     ENUM('nature','culture','outdoor','island') NOT NULL DEFAULT 'nature',
  `summary`      VARCHAR(255) DEFAULT NULL COMMENT '卡片一句话',
  `description`  TEXT         COMMENT '详情页正文',
  `price_from`   DECIMAL(10,2) NOT NULL DEFAULT 0,
  `rating`       DECIMAL(3,1)  NOT NULL DEFAULT 4.5,
  `review_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `days_suggest` VARCHAR(30)  DEFAULT NULL COMMENT '建议天数',
  `temperature`  VARCHAR(30)  DEFAULT NULL,
  `best_months`  VARCHAR(60)  DEFAULT NULL COMMENT '逗号分隔月份，如 3,4,5',
  `date_from`    DATE         DEFAULT NULL COMMENT '可预订起始',
  `date_to`      DATE         DEFAULT NULL COMMENT '可预订结束',
  `badge`        VARCHAR(30)  DEFAULT NULL COMMENT '角标文案',
  `cover_image`  VARCHAR(255) DEFAULT NULL,
  `theme_color`  VARCHAR(20)  DEFAULT '#76958A' COMMENT '卡片占位色',
  `featured`     TINYINT(1)   NOT NULL DEFAULT 0 COMMENT '是否大图推荐位',
  `status`       ENUM('online','offline') NOT NULL DEFAULT 'online',
  `sort_order`   INT          NOT NULL DEFAULT 0,
  `created_at`   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_dest_slug` (`slug`),
  KEY `idx_dest_region` (`region`),
  KEY `idx_dest_category` (`category`),
  KEY `idx_dest_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='目的地';

-- -------------------------------------------------------------
-- 3. destination_images  目的地相册
-- -------------------------------------------------------------
DROP TABLE IF EXISTS `destination_images`;
CREATE TABLE `destination_images` (
  `id`             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `destination_id` INT UNSIGNED NOT NULL,
  `image`          VARCHAR(255) NOT NULL,
  `caption`        VARCHAR(120) DEFAULT NULL,
  `sort_order`     INT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `idx_dimg_dest` (`destination_id`),
  CONSTRAINT `fk_dimg_dest` FOREIGN KEY (`destination_id`) REFERENCES `destinations` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='目的地相册';

-- -------------------------------------------------------------
-- 4. tickets  门票
-- -------------------------------------------------------------
DROP TABLE IF EXISTS `tickets`;
CREATE TABLE `tickets` (
  `id`             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `destination_id` INT UNSIGNED NOT NULL,
  `name`           VARCHAR(80) NOT NULL,
  `ticket_type`    VARCHAR(40) DEFAULT '成人票',
  `price`          DECIMAL(10,2) NOT NULL DEFAULT 0,
  `original_price` DECIMAL(10,2) DEFAULT NULL,
  `stock`          INT NOT NULL DEFAULT 200,
  `description`    VARCHAR(255) DEFAULT NULL,
  `status`         ENUM('online','offline') NOT NULL DEFAULT 'online',
  PRIMARY KEY (`id`),
  KEY `idx_ticket_dest` (`destination_id`),
  CONSTRAINT `fk_ticket_dest` FOREIGN KEY (`destination_id`) REFERENCES `destinations` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='门票';

-- -------------------------------------------------------------
-- 5. experiences  当地体验
-- -------------------------------------------------------------
DROP TABLE IF EXISTS `experiences`;
CREATE TABLE `experiences` (
  `id`             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `destination_id` INT UNSIGNED NOT NULL,
  `title`          VARCHAR(100) NOT NULL,
  `duration`       VARCHAR(40) DEFAULT NULL,
  `price`          DECIMAL(10,2) NOT NULL DEFAULT 0,
  `image`          VARCHAR(255) DEFAULT NULL,
  `description`    VARCHAR(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_exp_dest` (`destination_id`),
  CONSTRAINT `fk_exp_dest` FOREIGN KEY (`destination_id`) REFERENCES `destinations` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='当地体验';

-- -------------------------------------------------------------
-- 6. packages  行程套餐（预订页第 1 步）
-- -------------------------------------------------------------
DROP TABLE IF EXISTS `packages`;
CREATE TABLE `packages` (
  `id`             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `destination_id` INT UNSIGNED NOT NULL,
  `title`          VARCHAR(120) NOT NULL,
  `days`           VARCHAR(30) DEFAULT NULL,
  `price`          DECIMAL(10,2) NOT NULL DEFAULT 0,
  `includes`       VARCHAR(255) DEFAULT NULL,
  `cover_image`    VARCHAR(255) DEFAULT NULL,
  `status`         ENUM('online','offline') NOT NULL DEFAULT 'online',
  PRIMARY KEY (`id`),
  KEY `idx_pkg_dest` (`destination_id`),
  CONSTRAINT `fk_pkg_dest` FOREIGN KEY (`destination_id`) REFERENCES `destinations` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='行程套餐';

-- -------------------------------------------------------------
-- 7. hotels / hotel_rooms  酒店与房型
-- -------------------------------------------------------------
DROP TABLE IF EXISTS `hotels`;
CREATE TABLE `hotels` (
  `id`          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name`        VARCHAR(100) NOT NULL,
  `city`        VARCHAR(40)  DEFAULT NULL,
  `level`       VARCHAR(20)  DEFAULT NULL COMMENT '如 精品民宿 / 五星',
  `rating`      DECIMAL(3,1) NOT NULL DEFAULT 4.8,
  `price`       DECIMAL(10,2) NOT NULL DEFAULT 0 COMMENT '起步价',
  `cover_image` VARCHAR(255) DEFAULT NULL,
  `tags`        VARCHAR(120) DEFAULT NULL,
  `description` VARCHAR(255) DEFAULT NULL,
  `status`      ENUM('online','offline') NOT NULL DEFAULT 'online',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='酒店';

DROP TABLE IF EXISTS `hotel_rooms`;
CREATE TABLE `hotel_rooms` (
  `id`        INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `hotel_id`  INT UNSIGNED NOT NULL,
  `name`      VARCHAR(80) NOT NULL,
  `price`     DECIMAL(10,2) NOT NULL DEFAULT 0,
  `capacity`  INT NOT NULL DEFAULT 2,
  `breakfast` TINYINT(1) NOT NULL DEFAULT 0,
  `stock`     INT NOT NULL DEFAULT 20,
  PRIMARY KEY (`id`),
  KEY `idx_room_hotel` (`hotel_id`),
  CONSTRAINT `fk_room_hotel` FOREIGN KEY (`hotel_id`) REFERENCES `hotels` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='房型';

-- -------------------------------------------------------------
-- 8. addons  附加服务（接送 / 保险 …）
-- -------------------------------------------------------------
DROP TABLE IF EXISTS `addons`;
CREATE TABLE `addons` (
  `id`          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name`        VARCHAR(80) NOT NULL,
  `price`       DECIMAL(10,2) NOT NULL DEFAULT 0,
  `unit`        VARCHAR(20) DEFAULT '人',
  `description` VARCHAR(255) DEFAULT NULL,
  `status`      ENUM('online','offline') NOT NULL DEFAULT 'online',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='附加服务';

-- -------------------------------------------------------------
-- 9. guides  攻略 / 游记（编辑内容，来自 author_id）
-- -------------------------------------------------------------
DROP TABLE IF EXISTS `guides`;
CREATE TABLE `guides` (
  `id`             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `author_id`      INT UNSIGNED DEFAULT NULL,
  `title`          VARCHAR(140) NOT NULL,
  `guide_type`     ENUM('guide','story') NOT NULL DEFAULT 'guide' COMMENT 'guide=攻略 story=游记',
  `destination_id` INT UNSIGNED DEFAULT NULL,
  `excerpt`        VARCHAR(255) DEFAULT NULL,
  `content`        MEDIUMTEXT,
  `cover_image`    VARCHAR(255) DEFAULT NULL,
  `days`           VARCHAR(30) DEFAULT NULL,
  `read_count`     INT NOT NULL DEFAULT 0,
  `like_count`     INT NOT NULL DEFAULT 0,
  `featured`       TINYINT(1) NOT NULL DEFAULT 0 COMMENT '首页/列表推荐位（与点赞数无关）',
  `status`         ENUM('published','hidden') NOT NULL DEFAULT 'published',
  `created_at`     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_guide_type` (`guide_type`),
  KEY `idx_guide_dest` (`destination_id`),
  CONSTRAINT `fk_guide_author` FOREIGN KEY (`author_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_guide_dest` FOREIGN KEY (`destination_id`) REFERENCES `destinations` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='攻略与游记';

-- -------------------------------------------------------------
-- 10. posts  用户发布的旅行记录
-- -------------------------------------------------------------
DROP TABLE IF EXISTS `posts`;
CREATE TABLE `posts` (
  `id`             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`        INT UNSIGNED NOT NULL,
  `title`          VARCHAR(140) NOT NULL,
  `content`        MEDIUMTEXT,
  `destination_id` INT UNSIGNED DEFAULT NULL,
  `tags`           VARCHAR(200) DEFAULT NULL,
  `cover_image`    VARCHAR(255) DEFAULT NULL,
  `images`         TEXT COMMENT 'JSON 数组，上传的图片路径',
  `status`         ENUM('draft','published','hidden') NOT NULL DEFAULT 'published',
  `visibility`     ENUM('public','followers','private') NOT NULL DEFAULT 'public' COMMENT '谁可以看到',
  `comments_enabled` TINYINT(1) NOT NULL DEFAULT 1 COMMENT '是否允许评论',
  `views`          INT NOT NULL DEFAULT 0,
  `likes`          INT NOT NULL DEFAULT 0 COMMENT '点赞数（post_likes 落库后同步）',
  `created_at`     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_post_user` (`user_id`),
  KEY `idx_post_status` (`status`),
  CONSTRAINT `fk_post_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_post_dest` FOREIGN KEY (`destination_id`) REFERENCES `destinations` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='旅行记录';

-- -------------------------------------------------------------
-- 11. comments  评论 / 评分（目的地、攻略、游记共表）
-- -------------------------------------------------------------
DROP TABLE IF EXISTS `comments`;
CREATE TABLE `comments` (
  `id`             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`        INT UNSIGNED NOT NULL,
  `target_type`    ENUM('destination','guide','post') NOT NULL,
  `target_id`      INT UNSIGNED NOT NULL,
  `rating`         TINYINT DEFAULT NULL COMMENT '1-5，仅目的地评分',
  `content`        VARCHAR(500) NOT NULL,
  `status`         ENUM('visible','hidden') NOT NULL DEFAULT 'visible',
  `created_at`     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_cmt_target` (`target_type`,`target_id`),
  KEY `idx_cmt_user` (`user_id`),
  CONSTRAINT `fk_cmt_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='评论与评分';

-- -------------------------------------------------------------
-- 12. favorites  收藏（目的地 / 攻略 / 游记）
-- -------------------------------------------------------------
DROP TABLE IF EXISTS `favorites`;
CREATE TABLE `favorites` (
  `id`          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`     INT UNSIGNED NOT NULL,
  `target_type` ENUM('destination','guide','post') NOT NULL,
  `target_id`   INT UNSIGNED NOT NULL,
  `created_at`  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_fav` (`user_id`,`target_type`,`target_id`),
  KEY `idx_fav_target` (`target_type`,`target_id`),
  CONSTRAINT `fk_fav_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='收藏';

-- -------------------------------------------------------------
-- 12b. guide_likes / follows  攻略点赞与关注（Beta 回归 A4/A5 相关）
-- -------------------------------------------------------------
DROP TABLE IF EXISTS `guide_likes`;
CREATE TABLE `guide_likes` (
  `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`    INT UNSIGNED NOT NULL,
  `guide_id`   INT UNSIGNED NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_guide_like` (`user_id`,`guide_id`),
  KEY `idx_guide_like_guide` (`guide_id`),
  CONSTRAINT `fk_glike_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_glike_guide` FOREIGN KEY (`guide_id`) REFERENCES `guides` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='攻略点赞';

DROP TABLE IF EXISTS `follows`;
CREATE TABLE `follows` (
  `id`          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `follower_id` INT UNSIGNED NOT NULL,
  `author_id`   INT UNSIGNED NOT NULL,
  `created_at`  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_follow` (`follower_id`,`author_id`),
  KEY `idx_follow_author` (`author_id`),
  CONSTRAINT `fk_follow_follower` FOREIGN KEY (`follower_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_follow_author` FOREIGN KEY (`author_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='关注作者';

DROP TABLE IF EXISTS `post_likes`;
CREATE TABLE `post_likes` (
  `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`    INT UNSIGNED NOT NULL,
  `post_id`    INT UNSIGNED NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_post_like` (`user_id`,`post_id`),
  KEY `idx_post_like_post` (`post_id`),
  CONSTRAINT `fk_plike_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_plike_post` FOREIGN KEY (`post_id`) REFERENCES `posts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='游记点赞';

-- -------------------------------------------------------------
-- 13. orders  订单（支付为模拟流程，不产生真实交易）
-- -------------------------------------------------------------
DROP TABLE IF EXISTS `orders`;
CREATE TABLE `orders` (
  `id`             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_no`       VARCHAR(32) NOT NULL,
  `user_id`        INT UNSIGNED NOT NULL,
  `order_type`     ENUM('package','hotel','ticket') NOT NULL,
  `destination_id` INT UNSIGNED DEFAULT NULL,
  `title`          VARCHAR(160) NOT NULL COMMENT '订单标题快照',
  `check_in`       DATE DEFAULT NULL,
  `check_out`      DATE DEFAULT NULL,
  `guests`         INT NOT NULL DEFAULT 1,
  `amount`         DECIMAL(10,2) NOT NULL DEFAULT 0,
  `status`         ENUM('pending','paid','cancelled','refunded') NOT NULL DEFAULT 'pending',
  `pay_method`     VARCHAR(30) DEFAULT NULL COMMENT 'mock-alipay / mock-wechat / mock-card',
  `contact_name`   VARCHAR(60) DEFAULT NULL,
  `contact_phone`  VARCHAR(20) DEFAULT NULL,
  `remark`         VARCHAR(255) DEFAULT NULL,
  `paid_at`        DATETIME DEFAULT NULL,
  `created_at`     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_order_no` (`order_no`),
  KEY `idx_order_user` (`user_id`),
  KEY `idx_order_status` (`status`),
  KEY `idx_order_created` (`created_at`),
  CONSTRAINT `fk_order_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_order_dest` FOREIGN KEY (`destination_id`) REFERENCES `destinations` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='订单（模拟支付）';

DROP TABLE IF EXISTS `order_items`;
CREATE TABLE `order_items` (
  `id`          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_id`    INT UNSIGNED NOT NULL,
  `item_type`   VARCHAR(20) NOT NULL COMMENT 'package / room / ticket / addon',
  `item_id`     INT UNSIGNED DEFAULT NULL COMMENT '对应 packages / hotel_rooms / tickets / addons 的主键，用于服务端核价与库存回滚',
  `item_name`   VARCHAR(120) NOT NULL,
  `unit_price`  DECIMAL(10,2) NOT NULL DEFAULT 0,
  `quantity`    INT NOT NULL DEFAULT 1,
  `subtotal`    DECIMAL(10,2) NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `idx_item_order` (`order_id`),
  CONSTRAINT `fk_item_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='订单明细';

-- -------------------------------------------------------------
-- 14. page_views  页面访问日志（数据看板用）
-- -------------------------------------------------------------
DROP TABLE IF EXISTS `page_views`;
CREATE TABLE `page_views` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `path`       VARCHAR(120) NOT NULL,
  `user_id`    INT UNSIGNED DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_pv_created` (`created_at`),
  KEY `idx_pv_path` (`path`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='访问日志';

-- -------------------------------------------------------------
-- 15. notices  公告
-- -------------------------------------------------------------
DROP TABLE IF EXISTS `notices`;
CREATE TABLE `notices` (
  `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `title`      VARCHAR(120) NOT NULL,
  `content`    VARCHAR(500) DEFAULT NULL,
  `level`      ENUM('info','warn') NOT NULL DEFAULT 'info',
  `status`     ENUM('online','offline') NOT NULL DEFAULT 'online',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='公告';

-- -------------------------------------------------------------
-- 16. routes  首页线路（Beta A1：首页 hero 与线路区块改为数据驱动）
--     days 表示几天行程，route_json 存逐日安排，
--     前端只负责渲染，不再写死任何线路文案。
-- -------------------------------------------------------------
DROP TABLE IF EXISTS `routes`;
CREATE TABLE `routes` (
  `id`             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `title`          VARCHAR(120) NOT NULL COMMENT '线路名，如「苍山洱海 3 日」',
  `summary`        VARCHAR(255) DEFAULT NULL,
  `destination_id` INT UNSIGNED DEFAULT NULL COMMENT '关联目的地，可为空（跨城市线路）',
  `days`           TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '行程天数',
  `route_json`     JSON DEFAULT NULL COMMENT '逐日安排 [{day,title,items:[…]}]',
  `cover_image`    VARCHAR(255) DEFAULT NULL,
  `sort_order`     SMALLINT NOT NULL DEFAULT 0 COMMENT '首页展示顺序，小的在前',
  `status`         ENUM('published','hidden') NOT NULL DEFAULT 'published',
  `created_at`     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_route_status` (`status`, `sort_order`),
  KEY `idx_route_dest` (`destination_id`),
  CONSTRAINT `fk_route_dest` FOREIGN KEY (`destination_id`) REFERENCES `destinations` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='首页线路';

SET FOREIGN_KEY_CHECKS = 1;
