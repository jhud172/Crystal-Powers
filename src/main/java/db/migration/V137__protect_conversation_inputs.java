package db.migration;

import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;

public class V137__protect_conversation_inputs extends BaseJavaMigration {
    @Override public void migrate(Context context) throws Exception {
        var connection=context.getConnection();
        if(!connection.getMetaData().getDatabaseProductName().equals("PostgreSQL"))return;
        try(var statement=connection.createStatement()) {
            statement.execute("ALTER TABLE public.automation_conversation_input ENABLE ROW LEVEL SECURITY");
            statement.execute("REVOKE ALL ON public.automation_conversation_input FROM PUBLIC");
            for(String role:new String[]{"anon","authenticated", "service_role"}) {
                boolean exists;
                try(var result=statement.executeQuery("SELECT 1 FROM pg_roles WHERE rolname='"+role+"'")){exists=result.next();}
                if(exists)statement.execute("REVOKE ALL ON public.automation_conversation_input FROM "+role);
            }
        }
    }
}
