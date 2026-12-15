-- Apply once to an existing yashe_db database before deploying the promo code management release.
-- Always take a backup first:
--   mysqldump --defaults-extra-file=/etc/yashe/mysql-client.cnf yashe_db | gzip > /var/www/yashe/sql/backups/yashe_db_pre_promo_$(date +%Y%m%d_%H%M%S).sql.gz

SET NAMES utf8mb4;
USE yashe_db;

-- ==========================================
-- 1. 扩展 promo_codes 表：展示标签、公开可见性、更新时间
-- ==========================================
ALTER TABLE promo_codes
  MODIFY COLUMN discount DECIMAL(5,2) DEFAULT NULL COMMENT '折扣比例（如0.9=9折）',
  ADD COLUMN label VARCHAR(60) DEFAULT NULL COMMENT '展示标签（如：新会员专享、设计抵扣券）' AFTER code,
  ADD COLUMN is_public TINYINT NOT NULL DEFAULT 1 COMMENT '1=会员中心公开展示 0=仅后台核销可见' AFTER valid_until,
  ADD COLUMN updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at;

UPDATE promo_codes
SET label = COALESCE(label, '新会员专享'), is_public = 1
WHERE code = 'YASHE2024';

UPDATE promo_codes
SET label = COALESCE(label, '设计抵扣券'), is_public = 1
WHERE code = 'WELCOME2000';

UPDATE promo_codes
SET label = COALESCE(label, 'VIP 专享'), is_public = 0
WHERE code = 'VIP888';

-- ==========================================
-- 2. 扩展 user_promos 表：核销状态、防重唯一锁、同手机号去重与审计字段
-- ==========================================
ALTER TABLE user_promos
  ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'USED' COMMENT '状态：USED=已核销 REVOKED=已撤销' AFTER promo_id,
  ADD COLUMN active_lock TINYINT DEFAULT 1 COMMENT '1=生效中(参与唯一约束) NULL=已撤销(释放唯一约束)' AFTER status,
  ADD COLUMN phone_normalized VARCHAR(20) DEFAULT NULL COMMENT '核销时会员归一化手机号(防同手机号多账号重复核销)' AFTER active_lock,
  ADD COLUMN redeemed_by BIGINT DEFAULT NULL COMMENT '核销管理员ID' AFTER phone_normalized,
  ADD COLUMN note VARCHAR(255) DEFAULT NULL COMMENT '核销备注（如项目名称）' AFTER redeemed_by,
  ADD COLUMN revoked_at DATETIME DEFAULT NULL COMMENT '撤销时间' AFTER used_at,
  ADD COLUMN revoked_by BIGINT DEFAULT NULL COMMENT '撤销管理员ID' AFTER revoked_at,
  ADD COLUMN revoke_reason VARCHAR(255) DEFAULT NULL COMMENT '撤销原因' AFTER revoked_by,
  ADD UNIQUE KEY uk_user_promo_active (user_id, promo_id, active_lock),
  ADD UNIQUE KEY uk_phone_promo_active (phone_normalized, promo_id, active_lock),
  ADD KEY idx_user_promos_promo_status (promo_id, status),
  ADD KEY idx_user_promos_used_at (used_at),
  ADD CONSTRAINT fk_user_promos_redeemed_by FOREIGN KEY (redeemed_by) REFERENCES users(id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_user_promos_revoked_by FOREIGN KEY (revoked_by) REFERENCES users(id) ON DELETE SET NULL;
