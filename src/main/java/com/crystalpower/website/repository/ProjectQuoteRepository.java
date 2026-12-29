package com.crystalpower.website.repository;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public class ProjectQuoteRepository {
    public record Line(String label, String cadence, long amountPence) {}
    public record Terms(String scope, String exclusions, String milestones, LocalDate expiresOn,
                        List<Line> lines, long oneOffPence, long monthlyPence) {}
    public record Quote(UUID id, int revision, String state, Terms terms, OffsetDateTime publishedAt,
                        OffsetDateTime decidedAt, String feedback, UUID billingDraftId) {}
    public record Row(Quote quote, String creator, UUID key, UUID clientId) {}
    public record Shared(int revision, String state, LocalDate expiresOn) {}

    private final JdbcTemplate db;
    private final ObjectMapper json;

    public ProjectQuoteRepository(JdbcTemplate db, ObjectMapper json) {
        this.db = db;
        this.json = json;
    }

    private Row row(ResultSet result, int index) throws SQLException {
        List<Line> lines;
        try {
            lines = List.of(json.readValue(result.getString("lines_json"), Line[].class));
        } catch (JsonProcessingException invalid) {
            throw new SQLException("Unable to read the quote items.");
        }
        var terms = new Terms(result.getString("scope"), result.getString("exclusions"),
            result.getString("milestones"), result.getObject("expires_on", LocalDate.class),
            lines, result.getLong("one_off_pence"), result.getLong("monthly_pence"));
        var quote = new Quote(result.getObject("id", UUID.class), result.getInt("revision"),
            result.getString("state"), terms, result.getObject("published_at", OffsetDateTime.class),
            result.getObject("decided_at", OffsetDateTime.class), result.getString("feedback"),
            result.getObject("billing_draft_id", UUID.class));
        return new Row(quote, result.getString("created_by"), result.getObject("submission_key", UUID.class),
            result.getObject("client_id", UUID.class));
    }

    public Optional<Row> latest(UUID workspace, UUID request) {
        return db.query("""
            SELECT * FROM project_quote WHERE workspace_id=? AND request_id=? ORDER BY revision DESC LIMIT 1
            """, this::row, workspace, request).stream().findFirst();
    }

    public List<Quote> history(UUID workspace, UUID request) {
        return db.query("""
            SELECT * FROM project_quote WHERE workspace_id=? AND request_id=? ORDER BY revision DESC LIMIT 20
            """, this::row, workspace, request).stream().map(Row::quote).toList();
    }

    public Optional<Shared> latestShared(UUID workspace, UUID request, UUID client) {
        return db.query("""
            SELECT revision, state, expires_on FROM project_quote
            WHERE workspace_id=? AND request_id=? AND client_id=? AND published_at IS NOT NULL
            ORDER BY revision DESC LIMIT 1
            """, (row, index) -> new Shared(row.getInt("revision"), row.getString("state"),
                row.getObject("expires_on", LocalDate.class)), workspace, request, client).stream().findFirst();
    }

    public List<Quote> published(UUID workspace, UUID request, UUID client) {
        return db.query("""
            SELECT * FROM project_quote WHERE workspace_id=? AND request_id=? AND client_id=?
            AND published_at IS NOT NULL ORDER BY revision DESC LIMIT 20
            """, this::row, workspace, request, client).stream().map(Row::quote)
            .map(q -> new Quote(q.id(), q.revision(), q.state(), q.terms(), q.publishedAt(),
                q.decidedAt(), q.feedback(), null)).toList();
    }

    public void insert(UUID workspace, UUID request, int revision, String creator, UUID key, Terms terms) {
        String items;
        try {
            items = json.writeValueAsString(terms.lines());
        } catch (JsonProcessingException invalid) {
            throw new IllegalStateException("Unable to prepare the quote items.");
        }
        db.update("""
            INSERT INTO project_quote (id, workspace_id, request_id, revision, created_by, submission_key,
                scope, exclusions, milestones, expires_on, lines_json, one_off_pence, monthly_pence)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
            """, UUID.randomUUID(), workspace, request, revision, creator, key, terms.scope(), terms.exclusions(),
            terms.milestones(), terms.expiresOn(), items, terms.oneOffPence(), terms.monthlyPence());
    }

    public boolean keyUsed(UUID request, UUID key) {
        return db.queryForObject("SELECT COUNT(*) FROM project_quote WHERE request_id=? AND submission_key=?",
            Integer.class, request, key) > 0;
    }

    public boolean supersede(UUID id) {
        return db.update("UPDATE project_quote SET state='SUPERSEDED' WHERE id=? AND state='DRAFT'", id) == 1;
    }

    public boolean publish(UUID id, UUID owner, UUID client) {
        return db.update("""
            UPDATE project_quote SET state='PUBLISHED', published_by=?, published_at=CURRENT_TIMESTAMP,
                client_id=? WHERE id=? AND state='DRAFT'
            """, owner, client, id) == 1;
    }

    public boolean withdraw(UUID id) {
        return db.update("UPDATE project_quote SET state='WITHDRAWN' WHERE id=? AND state='PUBLISHED'", id) == 1;
    }

    public boolean decide(UUID id, UUID client, String decision, String feedback) {
        return db.update("""
            UPDATE project_quote SET state=?, decided_at=CURRENT_TIMESTAMP, feedback=?
            WHERE id=? AND state='PUBLISHED' AND client_id=?
            """, decision, feedback, id, client) == 1;
    }

    public boolean link(UUID id, UUID bill) {
        return db.update("""
            UPDATE project_quote SET billing_draft_id=? WHERE id=? AND state='ACCEPTED' AND billing_draft_id IS NULL
            """, bill, id) == 1;
    }

    public void touch(UUID request) {
        db.update("UPDATE support_request SET updated_at=CURRENT_TIMESTAMP WHERE id=?", request);
    }
}
