-- ==========================================
-- 雅舍 Atelier des Miyabi 数据库初始化
-- ==========================================

SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS yashe_db
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_unicode_ci;

USE yashe_db;

-- ==========================================
-- 用户表
-- ==========================================
CREATE TABLE IF NOT EXISTS users (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(50)  NOT NULL COMMENT '姓名',
  email       VARCHAR(100) NOT NULL COMMENT '邮箱（登录账号）',
  phone       VARCHAR(20)  DEFAULT NULL COMMENT '手机号',
  password    VARCHAR(255) NOT NULL COMMENT '密码（BCrypt加密）',
  promo_code  VARCHAR(50)  DEFAULT NULL COMMENT '优惠码',
  role        VARCHAR(20)  DEFAULT 'member' COMMENT '角色：member / admin',
  status      TINYINT      DEFAULT 1 COMMENT '状态：1=正常 0=禁用',
  token_version INT        NOT NULL DEFAULT 0 COMMENT '令牌版本，递增后使旧令牌失效',
  created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_email (email)
) ENGINE=InnoDB COMMENT='用户表';

-- ==========================================
-- 优惠码表
-- ==========================================
CREATE TABLE IF NOT EXISTS promo_codes (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  code        VARCHAR(50)  NOT NULL COMMENT '优惠码',
  label       VARCHAR(60)  DEFAULT NULL COMMENT '展示标签（如：新会员专享、设计抵扣券）',
  discount    DECIMAL(5,2) DEFAULT NULL COMMENT '折扣比例（如0.9=9折）',
  amount      DECIMAL(10,2) DEFAULT NULL COMMENT '抵扣金额（如2000.00=抵扣2000元）',
  max_uses    INT          DEFAULT 100 COMMENT '最大使用次数',
  used_count  INT          DEFAULT 0 COMMENT '已使用次数',
  valid_from  DATE         DEFAULT NULL COMMENT '生效日期',
  valid_until DATE         DEFAULT NULL COMMENT '失效日期',
  is_public   TINYINT      NOT NULL DEFAULT 1 COMMENT '1=会员中心公开展示 0=仅后台核销可见',
  status      TINYINT      DEFAULT 1 COMMENT '1=有效 0=无效',
  created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_code (code)
) ENGINE=InnoDB COMMENT='优惠码表';


-- ==========================================
-- 用户优惠码关联表
-- ==========================================
CREATE TABLE IF NOT EXISTS user_promos (
  id               BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id          BIGINT       NOT NULL,
  promo_id         BIGINT       NOT NULL,
  status           VARCHAR(20)  NOT NULL DEFAULT 'USED' COMMENT '状态：USED=已核销 REVOKED=已撤销',
  active_lock      TINYINT      DEFAULT 1 COMMENT '1=生效中(参与唯一约束) NULL=已撤销(释放唯一约束)',
  phone_normalized VARCHAR(20)  DEFAULT NULL COMMENT '核销时会员归一化手机号(防同手机号多账号重复核销)',
  redeemed_by      BIGINT       DEFAULT NULL COMMENT '核销管理员ID',
  note             VARCHAR(255) DEFAULT NULL COMMENT '核销备注（如项目名称）',
  used_at          DATETIME     DEFAULT CURRENT_TIMESTAMP,
  revoked_at       DATETIME     DEFAULT NULL COMMENT '撤销时间',
  revoked_by       BIGINT       DEFAULT NULL COMMENT '撤销管理员ID',
  revoke_reason    VARCHAR(255) DEFAULT NULL COMMENT '撤销原因',
  UNIQUE KEY uk_user_promo_active (user_id, promo_id, active_lock),
  UNIQUE KEY uk_phone_promo_active (phone_normalized, promo_id, active_lock),
  KEY idx_user_promos_promo_status (promo_id, status),
  KEY idx_user_promos_used_at (used_at),
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (promo_id) REFERENCES promo_codes(id),
  FOREIGN KEY (redeemed_by) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (revoked_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB COMMENT='用户优惠码使用记录';


-- ==========================================
-- 联络表单
-- ==========================================
CREATE TABLE IF NOT EXISTS contact_messages (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(50)  NOT NULL COMMENT '姓名',
  email       VARCHAR(100) NOT NULL COMMENT '邮箱',
  phone       VARCHAR(20)  DEFAULT NULL COMMENT '电话',
  subject     VARCHAR(100) DEFAULT NULL COMMENT '主题',
  budget      VARCHAR(20)  DEFAULT NULL COMMENT '预算范围',
  message     TEXT         NOT NULL COMMENT '留言内容',
  is_read     TINYINT      DEFAULT 0 COMMENT '0=未读 1=已读',
  created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB COMMENT='联络表单留言';

-- ==========================================
-- 示例数据
-- ==========================================
INSERT IGNORE INTO promo_codes (code, label, discount, amount, max_uses, is_public) VALUES
('YASHE2024', '新会员专享', 0.90, NULL, 200, 1),
('WELCOME2000', '设计抵扣券', NULL, 2000.00, 500, 1),
('VIP888', 'VIP 专享', 0.85, NULL, 100, 0);

-- ==========================================
-- 站内通知
-- ==========================================
CREATE TABLE IF NOT EXISTS notifications (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  title       VARCHAR(120) NOT NULL COMMENT '通知标题',
  content     TEXT         NOT NULL COMMENT '通知内容',
  type        VARCHAR(30)  DEFAULT '公告' COMMENT '公告 / 优惠 / 设计提醒 / 活动',
  status      TINYINT      DEFAULT 1 COMMENT '1=发布 0=隐藏',
  created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_notifications_status_created (status, created_at)
) ENGINE=InnoDB COMMENT='站内通知';

INSERT INTO notifications (title, content, type, status)
SELECT '欢迎加入雅舍会员中心', '会员可在个人中心查看专属权益、提交项目评价，并接收最新设计服务通知。', '公告', 1
WHERE NOT EXISTS (SELECT 1 FROM notifications WHERE title = '欢迎加入雅舍会员中心');

-- ==========================================
-- 客户评价
-- ==========================================
CREATE TABLE IF NOT EXISTS reviews (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id     BIGINT       NOT NULL,
  project     VARCHAR(100) NOT NULL COMMENT '项目名称',
  rating      INT          NOT NULL DEFAULT 5 COMMENT '评分（1-5）',
  content     TEXT         NOT NULL COMMENT '评价内容',
  created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB COMMENT='客户评价';

-- ==========================================
-- 社交媒体图库条目
-- ==========================================
CREATE TABLE IF NOT EXISTS social_media_items (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  platform    VARCHAR(30)  NOT NULL COMMENT 'douyin / xiaohongshu / wechat-channel',
  image       VARCHAR(500) NOT NULL COMMENT '图片路径：/api/uploads/<platform>/<file> 或 /api/uploads/<uuid> 或完整URL',
  caption     VARCHAR(255) NOT NULL COMMENT '说明文字',
  url         VARCHAR(500) DEFAULT NULL COMMENT '原文链接',
  sort_order  INT          DEFAULT 0 COMMENT '排序（升序）',
  status      TINYINT      DEFAULT 1 COMMENT '1=显示 0=隐藏',
  created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_platform_status_sort (platform, status, sort_order)
) ENGINE=InnoDB COMMENT='社交媒体图库条目';

-- ==========================================
-- 会员 3D 互动方案
-- ==========================================
CREATE TABLE IF NOT EXISTS interactive_tours (
  id               BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id          BIGINT       NOT NULL COMMENT '所属会员',
  title            VARCHAR(120) NOT NULL COMMENT '方案标题',
  subtitle         VARCHAR(255) DEFAULT NULL COMMENT '副标题',
  badge            VARCHAR(30)  DEFAULT NULL COMMENT '徽标文字，如 U13',
  cover_asset_key  VARCHAR(120) DEFAULT NULL COMMENT '会员中心卡片封面素材',
  scene_type       VARCHAR(20)  NOT NULL DEFAULT 'glb' COMMENT 'glb（后续：procedural / hybrid）',
  model_asset_key  VARCHAR(120) DEFAULT NULL COMMENT '3D 模型素材',
  scene_config     LONGTEXT     NOT NULL COMMENT 'TourSceneConfig JSON（不超过 2MB）',
  status           TINYINT      NOT NULL DEFAULT 0 COMMENT '0=草稿（仅管理员可见） 1=已发布（会员可见）',
  created_by       BIGINT       DEFAULT NULL COMMENT '创建管理员ID',
  created_at       DATETIME     DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_tours_user_status (user_id, status, updated_at),
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB COMMENT='会员 3D 互动方案';

-- ==========================================
-- 3D 方案素材（文件存放于私有目录，仅通过鉴权接口访问）
-- ==========================================
CREATE TABLE IF NOT EXISTS tour_assets (
  id             BIGINT AUTO_INCREMENT PRIMARY KEY,
  tour_id        BIGINT       NOT NULL,
  asset_key      VARCHAR(120) NOT NULL COMMENT '配置中引用的逻辑名，如 living.jpg / model.glb',
  original_name  VARCHAR(255) NOT NULL COMMENT '原始文件名',
  stored_name    VARCHAR(255) NOT NULL COMMENT '磁盘文件名（UUID）',
  asset_type     VARCHAR(20)  NOT NULL COMMENT 'image / model',
  content_type   VARCHAR(100) NOT NULL,
  file_size      BIGINT       NOT NULL,
  created_at     DATETIME     DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_tour_asset_key (tour_id, asset_key),
  FOREIGN KEY (tour_id) REFERENCES interactive_tours(id) ON DELETE CASCADE
) ENGINE=InnoDB COMMENT='3D 方案素材';

CREATE TABLE IF NOT EXISTS tour_annotations (
  id                 BIGINT AUTO_INCREMENT PRIMARY KEY,
  tour_id            BIGINT        NOT NULL COMMENT '所属 3D 方案',
  user_id            BIGINT        DEFAULT NULL COMMENT '提交批注的会员（访客为 NULL）',
  category           VARCHAR(20)   NOT NULL DEFAULT 'other' COMMENT 'material / size / layout / lighting / other',
  content            VARCHAR(1000) NOT NULL COMMENT '客户批注内容',
  pos_x              DOUBLE        NOT NULL COMMENT '3D 标注点 X（米）',
  pos_y              DOUBLE        NOT NULL COMMENT '3D 标注点 Y（米）',
  pos_z              DOUBLE        NOT NULL COMMENT '3D 标注点 Z（米）',
  camera_pos_json    VARCHAR(120)  NOT NULL COMMENT '拍摄视角位置 [x,y,z]',
  camera_target_json VARCHAR(120)  NOT NULL COMMENT '拍摄视角朝向 [x,y,z]',
  room_key           VARCHAR(60)   DEFAULT NULL COMMENT '所在房间 key',
  pov_id             VARCHAR(80)   DEFAULT NULL COMMENT '最近视角 ID',
  is_bird            TINYINT       NOT NULL DEFAULT 0 COMMENT '是否鸟瞰视角',
  lighting           VARCHAR(20)   DEFAULT 'day' COMMENT 'day / dusk / night',
  photo_stored_name  VARCHAR(255)  DEFAULT NULL COMMENT '私有目录参考图文件名',
  photo_content_type VARCHAR(100)  DEFAULT NULL,
  guest_edit_token   VARCHAR(64)   DEFAULT NULL COMMENT '访客批注编辑凭证（仅创建时返回给原浏览器）',
  status             VARCHAR(20)   NOT NULL DEFAULT 'open' COMMENT 'open=待处理 / in_progress=处理中 / resolved=已解决',
  admin_reply        VARCHAR(1000) DEFAULT NULL COMMENT '设计师/管理员回复',
  reviewed_by        BIGINT        DEFAULT NULL COMMENT '审阅管理员 ID',
  reviewed_at        DATETIME      DEFAULT NULL,
  created_at         DATETIME      DEFAULT CURRENT_TIMESTAMP,
  updated_at         DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_ann_tour_status (tour_id, status, created_at),
  KEY idx_ann_status_created (status, created_at),
  CONSTRAINT fk_ann_tour FOREIGN KEY (tour_id) REFERENCES interactive_tours(id) ON DELETE CASCADE,
  CONSTRAINT fk_ann_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_ann_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB COMMENT='3D 方案客户空间批注';

CREATE TABLE IF NOT EXISTS tour_share_links (
  id             BIGINT AUTO_INCREMENT PRIMARY KEY,
  tour_id        BIGINT      NOT NULL UNIQUE COMMENT '关联的 3D 方案',
  share_token    VARCHAR(64) NOT NULL UNIQUE COMMENT '高熵随机分享令牌',
  allow_comments TINYINT     NOT NULL DEFAULT 1 COMMENT '1=允许访客提交批注 0=仅浏览',
  expires_at     DATETIME    DEFAULT NULL COMMENT '过期时间（NULL=永久有效）',
  created_by     BIGINT      DEFAULT NULL COMMENT '创建管理员 ID',
  created_at     DATETIME    DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_share_tour FOREIGN KEY (tour_id) REFERENCES interactive_tours(id) ON DELETE CASCADE,
  CONSTRAINT fk_share_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB COMMENT='3D 方案免登录分享链接';
