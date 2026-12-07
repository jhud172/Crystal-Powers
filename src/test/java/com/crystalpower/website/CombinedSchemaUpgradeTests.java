package com.crystalpower.website;

import java.util.List;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import static org.junit.jupiter.api.Assertions.*;

class CombinedSchemaUpgradeTests {
    private static final List<String> PRIVATE_TABLES = List.of(
            "automation_control", "automation_job", "automation_attempt", "automation_event",
            "automation_output", "automation_provider_health", "support_agreement", "support_mail_receipt",
            "support_mail_connection", "support_mail_poll", "support_mail_poll_event",
            "automation_engineering_input", "communication_control", "communication_action",
            "communication_event", "automation_conversation_input", "platform_account", "platform_product",
            "platform_membership", "platform_docks_identity");

    @Test
    void upgradesPopulatedReleasedSchemaWithoutChangingExistingHistoryOrLinks() {
        String postgresUrl = System.getProperty("crystal.test.database-url");
        if (postgresUrl != null) {
            assertTrue(postgresUrl.matches("jdbc:postgresql://127\\.0\\.0\\.1:(55432|55447)/crystal_rebuild_test[a-z0-9_]*"),
                    "Use an explicitly named disposable PostgreSQL database");
        }
        var dataSource = new DriverManagerDataSource(
                postgresUrl == null ? "jdbc:h2:mem:combined_schema_upgrade;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1" : postgresUrl,
                postgresUrl == null ? "sa" : System.getProperty("spring.datasource.username"),
                postgresUrl == null ? "" : System.getProperty("spring.datasource.password"));
        var db = new JdbcTemplate(dataSource);

        var released = Flyway.configure().dataSource(dataSource).target("115").baselineVersion("0").load();
        released.baseline();
        assertEquals(93, released.migrate().migrationsExecuted);
        Integer releasedRank = db.queryForObject("SELECT MAX(installed_rank) FROM flyway_schema_history", Integer.class);
        var releasedHistory = db.queryForList("""
                SELECT version, description, script, checksum, success FROM flyway_schema_history ORDER BY installed_rank
                """);
        UUID owner = UUID.randomUUID();
        UUID workspace = UUID.randomUUID();
        UUID client = UUID.randomUUID();
        UUID request = UUID.randomUUID();
        UUID docks = UUID.randomUUID();
        UUID device = UUID.randomUUID();
        db.update("INSERT INTO admin_account(id,email,password_hash,encrypted_totp) VALUES (?, ?, ?, ?)",
                owner, "fixture-owner@example.invalid", "fixture-hash", "fixture-encrypted");
        db.update("INSERT INTO team_workspace(id,owner_id,name) VALUES (?, ?, ?)", workspace, owner, "Fixture workspace");
        db.update("""
                INSERT INTO client_account(id,workspace_id,email,display_name,state,credentials_version)
                VALUES (?, ?, ?, ?, 'ACTIVE', 3)
                """, client, workspace, "fixture-client@example.invalid", "Fixture client");
        db.update("""
                INSERT INTO support_request(id,submission_key,fingerprint,workspace_id,client_name,client_email,intent,subject,source_label,payload)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, request, UUID.randomUUID(), "a".repeat(64), workspace, "Fixture client",
                "fixture-client@example.invalid", "WEBSITE", "Fixture request", "Fixture", "{}");
        db.update("INSERT INTO client_request(request_id,account_id) VALUES (?, ?)", request, client);
        db.update("INSERT INTO docks_account(id,display_name) VALUES (?, ?)", docks, "Fixture Docks account");
        db.update("INSERT INTO docks_device(id,account_id,installation_id,label) VALUES (?, ?, ?, ?)",
                device, docks, UUID.randomUUID(), "Fixture PC");
        db.update("INSERT INTO docks_client_link(docks_account_id,client_account_id,client_credentials_version) VALUES (?, ?, 3)",
                docks, client);

        // Rehearse this release boundary independently of later migrations.
        var upgraded = Flyway.configure().dataSource(dataSource).target("139").load();
        assertEquals(24, upgraded.migrate().migrationsExecuted);
        assertEquals("139", upgraded.info().current().getVersion().getVersion());
        assertEquals(releasedHistory, db.queryForList("""
                SELECT version, description, script, checksum, success FROM flyway_schema_history
                WHERE installed_rank <= ? ORDER BY installed_rank
                """, releasedRank));
        assertEquals("Fixture PC", db.queryForObject(
                "SELECT label FROM docks_device WHERE id = ? AND account_id = ?", String.class, device, docks));
        assertEquals(3, db.queryForObject("""
                SELECT client_credentials_version FROM docks_client_link
                WHERE docks_account_id = ? AND client_account_id = ?
                """, Integer.class, docks, client));
        assertEquals(docks, db.queryForObject(
                "SELECT account_id FROM platform_docks_identity WHERE docks_account_id = ?", UUID.class, docks));
        assertEquals(List.of("docks"), db.queryForList(
                "SELECT product_key FROM platform_membership WHERE account_id = ?", String.class, docks));
        assertEquals("Fixture request", db.queryForObject("SELECT subject FROM support_request WHERE id = ?", String.class, request));
        assertEquals(1, db.queryForObject("""
                SELECT COUNT(*) FROM client_request WHERE request_id = ? AND account_id = ?
                AND NOT external_processing_allowed AND external_processing_version = 0
                AND NOT source_processing_allowed AND source_processing_version = 0
                AND NOT conversation_processing_allowed AND conversation_processing_version = 0
                """, Integer.class, request, client));

        for (String table : PRIVATE_TABLES) {
            assertEquals(table.startsWith("platform_") ? 1 : 0,
                    db.queryForObject("SELECT COUNT(*) FROM " + table, Integer.class), table);
            if (postgresUrl != null) {
                assertTrue(db.queryForObject("""
                        SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass(?)
                        """, Boolean.class, "public." + table), table);
                for (String role : List.of("anon", "authenticated", "service_role")) {
                    if (Boolean.TRUE.equals(db.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM pg_roles WHERE rolname = ?)", Boolean.class, role))) {
                        for (String privilege : List.of("SELECT", "INSERT", "UPDATE", "DELETE")) {
                            assertFalse(db.queryForObject("SELECT has_table_privilege(?, ?, ?)", Boolean.class,
                                    role, "public." + table, privilege), role + " " + privilege + " " + table);
                        }
                    }
                }
            }
        }
        upgraded.validate();
        assertEquals(0, upgraded.migrate().migrationsExecuted);
    }
}
