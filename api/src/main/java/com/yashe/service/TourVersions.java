package com.yashe.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.yashe.dto.TourDetailView;
import com.yashe.dto.TourDetailView.Version;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;

/** The admin editor owns the working copy. Clients read only committed snapshots. */
public class TourVersions {
    final JdbcTemplate db;
    final ObjectMapper json;

    public TourVersions(JdbcTemplate db, ObjectMapper json) {
        this.db = db;
        this.json = json;
    }

    void lock(Long id) {
        if (db.queryForList("SELECT id FROM interactive_tours WHERE id=? FOR UPDATE", Long.class,id).isEmpty())
            throw TourException.notFound();
    }

    int latest(Long id) {
        return db.queryForObject("SELECT COALESCE(MAX(rev),0) FROM tour_revisions WHERE tour_id=?",Integer.class,id);
    }

    List<Version> history(Long id) {
        return db.query("SELECT rev,summary,published_at FROM tour_revisions WHERE tour_id=? ORDER BY rev DESC",
            (r,i) -> new Version(r.getInt(1),r.getString(2),r.getTimestamp(3).toLocalDateTime()),id);
    }

    String encode(Object data) {
        try { return json.writeValueAsString(data); }
        catch (Exception e) { throw new IllegalStateException(e); }
    }

    <T> T decode(String data,Class<T> type) {
        try { return json.readValue(data,type); }
        catch (Exception e) { throw new IllegalStateException(e); }
    }

    String key(Long id, Object config) {
        var files = db.queryForList("SELECT stored_name FROM tour_assets WHERE tour_id=? ORDER BY asset_key",String.class,id);
        var pins = db.queryForList("SELECT a.id,a.updated_at,p.coordinates FROM tour_annotations a LEFT JOIN tour_pin_locations p ON p.annotation_id=a.id AND p.rev=? WHERE a.tour_id=? ORDER BY a.id",latest(id)+1,id);
        return UUID.nameUUIDFromBytes(encode(List.of(config,files,pins,latest(id))).getBytes(java.nio.charset.StandardCharsets.UTF_8)).toString();
    }

    TourDetailView read(Long id,int rev) {
        var rows = db.queryForList("SELECT snapshot FROM tour_revisions WHERE tour_id=? AND rev=?",String.class,id,rev);
        if (rows.isEmpty()) throw TourException.notFound();
        var t = decode(rows.get(0),TourDetailView.class);
        return new TourDetailView(id,t.userId(),t.userName(),t.userEmail(),t.title(),t.subtitle(),t.badge(),
            t.coverAssetKey(),t.sceneType(),t.modelAssetKey(),t.status(),t.sceneConfig(),t.assets(),t.createdAt(),
            t.updatedAt(),rev,history(id),null);
    }

    void snapshot(TourDetailView t,Long admin,String summary) {
        Long id=t.id();
        int base=latest(id);
        if (base>0) {
            var previous=read(id,base);
            if (Objects.equals(t.sceneConfig(),previous.sceneConfig()) &&
                Objects.equals(t.sceneType(),previous.sceneType()) &&
                Objects.equals(t.modelAssetKey(),previous.modelAssetKey()) &&
                Objects.equals(t.assets(),previous.assets()) &&
                db.queryForObject("""
                    SELECT COUNT(*) FROM tour_assets a JOIN tour_revision_assets r
                    ON r.tour_id=a.tour_id AND r.asset_key=a.asset_key AND r.stored_name=a.stored_name
                    WHERE a.tour_id=? AND r.rev=?
                    """,Integer.class,id,base)==t.assets().size()) carryPins(id,base);
        }
        var frozen = new TourDetailView(id,t.userId(),t.userName(),t.userEmail(),t.title(),t.subtitle(),t.badge(),
            t.coverAssetKey(),t.sceneType(),t.modelAssetKey(),t.status(),t.sceneConfig(),t.assets(),t.createdAt(),
            t.updatedAt(),base+1,List.of(),null);
        db.update("INSERT INTO tour_revisions(tour_id,rev,parent_rev,author_id,summary,snapshot) VALUES(?,?,?,?,?,?)",
            id,base+1,base==0?null:base,admin,summary,encode(frozen));
        db.update("INSERT INTO tour_revision_assets(tour_id,rev,asset_key,stored_name) SELECT tour_id,?,asset_key,stored_name FROM tour_assets WHERE tour_id=?",base+1,id);
    }

    // Carry forward only when the complete scene and asset records are identical.
    // Explicit draft decisions (including a hidden pin) take precedence.
    private void carryPins(Long id,int base) {
        db.update("""
            INSERT INTO tour_pin_locations(annotation_id,rev,coordinates)
            SELECT a.id,?,CASE WHEN COALESCE(o.rev,1)=?
                THEN CONCAT('[',a.pos_x,',',a.pos_y,',',a.pos_z,']') ELSE p.coordinates END
            FROM tour_annotations a
            LEFT JOIN tour_comment_origins o ON o.annotation_id=a.id
            LEFT JOIN tour_pin_locations p ON p.annotation_id=a.id AND p.rev=?
            LEFT JOIN tour_pin_locations d ON d.annotation_id=a.id AND d.rev=?
            WHERE a.tour_id=? AND d.annotation_id IS NULL AND (COALESCE(o.rev,1)=? OR p.annotation_id IS NOT NULL)
            """,base+1,base,base,base+1,id,base);
    }

    String stored(Long id,int rev,String key) {
        var rows=db.queryForList("SELECT stored_name FROM tour_revision_assets WHERE tour_id=? AND rev=? AND asset_key=?",String.class,id,rev,key);
        if (rows.isEmpty()) throw TourException.notFound();
        return rows.get(0);
    }

    boolean retained(Long id,String file) {
        return db.queryForObject("SELECT COUNT(*) FROM tour_revision_assets WHERE tour_id=? AND stored_name=?",Integer.class,id,file)>0;
    }

    int origin(Long ann) {
        return db.queryForObject("SELECT COALESCE(MAX(rev),1) FROM tour_comment_origins WHERE annotation_id=?",Integer.class,ann);
    }

    Map<Integer,double[]> placements(Long id,Long ann,boolean draft) {
        Map<Integer,double[]> out=new TreeMap<>();
        db.query("SELECT rev,coordinates FROM tour_pin_locations WHERE annotation_id=? AND rev<=?",
            (org.springframework.jdbc.core.RowCallbackHandler) r -> out.put(r.getInt(1),decode(r.getString(2),double[].class)),
            ann,latest(id)+(draft?1:0));
        return out;
    }

    List<Map<String,Object>> reviews(Long ann) {
        return db.query("SELECT rev,status,reply,reviewed_at FROM tour_review_events WHERE annotation_id=? ORDER BY reviewed_at",
            (r,i)->Map.of("revision",r.getInt(1),"status",r.getString(2),"reply",Objects.toString(r.getString(3),""),
                "date",r.getTimestamp(4).toLocalDateTime()),ann);
    }

    void checkWrite(Long id,Long ann,int revision) {
        lock(id);
        int current=Math.max(1,latest(id));
        if (revision!=current || (ann!=null && origin(ann)!=current))
            throw new TourException(409,"此版本只读。请切换至最新版本 V"+current+" 后重新确认批注位置。");
    }
}
