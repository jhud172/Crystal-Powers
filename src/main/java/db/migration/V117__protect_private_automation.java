package db.migration;

import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;

public class V117__protect_private_automation extends BaseJavaMigration {
    @Override public void migrate(Context context) throws Exception {
        var connection = context.getConnection();
        if (!connection.getMetaData().getDatabaseProductName().equals("PostgreSQL")) return;
        try (var statement = connection.createStatement()) {
            for (String table : new String[]{"automation_control", "automation_job", "automation_attempt", "automation_event"}) {
                statement.execute("ALTER TABLE public." + table + " ENABLE ROW LEVEL SECURITY");
                statement.execute("REVOKE ALL ON public." + table + " FROM PUBLIC");
                for (String role : new String[]{"anon", "authenticated", "service_role"}) {
                    boolean exists;
                    try (var result = statement.executeQuery("SELECT 1 FROM pg_roles WHERE rolname='" + role + "'")) { exists = result.next(); }
                    if (exists) statement.execute("REVOKE ALL ON public." + table + " FROM " + role);
                }
            }
        }
    }
}
