-- 山海行 Ver4.0 · 2026-12-13 兼容迁移（给“已有数据”的老库）
-- 新库请直接用 database/schema.sql + database/seed.sql，不需要执行本文件。
-- 本文件只做加法，不 DROP 表、不清空数据。执行前请先备份：
--   mysqldump -u root -p shanhai_travel > backup_before_20261213.sql
-- 注意：MySQL 8.0 不支持 ADD COLUMN IF NOT EXISTS，重复执行会报 1060/1061，
--       属正常现象，说明该字段/表已存在，可忽略后继续下一条。

USE shanhai_travel;

-- 1) 攻略推荐位：与 like_count 解耦（U58）
ALTER TABLE `guides`
  ADD COLUMN `featured` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '首页/列表推荐位（与点赞数无关）' AFTER `like_count`;

-- 2) 订单明细记录商品主键，用于服务端核价、库存扣减与取消回滚（X1/U33/U50）
ALTER TABLE `order_items`
  ADD COLUMN `item_id` INT UNSIGNED DEFAULT NULL COMMENT '对应 packages / hotel_rooms / tickets / addons 的主键' AFTER `item_type`;

-- 3) 订单记录目的地，便于后台统计与非大理下单核对（U35）
ALTER TABLE `orders`
  ADD COLUMN `destination_id` INT UNSIGNED DEFAULT NULL AFTER `order_type`,
  ADD KEY `idx_order_dest` (`destination_id`);

-- 4) 用户通知偏好（U48）
ALTER TABLE `users`
  ADD COLUMN `settings` JSON DEFAULT NULL COMMENT '通知偏好等个人设置' AFTER `avatar`;

-- 5) 游记可见范围与评论开关（U37）
ALTER TABLE `posts`
  ADD COLUMN `visibility` ENUM('public','followers','private') NOT NULL DEFAULT 'public' COMMENT '谁可以看到' AFTER `status`,
  ADD COLUMN `comments_enabled` TINYINT(1) NOT NULL DEFAULT 1 COMMENT '是否允许评论' AFTER `visibility`;

-- 6) 点赞 / 关注落库（U09/U10/U52）
CREATE TABLE IF NOT EXISTS `guide_likes` (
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

CREATE TABLE IF NOT EXISTS `follows` (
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

CREATE TABLE IF NOT EXISTS `post_likes` (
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

-- 7) 补齐阿勒泰 / 甘南的酒店与房型，避免“该城市暂无房型数据”（U24）
INSERT INTO `hotels` (`id`,`name`,`city`,`type`,`rating`,`price_from`,`cover_image`,`tags`,`description`) VALUES
(8,'禾木河畔木屋','阿勒泰','精品民宿',4.8,598.00,'assets/img/generated_images_2026-10-29_d7327673191f46d08f7bfbb85ffe4fa1.jpg','河景,含早,观星','禾木村口的原木小屋，清晨能看见河谷起雾'),
(9,'扎尕那石城客栈','甘南','特色客栈',4.7,428.00,'assets/img/generated_images_2026-10-29_335d1b2d158d49e08be5a4044ba4f521.jpg','山景,含早,可停车','推窗就是石城与草场，晚上有篝火')
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`);

INSERT INTO `hotel_rooms` (`id`,`hotel_id`,`name`,`price`,`capacity`,`breakfast`,`stock`) VALUES
(15,8,'河景木屋大床房',598.00,2,1,8),
(16,8,'家庭木屋套房',898.00,4,1,4),
(17,9,'石城景观房',428.00,2,1,9),
(18,9,'草场双床房',388.00,2,0,10)
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`);

-- 8) 把历史“推荐位”语义从 like_count 迁到 featured（按旧版本约定：曾经被设为推荐的攻略点赞数被 +1）
-- 如旧库无法判断哪些是推荐位，可跳过本句，人工在后台重新勾选。
-- UPDATE guides SET featured = 1 WHERE id IN (1, 3);

-- 9) 订单历史行的 item_id 无法自动回填（旧数据只存了名称），
--    这些老订单的取消不会恢复库存，属预期限制；新订单不受影响。
