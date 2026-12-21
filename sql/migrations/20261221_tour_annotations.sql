-- Apply once to an existing yashe_db database before deploying the 3D tour annotations release.
-- Always take a backup first:
--   mysqldump --defaults-extra-file=/etc/yashe/mysql-client.cnf yashe_db | gzip > /var/www/yashe/sql/backups/yashe_db_pre_annotations_$(date +%Y%m%d_%H%M%S).sql.gz

SET NAMES utf8mb4;
USE yashe_db;

-- ==========================================
-- 3D 方案客户空间批注（含视角、参考图与设计师审阅回复）
-- ==========================================
CREATE TABLE IF NOT EXISTS tour_annotations (
  id                 BIGINT AUTO_INCREMENT PRIMARY KEY,
  tour_id            BIGINT        NOT NULL COMMENT '所属 3D 方案',
  user_id            BIGINT        NOT NULL COMMENT '提交批注的会员',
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
