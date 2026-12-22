package com.yashe.service;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Run with writes paused after the additive schema migration and a tested backup. */
@Component
@ConditionalOnProperty(name="app.archive-existing-tours",havingValue="true")
public class TourArchiveMigration implements ApplicationRunner {
    private final InteractiveTourService tours;
    private final TourShareService shares;
    private final JdbcTemplate db;

    public TourArchiveMigration(InteractiveTourService tours,TourShareService shares,JdbcTemplate db) {
        this.tours=tours;
        this.shares=shares;
        this.db=db;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        for (Long id:db.queryForList("SELECT id FROM interactive_tours WHERE status=1 ORDER BY id",Long.class))
            tours.baseline(id,null);
        for (Long id:db.queryForList("SELECT tour_id FROM tour_share_links ORDER BY tour_id",Long.class))
            shares.archiveShared(id,null);
        db.update("""
            INSERT INTO tour_comment_origins(annotation_id,rev)
            SELECT a.id,1 FROM tour_annotations a LEFT JOIN tour_comment_origins o ON o.annotation_id=a.id
            WHERE o.annotation_id IS NULL
            """);
        db.update("""
            INSERT INTO tour_review_events(annotation_id,rev,reviewer,status,reply,reviewed_at)
            SELECT a.id,1,a.reviewed_by,a.status,a.admin_reply,COALESCE(a.reviewed_at,a.updated_at,CURRENT_TIMESTAMP)
            FROM tour_annotations a LEFT JOIN tour_review_events e ON e.annotation_id=a.id
            WHERE e.annotation_id IS NULL AND (a.reviewed_at IS NOT NULL OR a.admin_reply IS NOT NULL)
            """);
    }
}
