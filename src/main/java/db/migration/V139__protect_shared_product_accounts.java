package db.migration;

import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;

public class V139__protect_shared_product_accounts extends BaseJavaMigration {
    @Override
    public void migrate(Context context) throws Exception {
        var connection = context.getConnection();
        if (!connection.getMetaData().getDatabaseProductName().equals("PostgreSQL")) return;
        try (var statement = connection.createStatement();
             var query = connection.prepareStatement("SELECT 1 FROM pg_roles WHERE rolname = ?")) {
            for (String table : new String[]{"platform_account", "platform_product", "platform_membership", "platform_docks_identity"}) {
                statement.execute("ALTER TABLE public." + table + " ENABLE ROW LEVEL SECURITY");
                statement.execute("REVOKE ALL ON public." + table + " FROM PUBLIC");
                for (String role : new String[]{"anon", "authenticated", "service_role"}) {
                    query.setString(1, role);
                    try (var result = query.executeQuery()) {
                        if (result.next()) statement.execute("REVOKE ALL ON public." + table + " FROM " + role);
                    }
                }
            }
        }
    }
}
