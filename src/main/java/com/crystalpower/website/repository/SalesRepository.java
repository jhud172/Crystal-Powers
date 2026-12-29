package com.crystalpower.website.repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class SalesRepository {
    public record FollowUp(int version, String outcome, LocalDate followUpOn, String lossReason) {}
    public record Task(UUID requestId, String service, String outcome, LocalDate followUpOn, LocalDate receivedOn) {}
    public enum TaskList { SCHEDULED, DUE, UNDATED, UNREVIEWED }
    public record Periods(List<Segment> recent, List<Segment> earlier) {}
    public record Segment(String service, String source, long unreviewed, long enquiries, long qualified, long won,
                          long lost, long quoted, long quotedPence, long monthlyPence, long invoicedPence,
                          long paid, long paidPence, long refundedPence, long needsReconciliation) {}

    private final JdbcTemplate db;
    public SalesRepository(JdbcTemplate db) { this.db = db; }

    public FollowUp current(UUID request) {
        return db.query("SELECT version, outcome, follow_up_on, loss_reason FROM sales_follow_up WHERE request_id = ?",
                (row, index) -> new FollowUp(row.getInt(1), row.getString(2), row.getObject(3, LocalDate.class),
                        row.getString(4)), request).stream().findFirst().orElse(new FollowUp(0, "UNREVIEWED", null, null));
    }

    // The workspace and request are both locked by the caller, including for a first review.
    public void save(UUID request, FollowUp next) {
        if (next.version() == 1) {
            db.update("INSERT INTO sales_follow_up(request_id,outcome,follow_up_on,loss_reason,version) VALUES(?,?,?,?,1)",
                    request, next.outcome(), next.followUpOn(), next.lossReason());
        } else {
            db.update("""
                    UPDATE sales_follow_up SET outcome=?, follow_up_on=?, loss_reason=?, version=?, updated_at=CURRENT_TIMESTAMP
                    WHERE request_id=?
                    """, next.outcome(), next.followUpOn(), next.lossReason(), next.version(), request);
        }
    }

    public List<Task> tasks(UUID workspace, TaskList list, LocalDate today, int offset) {
        String order = switch (list) {
            case UNREVIEWED -> "AND f.request_id IS NULL ORDER BY r.created_at, r.id";
            case UNDATED -> "AND f.outcome IN ('OPEN','QUALIFIED') AND f.follow_up_on IS NULL ORDER BY r.created_at, r.id";
            case DUE -> "AND f.follow_up_on <= ? ORDER BY f.follow_up_on, r.id";
            case SCHEDULED -> "AND f.follow_up_on IS NOT NULL ORDER BY f.follow_up_on, r.id";
        };
        Object[] params = list == TaskList.DUE ? new Object[]{workspace, today, offset} : new Object[]{workspace, offset};
        return db.query("""
                SELECT r.id, r.intent, COALESCE(f.outcome, 'UNREVIEWED'), f.follow_up_on, r.created_at
                FROM support_request r LEFT JOIN sales_follow_up f ON f.request_id = r.id
                WHERE r.workspace_id = ? AND r.intent <> 'support'
                """ + order + " LIMIT 11 OFFSET ?", (row, index) ->
                new Task(row.getObject(1, UUID.class), row.getString(2), row.getString(3),
                        row.getObject(4, LocalDate.class), row.getObject(5, java.time.OffsetDateTime.class)
                        .atZoneSameInstant(java.time.ZoneId.of("Europe/London")).toLocalDate()), params);
    }

    // Issue is recorded by billing_intent. A monthly price is not a billed month:
    // count only actual non-void invoices, never multiply a price by elapsed time.
    private static final String INVOICES = """
            SELECT b.workspace_id, b.request_id,
                   SUM(CASE WHEN b.purpose='MONTHLY' THEN COALESCE(m.invoiced,0) ELSE b.amount_pence END) AS invoiced,
                   SUM(CASE WHEN b.purpose='MONTHLY' THEN COALESCE(m.marked_paid,0)
                            WHEN i.payment_state='PAID' THEN b.amount_pence ELSE 0 END) AS marked_paid
            FROM billing_payment_request b
            JOIN billing_intent i ON i.bill_id=b.id AND i.live_mode AND i.withdrawn_at IS NULL
            JOIN client_account c ON c.id=i.account_id AND c.workspace_id=b.workspace_id
            LEFT JOIN (
                SELECT bill_id, SUM(total_pence) AS invoiced, SUM(paid_pence) AS marked_paid
                FROM billing_client_invoice WHERE live_mode AND state IN ('open','paid','uncollectible')
                GROUP BY bill_id
            ) m ON m.bill_id=b.id
            WHERE b.state <> 'CANCELLED'
            GROUP BY b.workspace_id, b.request_id
            """;

    // One capture can back several links. Attribute the whole payment and its recorded refund
    // once, only if all links resolve to the same client and request. Show a reconciliation
    // warning for shared, disputed or incomplete allocations rather than guessing a split.
    private static final String RECEIPTS = """
            SELECT a.workspace_id, a.request_id,
                   SUM(CASE WHEN a.uncertain=0 THEN a.captured_pence ELSE 0 END) AS gross,
                   SUM(CASE WHEN a.uncertain=0 THEN a.refunded_pence ELSE 0 END) AS refunded,
                   MAX(a.uncertain) AS uncertain
            FROM (
                SELECT b.workspace_id, b.request_id, p.payment_id, p.captured_pence, p.refunded_pence,
                       CASE WHEN SUM(l.allocated_pence) < p.captured_pence OR p.received_pence < p.captured_pence
                              OR p.refunded_pence NOT BETWEEN 0 AND p.captured_pence OR p.disputed
                              OR EXISTS (
                                  SELECT 1 FROM billing_payment_link x
                                  JOIN billing_payment_request d ON d.id=x.bill_id
                                  JOIN billing_intent y ON y.bill_id=d.id
                                  WHERE x.payment_id=p.payment_id AND
                                      (d.request_id<>b.request_id OR d.workspace_id<>b.workspace_id
                                       OR y.account_id<>i.account_id OR NOT y.live_mode)
                              ) THEN 1 ELSE 0 END AS uncertain
                FROM billing_provider_payment p
                JOIN billing_payment_link l ON l.payment_id=p.payment_id
                JOIN billing_payment_request b ON b.id=l.bill_id
                JOIN billing_intent i ON i.bill_id=b.id AND i.live_mode
                JOIN client_account c ON c.id=i.account_id AND c.workspace_id=b.workspace_id
                WHERE p.live_mode AND p.state='succeeded' AND p.captured_pence>0
                GROUP BY b.workspace_id,b.request_id,p.payment_id,p.captured_pence,p.refunded_pence,
                         p.received_pence,p.disputed,i.account_id
            ) a GROUP BY a.workspace_id,a.request_id
            """;

    // Fixed buckets only. No subjects, free text, contact data, tracking IDs or user-supplied source labels.
    // Reduce each many-side to one row per request before joining so revisions and instalments never multiply.
    private static final String REPORT = """
            SELECT service, origin, COUNT(*)-COUNT(outcome) AS unreviewed, COUNT(outcome) AS enquiries,
                   SUM(CASE WHEN outcome='QUALIFIED' THEN 1 ELSE 0 END) AS qualified,
                   SUM(CASE WHEN outcome='WON' THEN 1 ELSE 0 END) AS won,
                   SUM(CASE WHEN outcome='LOST' THEN 1 ELSE 0 END) AS lost,
                   COUNT(one_off_pence), COALESCE(SUM(one_off_pence),0), COALESCE(SUM(monthly_pence),0),
                   COALESCE(SUM(invoiced),0), SUM(CASE WHEN gross > refunded THEN 1 ELSE 0 END),
                   COALESCE(SUM(gross),0), COALESCE(SUM(refunded),0),
                   SUM(CASE WHEN uncertain=1 OR marked_paid>COALESCE(gross,0) THEN 1 ELSE 0 END), recent_group
            FROM (
                SELECT %s AS recent_group,
                       CASE WHEN r.intent IN ('website','app','system','general') THEN r.intent ELSE 'unknown' END AS service,
                       CASE r.source_label WHEN 'Contact page' THEN 'contact' WHEN 'Services page' THEN 'services'
                            ELSE 'unknown' END AS origin,
                       f.outcome, q.one_off_pence, q.monthly_pence, bills.invoiced, bills.marked_paid,
                       receipts.gross, receipts.refunded, receipts.uncertain
                FROM support_request r
                LEFT JOIN sales_follow_up f ON f.request_id=r.id
                LEFT JOIN project_quote q ON q.request_id=f.request_id AND q.workspace_id=r.workspace_id
                    AND q.state <> 'WITHDRAWN' AND q.revision=(
                        SELECT MAX(v.revision) FROM project_quote v
                        WHERE v.request_id=r.id AND v.workspace_id=r.workspace_id AND v.published_at IS NOT NULL)
                LEFT JOIN (%s) bills ON bills.workspace_id=r.workspace_id AND bills.request_id=f.request_id
                LEFT JOIN (%s) receipts ON receipts.workspace_id=r.workspace_id AND receipts.request_id=f.request_id
                WHERE r.workspace_id=? AND r.intent<>'support' %s
                    AND (f.outcome IS NULL OR f.outcome IN ('OPEN','QUALIFIED','WON','LOST'))
            ) segments GROUP BY service, origin, recent_group ORDER BY service, origin
            """;

    public List<Segment> report(UUID workspace) {
        return db.query(REPORT.formatted("TRUE", INVOICES, RECEIPTS, ""), (row, index) -> segment(row), workspace);
    }

    // Keep both groups in one snapshot and bound the enquiry dates, never the individual payments.
    public Periods compare(UUID workspace, OffsetDateTime start, OffsetDateTime split, OffsetDateTime end) {
        var recent = new ArrayList<Segment>();
        var earlier = new ArrayList<Segment>();
        String query = REPORT.formatted("r.created_at >= ?", INVOICES, RECEIPTS,
                "AND r.created_at >= ? AND r.created_at < ?");
        db.query(query, row -> {
            (row.getBoolean("recent_group") ? recent : earlier).add(segment(row));
        }, split, workspace, start, end);
        return new Periods(recent, earlier);
    }

    private Segment segment(ResultSet row) throws SQLException {
        return new Segment(row.getString(1), row.getString(2),
                row.getLong(3), row.getLong(4), row.getLong(5), row.getLong(6), row.getLong(7), row.getLong(8),
                row.getLong(9), row.getLong(10), row.getLong(11), row.getLong(12), row.getLong(13),
                row.getLong(14), row.getLong(15));
    }
}
