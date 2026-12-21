-- Apply once to an existing yashe_db database before deploying the 3D tour share links release.
-- Always take a backup first:
--   mysqldump yashe_db | gzip > /var/www/yashe/sql/backups/yashe_db_pre_share_links_$(date +%Y%m%d_%H%M%S).sql.gz

SET NAMES utf8mb4;
USE yashe_db;

-- ==========================================
-- 3D 方案免登录分享链接
-- ==========================================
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

-- 允许访客（未登录）提交批注，user_id 为 NULL 时显示为「访客」
ALTER TABLE tour_annotations MODIFY COLUMN user_id BIGINT NULL COMMENT '提交批注的会员（访客为 NULL）';
