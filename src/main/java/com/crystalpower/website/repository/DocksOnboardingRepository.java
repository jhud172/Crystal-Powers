package com.crystalpower.website.repository;

import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

@Repository
public class DocksOnboardingRepository {
    private final JdbcTemplate database;

    public DocksOnboardingRepository(JdbcTemplate database) {
        this.database = database;
    }

    public record Answers(String role, String customRole, String focus, String customFocus) {
        public static final Answers EMPTY = new Answers(null, null, null, null);
    }

    public record State(long revision, Answers answers) {
        private static final State EMPTY = new State(0, Answers.EMPTY);
    }

    public State read(UUID account) {
        return database.query("""
                SELECT revision, activity, custom_activity, goal, custom_goal
                FROM docks_onboarding_preferences WHERE account_id = ?
                """, (row, i) -> new State(row.getLong("revision"), new Answers(row.getString("activity"),
                        row.getString("custom_activity"), row.getString("goal"), row.getString("custom_goal"))),
                account).stream().findFirst().orElse(State.EMPTY);
    }

    @Transactional
    public Optional<State> save(UUID account, long expectedRevision, Answers answers) {
        // The account row also exists before a customer saves their first answer.
        if (database.query("SELECT id FROM docks_account WHERE id = ? FOR UPDATE",
                (row, i) -> row.getObject("id", UUID.class), account).isEmpty()) return Optional.empty();

        var current = read(account);
        // An unchanged retry after a lost response can return the already committed version.
        if (current.revision() > 0 && current.answers().equals(answers)) return Optional.of(current);
        if (expectedRevision != current.revision()) return Optional.empty();

        long next = expectedRevision + 1;
        if (expectedRevision == 0) {
            database.update("""
                    INSERT INTO docks_onboarding_preferences (account_id, revision, activity, custom_activity,
                    goal, custom_goal) VALUES (?, ?, ?, ?, ?, ?)
                    """, account, next, answers.role(), answers.customRole(), answers.focus(), answers.customFocus());
        } else {
            database.update("""
                    UPDATE docks_onboarding_preferences SET revision = ?, activity = ?, custom_activity = ?,
                    goal = ?, custom_goal = ? WHERE account_id = ?
                    """, next, answers.role(), answers.customRole(), answers.focus(), answers.customFocus(), account);
        }
        return Optional.of(new State(next, answers));
    }
}
