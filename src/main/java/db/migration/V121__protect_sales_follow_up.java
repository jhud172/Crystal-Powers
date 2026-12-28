package db.migration;

import java.util.ArrayList;
import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;

public class V121__protect_sales_follow_up extends BaseJavaMigration {
    @Override
    public void migrate(Context context) throws Exception {
        var connection = context.getConnection();
        if (!"PostgreSQL".equals(connection.getMetaData().getDatabaseProductName())) return;
        try (var statement = connection.createStatement()) {
            var roles = new ArrayList<String>();
            roles.add("PUBLIC");
            try (var available = statement.executeQuery(
                    "SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role')")) {
                while (available.next()) roles.add(available.getString(1));
            }
            statement.execute("ALTER TABLE public.sales_follow_up ENABLE ROW LEVEL SECURITY");
            statement.execute("REVOKE ALL ON public.sales_follow_up FROM " + String.join(", ", roles));
        }
    }
}
