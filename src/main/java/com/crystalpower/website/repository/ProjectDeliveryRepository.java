package com.crystalpower.website.repository;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class ProjectDeliveryRepository {
    public enum Action {
        SHARE, REVISE, FEEDBACK, APPROVE, REQUEST_CHANGE, OFFER_CHANGE,
        ACCEPT_CHANGE, DECLINE_CHANGE, WITHDRAW_CHANGE, ADD_STEP, COMPLETE_STEP,
        REOPEN_STEP, RECEIVE_STEP, ASK_AFTERCARE, ACK_AFTERCARE
    }

    public record Change(Action action, Integer target, String title, String body, String previewUrl,
                         Integer pricePence, Integer calendarDays) {}
    public record Entry(int revision, UUID key, String actor, Change change, OffsetDateTime createdAt) {}
    public record IndexEntry(int revision, Action action, Integer target, String title) {}

    private final JdbcTemplate db;
    public ProjectDeliveryRepository(JdbcTemplate db) { this.db = db; }

    // The overview needs only state transitions. Leave feedback, terms and preview URLs in the full record.
    public List<IndexEntry> decisionIndex(UUID request, UUID client) {
        return db.query("""
                SELECT revision, action, target, title FROM project_delivery_entry
                WHERE request_id=? AND client_id=? AND action <> 'FEEDBACK' ORDER BY revision
                """, (row, index) -> new IndexEntry(row.getInt("revision"), Action.valueOf(row.getString("action")),
                row.getObject("target", Integer.class), row.getString("title")), request, client);
    }

    public List<Entry> history(UUID request, UUID client) {
        return db.query("""
                SELECT revision,submission_key,actor_scope,action,target,title,body,preview_url,
                       price_pence,calendar_days,created_at
                FROM project_delivery_entry WHERE request_id=? AND client_id=? ORDER BY revision
                """, (row, index) -> new Entry(row.getInt("revision"), row.getObject("submission_key", UUID.class),
                row.getString("actor_scope"), new Change(Action.valueOf(row.getString("action")),
                row.getObject("target", Integer.class), row.getString("title"), row.getString("body"),
                row.getString("preview_url"), row.getObject("price_pence", Integer.class),
                row.getObject("calendar_days", Integer.class)), row.getObject("created_at", OffsetDateTime.class)),
                request, client);
    }

    public void append(UUID request, UUID client, int revision, UUID key, String actor, Change change) {
        db.update("""
                INSERT INTO project_delivery_entry(request_id,client_id,revision,submission_key,actor_scope,
                       action,target,title,body,preview_url,price_pence,calendar_days)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
                """, request, client, revision, key, actor, change.action().name(), change.target(), change.title(),
                change.body(), change.previewUrl(), change.pricePence(), change.calendarDays());
    }
}
