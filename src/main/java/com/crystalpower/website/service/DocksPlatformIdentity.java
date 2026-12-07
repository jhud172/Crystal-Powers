package com.crystalpower.website.service;

import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;

/** Adapter from a verified Docks account to the shared product registry. */
final class DocksPlatformIdentity {
    private DocksPlatformIdentity() {}

    // The caller holds the Docks sign-in gate in the same transaction.
    static void enrolVerified(JdbcTemplate db, UUID docksAccount) {
        if (sharedAccount(db, docksAccount).isPresent()) return;
        db.update("""
                INSERT INTO platform_account(id, created_at)
                SELECT id, created_at FROM docks_account WHERE id = ?
                """, docksAccount);
        db.update("""
                INSERT INTO platform_membership(account_id, product_key, enrolled_at)
                SELECT id, 'docks', created_at FROM docks_account WHERE id = ?
                """, docksAccount);
        db.update("INSERT INTO platform_docks_identity(docks_account_id, account_id) VALUES (?, ?)",
                docksAccount, docksAccount);
    }

    static Optional<UUID> sharedAccount(JdbcTemplate db, UUID docksAccount) {
        return db.query("SELECT account_id FROM platform_docks_identity WHERE docks_account_id = ?",
                (row, index) -> row.getObject(1, UUID.class), docksAccount).stream().findFirst();
    }

    // The deletion caller holds the Docks gate and account lock in the same transaction.
    static void removeDocksMembership(JdbcTemplate db, UUID docksAccount) {
        sharedAccount(db, docksAccount).ifPresent(account -> {
            db.queryForObject("SELECT id FROM platform_account WHERE id = ? FOR UPDATE", UUID.class, account);
            db.update("DELETE FROM platform_membership WHERE account_id = ? AND product_key = 'docks'", account);
            db.update("""
                    DELETE FROM platform_account WHERE id = ?
                    AND NOT EXISTS (SELECT 1 FROM platform_membership WHERE account_id = ?)
                    """, account, account);
        });
    }
}
