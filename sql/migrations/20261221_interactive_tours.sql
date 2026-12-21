-- Apply once to an existing yashe_db database before deploying the 3D interactive tour release.
-- Always take a backup first:
--   mysqldump --defaults-extra-file=/etc/yashe/mysql-client.cnf yashe_db | gzip > /var/www/yashe/sql/backups/yashe_db_pre_tours_$(date +%Y%m%d_%H%M%S).sql.gz

SET NAMES utf8mb4;
USE yashe_db;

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
  CONSTRAINT fk_tours_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_tours_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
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
  CONSTRAINT fk_tour_assets_tour FOREIGN KEY (tour_id) REFERENCES interactive_tours(id) ON DELETE CASCADE
) ENGINE=InnoDB COMMENT='3D 方案素材';
