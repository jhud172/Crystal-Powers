import { Pool } from "pg";

let pool: Pool | undefined;

export function database(): Pool {
  if (pool) return pool;
  const connection = new URL(process.env.CRYSTAL_DATABASE_URL ?? "");
  if (!["postgres:", "postgresql:"].includes(connection.protocol)
      || !connection.hostname || connection.pathname.length < 2 || connection.search || connection.hash) {
    throw new Error("Configure a PostgreSQL URI without connection options in CRYSTAL_DATABASE_URL.");
  }
  const loopback = ["127.0.0.1", "[::1]", "localhost"].includes(connection.hostname);
  pool = new Pool({
    connectionString: connection.href,
    ssl: loopback ? false : { rejectUnauthorized: true },
    max: 5,
    connectionTimeoutMillis: 4_000,
    statement_timeout: 5_000,
    application_name: "crystal-next",
  });
  pool.on("error", () => console.error("An idle Crystal PostgreSQL connection failed."));
  return pool;
}
