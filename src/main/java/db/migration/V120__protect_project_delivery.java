package db.migration;

import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;

public class V120__protect_project_delivery extends BaseJavaMigration {
    @Override public void migrate(Context context) throws Exception {
        var connection = context.getConnection();
        if (!"PostgreSQL".equals(connection.getMetaData().getDatabaseProductName())) return;
        try (var statement = connection.createStatement()) {
            statement.execute("ALTER TABLE public.project_delivery_entry ENABLE ROW LEVEL SECURITY");
            statement.execute("REVOKE ALL ON public.project_delivery_entry FROM PUBLIC");
            for (String role : new String[]{"anon", "authenticated", "service_role"}) {
                boolean exists;
                try (var result = statement.executeQuery("SELECT 1 FROM pg_roles WHERE rolname='" + role + "'")) {
                    exists = result.next();
                }
                if (exists) statement.execute("REVOKE ALL ON public.project_delivery_entry FROM " + role);
            }
        }
    }
}
