-- 访客批注编辑凭证：允许匿名访客在原浏览器修改或删除自己提交的待处理批注
-- 执行前请先备份：mysqldump yashe_db > backup_before_guest_edit_token.sql

SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'tour_annotations'
    AND COLUMN_NAME = 'guest_edit_token'
);
SET @sql := IF(
  @col_exists = 0,
  'ALTER TABLE tour_annotations ADD COLUMN guest_edit_token VARCHAR(64) NULL COMMENT ''访客批注编辑凭证（仅创建时返回给原浏览器）'' AFTER photo_content_type',
  'SELECT ''guest_edit_token already exists'' AS info'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
