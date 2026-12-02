package com.crystalpower.website.service;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.ObjectReader;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class DocksBugReports {
    public static final int MAX_BYTES = 4096;
    public static final UUID EMPTY_ID = new UUID(0, 0);
    private static final int DAILY_LIMIT = 12;
    private static final Set<String> WINDOWS = Set.of("windows-10", "windows-11", "windows-other");
    private static final Set<String> MANUAL_FEATURES = Set.of("general", "health-check", "maintenance", "history", "sharing");
    private static final Set<String> APP_FAILURES = Set.of("app-shell", "local-history");
    private final JdbcTemplate db;
    private final TransactionTemplate tx;
    private final ObjectMapper mapper;
    private final ObjectReader reader;

    public record Payload(UUID requestId, String kind, String appVersion, String windows,
                          String feature, String error, Integer consentVersion, String notes) {}
    public record Receipt(UUID requestId, OffsetDateTime receivedAt) {}
    public record Result(int status, Receipt receipt) {}
    private record Saved(String payload, OffsetDateTime receivedAt) {}

    public DocksBugReports(JdbcTemplate db, TransactionTemplate tx, ObjectMapper mapper) {
        this.db = db;
        this.tx = tx;
        this.mapper = mapper;
        this.reader = mapper.readerFor(Payload.class)
                .with(JsonParser.Feature.STRICT_DUPLICATE_DETECTION)
                .with(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, DeserializationFeature.FAIL_ON_TRAILING_TOKENS);
    }

    public Payload parse(byte[] bytes) throws IOException {
        return reader.readValue(bytes);
    }

    public Result receive(UUID account, Payload payload) {
        if (!supported(payload)) return new Result(422, null);
        final String encoded;
        try {
            encoded = mapper.writeValueAsString(payload);
        } catch (JsonProcessingException invalid) {
            return new Result(422, null);
        }
        if (encoded.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) return new Result(422, null);

        return tx.execute(status -> {
            if (db.queryForList("SELECT id FROM docks_account WHERE id = ? FOR UPDATE", UUID.class, account).isEmpty())
                return new Result(401, null);
            var prior = db.query("""
                    SELECT payload, received_at FROM docks_bug_report WHERE account_id = ? AND request_id = ?
                    """, (row, index) -> new Saved(row.getString(1), row.getObject(2, OffsetDateTime.class)), account, payload.requestId());
            if (!prior.isEmpty()) {
                var saved = prior.get(0);
                return saved.payload().equals(encoded)
                        ? new Result(200, new Receipt(payload.requestId(), saved.receivedAt()))
                        : new Result(409, null);
            }
            var now = OffsetDateTime.now(ZoneOffset.UTC).withNano(0);
            var count = db.queryForObject("""
                    SELECT COUNT(*) FROM docks_bug_report WHERE account_id = ? AND received_at >= ?
                    """, Long.class, account, now.minusDays(1));
            if (count != null && count >= DAILY_LIMIT) return new Result(429, null);
            db.update("""
                    INSERT INTO docks_bug_report(account_id, request_id, received_at, payload) VALUES (?, ?, ?, ?)
                    """, account, payload.requestId(), now, encoded);
            return new Result(201, new Receipt(payload.requestId(), now));
        });
    }

    private static boolean supported(Payload payload) {
        if (payload == null || payload.requestId() == null || EMPTY_ID.equals(payload.requestId())
                || payload.appVersion() == null || !payload.appVersion().matches("[0-9]{1,5}(\\.[0-9]{1,5}){1,3}")
                || payload.windows() == null || !WINDOWS.contains(payload.windows())
                || payload.feature() == null || payload.consentVersion() == null || payload.consentVersion() != 1)
            return false;
        if ("automatic".equals(payload.kind())) {
            return payload.notes() == null && APP_FAILURES.contains(payload.feature())
                    && ("app-shell".equals(payload.feature()) && "unexpected-app-error".equals(payload.error())
                    || "local-history".equals(payload.feature()) && "history-write-failed".equals(payload.error()));
        }
        return "manual".equals(payload.kind()) && MANUAL_FEATURES.contains(payload.feature())
                && "user-reported".equals(payload.error()) && (payload.notes() == null
                || payload.notes().length() <= 800 && payload.notes().chars().allMatch(value ->
                   !Character.isISOControl(value) || value == '\n' || value == '\t'));
    }

    @Scheduled(fixedDelay = 3_600_000, initialDelay = 120_000)
    public void purgeExpired() {
        db.update("DELETE FROM docks_bug_report WHERE received_at < ?", OffsetDateTime.now(ZoneOffset.UTC).minusDays(30));
    }
}
