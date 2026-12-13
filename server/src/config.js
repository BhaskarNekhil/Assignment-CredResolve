import "dotenv/config";

export const config = {
  port: Number(process.env.PORT || 5000),
  clientOrigin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
  openAiKey: process.env.OPENAI_API_KEY || "",
  openAiModel: process.env.OPENAI_MODEL || "gpt-4.1-mini",
  databaseMode: process.env.DATABASE_MODE || "file",
  databaseUrl: process.env.DATABASE_URL || "",
  pgHost: process.env.PGHOST || "127.0.0.1",
  pgPort: Number(process.env.PGPORT || 5432),
  pgUser: process.env.PGUSER || "postgres",
  pgPassword: process.env.PGPASSWORD || "",
  pgDatabase: process.env.PGDATABASE || "Assignment",
  pgPoolMax: Number(process.env.PGPOOL_MAX || 10)
};

