-- Back up MySQL and private tours together. Run before starting the new API.
CREATE TABLE IF NOT EXISTS tour_revisions (
 tour_id BIGINT NOT NULL, rev INT NOT NULL, parent_rev INT,
 author_id BIGINT, summary VARCHAR(240) NOT NULL, published_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 snapshot LONGTEXT NOT NULL, PRIMARY KEY(tour_id,rev),
 FOREIGN KEY(tour_id) REFERENCES interactive_tours(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS tour_revision_assets (
 tour_id BIGINT NOT NULL, rev INT NOT NULL, asset_key VARCHAR(120) NOT NULL,
 stored_name VARCHAR(255) NOT NULL, PRIMARY KEY(tour_id,rev,asset_key),
 FOREIGN KEY(tour_id,rev) REFERENCES tour_revisions(tour_id,rev) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS tour_comment_origins (
 annotation_id BIGINT PRIMARY KEY, rev INT NOT NULL,
 FOREIGN KEY(annotation_id) REFERENCES tour_annotations(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS tour_pin_locations (
 annotation_id BIGINT NOT NULL, rev INT NOT NULL, coordinates VARCHAR(240),
 PRIMARY KEY(annotation_id,rev), FOREIGN KEY(annotation_id) REFERENCES tour_annotations(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS tour_review_events (
 annotation_id BIGINT NOT NULL, rev INT NOT NULL, reviewer BIGINT, status VARCHAR(20),
 reply VARCHAR(1000), reviewed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(annotation_id) REFERENCES tour_annotations(id) ON DELETE CASCADE
);
