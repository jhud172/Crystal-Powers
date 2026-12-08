package com.crystalpower.website.repository;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class EnquiryTraceRepository {
    public record Signup(String email, String name, UUID workspace, OffsetDateTime expires) {}
    public record Product(UUID bill, String title, String category, String status, boolean ending, Long periodEnd) {}
    public record Site(UUID id, UUID account, String fixture, String challenge, OffsetDateTime verifiedAt,
                       String status, OffsetDateTime nextCheck) {}
    public record Incident(UUID id, OffsetDateTime openedAt, OffsetDateTime recoveredAt, OffsetDateTime seenAt) {}
    private final JdbcTemplate db;

    public EnquiryTraceRepository(JdbcTemplate db) { this.db = db; }

    public Optional<UUID> workspaceOwner(UUID workspace) {
        return db.query("SELECT owner_id FROM team_workspace WHERE id=?",
                (r,n) -> r.getObject(1, UUID.class), workspace).stream().findFirst();
    }

    public void expireSignups(OffsetDateTime now) {
        db.update("DELETE FROM enquirytrace_signup WHERE expires_at<=?", now);
    }

    public void createSignup(String hash, String email, String name, UUID workspace, OffsetDateTime expires) {
        db.update("INSERT INTO enquirytrace_signup VALUES (?,?,?,?,?)", hash, email, name, workspace, expires);
    }

    public Optional<Signup> signup(String hash) {
        return db.query("SELECT * FROM enquirytrace_signup WHERE token_hash=? FOR UPDATE", (r,n) ->
                new Signup(r.getString("email"), r.getString("display_name"),
                        r.getObject("workspace_id", UUID.class), r.getObject("expires_at", OffsetDateTime.class)),
                hash).stream().findFirst();
    }

    public void consume(String hash) { db.update("DELETE FROM enquirytrace_signup WHERE token_hash=?", hash); }

    public Optional<UUID> order(UUID account) {
        return db.query("SELECT bill_id FROM enquirytrace_order WHERE account_id=? ORDER BY ordered_at DESC,bill_id DESC LIMIT 1",
                (r,n) -> r.getObject(1, UUID.class), account).stream().findFirst();
    }

    public boolean isOrder(UUID bill) {
        return Boolean.TRUE.equals(db.queryForObject("SELECT EXISTS(SELECT 1 FROM enquirytrace_order WHERE bill_id=?)",
                Boolean.class, bill));
    }

    public UUID createOrderProject(UUID workspace, UUID account, String email, String name) {
        UUID id = UUID.randomUUID();
        db.update("""
                INSERT INTO support_request(id,submission_key,fingerprint,workspace_id,client_name,client_email,
                    intent,subject,source_label,payload,state,notification_state)
                VALUES (?,?,?,?,?,?,'general','EnquiryTrace','Staging self-service','{}','CLOSED','PENDING')
                """, id, id, account.toString(), workspace, name, email);
        return id;
    }

    public void recordOrder(UUID account, UUID bill) {
        db.update("INSERT INTO enquirytrace_order(account_id,bill_id) VALUES (?,?)", account, bill);
    }

    public List<Product> products(UUID account, UUID workspace, boolean live) {
        return db.query("""
                SELECT b.id,b.title,
                    CASE WHEN e.bill_id IS NOT NULL THEN 'EnquiryTrace'
                         WHEN b.service_category='ADD_ON' THEN 'One-off add-on'
                         WHEN b.service_category='AFTERCARE' THEN 'Aftercare'
                         WHEN b.service_category='PRODUCT' THEN 'Subscribed product'
                         WHEN b.purpose='MONTHLY' THEN 'Recurring service' ELSE 'One-off payment' END AS category,
                    CASE WHEN b.purpose='MONTHLY' THEN i.subscription_state ELSE i.payment_state END AS status,
                    i.cancel_at_period_end,i.period_end
                FROM billing_intent i JOIN billing_payment_request b ON b.id=i.bill_id
                JOIN client_request r ON r.account_id=i.account_id AND r.request_id=b.request_id
                JOIN support_request s ON s.id=r.request_id AND s.workspace_id=b.workspace_id
                LEFT JOIN enquirytrace_order e ON e.bill_id=b.id AND e.account_id=i.account_id
                WHERE i.account_id=? AND b.workspace_id=? AND i.live_mode=? AND i.withdrawn_at IS NULL
                    AND ((b.purpose='MONTHLY' AND i.subscription_id IS NOT NULL)
                         OR (b.purpose='FULL' AND i.payment_state='PAID'))
                ORDER BY i.issued_at DESC,b.id LIMIT 100
                """, (r,n) -> new Product(r.getObject("id", UUID.class), r.getString("title"),
                r.getString("category"),r.getString("status"),r.getBoolean("cancel_at_period_end"),
                r.getObject("period_end", Long.class)), account, workspace, live);
    }

    public boolean entitled(UUID account, UUID workspace, long now) {
        return Boolean.TRUE.equals(db.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM enquirytrace_order e JOIN billing_intent i
                    ON i.bill_id=e.bill_id AND i.account_id=e.account_id
                    JOIN billing_payment_request b ON b.id=i.bill_id
                    JOIN client_account c ON c.id=e.account_id AND c.workspace_id=b.workspace_id
                    WHERE e.account_id=? AND c.workspace_id=? AND c.state='ACTIVE' AND NOT i.live_mode
                      AND i.withdrawn_at IS NULL AND i.withdrawal_requested_at IS NULL
                      AND i.subscription_state='active' AND i.latest_invoice_state='paid' AND i.period_end>?)
                """, Boolean.class, account, workspace, now));
    }

    public Site register(UUID account, String fixture) {
        db.update("INSERT INTO enquirytrace_site(id,account_id,fixture,challenge) VALUES (?,?,?,?)",
                UUID.randomUUID(), account, fixture, UUID.randomUUID().toString());
        return site(account).orElseThrow();
    }

    public Optional<Site> site(UUID account) {
        return db.query("SELECT * FROM enquirytrace_site WHERE account_id=?", EnquiryTraceRepository::siteRow,
                account).stream().findFirst();
    }

    public boolean verify(Site site, OffsetDateTime now) {
        return db.update("""
                UPDATE enquirytrace_site SET verified_at=?,authorised_at=?,verified_fixture=fixture,status='PENDING',next_check=?
                WHERE id=? AND account_id=? AND verified_at IS NULL AND challenge=?
                """, now, now, now, site.id(), site.account(), site.challenge())==1;
    }

    public void pause(Site site) {
        db.update("""
                UPDATE enquirytrace_site SET verified_at=NULL,verified_fixture=NULL,status='PAUSED',next_check=NULL,lease=NULL,challenge=?
                WHERE id=? AND account_id=?
                """, UUID.randomUUID().toString(), site.id(), site.account());
    }

    public List<Site> due(OffsetDateTime now) {
        return db.query("""
                SELECT DISTINCT s.* FROM enquirytrace_site s JOIN enquirytrace_order e ON e.account_id=s.account_id
                JOIN billing_intent i ON i.bill_id=e.bill_id AND i.account_id=e.account_id
                JOIN client_account c ON c.id=e.account_id
                WHERE s.verified_at IS NOT NULL AND s.next_check<=? AND c.state='ACTIVE'
                  AND NOT i.live_mode AND i.subscription_state='active' AND i.latest_invoice_state='paid'
                  AND i.period_end>? AND i.withdrawn_at IS NULL AND i.withdrawal_requested_at IS NULL
                ORDER BY s.next_check,s.id LIMIT 8
                """, EnquiryTraceRepository::siteRow, now, now.toEpochSecond());
    }

    public boolean claim(Site site, UUID lease, OffsetDateTime now) {
        return db.update("UPDATE enquirytrace_site SET lease=?,next_check=? WHERE id=? AND next_check<=?",
                lease, now.plusMinutes(2), site.id(), now)==1;
    }

    public boolean complete(Site site, UUID lease, String status, OffsetDateTime next) {
        return db.update("UPDATE enquirytrace_site SET status=?,next_check=?,lease=NULL WHERE id=? AND lease=?",
                status, next, site.id(), lease)==1;
    }

    public void open(Site site, OffsetDateTime now) {
        db.update("""
                INSERT INTO enquirytrace_incident(id,site_id,opened_at) SELECT ?,?,?
                WHERE NOT EXISTS(SELECT 1 FROM enquirytrace_incident WHERE site_id=? AND recovered_at IS NULL)
                """, UUID.randomUUID(), site.id(), now, site.id());
    }

    public void recover(Site site, OffsetDateTime now) {
        db.update("UPDATE enquirytrace_incident SET recovered_at=?,seen_at=NULL WHERE site_id=? AND recovered_at IS NULL",
                now, site.id());
    }

    public List<Incident> incidents(UUID site) {
        return db.query("""
                SELECT * FROM enquirytrace_incident WHERE site_id=? ORDER BY opened_at DESC,id DESC LIMIT 100
                """, (r,n) -> new Incident(r.getObject("id", UUID.class), r.getObject("opened_at", OffsetDateTime.class),
                r.getObject("recovered_at", OffsetDateTime.class), r.getObject("seen_at", OffsetDateTime.class)), site);
    }

    public void dismiss(UUID site, UUID incident, OffsetDateTime now) {
        db.update("UPDATE enquirytrace_incident SET seen_at=? WHERE site_id=? AND id=?", now, site, incident);
    }

    private static Site siteRow(java.sql.ResultSet r,int index) throws java.sql.SQLException {
        return new Site(r.getObject("id", UUID.class), r.getObject("account_id", UUID.class),
                r.getString("fixture"), r.getString("challenge"), r.getObject("verified_at", OffsetDateTime.class),
                r.getString("status"), r.getObject("next_check", OffsetDateTime.class));
    }
}
