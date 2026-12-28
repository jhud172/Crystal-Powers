package db.migration;

import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;

public class V119__protect_project_quotes extends BaseJavaMigration {
    @Override public void migrate(Context context) throws Exception {
        var connection = context.getConnection();
        if (!"PostgreSQL".equals(connection.getMetaData().getDatabaseProductName())) return;
        try (var statement = connection.createStatement()) {
            statement.execute("ALTER TABLE public.project_quote ENABLE ROW LEVEL SECURITY");
            statement.execute("REVOKE ALL ON public.project_quote FROM PUBLIC");
            for (String role : new String[]{"anon", "authenticated", "service_role"}) {
                boolean exists;
                try (var roles = statement.executeQuery("SELECT 1 FROM pg_roles WHERE rolname='" + role + "'")) {
                    exists = roles.next();
                }
                if (exists) statement.execute("REVOKE ALL ON public.project_quote FROM " + role);
            }
        }
    }
}
