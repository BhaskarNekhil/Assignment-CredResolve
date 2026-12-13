import "dotenv/config";

export const config = {
  port: Number(process.env.PORT || 5000),
  clientOrigin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
  openAiKey: process.env.OPENAI_API_KEY || "",
  openAiModel: process.env.OPENAI_MODEL || "gpt-4.1-mini",
  embeddingModel: process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small",
  embeddingDimensions: Number(process.env.OPENAI_EMBEDDING_DIMENSIONS || 1536),
  semanticDuplicateThreshold: Number(process.env.SEMANTIC_DUPLICATE_THRESHOLD || 0.82),
  lexicalDuplicateThreshold: Number(process.env.LEXICAL_DUPLICATE_THRESHOLD || 0.55),
  databaseMode: process.env.DATABASE_MODE || "file",
  databaseUrl: process.env.DATABASE_URL || "",
  pgHost: process.env.PGHOST || "127.0.0.1",
  pgPort: Number(process.env.PGPORT || 5432),
  pgUser: process.env.PGUSER || "postgres",
  pgPassword: process.env.PGPASSWORD || "",
  pgDatabase: process.env.PGDATABASE || "Assignment",
  pgPoolMax: Number(process.env.PGPOOL_MAX || 10)
};

