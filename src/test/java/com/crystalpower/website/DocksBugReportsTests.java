package com.crystalpower.website;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.crystalpower.website.api.DocksBugReportsController;
import com.crystalpower.website.service.DocksBugReports;
import com.crystalpower.website.service.DocksEmailSignIn;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseBuilder;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseType;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.transaction.support.TransactionTemplate;

class DocksBugReportsTests {
    @Test
    void authenticatedDuplicateRateLimitAndRetentionAreAccountScoped() throws Exception {
        var database = new EmbeddedDatabaseBuilder().generateUniqueName(true).setType(EmbeddedDatabaseType.H2)
                .addScripts("classpath:db/migration/V87__docks_accounts_and_devices.sql",
                        "classpath:db/migration/V113__docks_bug_reports.sql").build();
        try {
            var db = new JdbcTemplate(database);
            var mapper = new ObjectMapper();
            var reports = new DocksBugReports(db, new TransactionTemplate(new DataSourceTransactionManager(database)), mapper);
            var signIn = mock(DocksEmailSignIn.class);
            var api = new DocksBugReportsController(signIn, reports);
            UUID first = UUID.randomUUID(), second = UUID.randomUUID(), requestId = UUID.randomUUID();
            db.update("INSERT INTO docks_account(id, display_name) VALUES (?, 'First'), (?, 'Second')", first, second);
            when(signIn.account("Bearer test-a")).thenReturn(Optional.of(first));
            when(signIn.account("Bearer test-b")).thenReturn(Optional.of(second));
            when(signIn.account(null)).thenReturn(Optional.empty());
            var manual = new DocksBugReports.Payload(requestId, "manual", "1.2.3", "windows-11", "health-check",
                    "user-reported", 1, "Example notes.");
            byte[] body = mapper.writeValueAsBytes(manual);
            assertEquals(401, api.receive(null, request(body)).getStatusCode().value());
            var accepted = api.receive("Bearer test-a", request(body));
            assertEquals(201, accepted.getStatusCode().value());
            assertEquals(requestId, ((DocksBugReports.Receipt) accepted.getBody()).requestId());
            assertEquals("no-store", accepted.getHeaders().getFirst(HttpHeaders.CACHE_CONTROL));
            var repeated = api.receive("Bearer test-a", request(body));
            assertEquals(200, repeated.getStatusCode().value());
            assertEquals(accepted.getBody(), repeated.getBody());
            assertEquals(201, api.receive("Bearer test-b", request(body)).getStatusCode().value());

            var auto = new DocksBugReports.Payload(UUID.randomUUID(), "automatic", "1.2.3", "windows-11",
                    "app-shell", "unexpected-app-error", 1, null);
            assertEquals(201, reports.receive(first, auto).status());
            assertEquals(422, reports.receive(first, new DocksBugReports.Payload(UUID.randomUUID(), "automatic", "1.2.3",
                    "windows-11", "app-shell", "unexpected-app-error", 1, "Unapproved auto note")).status());
            assertEquals(409, reports.receive(first, new DocksBugReports.Payload(requestId, "manual", "1.2.3",
                    "windows-11", "health-check", "user-reported", 1, "Changed")).status());
            assertEquals(400, api.receive("Bearer test-a", request(mapper.writeValueAsBytes(Map.of("rawException", "fixture")))).getStatusCode().value());
            assertEquals(400, api.receive("Bearer test-a", request("{\"kind\":\"manual\",\"kind\":\"automatic\"}"
                    .getBytes(StandardCharsets.UTF_8))).getStatusCode().value());
            assertEquals(413, api.receive("Bearer test-a", request(new byte[DocksBugReports.MAX_BYTES + 1])).getStatusCode().value());

            for (int index = 0; index < 10; index++) {
                assertEquals(201, reports.receive(first, new DocksBugReports.Payload(UUID.randomUUID(), "manual",
                        "1.2.3", "windows-11", "general", "user-reported", 1, null)).status());
            }
            assertEquals(429, reports.receive(first, new DocksBugReports.Payload(UUID.randomUUID(), "manual",
                    "1.2.3", "windows-11", "general", "user-reported", 1, null)).status());
            assertEquals(200, reports.receive(first, manual).status());
            assertEquals(13, db.queryForObject("SELECT COUNT(*) FROM docks_bug_report", Integer.class));
            db.update("UPDATE docks_bug_report SET received_at = ? WHERE account_id = ?", OffsetDateTime.now(ZoneOffset.UTC).minusDays(31), first);
            reports.purgeExpired();
            assertEquals(1, db.queryForObject("SELECT COUNT(*) FROM docks_bug_report", Integer.class));
            db.update("DELETE FROM docks_account WHERE id = ?", second);
            assertEquals(0, db.queryForObject("SELECT COUNT(*) FROM docks_bug_report", Integer.class));
        } finally {
            database.shutdown();
        }
    }

    private static MockHttpServletRequest request(byte[] payload) {
        var request = new MockHttpServletRequest();
        request.setContent(payload);
        return request;
    }
}
